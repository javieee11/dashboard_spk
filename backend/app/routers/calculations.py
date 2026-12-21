from __future__ import annotations

from fastapi import APIRouter

from app.database import db_cursor
from app.routers import (
    load_alternatives_and_matrix,
    load_criteria,
    load_latest_ahp_audit,
    load_pairwise_matrix,
)
from app.schemas import SawResponse, TopsisResponse, WpResponse
from app.spk_engine import (
    calculate_ahp,
    calculate_saw,
    calculate_topsis,
    calculate_wp,
)

router = APIRouter(prefix="/api/calc", tags=["calculations"])


@router.get("/saw", response_model=SawResponse)
def get_saw_calculation() -> dict:
    with db_cursor() as cur:
        criteria = load_criteria(cur)
        alternatives, matrix = load_alternatives_and_matrix(cur, criteria)

    weights = [float(c["manual_weight"]) for c in criteria]
    res = calculate_saw(matrix, criteria, weights, alternatives)
    return {
        **res,
        "criteria": criteria,
        "weights_used": weights,
    }


@router.get("/wp", response_model=WpResponse)
def get_wp_calculation() -> dict:
    with db_cursor() as cur:
        criteria = load_criteria(cur)
        alternatives, matrix = load_alternatives_and_matrix(cur, criteria)

    weights = [float(c["manual_weight"]) for c in criteria]
    res = calculate_wp(matrix, criteria, weights, alternatives)
    return {
        **res,
        "criteria": criteria,
        "weights_used": weights,
    }


@router.get("/topsis", response_model=TopsisResponse)
def get_topsis_calculation() -> dict:
    with db_cursor() as cur:
        criteria = load_criteria(cur)
        alternatives, matrix = load_alternatives_and_matrix(cur, criteria)

    weights = [float(c["manual_weight"]) for c in criteria]
    res = calculate_topsis(matrix, criteria, weights, alternatives, method_name="TOPSIS")
    return {
        **res,
        "criteria": criteria,
        "weights_used": weights,
    }


@router.get("/ahp-topsis", response_model=TopsisResponse)
def get_ahp_topsis_calculation() -> dict:
    with db_cursor() as cur:
        criteria = load_criteria(cur)
        alternatives, matrix = load_alternatives_and_matrix(cur, criteria)
        audit = load_latest_ahp_audit(cur)
        if audit is None and criteria:
            matrix_a, _ = load_pairwise_matrix(cur, criteria)
            ahp_calc = calculate_ahp(matrix_a)
            audit = {
                "cr": float(ahp_calc["cr"]),
                "is_consistent": bool(ahp_calc["is_consistent"]),
                "lambda_max": float(ahp_calc["lambda_max"]),
                "ci": float(ahp_calc["ci"]),
                "ri": float(ahp_calc["ri"]),
                "converged_iter": int(ahp_calc["converged_iter"]),
            }

    manual_weights = [float(c["manual_weight"]) for c in criteria]
    ahp_weights = [float(c["ahp_weight"]) for c in criteria]

    topsis_res = calculate_topsis(
        matrix, criteria, manual_weights, alternatives, method_name="TOPSIS"
    )
    ahp_topsis_res = calculate_topsis(
        matrix, criteria, ahp_weights, alternatives, method_name="AHP-TOPSIS"
    )

    topsis_rank_by_code = {
        item["code"]: int(item["rank"]) for item in topsis_res["results"]
    }
    rank_delta_vs_topsis = [
        {
            "code": item["code"],
            "name": item["name"],
            "topsis_rank": topsis_rank_by_code[item["code"]],
            "ahp_topsis_rank": int(item["rank"]),
            "delta": topsis_rank_by_code[item["code"]] - int(item["rank"]),
        }
        for item in ahp_topsis_res["results"]
    ]

    ahp_audit_summary = (
        {
            "cr": float(audit["cr"]),
            "is_consistent": bool(audit["is_consistent"]),
            "lambda_max": float(audit["lambda_max"]),
            "ci": float(audit["ci"]),
            "ri": float(audit["ri"]),
            "converged_iter": int(audit["converged_iter"]),
        }
        if audit is not None
        else {"cr": 0.0, "is_consistent": True}
    )

    return {
        **ahp_topsis_res,
        "criteria": criteria,
        "weights_used": ahp_weights,
        "ahp_audit": ahp_audit_summary,
        "rank_delta_vs_topsis": rank_delta_vs_topsis,
    }
