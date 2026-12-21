import json
from typing import Any

import numpy as np

from app.database import db_transaction

PROJECT_CONFIG_DATA: list[tuple[str, str]] = [
    ("startup_name", "Warungin"),
    (
        "startup_summary",
        "Startup aplikasi pemesanan makanan & manajemen kios UMKM kuliner di Jabodetabek (usia 18 bulan, ±85.000 MAU, ±1.800 merchant, model komisi transaksi + paket langganan merchant).",
    ),
    ("budget_limit_quarter", "500"),
    ("capacity_weeks_quarter", "41"),
    (
        "conclusion_notes",
        "A05 (Integrasi pembayaran) menjadi prioritas #1 konsensus di seluruh 4 metode, sedangkan A14 (Mode offline) selalu di peringkat terakhir (#15).",
    ),
]

CRITERIA_DATA: list[tuple[str, str, str, str, float, int]] = [
    ("C1", "Kebutuhan pengguna", "benefit", "Skala 1-5", 0.25, 1),
    ("C2", "Biaya pengembangan", "cost", "Juta Rp", 0.15, 2),
    ("C3", "Waktu implementasi", "cost", "Minggu", 0.10, 3),
    ("C4", "Potensi revenue", "benefit", "Juta Rp/bulan", 0.25, 4),
    ("C5", "Risiko teknis", "cost", "Skala 1-5", 0.10, 5),
    ("C6", "Dampak terhadap UX", "benefit", "Skala 1-5", 0.15, 6),
]

ALTERNATIVES_DATA: list[tuple[str, str, str, str, list[float]]] = [
    ("A01", "Fitur notifikasi", "wajib_brief", "Banyak diminta (~35% survei); FCM matang", [4, 45, 4, 35, 2, 4]),
    ("A02", "Dashboard analytics", "wajib_brief", "Mendorong merchant ke paket berbayar; butuh pipeline data", [4, 120, 10, 60, 3, 4]),
    ("A03", "Chatbot", "wajib_brief", "Menekan beban support; akurasi Bahasa Indonesia berisiko", [3, 150, 12, 40, 4, 3]),
    ("A04", "Gamifikasi", "wajib_brief", "Menaikkan frekuensi pesan; jarang diminta langsung", [2, 90, 8, 40, 3, 4]),
    ("A05", "Integrasi pembayaran", "wajib_brief", "Paling sering diminta; komisi transaksi; risiko regulasi", [5, 180, 12, 150, 4, 4]),
    ("A06", "AI recommendation", "wajib_brief", "Biaya terbesar; butuh data dan tim ML", [3, 250, 16, 90, 5, 5]),
    ("A07", "Single Sign-On / OAuth", "tambahan", "Mengurangi hambatan registrasi dan lupa password", [4, 60, 5, 25, 2, 4]),
    ("A08", "Mode gelap (Dark Mode)", "tambahan", "Murah dan minim risiko; dampak revenue kecil", [2, 25, 3, 8, 1, 3]),
    ("A09", "Pencarian cerdas", "tambahan", "Mempercepat pesanan, konversi naik", [4, 85, 7, 55, 3, 5]),
    ("A10", "Program referral", "tambahan", "Menurunkan biaya akuisisi; UX tidak banyak berubah", [3, 55, 5, 70, 2, 2]),
    ("A11", "Ekspor laporan otomatis", "tambahan", "Murah; bernilai bagi merchant menengah", [3, 40, 4, 20, 1, 2]),
    ("A12", "Live tracking pesanan", "tambahan", "Keluhan nomor satu; bergantung layanan peta/GPS", [5, 140, 11, 65, 4, 5]),
    ("A13", "Multi-bahasa", "tambahan", "Untuk ekspansi; belum mendesak", [2, 50, 6, 15, 2, 3]),
    ("A14", "Mode offline", "tambahan", "Sinkronisasi data kompleks; revenue rendah", [3, 130, 14, 20, 5, 4]),
    ("A15", "Sistem ulasan & rating", "tambahan", "Meningkatkan kepercayaan dan konversi", [4, 50, 5, 45, 2, 4]),
]

AHP_UPPER_TRIANGLE: dict[tuple[str, str], tuple[int, int]] = {
    ("C1", "C2"): (3, 1),
    ("C1", "C3"): (4, 1),
    ("C1", "C4"): (1, 1),
    ("C1", "C5"): (4, 1),
    ("C1", "C6"): (2, 1),
    ("C2", "C3"): (2, 1),
    ("C2", "C4"): (1, 2),
    ("C2", "C5"): (2, 1),
    ("C2", "C6"): (1, 1),
    ("C3", "C4"): (1, 3),
    ("C3", "C5"): (1, 1),
    ("C3", "C6"): (1, 2),
    ("C4", "C5"): (4, 1),
    ("C4", "C6"): (2, 1),
    ("C5", "C6"): (1, 2),
}

SENSITIVITY_SCENARIOS_DATA: list[tuple[str, str, int, list[float]]] = [
    ("Skenario A: Fokus Revenue", "Prioritas tinggi pada Potensi Revenue (40%)", 1, [0.20, 0.12, 0.08, 0.40, 0.08, 0.12]),
    ("Skenario B: Fokus Efisiensi Cost", "Penekanan biaya & waktu implementasi", 1, [0.20, 0.23, 0.17, 0.20, 0.08, 0.12]),
    ("Skenario C: Bobot Merata", "Distribusi bobot identik (1/6) untuk seluruh kriteria", 1, [1.0 / 6.0] * 6),
]


def seed_data_freeze() -> dict[str, Any]:
    from app.spk_engine import calculate_ahp

    crit_codes = [c[0] for c in CRITERIA_DATA]
    n_crit = len(crit_codes)

    with db_transaction() as (_, cur):
        # Ordered DELETE FROM (child -> parent); never run ALTER TABLE ... AUTO_INCREMENT = 1 inside transaction
        cur.execute("DELETE FROM sensitivity_weights")
        cur.execute("DELETE FROM sensitivity_scenarios")
        cur.execute("DELETE FROM ahp_audits")
        cur.execute("DELETE FROM ahp_pairwise")
        cur.execute("DELETE FROM alternative_scores")
        cur.execute("DELETE FROM alternatives")
        cur.execute("DELETE FROM criteria")
        cur.execute("DELETE FROM project_config")

        # 1. project_config
        cur.executemany(
            "INSERT INTO project_config (config_key, config_value) VALUES (%s, %s)",
            PROJECT_CONFIG_DATA,
        )

        # 2. criteria
        crit_id_map: dict[str, int] = {}
        for code, name, ctype, unit, manual_weight, sort_order in CRITERIA_DATA:
            cur.execute(
                """
                INSERT INTO criteria (code, name, type, unit, manual_weight, ahp_weight, sort_order)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                """,
                (code, name, ctype, unit, float(manual_weight), 0.0, sort_order),
            )
            crit_id_map[code] = int(cur.lastrowid)

        # 3. alternatives & 4. alternative_scores
        alt_id_map: dict[str, int] = {}
        score_rows: list[tuple[int, int, float]] = []
        for code, name, source_type, rationale, scores in ALTERNATIVES_DATA:
            cur.execute(
                """
                INSERT INTO alternatives (code, name, source_type, rationale)
                VALUES (%s, %s, %s, %s)
                """,
                (code, name, source_type, rationale),
            )
            alt_id = int(cur.lastrowid)
            alt_id_map[code] = alt_id
            for c_idx, val in enumerate(scores):
                score_rows.append((alt_id, crit_id_map[crit_codes[c_idx]], float(val)))

        cur.executemany(
            """
            INSERT INTO alternative_scores (alternative_id, criterion_id, raw_value)
            VALUES (%s, %s, %s)
            """,
            score_rows,
        )

        # 5. ahp_pairwise (6x6 = 36 rows)
        matrix_a = np.ones((n_crit, n_crit), dtype=np.float64)
        pairwise_rows: list[tuple[int, int, int, int, float]] = []
        for i, row_code in enumerate(crit_codes):
            for j, col_code in enumerate(crit_codes):
                if i == j:
                    num, den = 1, 1
                elif i < j:
                    num, den = AHP_UPPER_TRIANGLE[(row_code, col_code)]
                else:
                    orig_num, orig_den = AHP_UPPER_TRIANGLE[(col_code, row_code)]
                    num, den = orig_den, orig_num
                numeric_val = float(num) / float(den)
                matrix_a[i, j] = numeric_val
                pairwise_rows.append(
                    (crit_id_map[row_code], crit_id_map[col_code], num, den, numeric_val)
                )

        cur.executemany(
            """
            INSERT INTO ahp_pairwise (criterion_row_id, criterion_col_id, numerator, denominator, numeric_value)
            VALUES (%s, %s, %s, %s, %s)
            """,
            pairwise_rows,
        )

        # 6. Compute AHP weights and insert ahp_audits
        ahp_res = calculate_ahp(matrix_a)
        for i, code in enumerate(crit_codes):
            cur.execute(
                "UPDATE criteria SET ahp_weight = %s WHERE id = %s",
                (float(ahp_res["weights"][i]), crit_id_map[code]),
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

        # 7. sensitivity_scenarios & 8. sensitivity_weights
        sw_rows: list[tuple[int, int, float]] = []
        for scen_name, desc, is_preset, weights in SENSITIVITY_SCENARIOS_DATA:
            cur.execute(
                """
                INSERT INTO sensitivity_scenarios (name, description, is_preset)
                VALUES (%s, %s, %s)
                """,
                (scen_name, desc, is_preset),
            )
            scen_id = int(cur.lastrowid)
            for c_idx, weight in enumerate(weights):
                sw_rows.append((scen_id, crit_id_map[crit_codes[c_idx]], float(weight)))

        cur.executemany(
            """
            INSERT INTO sensitivity_weights (scenario_id, criterion_id, weight)
            VALUES (%s, %s, %s)
            """,
            sw_rows,
        )

    return {
        "status": "reset",
        "message": "Data Freeze restored successfully",
        "criteria_count": len(CRITERIA_DATA),
        "alternatives_count": len(ALTERNATIVES_DATA),
        "scores_count": len(score_rows),
        "pairwise_count": len(pairwise_rows),
        "scenarios_count": len(SENSITIVITY_SCENARIOS_DATA),
        "ahp_cr": float(ahp_res["cr"]),
        "is_consistent": bool(ahp_res["is_consistent"]),
    }


def main() -> None:
    result = seed_data_freeze()
    print(
        f"Seeded spk_warungin: {result['criteria_count']} criteria, "
        f"{result['alternatives_count']} alternatives, {result['scores_count']} scores, "
        f"AHP CR={result['ahp_cr']:.10f} (consistent={result['is_consistent']})"
    )


if __name__ == "__main__":
    main()
