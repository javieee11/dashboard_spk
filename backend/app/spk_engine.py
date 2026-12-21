from __future__ import annotations

import math
from collections import Counter
from typing import Any

import numpy as np
from scipy.stats import spearmanr

METHODS_ORDER: tuple[str, ...] = ("SAW", "WP", "TOPSIS", "AHP-TOPSIS")

_STABILITY_TIE_ORDER: dict[str, int] = {
    "AHP-TOPSIS": 0,
    "WP": 1,
    "TOPSIS": 2,
    "SAW": 3,
}

RI_TABLE: dict[int, float] = {
    1: 0.0,
    2: 0.0,
    3: 0.58,
    4: 0.90,
    5: 1.12,
    6: 1.24,
    7: 1.32,
    8: 1.41,
    9: 1.45,
    10: 1.49,
    11: 1.51,
    12: 1.54,
    13: 1.56,
    14: 1.57,
    15: 1.59,
}


def _to_float64_matrix(matrix: np.ndarray | list[list[float]], allow_empty_rows: bool = False) -> np.ndarray:
    arr = np.asarray(matrix, dtype=np.float64)
    if arr.ndim != 2:
        if allow_empty_rows and arr.size == 0:
            return np.zeros((0, 0), dtype=np.float64)
        raise ValueError(f"Expected a 2D matrix, got shape {arr.shape}")
    if arr.size > 0 and not np.all(np.isfinite(arr)):
        raise ValueError("Decision matrix must contain only finite numeric values")
    return arr


def _validate_decision_inputs(
    matrix: np.ndarray | list[list[float]],
    criteria: list[dict[str, Any]],
    weights: list[float] | np.ndarray,
    alternatives: list[dict[str, Any]],
) -> tuple[np.ndarray, np.ndarray]:
    n = len(criteria)
    m = len(alternatives)
    w = np.asarray(weights, dtype=np.float64)
    if w.ndim != 1 or len(w) != n:
        raise ValueError(f"Weights length ({len(w)}) must match criteria count ({n})")
    if n > 0 and not np.all(np.isfinite(w)):
        raise ValueError("Weights must contain only finite numeric values")
    if np.any(w < 0.0):
        raise ValueError("Weights cannot be negative")

    if m == 0:
        return np.zeros((0, n), dtype=np.float64), w

    X = _to_float64_matrix(matrix)
    if X.shape != (m, n):
        raise ValueError(f"Matrix shape {X.shape} does not match ({m}, {n})")
    if X.size > 0 and np.any(X <= 0.0):
        raise ValueError("All decision matrix raw values must be strictly greater than 0")
    return X, w


def _spearman_corr(r1: list[int | float], r2: list[int | float]) -> float:
    if len(r1) < 2 or len(r2) < 2:
        return 1.0 if list(r1) == list(r2) else 0.0
    if list(r1) == list(r2):
        return 1.0
    rho = float(spearmanr(r1, r2).statistic)
    if math.isnan(rho):
        return 1.0 if list(r1) == list(r2) else 0.0
    return rho


def _sort_and_rank(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    ordered = sorted(items, key=lambda item: (-float(item["score"]), str(item["code"])))
    for idx, item in enumerate(ordered, start=1):
        item["rank"] = idx
    return ordered


def calculate_ahp(
    matrix: np.ndarray | list[list[float]],
    tol: float = 1e-5,
    max_squares: int = 5,
) -> dict[str, Any]:
    """Compute AHP priority eigenvector via iterative matrix squaring and Saaty consistency metrics."""
    if max_squares < 1:
        raise ValueError("max_squares must be at least 1")

    A = _to_float64_matrix(matrix)
    n, cols = A.shape
    if n != cols:
        raise ValueError(f"AHP pairwise matrix must be square, got {A.shape}")
    if n == 0:
        raise ValueError("AHP pairwise matrix cannot be empty")
    if np.any(A <= 0.0):
        raise ValueError("AHP pairwise matrix entries must be strictly positive")

    if n == 1:
        return {
            "weights": [1.0],
            "lambda_max": 1.0,
            "ci": 0.0,
            "ri": 0.0,
            "cr": 0.0,
            "is_consistent": True,
            "converged_iter": 1,
            "matrix_order": 1,
            "iterations": [],
        }

    row_sums_0 = np.sum(A, axis=1)
    total_0 = float(np.sum(row_sums_0))
    w_prev = row_sums_0 / total_0 if total_0 > 0.0 else np.full(n, 1.0 / n, dtype=np.float64)

    Ak = A.copy()
    iterations: list[dict[str, Any]] = []
    converged_iter: int | None = None
    w = w_prev
    max_total_iters = max(max_squares, 20)

    for k in range(1, max_total_iters + 1):
        Ak = Ak @ Ak
        mx = float(np.max(Ak))
        if mx > 1e150:
            Ak = Ak / mx

        rs = np.sum(Ak, axis=1)
        rs_sum = float(np.sum(rs))
        w_k = rs / rs_sum if rs_sum > 0.0 else np.full(n, 1.0 / n, dtype=np.float64)
        delta = float(np.max(np.abs(w_k - w_prev)))

        if k <= max_squares:
            iterations.append(
                {
                    "iter": k,
                    "power": 2**k,
                    "label": f"A^{2**k}",
                    "matrix": [[float(val) for val in row] for row in Ak],
                    "weights": [float(val) for val in w_k],
                    "delta": delta,
                }
            )

        if converged_iter is None and delta < tol:
            converged_iter = k

        w_prev = w_k
        w = w_k

        if k >= max_squares and converged_iter is not None:
            break

    if converged_iter is None:
        converged_iter = max_total_iters

    Aw = A @ w
    lambda_max = float(np.mean(Aw / w))
    ci = float((lambda_max - float(n)) / float(n - 1))
    ri = float(RI_TABLE.get(n, RI_TABLE[15]))
    cr = float(ci / ri) if ri > 0.0 else 0.0
    is_consistent = bool(cr <= 0.10)

    return {
        "weights": [float(val) for val in w],
        "lambda_max": lambda_max,
        "ci": ci,
        "ri": ri,
        "cr": cr,
        "is_consistent": is_consistent,
        "converged_iter": int(converged_iter),
        "matrix_order": int(n),
        "iterations": iterations,
    }


def calculate_saw(
    matrix: np.ndarray | list[list[float]],
    criteria: list[dict[str, Any]],
    weights: list[float] | np.ndarray,
    alternatives: list[dict[str, Any]],
) -> dict[str, Any]:
    """Simple Additive Weighting (SAW) in IEEE-754 float64."""
    X, w = _validate_decision_inputs(matrix, criteria, weights, alternatives)
    m = len(alternatives)
    n = len(criteria)

    if m == 0:
        return {
            "method": "SAW",
            "extrema": [
                {
                    "criterion_code": str(c["code"]),
                    "type": str(c["type"]).lower(),
                    "max": 0.0,
                    "min": 0.0,
                }
                for c in criteria
            ],
            "raw_matrix": [],
            "normalized_matrix": [],
            "weighted_matrix": [],
            "results": [],
        }

    R = np.zeros((m, n), dtype=np.float64)
    extrema: list[dict[str, Any]] = []

    for j, crit in enumerate(criteria):
        col = X[:, j]
        col_max = float(np.max(col))
        col_min = float(np.min(col))
        ctype = str(crit["type"]).lower()
        if ctype == "benefit":
            R[:, j] = col / col_max if col_max > 0.0 else np.zeros(m, dtype=np.float64)
        elif ctype == "cost":
            R[:, j] = col_min / col
        else:
            raise ValueError(f"Invalid criterion type '{crit['type']}' for {crit.get('code')}")

        extrema.append(
            {
                "criterion_code": str(crit["code"]),
                "type": ctype,
                "max": col_max,
                "min": col_min,
            }
        )

    W_R = R * w
    V = np.sum(W_R, axis=1)

    unsorted_results: list[dict[str, Any]] = []
    for i, alt in enumerate(alternatives):
        unsorted_results.append(
            {
                "alternative_id": alt.get("id", alt.get("alternative_id")),
                "code": str(alt["code"]),
                "name": str(alt.get("name", "")),
                "source_type": str(alt.get("source_type", "")),
                "score": float(V[i]),
            }
        )

    results = _sort_and_rank(unsorted_results)

    return {
        "method": "SAW",
        "extrema": extrema,
        "raw_matrix": [[float(val) for val in row] for row in X],
        "normalized_matrix": [[float(val) for val in row] for row in R],
        "weighted_matrix": [[float(val) for val in row] for row in W_R],
        "results": results,
    }


def calculate_wp(
    matrix: np.ndarray | list[list[float]],
    criteria: list[dict[str, Any]],
    weights: list[float] | np.ndarray,
    alternatives: list[dict[str, Any]],
) -> dict[str, Any]:
    """Weighted Product (WP) in IEEE-754 float64."""
    X, w = _validate_decision_inputs(matrix, criteria, weights, alternatives)
    m = len(alternatives)

    w_sum = float(np.sum(w))
    if w_sum > 0.0 and abs(w_sum - 1.0) > 0.0:
        w_norm = w / w_sum
    else:
        w_norm = w

    signed_w_list: list[float] = []
    for j, crit in enumerate(criteria):
        ctype = str(crit["type"]).lower()
        if ctype == "benefit":
            signed_w_list.append(float(w_norm[j]))
        elif ctype == "cost":
            signed_w_list.append(-float(w_norm[j]))
        else:
            raise ValueError(f"Invalid criterion type '{crit['type']}' for {crit.get('code')}")

    signed_w = np.asarray(signed_w_list, dtype=np.float64)

    if m == 0:
        return {
            "method": "WP",
            "signed_weights": [float(val) for val in signed_w],
            "raw_matrix": [],
            "power_matrix": [],
            "results": [],
        }

    P = np.power(X, signed_w)
    S = np.prod(P, axis=1)
    s_sum = float(np.sum(S))
    V = S / s_sum if s_sum > 0.0 else np.zeros(m, dtype=np.float64)

    unsorted_results: list[dict[str, Any]] = []
    for i, alt in enumerate(alternatives):
        unsorted_results.append(
            {
                "alternative_id": alt.get("id", alt.get("alternative_id")),
                "code": str(alt["code"]),
                "name": str(alt.get("name", "")),
                "source_type": str(alt.get("source_type", "")),
                "s_value": float(S[i]),
                "score": float(V[i]),
            }
        )

    results = _sort_and_rank(unsorted_results)

    return {
        "method": "WP",
        "signed_weights": [float(val) for val in signed_w],
        "raw_matrix": [[float(val) for val in row] for row in X],
        "power_matrix": [[float(val) for val in row] for row in P],
        "results": results,
    }


def calculate_topsis(
    matrix: np.ndarray | list[list[float]],
    criteria: list[dict[str, Any]],
    weights: list[float] | np.ndarray,
    alternatives: list[dict[str, Any]],
    method_name: str = "TOPSIS",
) -> dict[str, Any]:
    """DRY TOPSIS engine shared by TOPSIS (manual weights) and AHP-TOPSIS (AHP weights)."""
    X, w = _validate_decision_inputs(matrix, criteria, weights, alternatives)
    m = len(alternatives)
    n = len(criteria)

    if m == 0:
        return {
            "method": method_name,
            "column_norms": [0.0 for _ in range(n)],
            "raw_matrix": [],
            "normalized_matrix": [],
            "weighted_matrix": [],
            "ideal_positive": [0.0 for _ in range(n)],
            "ideal_negative": [0.0 for _ in range(n)],
            "results": [],
        }

    denom = np.sqrt(np.sum(X * X, axis=0))
    safe_denom = np.where(denom > 0.0, denom, 1.0)
    R = np.where(denom > 0.0, X / safe_denom, 0.0)
    Y = R * w

    A_plus = np.zeros(n, dtype=np.float64)
    A_minus = np.zeros(n, dtype=np.float64)
    for j, crit in enumerate(criteria):
        ctype = str(crit["type"]).lower()
        col_y = Y[:, j]
        if ctype == "benefit":
            A_plus[j] = float(np.max(col_y))
            A_minus[j] = float(np.min(col_y))
        elif ctype == "cost":
            A_plus[j] = float(np.min(col_y))
            A_minus[j] = float(np.max(col_y))
        else:
            raise ValueError(f"Invalid criterion type '{crit['type']}' for {crit.get('code')}")

    D_plus = np.sqrt(np.sum((Y - A_plus) ** 2, axis=1))
    D_minus = np.sqrt(np.sum((Y - A_minus) ** 2, axis=1))
    d_sum = D_plus + D_minus
    safe_d_sum = np.where(d_sum > 0.0, d_sum, 1.0)
    V = np.where(d_sum > 0.0, D_minus / safe_d_sum, 0.0)

    unsorted_results: list[dict[str, Any]] = []
    for i, alt in enumerate(alternatives):
        unsorted_results.append(
            {
                "alternative_id": alt.get("id", alt.get("alternative_id")),
                "code": str(alt["code"]),
                "name": str(alt.get("name", "")),
                "source_type": str(alt.get("source_type", "")),
                "d_plus": float(D_plus[i]),
                "d_minus": float(D_minus[i]),
                "score": float(V[i]),
            }
        )

    results = _sort_and_rank(unsorted_results)

    return {
        "method": method_name,
        "column_norms": [float(val) for val in denom],
        "raw_matrix": [[float(val) for val in row] for row in X],
        "normalized_matrix": [[float(val) for val in row] for row in R],
        "weighted_matrix": [[float(val) for val in row] for row in Y],
        "ideal_positive": [float(val) for val in A_plus],
        "ideal_negative": [float(val) for val in A_minus],
        "results": results,
    }


def _run_method(
    method_name: str,
    matrix: np.ndarray | list[list[float]],
    criteria: list[dict[str, Any]],
    weights: list[float] | np.ndarray,
    alternatives: list[dict[str, Any]],
) -> dict[str, Any]:
    key = method_name.strip().upper()
    if key == "SAW":
        return calculate_saw(matrix, criteria, weights, alternatives)
    if key == "WP":
        return calculate_wp(matrix, criteria, weights, alternatives)
    if key == "TOPSIS":
        return calculate_topsis(matrix, criteria, weights, alternatives, method_name="TOPSIS")
    if key == "AHP-TOPSIS":
        return calculate_topsis(matrix, criteria, weights, alternatives, method_name="AHP-TOPSIS")
    raise ValueError(f"Unsupported SPK method: {method_name}")


def calculate_comparison(
    matrix: np.ndarray | list[list[float]],
    criteria: list[dict[str, Any]],
    manual_weights: list[float] | np.ndarray,
    ahp_weights: list[float] | np.ndarray,
    alternatives: list[dict[str, Any]],
) -> dict[str, Any]:
    """Compare SAW, WP, TOPSIS, and AHP-TOPSIS side by side with 4x4 Spearman rank correlations."""
    saw_res = calculate_saw(matrix, criteria, manual_weights, alternatives)
    wp_res = calculate_wp(matrix, criteria, manual_weights, alternatives)
    topsis_res = calculate_topsis(matrix, criteria, manual_weights, alternatives, method_name="TOPSIS")
    ahp_topsis_res = calculate_topsis(matrix, criteria, ahp_weights, alternatives, method_name="AHP-TOPSIS")

    method_res_map: dict[str, dict[str, Any]] = {
        "SAW": saw_res,
        "WP": wp_res,
        "TOPSIS": topsis_res,
        "AHP-TOPSIS": ahp_topsis_res,
    }

    if len(alternatives) == 0:
        return {
            "methods_order": list(METHODS_ORDER),
            "rows": [],
            "spearman_matrix": [[1.0 if i == j else 0.0 for j in range(4)] for i in range(4)],
            "spearman_map": {
                m1: {m2: (1.0 if m1 == m2 else 0.0) for m2 in METHODS_ORDER}
                for m1 in METHODS_ORDER
            },
            "consensus_winner": None,
            "consensus_last": None,
            "top3_by_method": {m: [] for m in METHODS_ORDER},
        }

    lookup_by_method: dict[str, dict[str, dict[str, Any]]] = {
        m_name: {item["code"]: item for item in res["results"]}
        for m_name, res in method_res_map.items()
    }

    alt_codes = [str(alt["code"]) for alt in alternatives]
    rows: list[dict[str, Any]] = []
    for alt in alternatives:
        code = str(alt["code"])
        methods_payload: dict[str, dict[str, Any]] = {}
        ranks_for_alt: list[int] = []
        for m_name in METHODS_ORDER:
            entry = lookup_by_method[m_name][code]
            methods_payload[m_name] = {
                "score": float(entry["score"]),
                "rank": int(entry["rank"]),
            }
            ranks_for_alt.append(int(entry["rank"]))

        rows.append(
            {
                "alternative_id": alt.get("id", alt.get("alternative_id")),
                "code": code,
                "name": str(alt.get("name", "")),
                "source_type": str(alt.get("source_type", "")),
                "methods": methods_payload,
                "rank_spread": int(max(ranks_for_alt) - min(ranks_for_alt)),
                "avg_rank": float(sum(ranks_for_alt) / float(len(METHODS_ORDER))),
            }
        )

    rank_vectors: dict[str, list[int]] = {
        m_name: [int(lookup_by_method[m_name][code]["rank"]) for code in alt_codes]
        for m_name in METHODS_ORDER
    }

    spearman_matrix: list[list[float]] = []
    spearman_map: dict[str, dict[str, float]] = {}
    for m1 in METHODS_ORDER:
        row_vals: list[float] = []
        spearman_map[m1] = {}
        for m2 in METHODS_ORDER:
            rho = 1.0 if m1 == m2 else _spearman_corr(rank_vectors[m1], rank_vectors[m2])
            row_vals.append(float(rho))
            spearman_map[m1][m2] = float(rho)
        spearman_matrix.append(row_vals)

    # Consensus winner (#1) and last (#m)
    winners = [method_res_map[m]["results"][0] for m in METHODS_ORDER]
    winner_counts = Counter(w["code"] for w in winners)
    ahp_winner_code = winners[-1]["code"]
    top_winner_code, top_winner_count = max(
        winner_counts.items(),
        key=lambda kv: (kv[1], 1 if kv[0] == ahp_winner_code else 0, kv[0]),
    )
    winner_name = next((w["name"] for w in winners if w["code"] == top_winner_code), "")

    lasts = [method_res_map[m]["results"][-1] for m in METHODS_ORDER]
    last_counts = Counter(item["code"] for item in lasts)
    ahp_last_code = lasts[-1]["code"]
    top_last_code, top_last_count = max(
        last_counts.items(),
        key=lambda kv: (kv[1], 1 if kv[0] == ahp_last_code else 0, kv[0]),
    )
    last_name = next((item["name"] for item in lasts if item["code"] == top_last_code), "")

    top3_by_method = {
        m_name: [
            {
                "code": item["code"],
                "name": item["name"],
                "source_type": item["source_type"],
                "score": float(item["score"]),
                "rank": int(item["rank"]),
            }
            for item in method_res_map[m_name]["results"][:3]
        ]
        for m_name in METHODS_ORDER
    }

    return {
        "methods_order": list(METHODS_ORDER),
        "rows": rows,
        "spearman_matrix": spearman_matrix,
        "spearman_map": spearman_map,
        "consensus_winner": {
            "code": top_winner_code,
            "name": winner_name,
            "unanimous": len(set(w["code"] for w in winners)) == 1,
            "agreement_count": int(top_winner_count),
            "total_methods": len(METHODS_ORDER),
        },
        "consensus_last": {
            "code": top_last_code,
            "name": last_name,
            "unanimous": len(set(item["code"] for item in lasts)) == 1,
            "agreement_count": int(top_last_count),
            "total_methods": len(METHODS_ORDER),
        },
        "top3_by_method": top3_by_method,
    }


def _normalize_simulation_weights(weights: list[float] | np.ndarray, expected_len: int) -> tuple[np.ndarray, float, bool]:
    w = np.asarray(weights, dtype=np.float64)
    if w.ndim != 1 or len(w) != expected_len:
        raise ValueError(f"Expected {expected_len} weights, got {len(w)}")
    if not np.all(np.isfinite(w)):
        raise ValueError("All weights must be finite numbers")
    if np.any(w < 0.0):
        raise ValueError("Weights cannot be negative")
    total = float(np.sum(w))
    if total <= 0.0:
        raise ValueError("Sum of weights must be strictly greater than 0")
    was_normalized = abs(total - 1.0) > 1e-6
    normalized = w / total if was_normalized else w
    return normalized, total, was_normalized


def run_sensitivity(
    matrix: np.ndarray | list[list[float]],
    criteria: list[dict[str, Any]],
    base_weights: list[float] | np.ndarray,
    custom_weights: list[float] | np.ndarray,
    alternatives: list[dict[str, Any]],
    method: str = "AHP-TOPSIS",
    base_weights_by_method: dict[str, list[float] | np.ndarray] | None = None,
) -> dict[str, Any]:
    """Run weight sensitivity simulation against baseline rankings."""
    norm_method = method.strip().upper()
    if norm_method not in METHODS_ORDER:
        raise ValueError(f"Unsupported SPK method '{method}'. Expected one of {METHODS_ORDER}")

    n = len(criteria)
    norm_base, _, _ = _normalize_simulation_weights(base_weights, n)
    norm_custom, total_before, was_normalized = _normalize_simulation_weights(custom_weights, n)

    if len(alternatives) == 0:
        empty_summary = {
            m_name: {
                "changed_count": 0,
                "spearman_rho": 1.0,
                "winner_changed": False,
                "baseline_winner": None,
                "new_winner": None,
            }
            for m_name in METHODS_ORDER
        }
        stability_ranking = sorted(
            [
                {
                    "method": m_name,
                    "changed_count": 0,
                    "spearman_rho": 1.0,
                    "winner_changed": False,
                }
                for m_name in METHODS_ORDER
            ],
            key=lambda item: (
                -round(float(item["spearman_rho"]), 9),
                int(item["changed_count"]),
                1 if item["winner_changed"] else 0,
                _STABILITY_TIE_ORDER.get(item["method"], 99),
            ),
        )
        return {
            "method": norm_method,
            "input_weights": [float(x) for x in np.asarray(custom_weights, dtype=np.float64)],
            "normalized_weights": [float(x) for x in norm_custom],
            "was_normalized": was_normalized,
            "weights_sum_before_norm": total_before,
            "rows": [],
            "changed_count": 0,
            "total_alternatives": 0,
            "spearman_rho": 1.0,
            "winner_changed": False,
            "baseline_winner": None,
            "new_winner": None,
            "all_methods_summary": empty_summary,
            "most_stable_method": stability_ranking[0]["method"],
            "stability_ranking": stability_ranking,
            "stability_conclusion": "Tidak ada alternatif untuk dievaluasi.",
        }

    alt_codes = [str(alt["code"]) for alt in alternatives]

    def _compare_single(m_name: str, bw: np.ndarray) -> tuple[list[dict[str, Any]], dict[str, Any]]:
        base_res = _run_method(m_name, matrix, criteria, bw, alternatives)
        sim_res = _run_method(m_name, matrix, criteria, norm_custom, alternatives)

        base_map = {item["code"]: item for item in base_res["results"]}
        sim_map = {item["code"]: item for item in sim_res["results"]}

        comp_rows: list[dict[str, Any]] = []
        for item in sim_res["results"]:
            code = item["code"]
            b = base_map[code]
            b_rank = int(b["rank"])
            n_rank = int(item["rank"])
            b_score = float(b["score"])
            n_score = float(item["score"])
            comp_rows.append(
                {
                    "alternative_id": item.get("alternative_id"),
                    "code": code,
                    "name": item["name"],
                    "source_type": item.get("source_type", ""),
                    "baseline_rank": b_rank,
                    "new_rank": n_rank,
                    "rank_delta": b_rank - n_rank,
                    "baseline_score": b_score,
                    "new_score": n_score,
                    "score_delta": n_score - b_score,
                }
            )

        base_ranks_vec = [int(base_map[c]["rank"]) for c in alt_codes]
        new_ranks_vec = [int(sim_map[c]["rank"]) for c in alt_codes]
        changed_count = sum(1 for c in alt_codes if base_map[c]["rank"] != sim_map[c]["rank"])
        rho = _spearman_corr(base_ranks_vec, new_ranks_vec)
        base_winner = base_res["results"][0]["code"]
        new_winner = sim_res["results"][0]["code"]
        summary = {
            "changed_count": int(changed_count),
            "spearman_rho": float(rho),
            "winner_changed": bool(base_winner != new_winner),
            "baseline_winner": base_winner,
            "new_winner": new_winner,
        }
        return comp_rows, summary

    all_methods_summary: dict[str, dict[str, Any]] = {}
    chosen_rows: list[dict[str, Any]] = []
    chosen_summary: dict[str, Any] = {}

    for m_name in METHODS_ORDER:
        if base_weights_by_method and m_name in base_weights_by_method:
            bw_m, _, _ = _normalize_simulation_weights(base_weights_by_method[m_name], n)
        else:
            bw_m = norm_base
        m_rows, m_summary = _compare_single(m_name, bw_m)
        all_methods_summary[m_name] = m_summary
        if m_name == norm_method:
            chosen_rows = m_rows
            chosen_summary = m_summary

    stability_ranking = sorted(
        [
            {
                "method": m_name,
                "changed_count": int(all_methods_summary[m_name]["changed_count"]),
                "spearman_rho": float(all_methods_summary[m_name]["spearman_rho"]),
                "winner_changed": bool(all_methods_summary[m_name]["winner_changed"]),
            }
            for m_name in METHODS_ORDER
        ],
        key=lambda item: (
            -round(float(item["spearman_rho"]), 9),
            int(item["changed_count"]),
            1 if item["winner_changed"] else 0,
            _STABILITY_TIE_ORDER.get(item["method"], 99),
        ),
    )

    top_item = stability_ranking[0]
    most_stable_method = str(top_item["method"])
    top_key = (
        round(float(top_item["spearman_rho"]), 9),
        int(top_item["changed_count"]),
        bool(top_item["winner_changed"]),
    )
    co_tied_methods = [
        str(item["method"])
        for item in stability_ranking[1:]
        if (
            round(float(item["spearman_rho"]), 9),
            int(item["changed_count"]),
            bool(item["winner_changed"]),
        )
        == top_key
    ]

    top_summary = all_methods_summary[most_stable_method]
    total_alts = len(alternatives)
    if top_summary["winner_changed"]:
        winner_note = f"Pemenang #1 bergeser {top_summary['baseline_winner']} -> {top_summary['new_winner']}"
    else:
        winner_note = f"Pemenang #1 tetap {top_summary['new_winner']}"

    tie_note = f" (setara/seri dengan {', '.join(co_tied_methods)})" if co_tied_methods else ""
    stability_conclusion = (
        f"Metode paling stabil pada skenario aktif adalah {most_stable_method}{tie_note} "
        f"dengan Spearman ρ = {float(top_item['spearman_rho']):.4f} dan "
        f"{int(top_item['changed_count'])}/{total_alts} perubahan peringkat ({winner_note})."
    )

    return {
        "method": norm_method,
        "input_weights": [float(x) for x in np.asarray(custom_weights, dtype=np.float64)],
        "normalized_weights": [float(x) for x in norm_custom],
        "was_normalized": was_normalized,
        "weights_sum_before_norm": total_before,
        "rows": chosen_rows,
        "changed_count": chosen_summary["changed_count"],
        "total_alternatives": total_alts,
        "spearman_rho": chosen_summary["spearman_rho"],
        "winner_changed": chosen_summary["winner_changed"],
        "baseline_winner": chosen_summary["baseline_winner"],
        "new_winner": chosen_summary["new_winner"],
        "all_methods_summary": all_methods_summary,
        "most_stable_method": most_stable_method,
        "stability_ranking": stability_ranking,
        "stability_conclusion": stability_conclusion,
    }


def run_rank_reversal(
    matrix: np.ndarray | list[list[float]],
    criteria: list[dict[str, Any]],
    manual_weights: list[float] | np.ndarray,
    ahp_weights: list[float] | np.ndarray,
    alternatives: list[dict[str, Any]],
    excluded_code: str = "A05",
) -> dict[str, Any]:
    """Evaluate rank reversal stability across all 4 methods when excluding an alternative."""
    if len(alternatives) < 3:
        raise ValueError("At least 3 alternatives are required for rank reversal analysis")

    X = _to_float64_matrix(matrix)
    if X.shape != (len(alternatives), len(criteria)):
        raise ValueError(f"Matrix shape {X.shape} does not match ({len(alternatives)}, {len(criteria)})")

    excl_idx: int | None = None
    for idx, alt in enumerate(alternatives):
        if str(alt["code"]) == excluded_code:
            excl_idx = idx
            break
    if excl_idx is None:
        raise ValueError(f"Alternative '{excluded_code}' not found")

    excluded_name = str(alternatives[excl_idx].get("name", ""))
    sub_alts = [alt for i, alt in enumerate(alternatives) if i != excl_idx]
    sub_matrix = np.delete(X, excl_idx, axis=0)
    remaining_codes = [str(alt["code"]) for alt in sub_alts]

    method_weights: dict[str, list[float] | np.ndarray] = {
        "SAW": manual_weights,
        "WP": manual_weights,
        "TOPSIS": manual_weights,
        "AHP-TOPSIS": ahp_weights,
    }

    methods_out: dict[str, dict[str, Any]] = {}
    for m_name in METHODS_ORDER:
        w = method_weights[m_name]
        base_res = _run_method(m_name, X, criteria, w, alternatives)
        sub_res = _run_method(m_name, sub_matrix, criteria, w, sub_alts)

        # Re-index baseline excluding excluded_code -> 1..(m-1)
        filtered_base = [item for item in base_res["results"] if item["code"] != excluded_code]
        baseline_sub_rank: dict[str, int] = {
            item["code"]: idx for idx, item in enumerate(filtered_base, start=1)
        }
        orig_rank: dict[str, int] = {item["code"]: int(item["rank"]) for item in base_res["results"]}
        base_score: dict[str, float] = {item["code"]: float(item["score"]) for item in base_res["results"]}

        sub_map = {item["code"]: item for item in sub_res["results"]}
        new_rank: dict[str, int] = {code: int(sub_map[code]["rank"]) for code in remaining_codes}

        rank_changes = sum(1 for c in remaining_codes if baseline_sub_rank[c] != new_rank[c])
        rho = _spearman_corr(
            [baseline_sub_rank[c] for c in remaining_codes],
            [new_rank[c] for c in remaining_codes],
        )

        rows_out: list[dict[str, Any]] = []
        for item in sub_res["results"]:
            code = item["code"]
            b_sub = baseline_sub_rank[code]
            n_rank = int(item["rank"])
            rows_out.append(
                {
                    "code": code,
                    "name": item["name"],
                    "original_rank": orig_rank[code],
                    "baseline_sub_rank": b_sub,
                    "new_rank": n_rank,
                    "rank_delta": b_sub - n_rank,
                    "changed": b_sub != n_rank,
                    "baseline_score": base_score[code],
                    "new_score": float(item["score"]),
                }
            )

        methods_out[m_name] = {
            "rank_changes": int(rank_changes),
            "total_remaining": len(sub_alts),
            "spearman_rho": float(rho),
            "rows": rows_out,
        }

    return {
        "excluded_code": excluded_code,
        "excluded_name": excluded_name,
        "remaining_count": len(sub_alts),
        "methods": methods_out,
    }


def allocate_roadmap(
    ranked_items: list[dict[str, Any]],
    budget_limit: float,
    capacity_weeks: float,
    mode: str = "constraint",
) -> dict[str, Any]:
    """Allocate ranked alternatives into Q1, Q2, Q3, and Backlog under constraint-based or rigid mode."""
    if not math.isfinite(budget_limit) or budget_limit <= 0.0:
        raise ValueError("budget_limit must be finite and greater than 0")
    if not math.isfinite(capacity_weeks) or capacity_weeks <= 0.0:
        raise ValueError("capacity_weeks must be finite and greater than 0")

    norm_mode = mode.strip().lower()
    if norm_mode not in ("constraint", "rigid"):
        raise ValueError(f"Unsupported roadmap mode '{mode}'. Expected 'constraint' or 'rigid'")

    normalized_items: list[dict[str, Any]] = []
    for idx, raw_item in enumerate(ranked_items, start=1):
        scores = raw_item.get("scores") or {}
        cost_val = raw_item["cost"] if "cost" in raw_item else scores.get("C2", 0.0)
        weeks_val = raw_item["weeks"] if "weeks" in raw_item else scores.get("C3", 0.0)
        normalized_items.append(
            {
                "code": str(raw_item["code"]),
                "name": str(raw_item.get("name", "")),
                "source_type": str(raw_item.get("source_type", "")),
                "rank": int(raw_item.get("rank", idx)),
                "score": float(raw_item.get("score", 0.0)),
                "cost": float(cost_val),
                "weeks": float(weeks_val),
            }
        )

    sorted_items = sorted(normalized_items, key=lambda it: (it["rank"], it["code"]))
    buckets: dict[str, list[dict[str, Any]]] = {"Q1": [], "Q2": [], "Q3": [], "Backlog": []}

    if norm_mode == "constraint":
        rem_budget = {"Q1": float(budget_limit), "Q2": float(budget_limit), "Q3": float(budget_limit)}
        rem_weeks = {"Q1": float(capacity_weeks), "Q2": float(capacity_weeks), "Q3": float(capacity_weeks)}
        eps = 1e-9
        for item in sorted_items:
            placed = False
            for q in ("Q1", "Q2", "Q3"):
                if rem_budget[q] + eps >= item["cost"] and rem_weeks[q] + eps >= item["weeks"]:
                    buckets[q].append(item)
                    rem_budget[q] -= item["cost"]
                    rem_weeks[q] -= item["weeks"]
                    placed = True
                    break
            if not placed:
                buckets["Backlog"].append(item)
    else:
        for item in sorted_items:
            r = item["rank"]
            if 1 <= r <= 5:
                buckets["Q1"].append(item)
            elif 6 <= r <= 10:
                buckets["Q2"].append(item)
            elif 11 <= r <= 15:
                buckets["Q3"].append(item)
            else:
                buckets["Backlog"].append(item)

    quarters: list[dict[str, Any]] = []
    for q in ("Q1", "Q2", "Q3", "Backlog"):
        q_items = buckets[q]
        total_cost = float(sum(it["cost"] for it in q_items))
        total_weeks = float(sum(it["weeks"] for it in q_items))

        if q == "Backlog":
            over_budget = False
            over_capacity = False
            flags = ["BACKLOG"] if q_items else []
            status = "BACKLOG"
        else:
            over_budget = bool(total_cost > float(budget_limit) + 1e-9)
            over_capacity = bool(total_weeks > float(capacity_weeks) + 1e-9)
            flags = []
            if over_budget:
                flags.append("OVER BUDGET")
            if over_capacity:
                flags.append("OVER CAPACITY")
            if over_budget and over_capacity:
                status = "OVER BUDGET & CAPACITY"
            elif over_budget:
                status = "OVER BUDGET"
            elif over_capacity:
                status = "OVER CAPACITY"
            else:
                status = "OK"

        quarters.append(
            {
                "quarter": q,
                "items": q_items,
                "total_cost": total_cost,
                "total_weeks": total_weeks,
                "budget_limit": float(budget_limit),
                "capacity_weeks": float(capacity_weeks),
                "over_budget": over_budget,
                "over_capacity": over_capacity,
                "flags": flags,
                "status": status,
            }
        )

    return {
        "mode": norm_mode,
        "quarters": quarters,
    }
