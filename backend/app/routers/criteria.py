from __future__ import annotations

from fastapi import APIRouter, HTTPException, status

from app.database import db_cursor, db_transaction
from app.routers import load_criteria, recompute_and_persist_ahp
from app.schemas import (
    CriteriaBulkUpdateRequest,
    CriteriaListResponse,
    CriterionCreate,
    CriterionOut,
)

router = APIRouter(prefix="/api/criteria", tags=["criteria"])


def _build_criteria_list_response(items: list[dict]) -> dict:
    return {
        "items": items,
        "manual_weight_sum": float(sum(float(c["manual_weight"]) for c in items)),
        "ahp_weight_sum": float(sum(float(c["ahp_weight"]) for c in items)),
    }


@router.get("", response_model=CriteriaListResponse)
def get_criteria() -> dict:
    with db_cursor() as cur:
        items = load_criteria(cur)
    return _build_criteria_list_response(items)


@router.put("/bulk", response_model=CriteriaListResponse)
def bulk_update_criteria_weights(payload: CriteriaBulkUpdateRequest) -> dict:
    with db_transaction() as (_, cur):
        existing = load_criteria(cur)
        existing_ids = {int(c["id"]) for c in existing}
        req_ids = {int(item.id) for item in payload.weights}

        unknown_ids = sorted(req_ids - existing_ids)
        if unknown_ids:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Unknown criterion IDs: {unknown_ids}",
            )

        missing_ids = sorted(existing_ids - req_ids)
        if missing_ids:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Bulk weight update must include all active criteria (missing IDs: {missing_ids})",
            )

        for item in payload.weights:
            cur.execute(
                "UPDATE criteria SET manual_weight = %s WHERE id = %s",
                (float(item.manual_weight), int(item.id)),
            )

        updated = load_criteria(cur)

    return _build_criteria_list_response(updated)


@router.post("", response_model=CriterionOut, status_code=status.HTTP_201_CREATED)
def create_criterion(payload: CriterionCreate) -> dict:
    with db_transaction() as (_, cur):
        cur.execute("SELECT id FROM criteria WHERE code = %s", (payload.code,))
        if cur.fetchone() is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Criterion code '{payload.code}' already exists",
            )

        existing = load_criteria(cur)
        if payload.sort_order is not None:
            sort_order = int(payload.sort_order)
        else:
            sort_order = max((int(c["sort_order"]) for c in existing), default=0) + 1

        new_weight = float(payload.manual_weight)
        if existing and new_weight > 0.0:
            existing_sum = sum(float(c["manual_weight"]) for c in existing)
            scale = 1.0 - new_weight
            if existing_sum > 0.0:
                for crit in existing:
                    scaled_w = float(crit["manual_weight"]) * scale / existing_sum
                    cur.execute(
                        "UPDATE criteria SET manual_weight = %s WHERE id = %s",
                        (scaled_w, int(crit["id"])),
                    )
            else:
                uniform_w = scale / float(len(existing))
                for crit in existing:
                    cur.execute(
                        "UPDATE criteria SET manual_weight = %s WHERE id = %s",
                        (uniform_w, int(crit["id"])),
                    )
        elif not existing:
            new_weight = 1.0

        cur.execute(
            """
            INSERT INTO criteria (code, name, type, unit, manual_weight, ahp_weight, sort_order)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            """,
            (
                payload.code,
                payload.name,
                payload.type,
                payload.unit,
                new_weight,
                0.0,
                sort_order,
            ),
        )
        new_id = int(cur.lastrowid)

        # Default raw_value = 1.0 for all existing alternatives
        cur.execute("SELECT id FROM alternatives")
        alt_rows = cur.fetchall()
        if alt_rows:
            cur.executemany(
                """
                INSERT INTO alternative_scores (alternative_id, criterion_id, raw_value)
                VALUES (%s, %s, %s)
                """,
                [(int(a["id"]), new_id, 1.0) for a in alt_rows],
            )

        # Default 1/1 in ahp_pairwise for all pairs involving new_id
        pairwise_inserts: list[tuple[int, int, int, int, float]] = [
            (new_id, new_id, 1, 1, 1.0)
        ]
        for crit in existing:
            cid = int(crit["id"])
            pairwise_inserts.append((new_id, cid, 1, 1, 1.0))
            pairwise_inserts.append((cid, new_id, 1, 1, 1.0))
        cur.executemany(
            """
            INSERT INTO ahp_pairwise
                (criterion_row_id, criterion_col_id, numerator, denominator, numeric_value)
            VALUES (%s, %s, %s, %s, %s)
            """,
            pairwise_inserts,
        )

        # Default 0.0 in sensitivity_weights for all scenarios
        cur.execute("SELECT id FROM sensitivity_scenarios")
        scen_rows = cur.fetchall()
        if scen_rows:
            cur.executemany(
                """
                INSERT INTO sensitivity_weights (scenario_id, criterion_id, weight)
                VALUES (%s, %s, %s)
                """,
                [(int(s["id"]), new_id, 0.0) for s in scen_rows],
            )

        all_criteria = load_criteria(cur)
        recompute_and_persist_ahp(cur, all_criteria)

        created = next(c for c in all_criteria if c["id"] == new_id)

    return created


@router.delete("/{criterion_id}")
def delete_criterion(criterion_id: int) -> dict:
    with db_transaction() as (_, cur):
        all_criteria = load_criteria(cur)
        target = next((c for c in all_criteria if c["id"] == criterion_id), None)
        if target is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Criterion id {criterion_id} not found",
            )

        if len(all_criteria) <= 3:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Cannot delete criterion: at least 3 criteria are required for AHP consistency",
            )

        cur.execute("DELETE FROM criteria WHERE id = %s", (criterion_id,))

        remaining = [c for c in all_criteria if c["id"] != criterion_id]
        rem_sum = sum(float(c["manual_weight"]) for c in remaining)
        n_rem = len(remaining)
        for crit in remaining:
            if rem_sum <= 0.0:
                norm_w = 1.0 / float(n_rem)
            else:
                norm_w = float(crit["manual_weight"]) / rem_sum
            cur.execute(
                "UPDATE criteria SET manual_weight = %s WHERE id = %s",
                (norm_w, int(crit["id"])),
            )

        refreshed = load_criteria(cur)
        recompute_and_persist_ahp(cur, refreshed)

    return {
        "status": "deleted",
        "id": criterion_id,
        "remaining_count": len(refreshed),
    }
