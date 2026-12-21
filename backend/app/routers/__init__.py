from __future__ import annotations

import json
from typing import Any

import numpy as np
from pymysql.cursors import DictCursor

from app.spk_engine import calculate_ahp


def load_project_config(cur: DictCursor) -> dict[str, Any]:
    cur.execute("SELECT config_key, config_value FROM project_config")
    rows = cur.fetchall()
    config: dict[str, Any] = {}
    for row in rows:
        key = str(row["config_key"])
        val = str(row["config_value"])
        if key in ("budget_limit_quarter", "capacity_weeks_quarter"):
            try:
                config[key] = float(val)
            except ValueError:
                config[key] = val
        else:
            config[key] = val
    return config


def load_criteria(cur: DictCursor) -> list[dict[str, Any]]:
    cur.execute(
        """
        SELECT id, code, name, type, unit, manual_weight, ahp_weight, sort_order
        FROM criteria
        ORDER BY sort_order ASC, code ASC
        """
    )
    rows = cur.fetchall()
    return [
        {
            "id": int(r["id"]),
            "code": str(r["code"]),
            "name": str(r["name"]),
            "type": str(r["type"]).lower(),
            "unit": str(r["unit"]),
            "manual_weight": float(r["manual_weight"]),
            "ahp_weight": float(r["ahp_weight"]),
            "sort_order": int(r["sort_order"]),
        }
        for r in rows
    ]


def load_alternatives_and_matrix(
    cur: DictCursor,
    criteria: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], np.ndarray]:
    cur.execute(
        """
        SELECT id, code, name, source_type, rationale
        FROM alternatives
        ORDER BY code ASC
        """
    )
    alt_rows = cur.fetchall()

    cur.execute("SELECT alternative_id, criterion_id, raw_value FROM alternative_scores")
    score_rows = cur.fetchall()
    score_map: dict[tuple[int, int], float] = {
        (int(r["alternative_id"]), int(r["criterion_id"])): float(r["raw_value"])
        for r in score_rows
    }

    m = len(alt_rows)
    n = len(criteria)
    matrix = np.zeros((m, n), dtype=np.float64)
    alternatives: list[dict[str, Any]] = []

    for i, alt in enumerate(alt_rows):
        alt_id = int(alt["id"])
        scores_by_code: dict[str, float] = {}
        scores_by_id: dict[int, float] = {}
        for j, crit in enumerate(criteria):
            crit_id = int(crit["id"])
            val = score_map.get((alt_id, crit_id), 1.0)
            matrix[i, j] = val
            scores_by_code[str(crit["code"])] = val
            scores_by_id[crit_id] = val

        alternatives.append(
            {
                "id": alt_id,
                "code": str(alt["code"]),
                "name": str(alt["name"]),
                "source_type": str(alt["source_type"]),
                "rationale": str(alt["rationale"]),
                "scores": scores_by_code,
                "scores_by_id": scores_by_id,
            }
        )

    return alternatives, matrix


def load_pairwise_matrix(
    cur: DictCursor,
    criteria: list[dict[str, Any]],
) -> tuple[np.ndarray, list[list[dict[str, Any]]]]:
    cur.execute(
        """
        SELECT id, criterion_row_id, criterion_col_id, numerator, denominator, numeric_value
        FROM ahp_pairwise
        """
    )
    pw_rows = cur.fetchall()
    pw_map: dict[tuple[int, int], dict[str, Any]] = {
        (int(r["criterion_row_id"]), int(r["criterion_col_id"])): r for r in pw_rows
    }

    n = len(criteria)
    matrix_a = np.ones((n, n), dtype=np.float64)
    pairwise_grid: list[list[dict[str, Any]]] = []

    for i, r_crit in enumerate(criteria):
        row_id = int(r_crit["id"])
        row_code = str(r_crit["code"])
        grid_row: list[dict[str, Any]] = []
        for j, c_crit in enumerate(criteria):
            col_id = int(c_crit["id"])
            col_code = str(c_crit["code"])
            entry = pw_map.get((row_id, col_id))
            if entry is not None:
                cell_id = int(entry["id"])
                num = int(entry["numerator"])
                den = int(entry["denominator"])
                val = float(entry["numeric_value"])
            else:
                cell_id = None
                num = 1
                den = 1
                val = 1.0
            matrix_a[i, j] = val
            grid_row.append(
                {
                    "id": cell_id,
                    "row_criterion_id": row_id,
                    "col_criterion_id": col_id,
                    "row_code": row_code,
                    "col_code": col_code,
                    "numerator": num,
                    "denominator": den,
                    "numeric_value": val,
                }
            )
        pairwise_grid.append(grid_row)

    return matrix_a, pairwise_grid


def load_latest_ahp_audit(cur: DictCursor) -> dict[str, Any] | None:
    cur.execute(
        """
        SELECT id, lambda_max, ci, ri, cr, is_consistent, converged_iter, matrix_order
        FROM ahp_audits
        ORDER BY id DESC
        LIMIT 1
        """
    )
    row = cur.fetchone()
    if row is None:
        return None
    return {
        "id": int(row["id"]),
        "lambda_max": float(row["lambda_max"]),
        "ci": float(row["ci"]),
        "ri": float(row["ri"]),
        "cr": float(row["cr"]),
        "is_consistent": bool(row["is_consistent"]),
        "converged_iter": int(row["converged_iter"]),
        "matrix_order": int(row["matrix_order"]),
    }


def recompute_and_persist_ahp(
    cur: DictCursor,
    criteria: list[dict[str, Any]],
) -> tuple[dict[str, Any], list[list[dict[str, Any]]]]:
    matrix_a, pairwise_grid = load_pairwise_matrix(cur, criteria)
    ahp_res = calculate_ahp(matrix_a)

    for idx, crit in enumerate(criteria):
        new_w = float(ahp_res["weights"][idx])
        crit["ahp_weight"] = new_w
        cur.execute(
            "UPDATE criteria SET ahp_weight = %s WHERE id = %s",
            (new_w, int(crit["id"])),
        )

    cur.execute(
        """
        INSERT INTO ahp_audits
            (lambda_max, ci, ri, cr, is_consistent, converged_iter, matrix_order, iterations_json)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
        """,
        (
            float(ahp_res["lambda_max"]),
            float(ahp_res["ci"]),
            float(ahp_res["ri"]),
            float(ahp_res["cr"]),
            1 if ahp_res["is_consistent"] else 0,
            int(ahp_res["converged_iter"]),
            int(ahp_res["matrix_order"]),
            json.dumps(ahp_res["iterations"]),
        ),
    )

    return ahp_res, pairwise_grid
