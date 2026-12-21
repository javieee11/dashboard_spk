from __future__ import annotations

import math
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

CriterionType = Literal["benefit", "cost"]
SourceType = Literal["wajib_brief", "tambahan"]
SpkMethod = Literal["SAW", "WP", "TOPSIS", "AHP-TOPSIS"]
RoadmapMode = Literal["constraint", "rigid"]


def _require_finite(value: float, label: str = "Value") -> float:
    val = float(value)
    if not math.isfinite(val):
        raise ValueError(f"{label} must be a finite number")
    return val


def _require_non_empty_str(value: str, label: str = "Field") -> str:
    cleaned = str(value).strip()
    if not cleaned:
        raise ValueError(f"{label} must not be empty")
    return cleaned


# ---------------------------------------------------------------------------
# Criteria Schemas
# ---------------------------------------------------------------------------


class CriterionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    name: str
    type: CriterionType
    unit: str
    manual_weight: float
    ahp_weight: float
    sort_order: int


class CriteriaListResponse(BaseModel):
    items: list[CriterionOut]
    manual_weight_sum: float
    ahp_weight_sum: float


class CriterionBulkWeightItem(BaseModel):
    id: int = Field(..., gt=0)
    manual_weight: float

    @field_validator("manual_weight")
    @classmethod
    def validate_manual_weight(cls, v: float) -> float:
        val = _require_finite(v, "manual_weight")
        if val < 0.0:
            raise ValueError("manual_weight must be >= 0")
        return val


class CriteriaBulkUpdateRequest(BaseModel):
    weights: list[CriterionBulkWeightItem] = Field(..., min_length=1)

    @model_validator(mode="after")
    def validate_sum_and_unique_ids(self) -> CriteriaBulkUpdateRequest:
        seen_ids: set[int] = set()
        total = 0.0
        for item in self.weights:
            if item.id in seen_ids:
                raise ValueError(f"Duplicate criterion id {item.id} in bulk update")
            seen_ids.add(item.id)
            total += item.manual_weight
        if abs(total - 1.0) > 1e-6:
            raise ValueError(f"Sum of manual_weight must equal 1.0 within 1e-6 (got {total:.8f})")
        return self


class CriterionCreate(BaseModel):
    code: str = Field(..., min_length=1, max_length=16)
    name: str = Field(..., min_length=1, max_length=120)
    type: CriterionType
    unit: str = Field(..., min_length=1, max_length=64)
    manual_weight: float = 0.0
    sort_order: int | None = Field(default=None, ge=0)

    @field_validator("code", "name", "unit")
    @classmethod
    def strip_text(cls, v: str) -> str:
        return _require_non_empty_str(v, "Text field")

    @field_validator("type", mode="before")
    @classmethod
    def normalize_type(cls, v: Any) -> str:
        return str(v).strip().lower()

    @field_validator("manual_weight")
    @classmethod
    def validate_weight(cls, v: float) -> float:
        val = _require_finite(v, "manual_weight")
        if val < 0.0 or val > 1.0:
            raise ValueError("manual_weight must be between 0.0 and 1.0")
        return val


# ---------------------------------------------------------------------------
# Alternatives & Scores Schemas
# ---------------------------------------------------------------------------


class AlternativeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    name: str
    source_type: SourceType
    rationale: str
    scores: dict[str, float]
    scores_by_id: dict[int, float] = Field(default_factory=dict)


class AlternativesListResponse(BaseModel):
    criteria: list[CriterionOut]
    items: list[AlternativeOut]


class AlternativePayload(BaseModel):
    code: str = Field(..., min_length=1, max_length=16)
    name: str = Field(..., min_length=1, max_length=160)
    source_type: SourceType = "tambahan"
    rationale: str = ""
    scores: dict[str, float] = Field(..., min_length=1)

    @field_validator("code", "name")
    @classmethod
    def strip_required(cls, v: str) -> str:
        return _require_non_empty_str(v, "Alternative field")

    @field_validator("rationale")
    @classmethod
    def strip_rationale(cls, v: str) -> str:
        return str(v).strip()

    @field_validator("source_type", mode="before")
    @classmethod
    def normalize_source_type(cls, v: Any) -> str:
        return str(v).strip().lower()

    @field_validator("scores")
    @classmethod
    def validate_scores(cls, v: dict[str, float]) -> dict[str, float]:
        if not v:
            raise ValueError("scores must not be empty")
        cleaned: dict[str, float] = {}
        for k, raw in v.items():
            key = str(k).strip()
            if not key:
                raise ValueError("Score criterion key must not be empty")
            val = _require_finite(raw, f"score[{key}]")
            if val <= 0.0:
                raise ValueError(f"raw_value for '{key}' must be strictly greater than 0 (got {val})")
            cleaned[key] = val
        return cleaned


class AlternativeCreate(AlternativePayload):
    pass


class AlternativeUpdate(AlternativePayload):
    pass


# ---------------------------------------------------------------------------
# AHP Pairwise & Audit Schemas
# ---------------------------------------------------------------------------


class AhpPairwiseCellOut(BaseModel):
    id: int | None = None
    row_criterion_id: int
    col_criterion_id: int
    row_code: str
    col_code: str
    numerator: int
    denominator: int
    numeric_value: float


class AhpIterationOut(BaseModel):
    iter: int
    power: int
    label: str
    matrix: list[list[float]]
    weights: list[float]
    delta: float


class AhpResultOut(BaseModel):
    weights: list[float]
    lambda_max: float
    ci: float
    ri: float
    cr: float
    is_consistent: bool
    converged_iter: int
    matrix_order: int
    iterations: list[AhpIterationOut]


class AhpWeightComparisonItem(BaseModel):
    criterion_id: int
    code: str
    name: str
    type: CriterionType
    manual_weight: float
    ahp_weight: float
    diff: float


class AhpResponse(BaseModel):
    criteria: list[CriterionOut]
    pairwise_matrix: list[list[AhpPairwiseCellOut]]
    ahp_result: AhpResultOut
    weight_comparison: list[AhpWeightComparisonItem]
    warning: str | None = None


class AhpPairwiseUpdateItem(BaseModel):
    row_criterion_id: int = Field(..., gt=0)
    col_criterion_id: int = Field(..., gt=0)
    numerator: int = Field(..., ge=1, le=9)
    denominator: int = Field(..., ge=1, le=9)

    @model_validator(mode="after")
    def validate_saaty_ratio(self) -> AhpPairwiseUpdateItem:
        if self.numerator != 1 and self.denominator != 1:
            raise ValueError(
                f"Saaty ratio must have numerator == 1 or denominator == 1 (got {self.numerator}/{self.denominator})"
            )
        if self.row_criterion_id == self.col_criterion_id:
            if self.numerator != 1 or self.denominator != 1:
                raise ValueError("Diagonal pairwise entries must be 1/1")
        return self


class AhpPairwiseBulkUpdateRequest(BaseModel):
    updates: list[AhpPairwiseUpdateItem] = Field(..., min_length=1)

    @model_validator(mode="after")
    def validate_no_duplicate_or_conflicting_pairs(self) -> AhpPairwiseBulkUpdateRequest:
        seen_unordered: set[tuple[int, int]] = set()
        for item in self.updates:
            pair = (
                min(item.row_criterion_id, item.col_criterion_id),
                max(item.row_criterion_id, item.col_criterion_id),
            )
            if pair in seen_unordered:
                raise ValueError(
                    f"Duplicate or conflicting pairwise entry for criteria ({item.row_criterion_id}, {item.col_criterion_id})"
                )
            seen_unordered.add(pair)
        return self


# ---------------------------------------------------------------------------
# SPK Calculation Schemas
# ---------------------------------------------------------------------------


class SawExtremaItem(BaseModel):
    criterion_code: str
    type: CriterionType
    max: float
    min: float


class SawResultItem(BaseModel):
    alternative_id: int | None = None
    code: str
    name: str
    source_type: str = ""
    score: float
    rank: int


class SawResponse(BaseModel):
    method: Literal["SAW"] = "SAW"
    criteria: list[CriterionOut]
    weights_used: list[float]
    extrema: list[SawExtremaItem]
    raw_matrix: list[list[float]]
    normalized_matrix: list[list[float]]
    weighted_matrix: list[list[float]]
    results: list[SawResultItem]


class WpResultItem(BaseModel):
    alternative_id: int | None = None
    code: str
    name: str
    source_type: str = ""
    s_value: float
    score: float
    rank: int


class WpResponse(BaseModel):
    method: Literal["WP"] = "WP"
    criteria: list[CriterionOut]
    weights_used: list[float]
    signed_weights: list[float]
    raw_matrix: list[list[float]]
    power_matrix: list[list[float]]
    results: list[WpResultItem]


class TopsisResultItem(BaseModel):
    alternative_id: int | None = None
    code: str
    name: str
    source_type: str = ""
    d_plus: float
    d_minus: float
    score: float
    rank: int


class AhpAuditSummaryOut(BaseModel):
    cr: float
    is_consistent: bool
    lambda_max: float | None = None
    ci: float | None = None
    ri: float | None = None
    converged_iter: int | None = None


class RankDeltaItem(BaseModel):
    code: str
    name: str
    topsis_rank: int
    ahp_topsis_rank: int
    delta: int


class TopsisResponse(BaseModel):
    method: str
    criteria: list[CriterionOut]
    weights_used: list[float]
    column_norms: list[float]
    raw_matrix: list[list[float]]
    normalized_matrix: list[list[float]]
    weighted_matrix: list[list[float]]
    ideal_positive: list[float]
    ideal_negative: list[float]
    results: list[TopsisResultItem]
    ahp_audit: AhpAuditSummaryOut | None = None
    rank_delta_vs_topsis: list[RankDeltaItem] | None = None


# ---------------------------------------------------------------------------
# Comparison, Sensitivity & Rank Reversal Schemas
# ---------------------------------------------------------------------------


class MethodScoreRankOut(BaseModel):
    score: float
    rank: int


class ComparisonRowOut(BaseModel):
    alternative_id: int | None = None
    code: str
    name: str
    source_type: str = ""
    methods: dict[str, MethodScoreRankOut]
    rank_spread: int
    avg_rank: float


class ConsensusStatOut(BaseModel):
    code: str
    name: str
    unanimous: bool
    agreement_count: int
    total_methods: int


class TopMethodItemOut(BaseModel):
    code: str
    name: str
    source_type: str = ""
    score: float
    rank: int


class ComparisonResponse(BaseModel):
    methods_order: list[str]
    rows: list[ComparisonRowOut]
    spearman_matrix: list[list[float]]
    spearman_map: dict[str, dict[str, float]]
    consensus_winner: ConsensusStatOut | None = None
    consensus_last: ConsensusStatOut | None = None
    top3_by_method: dict[str, list[TopMethodItemOut]] = Field(default_factory=dict)


class SensitivityScenarioOut(BaseModel):
    id: int
    name: str
    description: str
    is_preset: bool
    weights: dict[str, float]


class ScenariosResponse(BaseModel):
    scenarios: list[SensitivityScenarioOut]


class SensitivityRequest(BaseModel):
    weights: dict[str, float] | list[float]
    method: SpkMethod = "AHP-TOPSIS"

    @field_validator("method", mode="before")
    @classmethod
    def normalize_method(cls, v: Any) -> str:
        return str(v).strip().upper()

    @field_validator("weights")
    @classmethod
    def validate_weights(cls, v: dict[str, float] | list[float]) -> dict[str, float] | list[float]:
        if isinstance(v, list):
            if not v:
                raise ValueError("weights list must not be empty")
            cleaned_list: list[float] = []
            total = 0.0
            for idx, item in enumerate(v):
                val = _require_finite(item, f"weights[{idx}]")
                if val < 0.0:
                    raise ValueError(f"weights[{idx}] must be >= 0 (got {val})")
                cleaned_list.append(val)
                total += val
            if total <= 0.0:
                raise ValueError("Sum of sensitivity weights must be > 0")
            return cleaned_list

        if isinstance(v, dict):
            if not v:
                raise ValueError("weights dict must not be empty")
            cleaned_dict: dict[str, float] = {}
            total = 0.0
            for k, item in v.items():
                key = _require_non_empty_str(k, "Criterion code")
                val = _require_finite(item, f"weights[{key}]")
                if val < 0.0:
                    raise ValueError(f"weights[{key}] must be >= 0 (got {val})")
                cleaned_dict[key] = val
                total += val
            if total <= 0.0:
                raise ValueError("Sum of sensitivity weights must be > 0")
            return cleaned_dict

        raise ValueError("weights must be a list of floats or a dict of criterion code -> float")


class SensitivityRowOut(BaseModel):
    alternative_id: int | None = None
    code: str
    name: str
    source_type: str = ""
    baseline_rank: int
    new_rank: int
    rank_delta: int
    baseline_score: float
    new_score: float
    score_delta: float


class SensitivityMethodSummaryOut(BaseModel):
    changed_count: int
    spearman_rho: float
    winner_changed: bool
    baseline_winner: str | None = None
    new_winner: str | None = None


class SensitivityStabilityItemOut(BaseModel):
    method: SpkMethod
    changed_count: int
    spearman_rho: float
    winner_changed: bool


class SensitivityResponse(BaseModel):
    method: SpkMethod
    input_weights: list[float]
    normalized_weights: list[float]
    was_normalized: bool
    weights_sum_before_norm: float
    rows: list[SensitivityRowOut]
    changed_count: int
    total_alternatives: int
    spearman_rho: float
    winner_changed: bool
    baseline_winner: str | None = None
    new_winner: str | None = None
    all_methods_summary: dict[str, SensitivityMethodSummaryOut]
    most_stable_method: SpkMethod
    stability_ranking: list[SensitivityStabilityItemOut]
    stability_conclusion: str


class RankReversalRequest(BaseModel):
    excluded_code: str = Field(default="A05", min_length=1, max_length=16)

    @field_validator("excluded_code")
    @classmethod
    def strip_code(cls, v: str) -> str:
        return _require_non_empty_str(v, "excluded_code")


class RankReversalRowOut(BaseModel):
    code: str
    name: str
    original_rank: int
    baseline_sub_rank: int
    new_rank: int
    rank_delta: int
    changed: bool
    baseline_score: float
    new_score: float


class RankReversalMethodOut(BaseModel):
    rank_changes: int
    total_remaining: int
    spearman_rho: float
    rows: list[RankReversalRowOut]


class RankReversalResponse(BaseModel):
    excluded_code: str
    excluded_name: str = ""
    remaining_count: int
    methods: dict[str, RankReversalMethodOut]


# ---------------------------------------------------------------------------
# Dashboard, System Reset & Conclusion / Roadmap Schemas
# ---------------------------------------------------------------------------


class SystemHealthOut(BaseModel):
    criteria_count: int
    alternatives_count: int
    scores_count: int
    manual_weight_sum: float
    manual_weight_valid: bool
    ahp_cr: float
    ahp_consistent: bool
    min_raw_value: float


class DashboardConsensusOut(BaseModel):
    winner_code: str | None = None
    winner_name: str | None = None
    last_code: str | None = None
    last_name: str | None = None
    unanimous_winner: bool = False
    unanimous_last: bool = False


class DashboardChartItemOut(BaseModel):
    code: str
    name: str
    source_type: str = ""
    saw_score: float
    wp_score: float
    topsis_score: float
    ahp_topsis_score: float
    saw_rank: int
    wp_rank: int
    topsis_rank: int
    ahp_topsis_rank: int


class DashboardHeroMetricsOut(BaseModel):
    mau_display: str = "±85.000"
    merchant_display: str = "±1.800"
    budget_limit_quarter: float = 500.0
    capacity_weeks_quarter: float = 41.0
    total_queue_cost: float = 0.0
    total_queue_cost_miliar: float = 0.0
    total_queue_weeks: float = 0.0
    active_alternatives_count: int = 0


class DashboardResponse(BaseModel):
    project_config: dict[str, Any]
    health: SystemHealthOut
    consensus: DashboardConsensusOut
    top3_by_method: dict[str, list[TopMethodItemOut]]
    chart_summary: list[DashboardChartItemOut]
    hero_metrics: DashboardHeroMetricsOut = Field(default_factory=DashboardHeroMetricsOut)


class SystemResetResponse(BaseModel):
    status: str
    message: str
    ahp_cr: float


class QaItemOut(BaseModel):
    id: Literal["q1", "q2", "q3"]
    question: str
    answer: str
    evidence: str


class RoadmapItemOut(BaseModel):
    code: str
    name: str
    source_type: str = ""
    rank: int
    score: float
    cost: float
    weeks: float


class RoadmapQuarterOut(BaseModel):
    quarter: Literal["Q1", "Q2", "Q3", "Backlog"]
    items: list[RoadmapItemOut]
    total_cost: float
    total_weeks: float
    budget_limit: float
    capacity_weeks: float
    over_budget: bool
    over_capacity: bool
    flags: list[str]
    status: Literal["OK", "OVER BUDGET", "OVER CAPACITY", "OVER BUDGET & CAPACITY", "BACKLOG"]


class RoadmapResultOut(BaseModel):
    mode: RoadmapMode
    method: str
    quarters: list[RoadmapQuarterOut]


class ConclusionResponse(BaseModel):
    project_config: dict[str, Any]
    qa_items: list[QaItemOut]
    constraint_roadmap: RoadmapResultOut
    rigid_roadmap: RoadmapResultOut


class ConclusionUpdateRequest(BaseModel):
    budget_limit_quarter: float
    capacity_weeks_quarter: float
    conclusion_notes: str

    @field_validator("budget_limit_quarter")
    @classmethod
    def validate_budget(cls, v: float) -> float:
        val = _require_finite(v, "budget_limit_quarter")
        if val <= 0.0:
            raise ValueError("budget_limit_quarter must be strictly greater than 0")
        return val

    @field_validator("capacity_weeks_quarter")
    @classmethod
    def validate_capacity(cls, v: float) -> float:
        val = _require_finite(v, "capacity_weeks_quarter")
        if val <= 0.0:
            raise ValueError("capacity_weeks_quarter must be strictly greater than 0")
        return val

    @field_validator("conclusion_notes")
    @classmethod
    def clean_notes(cls, v: str) -> str:
        return str(v).strip()
