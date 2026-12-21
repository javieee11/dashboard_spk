from __future__ import annotations

from fastapi import APIRouter, HTTPException, status

from app.database import db_cursor
from app.routers import load_alternatives_and_matrix, load_criteria
from app.schemas import (
    ComparisonResponse,
    RankReversalRequest,
    RankReversalResponse,
    ScenariosResponse,
    SensitivityRequest,
    SensitivityResponse,
)
from app.spk_engine import (
    calculate_comparison,
    run_rank_reversal,
    run_sensitivity,
)

router = APIRouter(prefix="/api/comparison", tags=["comparison"])


@router.get("", response_model=ComparisonResponse)
def get_comparison() -> dict:
    with db_cursor() as cur:
        criteria = load_criteria(cur)
        alternatives, matrix = load_alternatives_and_matrix(cur, criteria)

    manual_weights = [float(c["manual_weight"]) for c in criteria]
    ahp_weights = [float(c["ahp_weight"]) for c in criteria]
    return calculate_comparison(
        matrix, criteria, manual_weights, ahp_weights, alternatives
    )


@router.get("/scenarios", response_model=ScenariosResponse)
def get_sensitivity_scenarios() -> dict:
    with db_cursor() as cur:
        cur.execute(
            """
            SELECT id, name, description, is_preset
            FROM sensitivity_scenarios
            ORDER BY id ASC
            """
        )
        scen_rows = cur.fetchall()

        cur.execute(
            """
            SELECT sw.scenario_id, c.code AS criterion_code, sw.weight
            FROM sensitivity_weights sw
            JOIN criteria c ON c.id = sw.criterion_id
            ORDER BY c.sort_order ASC, c.code ASC
            """
        )
        weight_rows = cur.fetchall()

    weights_by_scen: dict[int, dict[str, float]] = {}
    for row in weight_rows:
        sid = int(row["scenario_id"])
        weights_by_scen.setdefault(sid, {})[str(row["criterion_code"])] = float(
            row["weight"]
        )

    scenarios = [
        {
            "id": int(s["id"]),
            "name": str(s["name"]),
            "description": str(s["description"]),
            "is_preset": bool(s["is_preset"]),
            "weights": weights_by_scen.get(int(s["id"]), {}),
        }
        for s in scen_rows
    ]
    return {"scenarios": scenarios}


@router.post("/sensitivity", response_model=SensitivityResponse)
def post_sensitivity(payload: SensitivityRequest) -> dict:
    with db_cursor() as cur:
        criteria = load_criteria(cur)
        alternatives, matrix = load_alternatives_and_matrix(cur, criteria)

    crit_codes = [str(c["code"]) for c in criteria]
    if isinstance(payload.weights, list):
        if len(payload.weights) != len(criteria):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Expected {len(criteria)} weights matching active criteria, got {len(payload.weights)}",
            )
        custom_weights = [float(w) for w in payload.weights]
    else:
        provided_keys = set(payload.weights.keys())
        expected_keys = set(crit_codes)
        if provided_keys != expected_keys:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Sensitivity weights keys must match active criteria {crit_codes}",
            )
        custom_weights = [float(payload.weights[code]) for code in crit_codes]

    manual_weights = [float(c["manual_weight"]) for c in criteria]
    ahp_weights = [float(c["ahp_weight"]) for c in criteria]
    base_weights = (
        ahp_weights if payload.method == "AHP-TOPSIS" else manual_weights
    )
    base_weights_by_method = {
        "SAW": manual_weights,
        "WP": manual_weights,
        "TOPSIS": manual_weights,
        "AHP-TOPSIS": ahp_weights,
    }

    try:
        return run_sensitivity(
            matrix=matrix,
            criteria=criteria,
            base_weights=base_weights,
            custom_weights=custom_weights,
            alternatives=alternatives,
            method=payload.method,
            base_weights_by_method=base_weights_by_method,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc


@router.post("/rank-reversal", response_model=RankReversalResponse)
def post_rank_reversal(payload: RankReversalRequest) -> dict:
    with db_cursor() as cur:
        criteria = load_criteria(cur)
        alternatives, matrix = load_alternatives_and_matrix(cur, criteria)

    if len(alternatives) < 3:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="At least 3 alternatives are required for rank reversal analysis",
        )

    alt_codes = {str(a["code"]) for a in alternatives}
    if payload.excluded_code not in alt_codes:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Alternative '{payload.excluded_code}' not found",
        )

    manual_weights = [float(c["manual_weight"]) for c in criteria]
    ahp_weights = [float(c["ahp_weight"]) for c in criteria]

    try:
        return run_rank_reversal(
            matrix=matrix,
            criteria=criteria,
            manual_weights=manual_weights,
            ahp_weights=ahp_weights,
            alternatives=alternatives,
            excluded_code=payload.excluded_code,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc
