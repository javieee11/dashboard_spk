"""Black-box mathematical parity and boundary tests for backend/app/spk_engine.py.

Verifies all 10-digit ground truth values from SPEC.md Section 8 within abs=1e-9
and tests boundary / edge conditions (n=1 AHP, m=0 empty matrix, >1e150 overflow
guard, and ascending-code tie-breaking).
"""

from __future__ import annotations

import math
import sys
from pathlib import Path

import numpy as np
import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.spk_engine import (  # noqa: E402
    allocate_roadmap,
    calculate_ahp,
    calculate_comparison,
    calculate_saw,
    calculate_topsis,
    calculate_wp,
    run_rank_reversal,
    run_sensitivity,
)

# ---------------------------------------------------------------------------
# Data Freeze Fixtures (SPEC.md Section 3.3)
# ---------------------------------------------------------------------------

CRITERIA: list[dict] = [
    {"id": 1, "code": "C1", "name": "Kebutuhan pengguna", "type": "benefit", "unit": "Skala 1-5", "manual_weight": 0.25, "sort_order": 1},
    {"id": 2, "code": "C2", "name": "Biaya pengembangan", "type": "cost", "unit": "Juta Rp", "manual_weight": 0.15, "sort_order": 2},
    {"id": 3, "code": "C3", "name": "Waktu implementasi", "type": "cost", "unit": "Minggu", "manual_weight": 0.10, "sort_order": 3},
    {"id": 4, "code": "C4", "name": "Potensi revenue", "type": "benefit", "unit": "Juta Rp/bulan", "manual_weight": 0.25, "sort_order": 4},
    {"id": 5, "code": "C5", "name": "Risiko teknis", "type": "cost", "unit": "Skala 1-5", "manual_weight": 0.10, "sort_order": 5},
    {"id": 6, "code": "C6", "name": "Dampak terhadap UX", "type": "benefit", "unit": "Skala 1-5", "manual_weight": 0.15, "sort_order": 6},
]

MANUAL_WEIGHTS: list[float] = [c["manual_weight"] for c in CRITERIA]

ALTERNATIVES: list[dict] = [
    {"id": 1, "code": "A01", "name": "Fitur notifikasi", "source_type": "wajib_brief"},
    {"id": 2, "code": "A02", "name": "Dashboard analytics", "source_type": "wajib_brief"},
    {"id": 3, "code": "A03", "name": "Chatbot", "source_type": "wajib_brief"},
    {"id": 4, "code": "A04", "name": "Gamifikasi", "source_type": "wajib_brief"},
    {"id": 5, "code": "A05", "name": "Integrasi pembayaran", "source_type": "wajib_brief"},
    {"id": 6, "code": "A06", "name": "AI recommendation", "source_type": "wajib_brief"},
    {"id": 7, "code": "A07", "name": "Single Sign-On / OAuth", "source_type": "tambahan"},
    {"id": 8, "code": "A08", "name": "Mode gelap (Dark Mode)", "source_type": "tambahan"},
    {"id": 9, "code": "A09", "name": "Pencarian cerdas", "source_type": "tambahan"},
    {"id": 10, "code": "A10", "name": "Program referral", "source_type": "tambahan"},
    {"id": 11, "code": "A11", "name": "Ekspor laporan otomatis", "source_type": "tambahan"},
    {"id": 12, "code": "A12", "name": "Live tracking pesanan", "source_type": "tambahan"},
    {"id": 13, "code": "A13", "name": "Multi-bahasa", "source_type": "tambahan"},
    {"id": 14, "code": "A14", "name": "Mode offline", "source_type": "tambahan"},
    {"id": 15, "code": "A15", "name": "Sistem ulasan & rating", "source_type": "tambahan"},
]

RAW_MATRIX: np.ndarray = np.array(
    [
        [4, 45, 4, 35, 2, 4],     # A01
        [4, 120, 10, 60, 3, 4],   # A02
        [3, 150, 12, 40, 4, 3],   # A03
        [2, 90, 8, 40, 3, 4],     # A04
        [5, 180, 12, 150, 4, 4],  # A05
        [3, 250, 16, 90, 5, 5],   # A06
        [4, 60, 5, 25, 2, 4],     # A07
        [2, 25, 3, 8, 1, 3],      # A08
        [4, 85, 7, 55, 3, 5],     # A09
        [3, 55, 5, 70, 2, 2],     # A10
        [3, 40, 4, 20, 1, 2],     # A11
        [5, 140, 11, 65, 4, 5],   # A12
        [2, 50, 6, 15, 2, 3],     # A13
        [3, 130, 14, 20, 5, 4],   # A14
        [4, 50, 5, 45, 2, 4],     # A15
    ],
    dtype=np.float64,
)

AHP_MATRIX: np.ndarray = np.array(
    [
        [1.0, 3.0, 4.0, 1.0, 4.0, 2.0],
        [1.0 / 3.0, 1.0, 2.0, 0.5, 2.0, 1.0],
        [0.25, 0.5, 1.0, 1.0 / 3.0, 1.0, 0.5],
        [1.0, 2.0, 3.0, 1.0, 4.0, 2.0],
        [0.25, 0.5, 1.0, 0.25, 1.0, 0.5],
        [0.5, 1.0, 2.0, 0.5, 2.0, 1.0],
    ],
    dtype=np.float64,
)

EXPECTED_AHP_WEIGHTS: list[float] = [
    0.3064476173,
    0.1336628148,
    0.0748266480,
    0.2718585315,
    0.0710681295,
    0.1421362589,
]

SCENARIO_PRESETS: dict[str, list[float]] = {
    "A_revenue": [0.20, 0.12, 0.08, 0.40, 0.08, 0.12],
    "B_cost": [0.20, 0.23, 0.17, 0.20, 0.08, 0.12],
    "C_equal": [1.0 / 6.0] * 6,
}


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _by_code(results: list[dict]) -> dict[str, dict]:
    return {row["code"]: row for row in results}


def _extract_spearman_value(comp_res: dict, m1: str, m2: str) -> float:
    matrix = (
        comp_res.get("spearman_matrix")
        or comp_res.get("spearman")
        or comp_res.get("correlation_matrix")
    )
    assert matrix is not None, f"Missing Spearman matrix in keys={list(comp_res.keys())}"
    if isinstance(matrix, dict):
        return float(matrix[m1][m2])
    methods = comp_res.get("methods") or ["SAW", "WP", "TOPSIS", "AHP-TOPSIS"]
    i = methods.index(m1)
    j = methods.index(m2)
    return float(matrix[i][j])


def _extract_quarters(roadmap_res: dict | list[dict]) -> dict[str, dict]:
    quarters = roadmap_res["quarters"] if isinstance(roadmap_res, dict) else roadmap_res
    return {q["quarter"]: q for q in quarters}


# ---------------------------------------------------------------------------
# Ground Truth Parity Tests (SPEC.md Section 8)
# ---------------------------------------------------------------------------

def test_ahp_data_freeze_parity() -> None:
    res = calculate_ahp(AHP_MATRIX)

    assert res["matrix_order"] == 6
    assert res["converged_iter"] == 3
    assert res["is_consistent"] is True
    assert res["ri"] == pytest.approx(1.24, abs=1e-9)
    assert res["lambda_max"] == pytest.approx(6.0276083628, abs=1e-9)
    assert res["ci"] == pytest.approx(0.0055216726, abs=1e-9)
    assert res["cr"] == pytest.approx(0.0044529617, abs=1e-9)

    assert len(res["weights"]) == 6
    assert sum(res["weights"]) == pytest.approx(1.0, abs=1e-9)
    for actual, expected in zip(res["weights"], EXPECTED_AHP_WEIGHTS):
        assert actual == pytest.approx(expected, abs=1e-9)

    iterations = res["iterations"]
    assert len(iterations) == 5
    assert [it["label"] for it in iterations] == ["A^2", "A^4", "A^8", "A^16", "A^32"]
    assert [it["power"] for it in iterations] == [2, 4, 8, 16, 32]


def test_saw_data_freeze_parity() -> None:
    res = calculate_saw(RAW_MATRIX, CRITERIA, MANUAL_WEIGHTS, ALTERNATIVES)
    assert res["method"] == "SAW"
    results = res["results"]
    assert len(results) == 15
    assert [r["rank"] for r in results] == list(range(1, 16))

    by_code = _by_code(results)
    assert results[0]["code"] == "A05"
    assert results[1]["code"] == "A12"
    assert results[2]["code"] == "A01"
    assert results[-1]["code"] == "A14"

    assert by_code["A05"]["score"] == pytest.approx(0.6908333333, abs=1e-9)
    assert by_code["A12"]["score"] == pytest.approx(0.5873917749, abs=1e-9)
    assert by_code["A01"]["score"] == pytest.approx(0.5866666667, abs=1e-9)
    assert by_code["A14"]["score"] == pytest.approx(0.3736080586, abs=1e-9)


def test_wp_data_freeze_parity() -> None:
    res = calculate_wp(RAW_MATRIX, CRITERIA, MANUAL_WEIGHTS, ALTERNATIVES)
    assert res["method"] == "WP"
    results = res["results"]
    assert len(results) == 15
    assert [r["rank"] for r in results] == list(range(1, 16))
    assert sum(r["score"] for r in results) == pytest.approx(1.0, abs=1e-9)

    by_code = _by_code(results)
    assert results[0]["code"] == "A05"
    assert results[1]["code"] == "A15"
    assert results[2]["code"] == "A01"
    assert results[-1]["code"] == "A14"

    assert by_code["A05"]["score"] == pytest.approx(0.0838100086, abs=1e-9)
    assert by_code["A05"]["s_value"] == pytest.approx(2.0075173855, abs=1e-9)
    assert by_code["A15"]["score"] == pytest.approx(0.0831607112, abs=1e-9)
    assert by_code["A15"]["s_value"] == pytest.approx(1.9919646376, abs=1e-9)
    assert by_code["A01"]["score"] == pytest.approx(0.0811309763, abs=1e-9)
    assert by_code["A14"]["score"] == pytest.approx(0.0450694310, abs=1e-9)
    assert by_code["A14"]["s_value"] == pytest.approx(1.0795568177, abs=1e-9)


def test_wp_unnormalized_and_zero_sum_weights() -> None:
    expected = calculate_wp(RAW_MATRIX, CRITERIA, MANUAL_WEIGHTS, ALTERNATIVES)
    unnorm = calculate_wp(RAW_MATRIX, CRITERIA, [25.0, 15.0, 10.0, 25.0, 10.0, 15.0], ALTERNATIVES)

    for w_actual, w_exp in zip(unnorm["signed_weights"], expected["signed_weights"]):
        assert w_actual == pytest.approx(w_exp, abs=1e-9)

    for row_actual, row_exp in zip(unnorm["results"], expected["results"]):
        assert row_actual["code"] == row_exp["code"]
        assert row_actual["rank"] == row_exp["rank"]
        assert row_actual["s_value"] == pytest.approx(row_exp["s_value"], abs=1e-9)
        assert row_actual["score"] == pytest.approx(row_exp["score"], abs=1e-9)

    # Zero-sum guard: must not produce NaN/Inf
    zero_res = calculate_wp(RAW_MATRIX, CRITERIA, [0.0] * 6, ALTERNATIVES)
    assert zero_res["signed_weights"] == [0.0] * 6
    assert len(zero_res["results"]) == 15
    for row in zero_res["results"]:
        assert math.isfinite(row["s_value"])
        assert math.isfinite(row["score"])
        assert row["s_value"] == pytest.approx(1.0, abs=1e-9)
        assert row["score"] == pytest.approx(1.0 / 15.0, abs=1e-9)


def test_topsis_manual_data_freeze_parity() -> None:
    res = calculate_topsis(RAW_MATRIX, CRITERIA, MANUAL_WEIGHTS, ALTERNATIVES, method_name="TOPSIS")
    assert res["method"] == "TOPSIS"
    results = res["results"]
    assert len(results) == 15
    assert [r["rank"] for r in results] == list(range(1, 16))

    by_code = _by_code(results)
    assert results[0]["code"] == "A05"
    assert results[1]["code"] == "A10"
    assert results[2]["code"] == "A12"
    assert results[-1]["code"] == "A14"

    assert by_code["A05"]["score"] == pytest.approx(0.7210348426, abs=1e-9)
    assert by_code["A10"]["score"] == pytest.approx(0.5102930843, abs=1e-9)
    assert by_code["A12"]["score"] == pytest.approx(0.4798160409, abs=1e-9)
    assert by_code["A14"]["score"] == pytest.approx(0.2457318729, abs=1e-9)


def test_ahp_topsis_data_freeze_parity() -> None:
    ahp_weights = calculate_ahp(AHP_MATRIX)["weights"]
    res = calculate_topsis(RAW_MATRIX, CRITERIA, ahp_weights, ALTERNATIVES, method_name="AHP-TOPSIS")
    assert res["method"] == "AHP-TOPSIS"
    results = res["results"]
    assert len(results) == 15
    assert [r["rank"] for r in results] == list(range(1, 16))

    by_code = _by_code(results)
    assert results[0]["code"] == "A05"
    assert results[1]["code"] == "A12"
    assert results[2]["code"] == "A10"
    assert results[-1]["code"] == "A14"

    assert by_code["A05"]["score"] == pytest.approx(0.7700582530, abs=1e-9)
    assert by_code["A12"]["score"] == pytest.approx(0.4932891174, abs=1e-9)
    assert by_code["A10"]["score"] == pytest.approx(0.4808093172, abs=1e-9)
    assert by_code["A14"]["score"] == pytest.approx(0.2281994572, abs=1e-9)


def test_comparison_spearman_and_consensus() -> None:
    ahp_weights = calculate_ahp(AHP_MATRIX)["weights"]
    comp = calculate_comparison(RAW_MATRIX, CRITERIA, MANUAL_WEIGHTS, ahp_weights, ALTERNATIVES)

    # Consensus winner & last
    winner = comp.get("consensus_winner")
    last = comp.get("consensus_last")
    if isinstance(winner, dict):
        assert winner["code"] == "A05"
    else:
        assert winner == "A05"
    if isinstance(last, dict):
        assert last["code"] == "A14"
    else:
        assert last == "A14"

    # Diagonal & pinned off-diagonal Spearman correlations
    for m in ("SAW", "WP", "TOPSIS", "AHP-TOPSIS"):
        assert _extract_spearman_value(comp, m, m) == pytest.approx(1.0, abs=1e-9)

    assert _extract_spearman_value(comp, "TOPSIS", "AHP-TOPSIS") == pytest.approx(0.9750, abs=1e-9)
    assert _extract_spearman_value(comp, "WP", "TOPSIS") == pytest.approx(0.8678571429, abs=1e-9)
    assert _extract_spearman_value(comp, "SAW", "WP") == pytest.approx(0.8428571429, abs=1e-9)
    assert _extract_spearman_value(comp, "SAW", "TOPSIS") == pytest.approx(0.7357142857, abs=1e-9)

    # Symmetry check
    assert _extract_spearman_value(comp, "AHP-TOPSIS", "TOPSIS") == pytest.approx(0.9750, abs=1e-9)
    assert _extract_spearman_value(comp, "TOPSIS", "SAW") == pytest.approx(0.7357142857, abs=1e-9)


def test_sensitivity_presets_and_normalization() -> None:
    ahp_weights = calculate_ahp(AHP_MATRIX)["weights"]

    # Identity simulation yields zero rank changes and rho == 1.0
    same = run_sensitivity(RAW_MATRIX, CRITERIA, ahp_weights, ahp_weights, ALTERNATIVES, method="AHP-TOPSIS")
    assert same["changed_count"] == 0
    assert same["winner_changed"] is False
    assert same["spearman_rho"] == pytest.approx(1.0, abs=1e-9)

    # Proportional normalization check: [20, 12, 8, 40, 8, 12] == [0.20, 0.12, 0.08, 0.40, 0.08, 0.12]
    norm_a = run_sensitivity(
        RAW_MATRIX, CRITERIA, ahp_weights, SCENARIO_PRESETS["A_revenue"], ALTERNATIVES, method="AHP-TOPSIS"
    )
    unnorm_a = run_sensitivity(
        RAW_MATRIX, CRITERIA, ahp_weights, [20.0, 12.0, 8.0, 40.0, 8.0, 12.0], ALTERNATIVES, method="AHP-TOPSIS"
    )
    assert unnorm_a["spearman_rho"] == pytest.approx(norm_a["spearman_rho"], abs=1e-9)
    assert unnorm_a["changed_count"] == norm_a["changed_count"]
    assert unnorm_a["winner_changed"] == norm_a["winner_changed"]

    # All 3 presets produce valid structured results across 15 alternatives
    for preset_weights in SCENARIO_PRESETS.values():
        sim = run_sensitivity(
            RAW_MATRIX, CRITERIA, ahp_weights, preset_weights, ALTERNATIVES, method="AHP-TOPSIS"
        )
        rows = sim.get("rows") or sim.get("items") or sim.get("results")
        assert len(rows) == 15
        for row in rows:
            assert {"code", "name", "baseline_rank", "new_rank", "rank_delta", "baseline_score", "new_score", "score_delta"} <= set(row.keys())
            assert row["rank_delta"] == row["baseline_rank"] - row["new_rank"]
            assert row["score_delta"] == pytest.approx(row["new_score"] - row["baseline_score"], abs=1e-9)
        assert -1.0 - 1e-9 <= sim["spearman_rho"] <= 1.0 + 1e-9
        assert isinstance(sim["winner_changed"], bool)


def test_sensitivity_stability_ranking_and_conclusion() -> None:
    ahp_weights = calculate_ahp(AHP_MATRIX)["weights"]
    base_map = {
        "SAW": MANUAL_WEIGHTS,
        "WP": MANUAL_WEIGHTS,
        "TOPSIS": MANUAL_WEIGHTS,
        "AHP-TOPSIS": ahp_weights,
    }
    tie_order = {"AHP-TOPSIS": 0, "WP": 1, "TOPSIS": 2, "SAW": 3}

    # Identity case: all 4 methods have rho == 1.0 and changed_count == 0 -> tie-break picks AHP-TOPSIS
    ident = run_sensitivity(
        RAW_MATRIX,
        CRITERIA,
        ahp_weights,
        ahp_weights,
        ALTERNATIVES,
        method="AHP-TOPSIS",
    )
    assert ident["most_stable_method"] == "AHP-TOPSIS"
    assert len(ident["stability_ranking"]) == 4
    assert [it["method"] for it in ident["stability_ranking"]] == ["AHP-TOPSIS", "WP", "TOPSIS", "SAW"]
    assert all(it["changed_count"] == 0 and it["spearman_rho"] == pytest.approx(1.0, abs=1e-9) for it in ident["stability_ranking"])
    assert "AHP-TOPSIS" in ident["stability_conclusion"]

    # Preset scenarios with per-method baselines
    for preset_weights in SCENARIO_PRESETS.values():
        sim = run_sensitivity(
            RAW_MATRIX,
            CRITERIA,
            ahp_weights,
            preset_weights,
            ALTERNATIVES,
            method="AHP-TOPSIS",
            base_weights_by_method=base_map,
        )
        ranking = sim["stability_ranking"]
        assert len(ranking) == 4
        assert sim["most_stable_method"] in {"SAW", "WP", "TOPSIS", "AHP-TOPSIS"}
        assert ranking[0]["method"] == sim["most_stable_method"]

        expected_sorted = sorted(
            ranking,
            key=lambda item: (
                -round(float(item["spearman_rho"]), 9),
                int(item["changed_count"]),
                1 if item["winner_changed"] else 0,
                tie_order[item["method"]],
            ),
        )
        assert ranking == expected_sorted
        assert isinstance(sim["stability_conclusion"], str)
        assert sim["most_stable_method"] in sim["stability_conclusion"]


def test_rank_reversal_exclude_a05() -> None:
    ahp_weights = calculate_ahp(AHP_MATRIX)["weights"]
    rr = run_rank_reversal(RAW_MATRIX, CRITERIA, MANUAL_WEIGHTS, ahp_weights, ALTERNATIVES, excluded_code="A05")

    assert rr["excluded_code"] == "A05"
    assert rr["remaining_count"] == 14
    methods = rr["methods"]

    assert methods["WP"]["rank_changes"] == 0
    assert methods["WP"]["total_remaining"] == 14
    assert methods["WP"]["spearman_rho"] == pytest.approx(1.0, abs=1e-9)

    assert methods["TOPSIS"]["rank_changes"] == 7
    assert methods["TOPSIS"]["total_remaining"] == 14

    assert methods["SAW"]["rank_changes"] == 9
    assert methods["SAW"]["total_remaining"] == 14

    assert methods["AHP-TOPSIS"]["rank_changes"] == 9
    assert methods["AHP-TOPSIS"]["total_remaining"] == 14


def test_allocate_roadmap_constraint_and_rigid() -> None:
    ahp_weights = calculate_ahp(AHP_MATRIX)["weights"]
    ahp_topsis = calculate_topsis(RAW_MATRIX, CRITERIA, ahp_weights, ALTERNATIVES, method_name="AHP-TOPSIS")

    cost_by_code = {alt["code"]: float(RAW_MATRIX[idx, 1]) for idx, alt in enumerate(ALTERNATIVES)}
    weeks_by_code = {alt["code"]: float(RAW_MATRIX[idx, 2]) for idx, alt in enumerate(ALTERNATIVES)}

    ranked_items = [
        {
            "code": r["code"],
            "name": r["name"],
            "rank": r["rank"],
            "score": r["score"],
            "cost": cost_by_code[r["code"]],
            "weeks": weeks_by_code[r["code"]],
        }
        for r in ahp_topsis["results"]
    ]

    # Constraint-based greedy allocation (500 Juta Rp, 41 Minggu)
    c_res = allocate_roadmap(ranked_items, budget_limit=500.0, capacity_weeks=41.0, mode="constraint")
    c_quarters = _extract_quarters(c_res)

    assert [it["code"] for it in c_quarters["Q1"]["items"]] == ["A05", "A12", "A10", "A09", "A11"]
    assert c_quarters["Q1"]["total_cost"] == pytest.approx(500.0, abs=1e-9)
    assert c_quarters["Q1"]["total_weeks"] == pytest.approx(39.0, abs=1e-9)
    assert c_quarters["Q1"]["over_budget"] is False
    assert c_quarters["Q1"]["over_capacity"] is False
    assert c_quarters["Q1"]["status"] == "OK"

    assert [it["code"] for it in c_quarters["Q2"]["items"]] == ["A06", "A02", "A15", "A01", "A08"]
    assert c_quarters["Q2"]["total_cost"] == pytest.approx(490.0, abs=1e-9)
    assert c_quarters["Q2"]["total_weeks"] == pytest.approx(38.0, abs=1e-9)
    assert c_quarters["Q2"]["status"] == "OK"

    assert [it["code"] for it in c_quarters["Q3"]["items"]] == ["A07", "A04", "A13", "A03"]
    assert c_quarters["Q3"]["total_cost"] == pytest.approx(350.0, abs=1e-9)
    assert c_quarters["Q3"]["total_weeks"] == pytest.approx(31.0, abs=1e-9)
    assert c_quarters["Q3"]["status"] == "OK"

    assert [it["code"] for it in c_quarters["Backlog"]["items"]] == ["A14"]
    assert c_quarters["Backlog"]["total_cost"] == pytest.approx(130.0, abs=1e-9)
    assert c_quarters["Backlog"]["total_weeks"] == pytest.approx(14.0, abs=1e-9)
    assert c_quarters["Backlog"]["status"] == "BACKLOG"

    # Rigid Rank 1-5 / 6-10 / 11-15 allocation
    r_res = allocate_roadmap(ranked_items, budget_limit=500.0, capacity_weeks=41.0, mode="rigid")
    r_quarters = _extract_quarters(r_res)

    assert len(r_quarters["Q1"]["items"]) == 5
    assert r_quarters["Q1"]["total_cost"] == pytest.approx(710.0, abs=1e-9)
    assert r_quarters["Q1"]["total_weeks"] == pytest.approx(51.0, abs=1e-9)
    assert r_quarters["Q1"]["over_budget"] is True
    assert r_quarters["Q1"]["over_capacity"] is True
    assert "OVER BUDGET" in r_quarters["Q1"]["status"]
    assert "CAPACITY" in r_quarters["Q1"]["status"]

    assert len(r_quarters["Q2"]["items"]) == 5
    assert r_quarters["Q2"]["total_cost"] == pytest.approx(315.0, abs=1e-9)
    assert r_quarters["Q2"]["total_weeks"] == pytest.approx(28.0, abs=1e-9)
    assert r_quarters["Q2"]["over_budget"] is False
    assert r_quarters["Q2"]["over_capacity"] is False
    assert r_quarters["Q2"]["status"] == "OK"

    assert len(r_quarters["Q3"]["items"]) == 5
    assert r_quarters["Q3"]["total_cost"] == pytest.approx(445.0, abs=1e-9)
    assert r_quarters["Q3"]["total_weeks"] == pytest.approx(43.0, abs=1e-9)
    assert r_quarters["Q3"]["over_budget"] is False
    assert r_quarters["Q3"]["over_capacity"] is True
    assert "OVER CAPACITY" in r_quarters["Q3"]["status"]


# ---------------------------------------------------------------------------
# Boundary & Edge Case Tests (SPEC.md Section 4)
# ---------------------------------------------------------------------------

def test_ahp_n1_boundary() -> None:
    res = calculate_ahp([[1.0]])
    assert res["weights"] == [1.0]
    assert res["lambda_max"] == 1.0
    assert res["ci"] == 0.0
    assert res["ri"] == 0.0
    assert res["cr"] == 0.0
    assert res["is_consistent"] is True
    assert res["converged_iter"] == 1
    assert res["matrix_order"] == 1
    assert res["iterations"] == []


def test_ahp_overflow_guard() -> None:
    # Construct a positive reciprocal 6x6 matrix whose powers exceed 1e150 by A^4
    # (1e40)^2 = 1e80 at k=1, (1e80)^2 = 1e160 > 1e150 at k=2 -> triggers > 1e150 guard
    n = 6
    mat = np.ones((n, n), dtype=np.float64)
    for i in range(n):
        for j in range(i + 1, n):
            val = 1e40
            mat[i, j] = val
            mat[j, i] = 1.0 / val

    res = calculate_ahp(mat)
    assert len(res["weights"]) == n
    assert all(math.isfinite(w) and w >= 0.0 for w in res["weights"])
    assert sum(res["weights"]) == pytest.approx(1.0, abs=1e-9)
    assert math.isfinite(res["lambda_max"])
    assert math.isfinite(res["cr"])
    for it in res["iterations"]:
        flat = [v for row in it["matrix"] for v in row]
        assert all(math.isfinite(v) for v in flat)


def test_empty_matrix_m0_short_circuit() -> None:
    empty_x = np.zeros((0, len(CRITERIA)), dtype=np.float64)

    saw_res = calculate_saw(empty_x, CRITERIA, MANUAL_WEIGHTS, [])
    wp_res = calculate_wp(empty_x, CRITERIA, MANUAL_WEIGHTS, [])
    topsis_res = calculate_topsis(empty_x, CRITERIA, MANUAL_WEIGHTS, [])

    assert saw_res["results"] == []
    assert wp_res["results"] == []
    assert topsis_res["results"] == []


@pytest.mark.parametrize(
    "fn",
    [
        calculate_saw,
        calculate_wp,
        calculate_topsis,
    ],
)
def test_tie_breaking_by_code_ascending(fn) -> None:
    # Intentionally pass unsorted codes with identical attribute vectors
    tied_alts = [
        {"id": 3, "code": "A03", "name": "Gamma", "source_type": "tambahan"},
        {"id": 1, "code": "A01", "name": "Alpha", "source_type": "wajib_brief"},
        {"id": 2, "code": "A02", "name": "Beta", "source_type": "tambahan"},
    ]
    tied_matrix = np.array(
        [
            [4.0, 50.0, 5.0, 45.0, 2.0, 4.0],
            [4.0, 50.0, 5.0, 45.0, 2.0, 4.0],
            [4.0, 50.0, 5.0, 45.0, 2.0, 4.0],
        ],
        dtype=np.float64,
    )

    res = fn(tied_matrix, CRITERIA, MANUAL_WEIGHTS, tied_alts)
    results = res["results"]
    assert [r["code"] for r in results] == ["A01", "A02", "A03"]
    assert [r["rank"] for r in results] == [1, 2, 3]
    assert results[0]["score"] == pytest.approx(results[1]["score"], abs=1e-9)
    assert results[1]["score"] == pytest.approx(results[2]["score"], abs=1e-9)
