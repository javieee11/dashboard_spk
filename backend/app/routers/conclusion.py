from __future__ import annotations

import csv
import io
from typing import Any

from fastapi import APIRouter, HTTPException, Query, status
from fastapi.responses import StreamingResponse

from app.database import db_cursor, db_transaction
from app.routers import (
    load_alternatives_and_matrix,
    load_criteria,
    load_pairwise_matrix,
    load_project_config,
)
from app.schemas import ConclusionResponse, ConclusionUpdateRequest
from app.spk_engine import (
    METHODS_ORDER,
    allocate_roadmap,
    calculate_ahp,
    calculate_comparison,
    calculate_saw,
    calculate_topsis,
    calculate_wp,
    run_rank_reversal,
)

router = APIRouter(prefix="/api", tags=["conclusion"])


QA_EXPORT_FIELDNAMES: list[str] = [
    "item_id",
    "assignee",
    "method",
    "metric",
    "target_code",
    "target_name",
    "value",
    "value_4dec",
    "unit_or_note",
]


def _append_float_row(
    rows: list[dict[str, str]],
    assignee: str,
    method: str,
    metric: str,
    target_code: str,
    target_name: str,
    val: float,
    unit_or_note: str,
) -> None:
    fval = float(val)
    rows.append(
        {
            "item_id": f"QA-{len(rows) + 1:03d}",
            "assignee": assignee,
            "method": method,
            "metric": metric,
            "target_code": target_code,
            "target_name": target_name,
            "value": f"{fval:.10f}",
            "value_4dec": f"{fval:.4f}",
            "unit_or_note": unit_or_note,
        }
    )


def _append_rank_row(
    rows: list[dict[str, str]],
    assignee: str,
    method: str,
    target_code: str,
    target_name: str,
    rank: int,
    unit_or_note: str,
) -> None:
    r_str = str(int(rank))
    rows.append(
        {
            "item_id": f"QA-{len(rows) + 1:03d}",
            "assignee": assignee,
            "method": method,
            "metric": "Rank",
            "target_code": target_code,
            "target_name": target_name,
            "value": r_str,
            "value_4dec": r_str,
            "unit_or_note": unit_or_note,
        }
    )


def _generate_qa_234_rows(
    criteria: list[dict[str, Any]],
    alternatives: list[dict[str, Any]],
    matrix: Any,
    matrix_a: Any,
) -> list[dict[str, str]]:
    """Compute live numeric QA rows (39 Labibah + 195 Aisyah = 234 on Data Freeze)."""
    if len(criteria) == 0:
        return []

    ahp_res = calculate_ahp(matrix_a)
    manual_weights = [float(c["manual_weight"]) for c in criteria]
    ahp_weights = [float(w) for w in ahp_res["weights"]]

    saw_res = calculate_saw(matrix, criteria, manual_weights, alternatives)
    wp_res = calculate_wp(matrix, criteria, manual_weights, alternatives)
    topsis_res = calculate_topsis(
        matrix, criteria, manual_weights, alternatives, method_name="TOPSIS"
    )
    ahp_topsis_res = calculate_topsis(
        matrix, criteria, ahp_weights, alternatives, method_name="AHP-TOPSIS"
    )

    ordered_alts = sorted(alternatives, key=lambda a: str(a["code"]))
    saw_by_code = {str(r["code"]): r for r in saw_res["results"]}
    wp_by_code = {str(r["code"]): r for r in wp_res["results"]}
    topsis_by_code = {str(r["code"]): r for r in topsis_res["results"]}
    ahp_topsis_by_code = {str(r["code"]): r for r in ahp_topsis_res["results"]}

    rows: list[dict[str, str]] = []

    # ------------------------------------------------------------------
    # Assignee: Labibah (39 rows on Data Freeze — AHP & SAW)
    # ------------------------------------------------------------------
    for j, crit in enumerate(criteria):
        _append_float_row(
            rows,
            assignee="Labibah",
            method="AHP",
            metric="weight",
            target_code=str(crit["code"]),
            target_name=str(crit["name"]),
            val=float(ahp_res["weights"][j]),
            unit_or_note=f"Bobot eigenvector AHP ({crit['type']})",
        )

    _append_float_row(
        rows,
        assignee="Labibah",
        method="AHP",
        metric="lambda_max",
        target_code="ALL",
        target_name="Matriks Pairwise AHP",
        val=float(ahp_res["lambda_max"]),
        unit_or_note=f"Eigenvalue maksimum (n={len(criteria)})",
    )
    _append_float_row(
        rows,
        assignee="Labibah",
        method="AHP",
        metric="CI",
        target_code="ALL",
        target_name="Matriks Pairwise AHP",
        val=float(ahp_res["ci"]),
        unit_or_note="Consistency Index",
    )
    cr_note = (
        "Konsisten (CR <= 0.10)"
        if bool(ahp_res["is_consistent"])
        else "Tidak Konsisten (CR > 0.10)"
    )
    _append_float_row(
        rows,
        assignee="Labibah",
        method="AHP",
        metric="CR",
        target_code="ALL",
        target_name="Matriks Pairwise AHP",
        val=float(ahp_res["cr"]),
        unit_or_note=cr_note,
    )

    for alt in ordered_alts:
        code = str(alt["code"])
        name = str(alt["name"])
        _append_float_row(
            rows,
            assignee="Labibah",
            method="SAW",
            metric="Vi",
            target_code=code,
            target_name=name,
            val=float(saw_by_code[code]["score"]),
            unit_or_note="Skor preferensi SAW",
        )
    for alt in ordered_alts:
        code = str(alt["code"])
        name = str(alt["name"])
        _append_rank_row(
            rows,
            assignee="Labibah",
            method="SAW",
            target_code=code,
            target_name=name,
            rank=int(saw_by_code[code]["rank"]),
            unit_or_note="Peringkat SAW",
        )

    # ------------------------------------------------------------------
    # Assignee: Aisyah (195 rows on Data Freeze — WP, TOPSIS, AHP-TOPSIS)
    # ------------------------------------------------------------------
    # WP: Wj (6) + Si (15) + Vi (15) + Rank (15) = 51
    for j, crit in enumerate(criteria):
        _append_float_row(
            rows,
            assignee="Aisyah",
            method="WP",
            metric="Wj",
            target_code=str(crit["code"]),
            target_name=str(crit["name"]),
            val=float(wp_res["signed_weights"][j]),
            unit_or_note=f"Eksponen bertanda WP ({crit['type']})",
        )
    for alt in ordered_alts:
        code = str(alt["code"])
        name = str(alt["name"])
        _append_float_row(
            rows,
            assignee="Aisyah",
            method="WP",
            metric="Si",
            target_code=code,
            target_name=name,
            val=float(wp_by_code[code]["s_value"]),
            unit_or_note="Vektor perkalian Si WP",
        )
    for alt in ordered_alts:
        code = str(alt["code"])
        name = str(alt["name"])
        _append_float_row(
            rows,
            assignee="Aisyah",
            method="WP",
            metric="Vi",
            target_code=code,
            target_name=name,
            val=float(wp_by_code[code]["score"]),
            unit_or_note="Skor preferensi relatif WP",
        )
    for alt in ordered_alts:
        code = str(alt["code"])
        name = str(alt["name"])
        _append_rank_row(
            rows,
            assignee="Aisyah",
            method="WP",
            target_code=code,
            target_name=name,
            rank=int(wp_by_code[code]["rank"]),
            unit_or_note="Peringkat WP",
        )

    # TOPSIS: A+ (6) + A- (6) + Di+ (15) + Di- (15) + Vi (15) + Rank (15) = 72
    for j, crit in enumerate(criteria):
        _append_float_row(
            rows,
            assignee="Aisyah",
            method="TOPSIS",
            metric="A+",
            target_code=str(crit["code"]),
            target_name=str(crit["name"]),
            val=float(topsis_res["ideal_positive"][j]),
            unit_or_note=f"Solusi ideal positif TOPSIS ({crit['type']})",
        )
    for j, crit in enumerate(criteria):
        _append_float_row(
            rows,
            assignee="Aisyah",
            method="TOPSIS",
            metric="A-",
            target_code=str(crit["code"]),
            target_name=str(crit["name"]),
            val=float(topsis_res["ideal_negative"][j]),
            unit_or_note=f"Solusi ideal negatif TOPSIS ({crit['type']})",
        )
    for alt in ordered_alts:
        code = str(alt["code"])
        name = str(alt["name"])
        _append_float_row(
            rows,
            assignee="Aisyah",
            method="TOPSIS",
            metric="Di+",
            target_code=code,
            target_name=name,
            val=float(topsis_by_code[code]["d_plus"]),
            unit_or_note="Jarak ideal positif TOPSIS",
        )
    for alt in ordered_alts:
        code = str(alt["code"])
        name = str(alt["name"])
        _append_float_row(
            rows,
            assignee="Aisyah",
            method="TOPSIS",
            metric="Di-",
            target_code=code,
            target_name=name,
            val=float(topsis_by_code[code]["d_minus"]),
            unit_or_note="Jarak ideal negatif TOPSIS",
        )
    for alt in ordered_alts:
        code = str(alt["code"])
        name = str(alt["name"])
        _append_float_row(
            rows,
            assignee="Aisyah",
            method="TOPSIS",
            metric="Vi",
            target_code=code,
            target_name=name,
            val=float(topsis_by_code[code]["score"]),
            unit_or_note="Kedekatan relatif TOPSIS",
        )
    for alt in ordered_alts:
        code = str(alt["code"])
        name = str(alt["name"])
        _append_rank_row(
            rows,
            assignee="Aisyah",
            method="TOPSIS",
            target_code=code,
            target_name=name,
            rank=int(topsis_by_code[code]["rank"]),
            unit_or_note="Peringkat TOPSIS",
        )

    # AHP-TOPSIS: A+ (6) + A- (6) + Di+ (15) + Di- (15) + Vi (15) + Rank (15) = 72
    for j, crit in enumerate(criteria):
        _append_float_row(
            rows,
            assignee="Aisyah",
            method="AHP-TOPSIS",
            metric="A+",
            target_code=str(crit["code"]),
            target_name=str(crit["name"]),
            val=float(ahp_topsis_res["ideal_positive"][j]),
            unit_or_note=f"Solusi ideal positif AHP-TOPSIS ({crit['type']})",
        )
    for j, crit in enumerate(criteria):
        _append_float_row(
            rows,
            assignee="Aisyah",
            method="AHP-TOPSIS",
            metric="A-",
            target_code=str(crit["code"]),
            target_name=str(crit["name"]),
            val=float(ahp_topsis_res["ideal_negative"][j]),
            unit_or_note=f"Solusi ideal negatif AHP-TOPSIS ({crit['type']})",
        )
    for alt in ordered_alts:
        code = str(alt["code"])
        name = str(alt["name"])
        _append_float_row(
            rows,
            assignee="Aisyah",
            method="AHP-TOPSIS",
            metric="Di+",
            target_code=code,
            target_name=name,
            val=float(ahp_topsis_by_code[code]["d_plus"]),
            unit_or_note="Jarak ideal positif AHP-TOPSIS",
        )
    for alt in ordered_alts:
        code = str(alt["code"])
        name = str(alt["name"])
        _append_float_row(
            rows,
            assignee="Aisyah",
            method="AHP-TOPSIS",
            metric="Di-",
            target_code=code,
            target_name=name,
            val=float(ahp_topsis_by_code[code]["d_minus"]),
            unit_or_note="Jarak ideal negatif AHP-TOPSIS",
        )
    for alt in ordered_alts:
        code = str(alt["code"])
        name = str(alt["name"])
        _append_float_row(
            rows,
            assignee="Aisyah",
            method="AHP-TOPSIS",
            metric="Vi",
            target_code=code,
            target_name=name,
            val=float(ahp_topsis_by_code[code]["score"]),
            unit_or_note="Kedekatan relatif AHP-TOPSIS",
        )
    for alt in ordered_alts:
        code = str(alt["code"])
        name = str(alt["name"])
        _append_rank_row(
            rows,
            assignee="Aisyah",
            method="AHP-TOPSIS",
            target_code=code,
            target_name=name,
            rank=int(ahp_topsis_by_code[code]["rank"]),
            unit_or_note="Peringkat AHP-TOPSIS",
        )

    return rows


@router.get("/conclusion", response_model=ConclusionResponse)
def get_conclusion(method: str = Query(default="AHP-TOPSIS")) -> dict:
    norm_method = method.strip().upper()
    if norm_method not in METHODS_ORDER:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Unsupported SPK method '{method}'. Expected one of {METHODS_ORDER}",
        )

    with db_cursor() as cur:
        project_config = load_project_config(cur)
        criteria = load_criteria(cur)
        alternatives, matrix = load_alternatives_and_matrix(cur, criteria)

    manual_weights = [float(c["manual_weight"]) for c in criteria]
    ahp_weights = [float(c["ahp_weight"]) for c in criteria]

    if norm_method == "SAW":
        selected_res = calculate_saw(matrix, criteria, manual_weights, alternatives)
    elif norm_method == "WP":
        selected_res = calculate_wp(matrix, criteria, manual_weights, alternatives)
    elif norm_method == "TOPSIS":
        selected_res = calculate_topsis(
            matrix, criteria, manual_weights, alternatives, method_name="TOPSIS"
        )
    else:
        selected_res = calculate_topsis(
            matrix, criteria, ahp_weights, alternatives, method_name="AHP-TOPSIS"
        )

    comp = calculate_comparison(
        matrix, criteria, manual_weights, ahp_weights, alternatives
    )

    budget_limit = float(project_config.get("budget_limit_quarter", 500.0))
    capacity_weeks = float(project_config.get("capacity_weeks_quarter", 41.0))

    scores_by_code = {str(a["code"]): a["scores"] for a in alternatives}
    ranked_items: list[dict[str, Any]] = []
    for item in selected_res["results"]:
        code = str(item["code"])
        item_scores = scores_by_code.get(code, {})
        ranked_items.append(
            {
                "code": code,
                "name": str(item["name"]),
                "source_type": str(item.get("source_type", "")),
                "rank": int(item["rank"]),
                "score": float(item["score"]),
                "cost": float(item_scores.get("C2", 0.0)),
                "weeks": float(item_scores.get("C3", 0.0)),
            }
        )

    constraint_res = allocate_roadmap(
        ranked_items, budget_limit, capacity_weeks, mode="constraint"
    )
    rigid_res = allocate_roadmap(
        ranked_items, budget_limit, capacity_weeks, mode="rigid"
    )

    q1_c = next((q for q in constraint_res["quarters"] if q["quarter"] == "Q1"), None)
    q1_codes = ", ".join(it["code"] for it in q1_c["items"]) if q1_c else "-"
    q1_cost = q1_c["total_cost"] if q1_c else 0.0
    q1_weeks = q1_c["total_weeks"] if q1_c else 0.0

    q1_rigid = next((q for q in rigid_res["quarters"] if q["quarter"] == "Q1"), None)
    q1_r_cost = q1_rigid["total_cost"] if q1_rigid else 0.0
    q1_r_weeks = q1_rigid["total_weeks"] if q1_rigid else 0.0

    if len(alternatives) == 0 or len(criteria) == 0:
        qa_items = [
            {
                "id": "q1",
                "question": "Mengapa peringkat TOPSIS berbeda dari SAW, dan bagaimana pengaruh dominasi outlier A05 pada C4?",
                "answer": (
                    "Belum ada alternatif atau kriteria aktif untuk dievaluasi. "
                    "Tambahkan kriteria dan alternatif terlebih dahulu untuk membandingkan normalisasi SAW dan TOPSIS."
                ),
                "evidence": f"Alternatif aktif: {len(alternatives)}; Kriteria aktif: {len(criteria)}.",
            },
            {
                "id": "q2",
                "question": "Apa penyebab perbedaan peringkat metode Weighted Product (WP) dibanding SAW dan TOPSIS?",
                "answer": (
                    "Belum ada alternatif atau kriteria aktif untuk dievaluasi pada perhitungan eksponensiasi multiplikatif WP."
                ),
                "evidence": f"Alternatif aktif: {len(alternatives)}; Kriteria aktif: {len(criteria)}.",
            },
            {
                "id": "q3",
                "question": "Bagaimana stabilitas keempat metode terhadap perubahan bobot dan uji rank reversal (IIA)?",
                "answer": (
                    "Belum ada alternatif atau kriteria aktif untuk menjalankan uji stabilitas bobot, rank reversal, dan penjadwalan roadmap."
                ),
                "evidence": f"Alternatif aktif: {len(alternatives)}; Kriteria aktif: {len(criteria)}.",
            },
        ]
    else:
        comp_by_code = {str(r["code"]): r for r in comp["rows"]}
        criteria_by_code = {str(c["code"]): c for c in criteria}
        alt_name_by_code = {str(a["code"]): str(a["name"]) for a in alternatives}
        winner = comp.get("consensus_winner") or {}

        q1_focus_alt = (
            "A05"
            if "A05" in scores_by_code
            else (winner.get("code") or str(alternatives[0]["code"]))
        )
        focus_alt_scores = scores_by_code.get(q1_focus_alt, {})
        if "C4" in focus_alt_scores:
            q1_focus_crit = "C4"
        else:
            benefit_crits = [c for c in criteria if str(c["type"]).lower() == "benefit"]
            best_crit = (
                max(benefit_crits, key=lambda c: float(c["manual_weight"]))
                if benefit_crits
                else criteria[0]
            )
            q1_focus_crit = str(best_crit["code"])

        focus_crit_val = float(focus_alt_scores.get(q1_focus_crit, 0.0))
        focus_crit_name = str(criteria_by_code.get(q1_focus_crit, {}).get("name", q1_focus_crit))

        saw_top3 = comp.get("top3_by_method", {}).get("SAW", [])
        topsis_top3 = comp.get("top3_by_method", {}).get("TOPSIS", [])
        saw_top3_str = ", ".join(f"#{it['rank']} {it['code']}" for it in saw_top3) or "-"
        topsis_top3_str = ", ".join(f"#{it['rank']} {it['code']}" for it in topsis_top3) or "-"

        sp_map = comp.get("spearman_map", {})
        rho_saw_topsis = float(sp_map.get("SAW", {}).get("TOPSIS", 1.0))
        rho_saw_wp = float(sp_map.get("SAW", {}).get("WP", 1.0))
        rho_wp_topsis = float(sp_map.get("WP", {}).get("TOPSIS", 1.0))

        if "A08" in scores_by_code and "A08" in comp_by_code:
            wp_low_alt = "A08"
        else:
            wp_low_row = max(
                comp["rows"],
                key=lambda r: (int(r["methods"]["WP"]["rank"]), str(r["code"])),
            )
            wp_low_alt = str(wp_low_row["code"])

        wp_sorted_rows = sorted(
            comp["rows"], key=lambda r: int(r["methods"]["WP"]["rank"])
        )
        if "A15" in comp_by_code:
            wp_bal_alt = "A15"
        elif len(wp_sorted_rows) >= 2:
            wp_bal_alt = str(wp_sorted_rows[1]["code"])
        else:
            wp_bal_alt = str(wp_sorted_rows[0]["code"])

        low_crit_val = float(scores_by_code.get(wp_low_alt, {}).get(q1_focus_crit, 0.0))
        low_wp_rank = int(comp_by_code.get(wp_low_alt, {}).get("methods", {}).get("WP", {}).get("rank", 0))
        bal_wp_rank = int(comp_by_code.get(wp_bal_alt, {}).get("methods", {}).get("WP", {}).get("rank", 0))
        bal_wp_score = float(comp_by_code.get(wp_bal_alt, {}).get("methods", {}).get("WP", {}).get("score", 0.0))

        if len(alternatives) >= 3:
            rr_target_code = "A05" if "A05" in scores_by_code else str(alternatives[0]["code"])
            rr_res = run_rank_reversal(
                matrix,
                criteria,
                manual_weights,
                ahp_weights,
                alternatives,
                excluded_code=rr_target_code,
            )
        else:
            rr_target_code = str(alternatives[0]["code"])
            rr_res = None

        q1_top_detail = ""
        if len(topsis_top3) >= 2 and len(saw_top3) >= 3:
            q1_top_detail = (
                f" Hal ini terlihat pada TOPSIS ([{topsis_top3_str}]) dibanding SAW ([{saw_top3_str}]), "
                f"di mana {topsis_top3[1]['code']} naik ke #{topsis_top3[1]['rank']} TOPSIS sementara "
                f"{saw_top3[2]['code']} berada di #{saw_top3[2]['rank']} SAW."
            )

        if rr_res is not None:
            remaining_count = int(rr_res["remaining_count"])
            rr_methods = rr_res["methods"]
            wp_rr_changes = int(rr_methods["WP"]["rank_changes"])
            wp_rr_rho = float(rr_methods["WP"]["spearman_rho"])
            topsis_rr_changes = int(rr_methods["TOPSIS"]["rank_changes"])
            saw_rr_changes = int(rr_methods["SAW"]["rank_changes"])
            ahp_topsis_rr_changes = int(rr_methods["AHP-TOPSIS"]["rank_changes"])
            q3_answer = (
                f"Pada uji rank reversal dengan mengecualikan {rr_target_code}, Weighted Product (WP) mencatat "
                f"{wp_rr_changes}/{remaining_count} perubahan peringkat (rho = {wp_rr_rho:.4f}), membuktikan sifat "
                f"Independence of Irrelevant Alternatives (IIA) karena rasio berpasangan S_a / S_b tidak bergantung "
                f"pada alternatif lain. Sebaliknya, TOPSIS ({topsis_rr_changes}/{remaining_count}), SAW "
                f"({saw_rr_changes}/{remaining_count}), dan AHP-TOPSIS ({ahp_topsis_rr_changes}/{remaining_count}) "
                f"mengalami rank reversal akibat pergeseran nilai ekstrem (max/min) maupun norma Euclidean dan A+/A-. "
                f"Untuk eksekusi, mode Constraint-Based menjadwalkan [{q1_codes}] di Q1 dengan biaya Rp {q1_cost:.0f} Jt "
                f"dan durasi {q1_weeks:.0f} minggu, sedangkan mode Rigid Rank 1–5 memakan Rp {q1_r_cost:.0f} Jt "
                f"dan {q1_r_weeks:.0f} minggu."
            )
            q3_evidence = (
                f"Rank Reversal (-{rr_target_code}): WP {wp_rr_changes}/{remaining_count} (rho = {wp_rr_rho:.4f}), "
                f"TOPSIS {topsis_rr_changes}/{remaining_count}, SAW {saw_rr_changes}/{remaining_count}, "
                f"AHP-TOPSIS {ahp_topsis_rr_changes}/{remaining_count}; "
                f"Q1 Constraint {q1_c['status'] if q1_c else 'OK'} (Rp {q1_cost:.0f} Jt, {q1_weeks:.0f} mgg) "
                f"vs Rigid {q1_rigid['status'] if q1_rigid else 'OVER'} (Rp {q1_r_cost:.0f} Jt, {q1_r_weeks:.0f} mgg)."
            )
        else:
            q3_answer = (
                f"Uji rank reversal memerlukan minimal 3 alternatif aktif (saat ini tersedia {len(alternatives)} alternatif), "
                f"meskipun secara matematis WP memenuhi IIA karena rasio S_a / S_b independen terhadap alternatif pihak ketiga. "
                f"Pada roadmap aktif, mode Constraint-Based menempatkan [{q1_codes}] di Q1 dengan biaya Rp {q1_cost:.0f} Jt "
                f"dan {q1_weeks:.0f} minggu (batas Rp {budget_limit:.0f} Jt & {capacity_weeks:.0f} minggu)."
            )
            q3_evidence = (
                f"Uji rank reversal memerlukan minimal 3 alternatif (aktif: {len(alternatives)}); "
                f"Q1 Constraint {q1_c['status'] if q1_c else 'OK'} (Rp {q1_cost:.0f} Jt, {q1_weeks:.0f} mgg)."
            )

        qa_items = [
            {
                "id": "q1",
                "question": "Mengapa peringkat TOPSIS berbeda dari SAW, dan bagaimana pengaruh dominasi outlier A05 pada C4?",
                "answer": (
                    f"SAW memakai normalisasi linear Min-Max (x_ij / max atau min / x_ij), sedangkan TOPSIS memakai "
                    f"normalisasi vektor Euclidean (x_ij / sqrt(sum(x_ij^2))) dan mengukur jarak geometris terhadap solusi "
                    f"ideal positif (A+) dan negatif (A-). Outlier {q1_focus_alt} ({alt_name_by_code.get(q1_focus_alt, q1_focus_alt)}) "
                    f"pada {q1_focus_crit} ({focus_crit_name}) = {focus_crit_val:.0f} mendominasi nilai maksimum kolom dan "
                    f"menarik A+, sehingga rasio linear SAW serta jarak Euclidean TOPSIS memberi korelasi peringkat "
                    f"rho = {rho_saw_topsis:.4f}.{q1_top_detail}"
                ),
                "evidence": (
                    f"Spearman SAW vs TOPSIS = {rho_saw_topsis:.4f}; {q1_focus_alt} {q1_focus_crit} = {focus_crit_val:.0f}; "
                    f"SAW [{saw_top3_str}] vs TOPSIS [{topsis_top3_str}]."
                ),
            },
            {
                "id": "q2",
                "question": "Apa penyebab perbedaan peringkat metode Weighted Product (WP) dibanding SAW dan TOPSIS?",
                "answer": (
                    f"Weighted Product (WP) menggunakan eksponensiasi multiplikatif S_i = prod(x_ij^Wj) dengan pangkat "
                    f"+Wj untuk benefit dan -Wj untuk cost. Sifat perkalian geometris non-kompensatori ini memberikan "
                    f"penalti tajam bagi alternatif yang memiliki satu skor sangat lemah pada kriteria berbobot besar "
                    f"(misalnya {wp_low_alt} {alt_name_by_code.get(wp_low_alt, '')} dengan {q1_focus_crit} = {low_crit_val:.0f} "
                    f"pada peringkat WP #{low_wp_rank}), sekaligus mengapresiasi fitur yang seimbang di seluruh kriteria "
                    f"seperti {wp_bal_alt} ({alt_name_by_code.get(wp_bal_alt, '')}) di peringkat WP #{bal_wp_rank} "
                    f"(Vi = {bal_wp_score:.4f})."
                ),
                "evidence": (
                    f"Spearman SAW vs WP rho = {rho_saw_wp:.4f}, WP vs TOPSIS rho = {rho_wp_topsis:.4f}; "
                    f"{wp_low_alt} {q1_focus_crit} = {low_crit_val:.0f} (WP #{low_wp_rank}); "
                    f"{wp_bal_alt} (WP #{bal_wp_rank}, Vi = {bal_wp_score:.4f})."
                ),
            },
            {
                "id": "q3",
                "question": "Bagaimana stabilitas keempat metode terhadap perubahan bobot dan uji rank reversal (IIA)?",
                "answer": q3_answer,
                "evidence": q3_evidence,
            },
        ]

    return {
        "project_config": project_config,
        "qa_items": qa_items,
        "constraint_roadmap": {
            "mode": "constraint",
            "method": norm_method,
            "quarters": constraint_res["quarters"],
        },
        "rigid_roadmap": {
            "mode": "rigid",
            "method": norm_method,
            "quarters": rigid_res["quarters"],
        },
    }


@router.put("/conclusion")
def update_conclusion(payload: ConclusionUpdateRequest) -> dict:
    updates = [
        ("budget_limit_quarter", str(payload.budget_limit_quarter)),
        ("capacity_weeks_quarter", str(payload.capacity_weeks_quarter)),
        ("conclusion_notes", payload.conclusion_notes),
    ]
    with db_transaction() as (_, cur):
        cur.executemany(
            """
            INSERT INTO project_config (config_key, config_value)
            VALUES (%s, %s)
            ON DUPLICATE KEY UPDATE config_value = VALUES(config_value)
            """,
            updates,
        )
        project_config = load_project_config(cur)

    return {
        "status": "updated",
        "project_config": project_config,
    }


@router.get("/qa/export")
def export_qa_checklist_csv() -> StreamingResponse:
    with db_cursor() as cur:
        criteria = load_criteria(cur)
        alternatives, matrix = load_alternatives_and_matrix(cur, criteria)
        matrix_a, _ = load_pairwise_matrix(cur, criteria) if len(criteria) > 0 else ([], [])

    rows = _generate_qa_234_rows(criteria, alternatives, matrix, matrix_a)

    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=QA_EXPORT_FIELDNAMES)
    writer.writeheader()
    writer.writerows(rows)

    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="warungin_qa_checklist_234.csv"'
        },
    )
