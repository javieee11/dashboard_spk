from __future__ import annotations

from fastapi import APIRouter, HTTPException, status

from app.database import db_cursor, db_transaction
from app.routers import load_criteria, load_pairwise_matrix, recompute_and_persist_ahp
from app.schemas import AhpPairwiseBulkUpdateRequest, AhpResponse
from app.spk_engine import calculate_ahp

router = APIRouter(prefix="/api/ahp", tags=["ahp"])


def _build_ahp_payload(
    criteria: list[dict],
    pairwise_grid: list[list[dict]],
    ahp_res: dict,
) -> dict:
    weight_comparison = []
    for idx, crit in enumerate(criteria):
        manual_w = float(crit["manual_weight"])
        ahp_w = float(ahp_res["weights"][idx])
        weight_comparison.append(
            {
                "criterion_id": int(crit["id"]),
                "code": str(crit["code"]),
                "name": str(crit["name"]),
                "type": str(crit["type"]),
                "manual_weight": manual_w,
                "ahp_weight": ahp_w,
                "diff": ahp_w - manual_w,
            }
        )

    warning: str | None = None
    if not ahp_res["is_consistent"]:
        warning = (
            f"Consistency Ratio (CR = {ahp_res['cr']:.4f}) melebihi batas 0.10. "
            "Harap tinjau ulang matriks perbandingan berpasangan."
        )

    return {
        "criteria": criteria,
        "pairwise_matrix": pairwise_grid,
        "ahp_result": ahp_res,
        "weight_comparison": weight_comparison,
        "warning": warning,
    }


@router.get("", response_model=AhpResponse)
def get_ahp() -> dict:
    with db_cursor() as cur:
        criteria = load_criteria(cur)
        matrix_a, pairwise_grid = load_pairwise_matrix(cur, criteria)

    ahp_res = calculate_ahp(matrix_a)
    return _build_ahp_payload(criteria, pairwise_grid, ahp_res)


@router.put("/pairwise", response_model=AhpResponse)
def update_ahp_pairwise(payload: AhpPairwiseBulkUpdateRequest) -> dict:
    with db_transaction() as (_, cur):
        criteria = load_criteria(cur)
        valid_ids = {int(c["id"]) for c in criteria}

        for item in payload.updates:
            if item.row_criterion_id not in valid_ids:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Unknown row_criterion_id {item.row_criterion_id}",
                )
            if item.col_criterion_id not in valid_ids:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Unknown col_criterion_id {item.col_criterion_id}",
                )

        for item in payload.updates:
            row_id = int(item.row_criterion_id)
            col_id = int(item.col_criterion_id)
            num = int(item.numerator)
            den = int(item.denominator)
            val = float(num) / float(den)

            cur.execute(
                """
                INSERT INTO ahp_pairwise
                    (criterion_row_id, criterion_col_id, numerator, denominator, numeric_value)
                VALUES (%s, %s, %s, %s, %s)
                ON DUPLICATE KEY UPDATE
                    numerator = VALUES(numerator),
                    denominator = VALUES(denominator),
                    numeric_value = VALUES(numeric_value)
                """,
                (row_id, col_id, num, den, val),
            )

            if row_id != col_id:
                rec_val = float(den) / float(num)
                cur.execute(
                    """
                    INSERT INTO ahp_pairwise
                        (criterion_row_id, criterion_col_id, numerator, denominator, numeric_value)
                    VALUES (%s, %s, %s, %s, %s)
                    ON DUPLICATE KEY UPDATE
                        numerator = VALUES(numerator),
                        denominator = VALUES(denominator),
                        numeric_value = VALUES(numeric_value)
                    """,
                    (col_id, row_id, den, num, rec_val),
                )

        ahp_res, pairwise_grid = recompute_and_persist_ahp(cur, criteria)

    return _build_ahp_payload(criteria, pairwise_grid, ahp_res)
