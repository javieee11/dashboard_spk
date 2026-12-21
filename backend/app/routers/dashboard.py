from __future__ import annotations

from fastapi import APIRouter

from app.database import db_cursor
from app.routers import (
    load_alternatives_and_matrix,
    load_criteria,
    load_latest_ahp_audit,
    load_pairwise_matrix,
    load_project_config,
)
from app.schemas import DashboardResponse, SystemResetResponse
from app.seed import seed_data_freeze
from app.spk_engine import calculate_ahp, calculate_comparison

router = APIRouter(prefix="/api", tags=["dashboard"])


@router.get("/dashboard", response_model=DashboardResponse)
def get_dashboard() -> dict:
    with db_cursor() as cur:
        project_config = load_project_config(cur)
        criteria = load_criteria(cur)
        alternatives, matrix = load_alternatives_and_matrix(cur, criteria)

        cur.execute(
            "SELECT COUNT(*) AS cnt, COALESCE(MIN(raw_value), 0) AS min_val FROM alternative_scores"
        )
        score_stats = cur.fetchone() or {"cnt": 0, "min_val": 0.0}

        audit = load_latest_ahp_audit(cur)
        if audit is None and len(criteria) > 0:
            matrix_a, _ = load_pairwise_matrix(cur, criteria)
            ahp_res = calculate_ahp(matrix_a)
            ahp_cr = float(ahp_res["cr"])
            ahp_consistent = bool(ahp_res["is_consistent"])
        elif audit is not None:
            ahp_cr = float(audit["cr"])
            ahp_consistent = bool(audit["is_consistent"])
        else:
            ahp_cr = 0.0
            ahp_consistent = True

    manual_weights = [float(c["manual_weight"]) for c in criteria]
    ahp_weights = [float(c["ahp_weight"]) for c in criteria]
    manual_weight_sum = float(sum(manual_weights))
    manual_weight_valid = abs(manual_weight_sum - 1.0) <= 1e-6

    budget_limit = float(project_config.get("budget_limit_quarter", 500.0))
    capacity_weeks = float(project_config.get("capacity_weeks_quarter", 41.0))
    total_queue_cost = float(sum(float(a["scores"].get("C2", 0.0)) for a in alternatives))
    total_queue_cost_miliar = float(total_queue_cost / 1000.0)
    total_queue_weeks = float(sum(float(a["scores"].get("C3", 0.0)) for a in alternatives))

    comp = calculate_comparison(matrix, criteria, manual_weights, ahp_weights, alternatives)

    c_win = comp.get("consensus_winner") or {}
    c_last = comp.get("consensus_last") or {}

    chart_summary = [
        {
            "code": row["code"],
            "name": row["name"],
            "source_type": row["source_type"],
            "saw_score": float(row["methods"]["SAW"]["score"]),
            "wp_score": float(row["methods"]["WP"]["score"]),
            "topsis_score": float(row["methods"]["TOPSIS"]["score"]),
            "ahp_topsis_score": float(row["methods"]["AHP-TOPSIS"]["score"]),
            "saw_rank": int(row["methods"]["SAW"]["rank"]),
            "wp_rank": int(row["methods"]["WP"]["rank"]),
            "topsis_rank": int(row["methods"]["TOPSIS"]["rank"]),
            "ahp_topsis_rank": int(row["methods"]["AHP-TOPSIS"]["rank"]),
        }
        for row in comp["rows"]
    ]

    return {
        "project_config": project_config,
        "hero_metrics": {
            "mau_display": str(project_config.get("mau_display", "±85.000")),
            "merchant_display": str(project_config.get("merchant_display", "±1.800")),
            "budget_limit_quarter": budget_limit,
            "capacity_weeks_quarter": capacity_weeks,
            "total_queue_cost": total_queue_cost,
            "total_queue_cost_miliar": total_queue_cost_miliar,
            "total_queue_weeks": total_queue_weeks,
            "active_alternatives_count": len(alternatives),
        },
        "health": {
            "criteria_count": len(criteria),
            "alternatives_count": len(alternatives),
            "scores_count": int(score_stats["cnt"]),
            "manual_weight_sum": manual_weight_sum,
            "manual_weight_valid": manual_weight_valid,
            "ahp_cr": ahp_cr,
            "ahp_consistent": ahp_consistent,
            "min_raw_value": float(score_stats["min_val"]),
        },
        "consensus": {
            "winner_code": c_win.get("code"),
            "winner_name": c_win.get("name"),
            "last_code": c_last.get("code"),
            "last_name": c_last.get("name"),
            "unanimous_winner": bool(c_win.get("unanimous", False)),
            "unanimous_last": bool(c_last.get("unanimous", False)),
        },
        "top3_by_method": comp["top3_by_method"],
        "chart_summary": chart_summary,
    }


@router.post("/system/reset", response_model=SystemResetResponse)
def reset_system() -> dict:
    res = seed_data_freeze()
    return {
        "status": str(res["status"]),
        "message": str(res["message"]),
        "ahp_cr": float(res["ahp_cr"]),
    }
