"""Black-box FastAPI TestClient acceptance and regression tests.

Covers all REST endpoints in SPEC.md Section 5:
- Read/calculation parity endpoints (dashboard, criteria, alternatives, ahp, saw/wp/topsis/ahp-topsis,
  comparison, scenarios, conclusion)
- HTTP 422 validation guards (manual_weight sum != 1.0, raw_value <= 0 / NaN / Inf, sensitivity
  bad length/keys/negative/zero, conclusion <= 0, AHP diagonal/bounds, criterion delete floor <= 3)
- Full CRUD round-trips + reciprocal AHP pairwise update + Rank Reversal + CSV/QA-234 exports
- POST /api/system/reset restoring exact Data Freeze state
"""

from __future__ import annotations

from collections import Counter
import csv
import io
import json
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.main import app  # noqa: E402

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_data_freeze():
    """Ensure every test starts and ends on a clean Data Freeze state."""
    resp = client.post("/api/system/reset")
    assert resp.status_code == 200
    yield
    restore = client.post("/api/system/reset")
    assert restore.status_code == 200


# ---------------------------------------------------------------------------
# Read & Calculation Endpoints
# ---------------------------------------------------------------------------

def test_dashboard_and_health() -> None:
    resp = client.get("/api/dashboard")
    assert resp.status_code == 200
    data = resp.json()

    assert data["project_config"]["startup_name"] == "Warungin"
    assert float(data["project_config"]["budget_limit_quarter"]) == pytest.approx(500.0, abs=1e-9)
    assert float(data["project_config"]["capacity_weeks_quarter"]) == pytest.approx(41.0, abs=1e-9)

    health = data["health"]
    assert health["criteria_count"] == 6
    assert health["alternatives_count"] == 15
    assert health["scores_count"] == 90
    assert health["manual_weight_sum"] == pytest.approx(1.0, abs=1e-9)
    assert health["manual_weight_valid"] is True
    assert health["ahp_consistent"] is True
    assert health["ahp_cr"] == pytest.approx(0.0044529617, abs=1e-9)
    assert health["min_raw_value"] == pytest.approx(1.0, abs=1e-9)

    assert data["consensus"]["winner_code"] == "A05"
    assert data["consensus"]["last_code"] == "A14"
    assert set(data["top3_by_method"].keys()) == {"SAW", "WP", "TOPSIS", "AHP-TOPSIS"}
    assert len(data["chart_summary"]) == 15

    hero = data["hero_metrics"]
    assert hero["mau_display"] == "±85.000"
    assert hero["merchant_display"] == "±1.800"
    assert hero["budget_limit_quarter"] == 500.0
    assert hero["capacity_weeks_quarter"] == 41.0
    assert hero["total_queue_cost"] == pytest.approx(1470.0, abs=1e-9)
    assert hero["total_queue_cost_miliar"] == pytest.approx(1.47, abs=1e-9)
    assert hero["total_queue_weeks"] == pytest.approx(122.0, abs=1e-9)
    assert hero["active_alternatives_count"] == 15


def test_read_criteria_alternatives_ahp() -> None:
    c_resp = client.get("/api/criteria")
    assert c_resp.status_code == 200
    c_data = c_resp.json()
    assert len(c_data["items"]) == 6
    assert c_data["manual_weight_sum"] == pytest.approx(1.0, abs=1e-9)
    assert c_data["ahp_weight_sum"] == pytest.approx(1.0, abs=1e-9)

    a_resp = client.get("/api/alternatives")
    assert a_resp.status_code == 200
    a_data = a_resp.json()
    assert len(a_data["items"]) == 15
    assert len(a_data["criteria"]) == 6

    wajib_resp = client.get("/api/alternatives", params={"source_type": "wajib_brief"})
    assert wajib_resp.status_code == 200
    assert len(wajib_resp.json()["items"]) == 6

    search_resp = client.get("/api/alternatives", params={"search": "pembayaran"})
    assert search_resp.status_code == 200
    assert [it["code"] for it in search_resp.json()["items"]] == ["A05"]

    ahp_resp = client.get("/api/ahp")
    assert ahp_resp.status_code == 200
    ahp_data = ahp_resp.json()
    assert ahp_data["ahp_result"]["cr"] == pytest.approx(0.0044529617, abs=1e-9)
    assert ahp_data["ahp_result"]["converged_iter"] == 3
    assert ahp_data["ahp_result"]["is_consistent"] is True
    assert len(ahp_data["ahp_result"]["iterations"]) == 5
    assert len(ahp_data["weight_comparison"]) == 6


def test_calculation_endpoints_parity() -> None:
    saw = client.get("/api/calc/saw")
    assert saw.status_code == 200
    saw_top = saw.json()["results"][0]
    assert saw_top["code"] == "A05"
    assert saw_top["score"] == pytest.approx(0.6908333333, abs=1e-9)

    wp = client.get("/api/calc/wp")
    assert wp.status_code == 200
    wp_top = wp.json()["results"][0]
    assert wp_top["code"] == "A05"
    assert wp_top["score"] == pytest.approx(0.0838100086, abs=1e-9)
    assert wp_top["s_value"] == pytest.approx(2.0075173855, abs=1e-9)

    topsis = client.get("/api/calc/topsis")
    assert topsis.status_code == 200
    topsis_top = topsis.json()["results"][0]
    assert topsis_top["code"] == "A05"
    assert topsis_top["score"] == pytest.approx(0.7210348426, abs=1e-9)

    ahp_topsis = client.get("/api/calc/ahp-topsis")
    assert ahp_topsis.status_code == 200
    ahp_t_data = ahp_topsis.json()
    assert ahp_t_data["results"][0]["code"] == "A05"
    assert ahp_t_data["results"][0]["score"] == pytest.approx(0.7700582530, abs=1e-9)
    assert ahp_t_data["ahp_audit"]["is_consistent"] is True

    deltas = {row["code"]: row for row in ahp_t_data["rank_delta_vs_topsis"]}
    assert deltas["A06"]["topsis_rank"] == 6
    assert deltas["A06"]["ahp_topsis_rank"] == 4
    assert deltas["A06"]["delta"] == 2
    assert deltas["A12"]["topsis_rank"] == 3
    assert deltas["A12"]["ahp_topsis_rank"] == 2
    assert deltas["A12"]["delta"] == 1


def test_comparison_scenarios_and_conclusion() -> None:
    comp = client.get("/api/comparison")
    assert comp.status_code == 200

    scen = client.get("/api/comparison/scenarios")
    assert scen.status_code == 200
    scenarios = scen.json()["scenarios"]
    assert len(scenarios) == 3
    for s in scenarios:
        assert sum(s["weights"].values()) == pytest.approx(1.0, abs=1e-6)

    sim_resp = client.post(
        "/api/comparison/sensitivity",
        json={"weights": scenarios[0]["weights"], "method": "AHP-TOPSIS"},
    )
    assert sim_resp.status_code == 200
    sim_data = sim_resp.json()
    assert sim_data["most_stable_method"] in {"SAW", "WP", "TOPSIS", "AHP-TOPSIS"}
    assert len(sim_data["stability_ranking"]) == 4
    assert sim_data["stability_ranking"][0]["method"] == sim_data["most_stable_method"]
    assert isinstance(sim_data["stability_conclusion"], str)
    assert sim_data["most_stable_method"] in sim_data["stability_conclusion"]

    conc = client.get("/api/conclusion")
    assert conc.status_code == 200
    c_data = conc.json()
    assert len(c_data["qa_items"]) == 3
    qa_by_id = {item["id"]: item for item in c_data["qa_items"]}
    assert set(qa_by_id.keys()) == {"q1", "q2", "q3"}

    q1_text = f"{qa_by_id['q1']['question']} {qa_by_id['q1']['answer']} {qa_by_id['q1']['evidence']}"
    assert "TOPSIS" in q1_text and "SAW" in q1_text
    assert "A05" in q1_text
    assert "150" in q1_text and "C4" in q1_text

    q2_text = f"{qa_by_id['q2']['question']} {qa_by_id['q2']['answer']} {qa_by_id['q2']['evidence']}"
    assert "WP" in q2_text or "Weighted Product" in q2_text
    assert "A08" in q2_text and "A15" in q2_text

    q3_text = f"{qa_by_id['q3']['question']} {qa_by_id['q3']['answer']} {qa_by_id['q3']['evidence']}"
    assert "IIA" in q3_text
    assert "0/14" in q3_text or "1.0000" in q3_text
    assert "9/14" in q3_text and "7/14" in q3_text

    assert c_data["constraint_roadmap"]["mode"] == "constraint"
    assert c_data["rigid_roadmap"]["mode"] == "rigid"
    q_map = {q["quarter"]: q for q in c_data["constraint_roadmap"]["quarters"]}
    assert [it["code"] for it in q_map["Q1"]["items"]] == ["A05", "A12", "A10", "A09", "A11"]
    assert q_map["Q1"]["status"] == "OK"


# ---------------------------------------------------------------------------
# HTTP 422 Validation Tests
# ---------------------------------------------------------------------------

def test_422_criteria_bulk_invalid_sum_or_negative() -> None:
    criteria = client.get("/api/criteria").json()["items"]

    # Sum != 1.0 (0.60)
    bad_sum = {"weights": [{"id": c["id"], "manual_weight": 0.10} for c in criteria]}
    r1 = client.put("/api/criteria/bulk", json=bad_sum)
    assert r1.status_code == 422

    # Negative weight even if sum == 1.0
    bad_neg = {
        "weights": [
            {"id": criteria[0]["id"], "manual_weight": -0.10},
            {"id": criteria[1]["id"], "manual_weight": 0.50},
            {"id": criteria[2]["id"], "manual_weight": 0.15},
            {"id": criteria[3]["id"], "manual_weight": 0.15},
            {"id": criteria[4]["id"], "manual_weight": 0.15},
            {"id": criteria[5]["id"], "manual_weight": 0.15},
        ]
    }
    r2 = client.put("/api/criteria/bulk", json=bad_neg)
    assert r2.status_code == 422


@pytest.mark.parametrize("bad_val_json", ["0", "-5", "NaN", "Infinity", "-Infinity"])
def test_422_alternative_create_and_update_invalid_scores(bad_val_json: str) -> None:
    # POST /api/alternatives with invalid C2 raw_value
    raw_post = json.dumps(
        {
            "code": "A99",
            "name": "Invalid Feature",
            "source_type": "tambahan",
            "rationale": "Test 422",
            "scores": {"C1": 3, "C2": 10, "C3": 5, "C4": 20, "C5": 2, "C6": 3},
        }
    ).replace('"C2": 10', f'"C2": {bad_val_json}')
    r_post = client.post(
        "/api/alternatives",
        content=raw_post,
        headers={"Content-Type": "application/json"},
    )
    assert r_post.status_code == 422

    # PUT /api/alternatives/{id} with invalid C1 raw_value
    alts = client.get("/api/alternatives").json()["items"]
    target = alts[0]
    put_scores = dict(target["scores"])
    put_scores["C1"] = "__BAD_VAL__"
    raw_put = json.dumps(
        {
            "code": target["code"],
            "name": target["name"],
            "source_type": target["source_type"],
            "rationale": target["rationale"],
            "scores": put_scores,
        }
    ).replace('"__BAD_VAL__"', bad_val_json)
    r_put = client.put(
        f"/api/alternatives/{target['id']}",
        content=raw_put,
        headers={"Content-Type": "application/json"},
    )
    assert r_put.status_code == 422


def test_422_sensitivity_validation() -> None:
    # Wrong list length (5 instead of 6)
    r1 = client.post("/api/comparison/sensitivity", json={"weights": [0.2, 0.2, 0.2, 0.2, 0.2]})
    assert r1.status_code == 422

    # Unknown dict keys
    r2 = client.post(
        "/api/comparison/sensitivity",
        json={"weights": {"C1": 0.5, "C99": 0.5}},
    )
    assert r2.status_code == 422

    # Negative weight
    r3 = client.post(
        "/api/comparison/sensitivity",
        json={"weights": [0.3, -0.1, 0.2, 0.2, 0.2, 0.2]},
    )
    assert r3.status_code == 422

    # All-zero weights
    r4 = client.post(
        "/api/comparison/sensitivity",
        json={"weights": [0.0, 0.0, 0.0, 0.0, 0.0, 0.0]},
    )
    assert r4.status_code == 422

    # Non-finite weight (NaN / Inf)
    r5 = client.post(
        "/api/comparison/sensitivity",
        content='{"weights": [0.2, 0.2, 0.2, 0.2, 0.2, NaN], "method": "AHP-TOPSIS"}',
        headers={"Content-Type": "application/json"},
    )
    assert r5.status_code == 422


@pytest.mark.parametrize(
    "payload_str",
    [
        '{"budget_limit_quarter": 0, "capacity_weeks_quarter": 41, "conclusion_notes": "bad"}',
        '{"budget_limit_quarter": -100, "capacity_weeks_quarter": 41, "conclusion_notes": "bad"}',
        '{"budget_limit_quarter": 500, "capacity_weeks_quarter": 0, "conclusion_notes": "bad"}',
        '{"budget_limit_quarter": 500, "capacity_weeks_quarter": -5, "conclusion_notes": "bad"}',
        '{"budget_limit_quarter": NaN, "capacity_weeks_quarter": 41, "conclusion_notes": "bad"}',
        '{"budget_limit_quarter": 500, "capacity_weeks_quarter": Infinity, "conclusion_notes": "bad"}',
    ],
)
def test_422_conclusion_invalid_limits(payload_str: str) -> None:
    resp = client.put(
        "/api/conclusion",
        content=payload_str,
        headers={"Content-Type": "application/json"},
    )
    assert resp.status_code == 422


# ---------------------------------------------------------------------------
# CRUD Round-Trips, Rank Reversal, Exports & System Reset
# ---------------------------------------------------------------------------

def test_criteria_crud_and_delete_floor() -> None:
    # Create C7 with manual_weight = 0.10 -> existing weights scale by 0.90
    create_resp = client.post(
        "/api/criteria",
        json={
            "code": "C7",
            "name": "Skalabilitas sistem",
            "type": "benefit",
            "unit": "Skala 1-5",
            "manual_weight": 0.10,
        },
    )
    assert create_resp.status_code in (200, 201)

    c_data = client.get("/api/criteria").json()
    assert len(c_data["items"]) == 7
    assert c_data["manual_weight_sum"] == pytest.approx(1.0, abs=1e-9)
    assert c_data["ahp_weight_sum"] == pytest.approx(1.0, abs=1e-9)

    c7 = next(c for c in c_data["items"] if c["code"] == "C7")
    assert c7["manual_weight"] == pytest.approx(0.10, abs=1e-9)

    # Duplicate code rejected
    dup_resp = client.post(
        "/api/criteria",
        json={
            "code": "C7",
            "name": "Duplicate",
            "type": "benefit",
            "unit": "Skala 1-5",
            "manual_weight": 0.0,
        },
    )
    assert dup_resp.status_code in (409, 422)

    # Delete C7 -> back to 6 criteria, sum remains 1.0
    del_resp = client.delete(f"/api/criteria/{c7['id']}")
    assert del_resp.status_code == 200
    after = client.get("/api/criteria").json()
    assert len(after["items"]) == 6
    assert after["manual_weight_sum"] == pytest.approx(1.0, abs=1e-9)
    assert after["ahp_weight_sum"] == pytest.approx(1.0, abs=1e-9)

    # Delete down to 3 criteria, then verify 4th delete is blocked with HTTP 422
    for c in after["items"][:3]:
        r = client.delete(f"/api/criteria/{c['id']}")
        assert r.status_code == 200
    remaining = client.get("/api/criteria").json()["items"]
    assert len(remaining) == 3
    blocked = client.delete(f"/api/criteria/{remaining[0]['id']}")
    assert blocked.status_code == 422


def test_alternative_crud_round_trip() -> None:
    payload = {
        "code": "A16",
        "name": "Integrasi WhatsApp",
        "source_type": "tambahan",
        "rationale": "Notifikasi pesanan langsung via WhatsApp",
        "scores": {"C1": 4, "C2": 50, "C3": 4, "C4": 60, "C5": 2, "C6": 4},
    }
    created = client.post("/api/alternatives", json=payload)
    assert created.status_code in (200, 201)

    alts = client.get("/api/alternatives").json()["items"]
    a16 = next(a for a in alts if a["code"] == "A16")
    assert a16["name"] == "Integrasi WhatsApp"
    assert a16["scores"]["C4"] == pytest.approx(60.0, abs=1e-9)

    # Update A16
    updated_payload = {
        "code": "A16",
        "name": "Integrasi WhatsApp Business",
        "source_type": "wajib_brief",
        "rationale": "Updated rationale",
        "scores": {"C1": 5, "C2": 45, "C3": 3, "C4": 75, "C5": 2, "C6": 5},
    }
    upd = client.put(f"/api/alternatives/{a16['id']}", json=updated_payload)
    assert upd.status_code == 200

    alts_after = client.get("/api/alternatives").json()["items"]
    a16_after = next(a for a in alts_after if a["code"] == "A16")
    assert a16_after["name"] == "Integrasi WhatsApp Business"
    assert a16_after["scores"]["C4"] == pytest.approx(75.0, abs=1e-9)

    # Delete A16
    deleted = client.delete(f"/api/alternatives/{a16['id']}")
    assert deleted.status_code == 200
    assert client.delete(f"/api/alternatives/{a16['id']}").status_code == 404


def test_ahp_pairwise_reciprocal_and_inconsistency_warning() -> None:
    ahp_before = client.get("/api/ahp").json()
    crit_by_code = {c["code"]: c["id"] for c in ahp_before["criteria"]}

    # Reject non-1/1 on diagonal
    bad_diag = client.put(
        "/api/ahp/pairwise",
        json={
            "updates": [
                {
                    "row_criterion_id": crit_by_code["C1"],
                    "col_criterion_id": crit_by_code["C1"],
                    "numerator": 2,
                    "denominator": 1,
                }
            ]
        },
    )
    assert bad_diag.status_code == 422

    # Force a strongly inconsistent set of pairwise values -> CR > 0.10 & warning
    inconsistent_resp = client.put(
        "/api/ahp/pairwise",
        json={
            "updates": [
                {
                    "row_criterion_id": crit_by_code["C1"],
                    "col_criterion_id": crit_by_code["C2"],
                    "numerator": 9,
                    "denominator": 1,
                },
                {
                    "row_criterion_id": crit_by_code["C2"],
                    "col_criterion_id": crit_by_code["C3"],
                    "numerator": 9,
                    "denominator": 1,
                },
                {
                    "row_criterion_id": crit_by_code["C1"],
                    "col_criterion_id": crit_by_code["C3"],
                    "numerator": 1,
                    "denominator": 9,
                },
            ]
        },
    )
    assert inconsistent_resp.status_code == 200
    data = inconsistent_resp.json()
    assert data["ahp_result"]["cr"] > 0.10
    assert data["ahp_result"]["is_consistent"] is False
    assert data.get("warning")

    # Verify reciprocal cell (C2 vs C1) is 1/9
    matrix = data["pairwise_matrix"]
    c2_c1_cell = None
    for entry in matrix:
        if isinstance(entry, list):
            cells = entry
        elif isinstance(entry, dict) and "cells" in entry:
            cells = entry["cells"]
        else:
            cells = [entry]
        for cell in cells:
            if (
                cell.get("row_criterion_id") == crit_by_code["C2"]
                and cell.get("col_criterion_id") == crit_by_code["C1"]
            ):
                c2_c1_cell = cell
                break
        if c2_c1_cell is not None:
            break
    assert c2_c1_cell is not None
    assert c2_c1_cell["numerator"] == 1
    assert c2_c1_cell["denominator"] == 9
    assert c2_c1_cell["numeric_value"] == pytest.approx(1.0 / 9.0, abs=1e-9)


def test_rank_reversal_endpoint() -> None:
    resp = client.post("/api/comparison/rank-reversal", json={"excluded_code": "A05"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["excluded_code"] == "A05"
    assert data["remaining_count"] == 14
    assert data["methods"]["WP"]["rank_changes"] == 0
    assert data["methods"]["WP"]["spearman_rho"] == pytest.approx(1.0, abs=1e-9)
    assert data["methods"]["TOPSIS"]["rank_changes"] == 7
    assert data["methods"]["SAW"]["rank_changes"] == 9
    assert data["methods"]["AHP-TOPSIS"]["rank_changes"] == 9

    missing = client.post("/api/comparison/rank-reversal", json={"excluded_code": "A999"})
    assert missing.status_code in (404, 422)


def test_exports_qa_234_and_system_reset() -> None:
    # Alternatives CSV export
    alt_csv_resp = client.get("/api/alternatives/export-csv")
    assert alt_csv_resp.status_code == 200
    assert "text/csv" in alt_csv_resp.headers["content-type"]
    alt_rows = list(csv.DictReader(io.StringIO(alt_csv_resp.text)))
    assert len(alt_rows) == 15
    assert alt_rows[0]["code"] == "A01"

    # 234-row QA checklist export
    qa_resp = client.get("/api/qa/export")
    assert qa_resp.status_code == 200
    assert "text/csv" in qa_resp.headers["content-type"]
    assert "warungin_qa_checklist_234.csv" in qa_resp.headers.get("content-disposition", "")

    reader = csv.DictReader(io.StringIO(qa_resp.text))
    assert reader.fieldnames == [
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
    qa_rows = list(reader)
    assert len(qa_rows) == 234
    assert [r["item_id"] for r in qa_rows] == [f"QA-{i:03d}" for i in range(1, 235)]
    assignees = [r["assignee"] for r in qa_rows]
    assert assignees.count("Labibah") == 39
    assert assignees.count("Aisyah") == 195

    counts = Counter((r["assignee"], r["method"], r["metric"]) for r in qa_rows)
    expected_counts = {
        ("Labibah", "AHP", "weight"): 6,
        ("Labibah", "AHP", "lambda_max"): 1,
        ("Labibah", "AHP", "CI"): 1,
        ("Labibah", "AHP", "CR"): 1,
        ("Labibah", "SAW", "Vi"): 15,
        ("Labibah", "SAW", "Rank"): 15,
        ("Aisyah", "WP", "Wj"): 6,
        ("Aisyah", "WP", "Si"): 15,
        ("Aisyah", "WP", "Vi"): 15,
        ("Aisyah", "WP", "Rank"): 15,
        ("Aisyah", "TOPSIS", "A+"): 6,
        ("Aisyah", "TOPSIS", "A-"): 6,
        ("Aisyah", "TOPSIS", "Di+"): 15,
        ("Aisyah", "TOPSIS", "Di-"): 15,
        ("Aisyah", "TOPSIS", "Vi"): 15,
        ("Aisyah", "TOPSIS", "Rank"): 15,
        ("Aisyah", "AHP-TOPSIS", "A+"): 6,
        ("Aisyah", "AHP-TOPSIS", "A-"): 6,
        ("Aisyah", "AHP-TOPSIS", "Di+"): 15,
        ("Aisyah", "AHP-TOPSIS", "Di-"): 15,
        ("Aisyah", "AHP-TOPSIS", "Vi"): 15,
        ("Aisyah", "AHP-TOPSIS", "Rank"): 15,
    }
    assert dict(counts) == expected_counts

    by_key = {(r["method"], r["metric"], r["target_code"]): r for r in qa_rows}
    assert float(by_key[("AHP", "weight", "C1")]["value"]) == pytest.approx(0.3064476173, abs=1e-9)
    assert by_key[("AHP", "weight", "C1")]["value_4dec"] == "0.3064"
    assert float(by_key[("AHP", "CR", "ALL")]["value"]) == pytest.approx(0.0044529617, abs=1e-9)
    assert float(by_key[("SAW", "Vi", "A05")]["value"]) == pytest.approx(0.6908333333, abs=1e-9)
    assert int(by_key[("SAW", "Rank", "A05")]["value"]) == 1
    assert float(by_key[("WP", "Si", "A05")]["value"]) == pytest.approx(2.0075173855, abs=1e-9)
    assert float(by_key[("WP", "Vi", "A05")]["value"]) == pytest.approx(0.0838100086, abs=1e-9)
    assert float(by_key[("TOPSIS", "Vi", "A05")]["value"]) == pytest.approx(0.7210348426, abs=1e-9)
    assert float(by_key[("AHP-TOPSIS", "Vi", "A05")]["value"]) == pytest.approx(0.7700582530, abs=1e-9)
    assert int(by_key[("AHP-TOPSIS", "Rank", "A14")]["value"]) == 15
    assert by_key[("AHP-TOPSIS", "Rank", "A14")]["value_4dec"] == "15"

    # Mutate conclusion, then reset and confirm Data Freeze restored
    upd = client.put(
        "/api/conclusion",
        json={
            "budget_limit_quarter": 750.0,
            "capacity_weeks_quarter": 50.0,
            "conclusion_notes": "Temporary mutation",
        },
    )
    assert upd.status_code == 200

    reset = client.post("/api/system/reset")
    assert reset.status_code == 200
    reset_data = reset.json()
    assert reset_data["status"] == "reset"
    assert reset_data["ahp_cr"] == pytest.approx(0.0044529617, abs=1e-9)

    conc_after = client.get("/api/conclusion").json()
    assert float(conc_after["project_config"]["budget_limit_quarter"]) == pytest.approx(500.0, abs=1e-9)
    assert float(conc_after["project_config"]["capacity_weeks_quarter"]) == pytest.approx(41.0, abs=1e-9)

    # Unknown API path returns 404
    assert client.get("/api/does-not-exist").status_code == 404
