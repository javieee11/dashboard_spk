from __future__ import annotations

import csv
import io

from fastapi import APIRouter, HTTPException, Query, status
from fastapi.responses import StreamingResponse

from app.database import db_cursor, db_transaction
from app.routers import load_alternatives_and_matrix, load_criteria
from app.schemas import (
    AlternativeCreate,
    AlternativeOut,
    AlternativesListResponse,
    AlternativeUpdate,
)

router = APIRouter(prefix="/api/alternatives", tags=["alternatives"])


def _resolve_scores_by_criterion(
    raw_scores: dict[str, float],
    criteria: list[dict],
) -> dict[int, float]:
    by_code = {str(c["code"]): int(c["id"]) for c in criteria}
    by_id_str = {str(c["id"]): int(c["id"]) for c in criteria}

    resolved: dict[int, float] = {}
    for key, val in raw_scores.items():
        if key in by_code:
            cid = by_code[key]
        elif key in by_id_str:
            cid = by_id_str[key]
        else:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Unknown criterion key '{key}' in scores",
            )
        if cid in resolved:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Duplicate criterion entry '{key}' in scores",
            )
        resolved[cid] = float(val)

    missing_codes = [str(c["code"]) for c in criteria if int(c["id"]) not in resolved]
    if missing_codes:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Missing scores for active criteria: {missing_codes}",
        )

    return resolved


@router.get("", response_model=AlternativesListResponse)
def get_alternatives(
    search: str | None = Query(default=None),
    source_type: str | None = Query(default=None),
) -> dict:
    with db_cursor() as cur:
        criteria = load_criteria(cur)
        alternatives, _ = load_alternatives_and_matrix(cur, criteria)

    filtered = alternatives
    if source_type is not None and source_type.strip():
        st = source_type.strip().lower()
        filtered = [alt for alt in filtered if alt["source_type"].lower() == st]

    if search is not None and search.strip():
        q = search.strip().lower()
        filtered = [
            alt
            for alt in filtered
            if q in alt["code"].lower() or q in alt["name"].lower()
        ]

    return {
        "criteria": criteria,
        "items": filtered,
    }


@router.get("/export-csv")
def export_alternatives_csv() -> StreamingResponse:
    with db_cursor() as cur:
        criteria = load_criteria(cur)
        alternatives, _ = load_alternatives_and_matrix(cur, criteria)

    output = io.StringIO()
    writer = csv.writer(output)
    crit_codes = [str(c["code"]) for c in criteria]
    writer.writerow(["code", "name", "source_type", *crit_codes, "rationale"])

    for alt in alternatives:
        row = [
            alt["code"],
            alt["name"],
            alt["source_type"],
            *[alt["scores"].get(code, "") for code in crit_codes],
            alt["rationale"],
        ]
        writer.writerow(row)

    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="warungin_alternatives.csv"'
        },
    )


@router.post("", response_model=AlternativeOut, status_code=status.HTTP_201_CREATED)
def create_alternative(payload: AlternativeCreate) -> dict:
    with db_transaction() as (_, cur):
        cur.execute("SELECT id FROM alternatives WHERE code = %s", (payload.code,))
        if cur.fetchone() is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Alternative code '{payload.code}' already exists",
            )

        criteria = load_criteria(cur)
        resolved_scores = _resolve_scores_by_criterion(payload.scores, criteria)

        cur.execute(
            """
            INSERT INTO alternatives (code, name, source_type, rationale)
            VALUES (%s, %s, %s, %s)
            """,
            (payload.code, payload.name, payload.source_type, payload.rationale),
        )
        alt_id = int(cur.lastrowid)

        cur.executemany(
            """
            INSERT INTO alternative_scores (alternative_id, criterion_id, raw_value)
            VALUES (%s, %s, %s)
            """,
            [(alt_id, cid, val) for cid, val in resolved_scores.items()],
        )

        scores_by_code = {str(c["code"]): resolved_scores[int(c["id"])] for c in criteria}

    return {
        "id": alt_id,
        "code": payload.code,
        "name": payload.name,
        "source_type": payload.source_type,
        "rationale": payload.rationale,
        "scores": scores_by_code,
        "scores_by_id": resolved_scores,
    }


@router.put("/{alternative_id}", response_model=AlternativeOut)
def update_alternative(alternative_id: int, payload: AlternativeUpdate) -> dict:
    with db_transaction() as (_, cur):
        cur.execute("SELECT id FROM alternatives WHERE id = %s", (alternative_id,))
        if cur.fetchone() is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Alternative id {alternative_id} not found",
            )

        cur.execute(
            "SELECT id FROM alternatives WHERE code = %s AND id != %s",
            (payload.code, alternative_id),
        )
        if cur.fetchone() is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Alternative code '{payload.code}' already exists",
            )

        criteria = load_criteria(cur)
        resolved_scores = _resolve_scores_by_criterion(payload.scores, criteria)

        cur.execute(
            """
            UPDATE alternatives
            SET code = %s, name = %s, source_type = %s, rationale = %s
            WHERE id = %s
            """,
            (
                payload.code,
                payload.name,
                payload.source_type,
                payload.rationale,
                alternative_id,
            ),
        )

        for cid, val in resolved_scores.items():
            cur.execute(
                """
                INSERT INTO alternative_scores (alternative_id, criterion_id, raw_value)
                VALUES (%s, %s, %s)
                ON DUPLICATE KEY UPDATE raw_value = VALUES(raw_value)
                """,
                (alternative_id, cid, val),
            )

        scores_by_code = {str(c["code"]): resolved_scores[int(c["id"])] for c in criteria}

    return {
        "id": alternative_id,
        "code": payload.code,
        "name": payload.name,
        "source_type": payload.source_type,
        "rationale": payload.rationale,
        "scores": scores_by_code,
        "scores_by_id": resolved_scores,
    }


@router.delete("/{alternative_id}")
def delete_alternative(alternative_id: int) -> dict:
    with db_transaction() as (_, cur):
        cur.execute("SELECT id FROM alternatives WHERE id = %s", (alternative_id,))
        if cur.fetchone() is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Alternative id {alternative_id} not found",
            )

        cur.execute("DELETE FROM alternatives WHERE id = %s", (alternative_id,))

    return {"status": "deleted", "id": alternative_id}
