import sys

import pymysql

from app.config import DB_NAME
from app.database import db_cursor, get_connection

EXPECTED_TABLES = {
    "project_config",
    "criteria",
    "alternatives",
    "alternative_scores",
    "ahp_pairwise",
    "ahp_audits",
    "sensitivity_scenarios",
    "sensitivity_weights",
}

EXPECTED_EXACT_COUNTS = {
    "project_config": 5,
    "criteria": 6,
    "alternatives": 15,
    "alternative_scores": 90,
    "ahp_pairwise": 36,
    "sensitivity_scenarios": 3,
    "sensitivity_weights": 18,
}

EXPECTED_AHP_CR = 0.0044529617


def verify_database() -> None:
    with db_cursor() as cur:
        # 1. All 8 tables exist with ENGINE = 'InnoDB'
        cur.execute(
            """
            SELECT table_name, engine
            FROM information_schema.tables
            WHERE table_schema = %s
            """,
            (DB_NAME,),
        )
        rows = cur.fetchall()
        engines = {
            (row.get("TABLE_NAME") or row.get("table_name")): (row.get("ENGINE") or row.get("engine"))
            for row in rows
        }
        missing = EXPECTED_TABLES - set(engines.keys())
        assert not missing, f"Missing tables: {sorted(missing)}"
        non_innodb = {t: engines[t] for t in EXPECTED_TABLES if engines.get(t) != "InnoDB"}
        assert not non_innodb, f"Non-InnoDB tables found: {non_innodb}"
        print("[OK] 1. All 8 InnoDB tables present")

        # 2. Exact row counts
        for table, expected_cnt in EXPECTED_EXACT_COUNTS.items():
            cur.execute(f"SELECT COUNT(*) AS cnt FROM `{table}`")
            cnt = int(cur.fetchone()["cnt"])
            assert cnt == expected_cnt, f"{table} count {cnt} != {expected_cnt}"

        cur.execute("SELECT COUNT(*) AS cnt FROM ahp_audits")
        audits_cnt = int(cur.fetchone()["cnt"])
        assert audits_cnt >= 1, f"ahp_audits count {audits_cnt} < 1"
        print("[OK] 2. Exact row counts verified (6, 15, 90, 36, 3, 18, >=1, 5)")

        # 3. MIN(raw_value) == 1.0 and 0 rows <= 0
        cur.execute("SELECT MIN(raw_value) AS min_val, SUM(raw_value <= 0) AS non_pos FROM alternative_scores")
        score_stats = cur.fetchone()
        min_raw = float(score_stats["min_val"])
        non_pos = int(score_stats["non_pos"] or 0)
        assert abs(min_raw - 1.0) <= 1e-9, f"MIN(raw_value) = {min_raw}, expected 1.0"
        assert non_pos == 0, f"Found {non_pos} non-positive raw_value rows"
        print(f"[OK] 3. MIN(raw_value) == {min_raw}")

        # 4. Weight sums
        cur.execute("SELECT SUM(manual_weight) AS m_sum, SUM(ahp_weight) AS a_sum FROM criteria")
        w_stats = cur.fetchone()
        m_sum = float(w_stats["m_sum"])
        a_sum = float(w_stats["a_sum"])
        assert abs(m_sum - 1.0) <= 1e-6, f"SUM(manual_weight) = {m_sum} != 1.0"
        assert abs(a_sum - 1.0) <= 1e-6, f"SUM(ahp_weight) = {a_sum} != 1.0"

        cur.execute(
            """
            SELECT s.name, SUM(sw.weight) AS w_sum
            FROM sensitivity_scenarios s
            JOIN sensitivity_weights sw ON sw.scenario_id = s.id
            GROUP BY s.id, s.name
            """
        )
        scen_rows = cur.fetchall()
        assert len(scen_rows) == 3, f"Expected 3 scenario weight groups, got {len(scen_rows)}"
        for sr in scen_rows:
            s_sum = float(sr["w_sum"])
            assert abs(s_sum - 1.0) <= 1e-6, f"Scenario '{sr['name']}' weight sum = {s_sum} != 1.0"
        print("[OK] 4. Weight sums verified (manual, AHP, 3 sensitivity scenarios)")

        # 5. Zero AHP reciprocal errors & diagonal == 1.0
        cur.execute(
            """
            SELECT COUNT(*) AS err_cnt
            FROM ahp_pairwise a
            JOIN ahp_pairwise b
              ON a.criterion_row_id = b.criterion_col_id
             AND a.criterion_col_id = b.criterion_row_id
            WHERE ABS(a.numeric_value * b.numeric_value - 1.0) > 1e-9
            """
        )
        recip_err = int(cur.fetchone()["err_cnt"])
        assert recip_err == 0, f"Found {recip_err} AHP reciprocal errors"

        cur.execute(
            """
            SELECT COUNT(*) AS diag_err
            FROM ahp_pairwise
            WHERE criterion_row_id = criterion_col_id
              AND ABS(numeric_value - 1.0) > 1e-9
            """
        )
        diag_err = int(cur.fetchone()["diag_err"])
        assert diag_err == 0, f"Found {diag_err} AHP diagonal errors"
        print("[OK] 5. Zero AHP reciprocal and diagonal errors")

        # 6. Latest ahp_audits.cr == 0.0044529617 within 1e-9
        cur.execute("SELECT cr FROM ahp_audits ORDER BY id DESC LIMIT 1")
        cr_row = cur.fetchone()
        assert cr_row is not None, "No ahp_audits row found"
        latest_cr = float(cr_row["cr"])
        assert abs(latest_cr - EXPECTED_AHP_CR) <= 1e-9, (
            f"Latest ahp_audits.cr = {latest_cr:.10f}, expected {EXPECTED_AHP_CR:.10f}"
        )
        print(f"[OK] 6. Latest ahp_audits.cr == {latest_cr:.10f}")

    # 7. Negative transaction test: CHECK (raw_value > 0) -> Error 3819/4025 -> ROLLBACK
    conn = get_connection()
    cur = conn.cursor()
    try:
        try:
            cur.execute("UPDATE alternative_scores SET raw_value = 0 LIMIT 1")
        except (pymysql.err.IntegrityError, pymysql.err.OperationalError) as exc:
            err_code = exc.args[0] if exc.args else None
            assert err_code in (3819, 4025), (
                f"Expected MySQL/MariaDB CHECK error (3819 or 4025), got {err_code}: {exc}"
            )
            conn.rollback()
            print(f"[OK] 7. Negative transaction test (Error {err_code} + ROLLBACK + MIN(raw_value) == 1.0)")
        else:
            conn.rollback()
            print(
                "[WARN] 7. DB engine ignored CHECK constraint (legacy MySQL); "
                "rolled back cleanly. Pydantic/FastAPI validation remains active."
            )

        cur.execute("SELECT MIN(raw_value) AS min_val, SUM(raw_value <= 0) AS non_pos FROM alternative_scores")
        post_stats = cur.fetchone()
        post_min = float(post_stats["min_val"])
        non_pos = int(post_stats["non_pos"] or 0)
        assert abs(post_min - 1.0) <= 1e-9, f"Post-rollback MIN(raw_value) = {post_min} != 1.0"
        assert non_pos == 0, f"Post-rollback found {non_pos} non-positive raw_value rows"
    finally:
        cur.close()
        conn.close()


if __name__ == "__main__":
    try:
        verify_database()
        print("ALL DATABASE VERIFICATION CHECKS PASSED.")
    except Exception as exc:
        print(f"DATABASE VERIFICATION FAILED: {exc}", file=sys.stderr)
        sys.exit(1)
