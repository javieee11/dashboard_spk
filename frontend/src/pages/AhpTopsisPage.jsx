import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Loader2,
  Minus,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { extractApiError, getAhpTopsis } from '../api/client';
import { useAppContext } from '../components/SidebarLayout';
import MatrixTable from '../components/MatrixTable';
import RankingTable from '../components/RankingTable';
import ScoreCell from '../components/ScoreCell';

export default function AhpTopsisPage() {
  const { refreshVersion } = useAppContext();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadAhpTopsis = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getAhpTopsis();
      setData(res);
    } catch (err) {
      setError(extractApiError(err, 'Gagal memuat perhitungan metode AHP-TOPSIS.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAhpTopsis();
  }, [loadAhpTopsis, refreshVersion]);

  const criteria = data?.criteria ?? [];
  const weightsUsed = data?.weights_used ?? [];
  const columnNorms = data?.column_norms ?? [];
  const idealPositive = data?.ideal_positive ?? [];
  const idealNegative = data?.ideal_negative ?? [];
  const rawMatrix = data?.raw_matrix ?? [];
  const normalizedMatrix = data?.normalized_matrix ?? [];
  const weightedMatrix = data?.weighted_matrix ?? [];
  const results = data?.results ?? [];
  const ahpAudit = data?.ahp_audit ?? { cr: 0, is_consistent: true };
  const rankDeltaList = data?.rank_delta_vs_topsis ?? [];

  const crVal = Number(ahpAudit?.cr ?? 0);
  const isConsistent = Boolean(ahpAudit?.is_consistent ?? crVal <= 0.1);

  const sortedByCode = useMemo(
    () =>
      [...results].sort((a, b) =>
        a.code < b.code ? -1 : a.code > b.code ? 1 : 0
      ),
    [results]
  );

  const upwardMovers = useMemo(
    () => rankDeltaList.filter((item) => Number(item.delta) > 0),
    [rankDeltaList]
  );

  const rawColumns = useMemo(
    () =>
      criteria.map((c) => ({
        key: c.code,
        label: c.code,
        subLabel: c.unit,
        badge: {
          variant: c.type === 'benefit' ? 'benefit' : 'cost',
          text: c.type === 'benefit' ? 'Benefit' : 'Cost',
        },
        integer: true,
      })),
    [criteria]
  );

  const rawRows = useMemo(
    () =>
      sortedByCode.map((alt, idx) => ({
        id: alt.alternative_id ?? alt.code,
        code: alt.code,
        name: alt.name,
        values: rawMatrix[idx] ?? [],
      })),
    [sortedByCode, rawMatrix]
  );

  const rawFooterRows = useMemo(() => {
    if (sortedByCode.length === 0 || columnNorms.length === 0) return [];
    return [
      {
        label: '√Σx² (Norma)',
        subLabel: 'Pembagi Euclidean',
        variant: 'positive',
        decimals: 4,
        integer: false,
        values: columnNorms,
      },
    ];
  }, [sortedByCode.length, columnNorms]);

  const normColumns = useMemo(
    () =>
      criteria.map((c) => ({
        key: c.code,
        label: c.code,
        subLabel: 'xij / √Σx²',
        badge: {
          variant: c.type === 'benefit' ? 'benefit' : 'cost',
          text: c.type === 'benefit' ? 'Benefit' : 'Cost',
        },
        decimals: 4,
      })),
    [criteria]
  );

  const normRows = useMemo(
    () =>
      sortedByCode.map((alt, idx) => ({
        id: alt.alternative_id ?? alt.code,
        code: alt.code,
        name: alt.name,
        values: normalizedMatrix[idx] ?? [],
      })),
    [sortedByCode, normalizedMatrix]
  );

  const weightedColumns = useMemo(
    () =>
      criteria.map((c, idx) => ({
        key: c.code,
        label: c.code,
        subLabel: `w_AHP = ${Number(weightsUsed[idx] ?? 0).toFixed(4)}`,
        badge: {
          variant: c.type === 'benefit' ? 'benefit' : 'cost',
          text: c.type === 'benefit' ? 'Benefit' : 'Cost',
        },
        decimals: 4,
      })),
    [criteria, weightsUsed]
  );

  const weightedRows = useMemo(
    () =>
      sortedByCode.map((alt, idx) => ({
        id: alt.alternative_id ?? alt.code,
        code: alt.code,
        name: alt.name,
        values: weightedMatrix[idx] ?? [],
      })),
    [sortedByCode, weightedMatrix]
  );

  const weightedFooterRows = useMemo(() => {
    if (sortedByCode.length === 0) return [];
    return [
      {
        label: 'A+ (Ideal Positif)',
        subLabel: 'Max Benefit / Min Cost',
        variant: 'positive',
        decimals: 4,
        values: idealPositive,
      },
      {
        label: 'A- (Ideal Negatif)',
        subLabel: 'Min Benefit / Max Cost',
        variant: 'negative',
        decimals: 4,
        values: idealNegative,
      },
    ];
  }, [sortedByCode.length, idealPositive, idealNegative]);

  const distanceColumns = useMemo(
    () => [
      { key: 'd_plus', label: 'Jarak Di+', subLabel: 'Ke Solusi Ideal A+', decimals: 4 },
      { key: 'd_minus', label: 'Jarak Di-', subLabel: 'Ke Solusi Ideal A-', decimals: 4 },
      { key: 'd_total', label: 'Di+ + Di-', subLabel: 'Total Jarak', decimals: 4 },
      { key: 'score', label: 'Preferensi (Vi)', subLabel: 'Di- / (Di+ + Di-)', decimals: 4, highlight: true },
    ],
    []
  );

  const distanceRows = useMemo(
    () =>
      sortedByCode.map((alt) => ({
        id: alt.alternative_id ?? alt.code,
        code: alt.code,
        name: alt.name,
        d_plus: alt.d_plus,
        d_minus: alt.d_minus,
        d_total: Number(alt.d_plus || 0) + Number(alt.d_minus || 0),
        score: alt.score,
      })),
    [sortedByCode]
  );

  const renderDeltaBadge = (delta) => {
    const val = Number(delta || 0);
    if (val > 0) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#50E3C2] text-[#2C3E50] font-bold text-xs tabular-nums">
          <ArrowUpRight className="w-3.5 h-3.5 stroke-[2.5]" />
          +{val}
        </span>
      );
    }
    if (val < 0) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FFC107]/25 text-[#F39C12] border border-[#F39C12]/40 font-semibold text-xs tabular-nums">
          <ArrowDownRight className="w-3.5 h-3.5" />
          {val}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#F5F5F5] text-[#333333]/70 border border-[#E8E8E8] text-xs tabular-nums">
        <Minus className="w-3 h-3" />
        0
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-[#D9E3F0] text-[#2C3E50] border border-[#4A90E2]/25">
            <Sparkles className="w-3.5 h-3.5 text-[#2980B9]" />
            Phase 2 — Design · Hybrid AHP-TOPSIS
          </span>
          <h1 className="mt-2 text-2xl font-bold text-[#2C3E50] tracking-tight">
            Metode Hybrid AHP-TOPSIS
          </h1>
          <p className="mt-1 text-sm text-[#333333]/75">
            Menggabungkan pembobotan objektif eigenvector AHP (Saaty pairwise) dengan pemeringkatan jarak solusi ideal TOPSIS.
          </p>
        </div>

        <button
          type="button"
          onClick={loadAhpTopsis}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#D9E3F0] text-[#2C3E50] border border-[#4A90E2]/30 hover:bg-[#4A90E2] hover:text-white disabled:opacity-60 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Muat Ulang</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/40 px-4 py-3 flex items-center justify-between gap-3 text-sm text-[#B91C1C]">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadAhpTopsis}
            className="px-3 py-1 rounded-md text-xs font-semibold bg-[#DC2626] text-white hover:brightness-110"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="rounded-xl bg-white border border-[#E8E8E8] shadow-sm p-12 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-[#4A90E2]" />
          <p className="text-sm text-[#333333]/75">Menghitung Hybrid AHP-TOPSIS dan perbandingan peringkat...</p>
        </div>
      ) : (
        <>
          {/* AHP Weight Notice Banner with CR Badge */}
          <section
            className={`rounded-xl bg-white border shadow-sm p-4 sm:p-5 space-y-3 ${
              isConsistent ? 'border-[#4A90E2]/45' : 'border-[#DC2626]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div
                  className={`p-2 rounded-lg shrink-0 ${
                    isConsistent
                      ? 'bg-[#50E3C2] text-[#2C3E50]'
                      : 'bg-[#DC2626] text-white'
                  }`}
                >
                  {isConsistent ? (
                    <CheckCircle2 className="w-4 h-4 stroke-[2.5]" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 stroke-[2.5]" />
                  )}
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[#2C3E50]">
                    Menggunakan Bobot Eigenvector AHP (Phase 2 — Pembobotan AHP)
                  </h2>
                  <p className="mt-0.5 text-xs text-[#333333]/75">
                    Bobot diturunkan dari matriks perbandingan berpasangan 6×6 melalui metode <code className="text-[#2C3E50] font-semibold">Matrix Squaring</code>.{' '}
                    <Link to="/ahp" className="text-[#2980B9] font-semibold hover:underline">
                      Ubah Matriks AHP →
                    </Link>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span
                  title={`Consistency Ratio = ${crVal.toFixed(10)}`}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold tabular-nums ${
                    isConsistent
                      ? 'bg-[#50E3C2] text-[#2C3E50]'
                      : 'bg-[#DC2626] text-white'
                  }`}
                >
                  {isConsistent ? (
                    <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.5]" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 stroke-[2.5]" />
                  )}
                  CR = {crVal.toFixed(4)} ({isConsistent ? 'Konsisten ≤ 0.10' : 'Tidak Konsisten > 0.10'})
                </span>
              </div>
            </div>

            {!isConsistent && (
              <div className="rounded-lg bg-[#DC2626]/10 border border-[#DC2626]/40 px-3.5 py-2 text-xs text-[#B91C1C]">
                Peringatan Saaty: Nilai Consistency Ratio (CR = {crVal.toFixed(4)}) melebihi ambang batas 0.10. Tinjau ulang matriks pairwise pada halaman Pembobotan AHP.
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {criteria.map((c, idx) => (
                <div
                  key={c.id ?? c.code}
                  className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#F5F5F5] border border-[#E8E8E8] text-xs"
                >
                  <span className="font-mono font-bold text-[#2980B9]">{c.code}</span>
                  <span className="text-[#333333]/75">{c.name}:</span>
                  <ScoreCell value={weightsUsed[idx]} decimals={4} highlight />
                </div>
              ))}
            </div>
          </section>

          {/* Rank Delta Comparison Table vs Manual TOPSIS */}
          <section className="rounded-xl bg-white border border-[#E8E8E8] shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E8E8E8] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-[#D9E3F0] text-[#2C3E50] border border-[#4A90E2]/25">
                    Analisis Pergeseran
                  </span>
                  <h2 className="text-base font-semibold text-[#2C3E50] tracking-tight">
                    Perbandingan Rank Delta: AHP-TOPSIS vs TOPSIS Manual
                  </h2>
                </div>
                <p className="mt-1 text-xs text-[#333333]/75">
                  Delta positif (+N) menunjukkan kenaikan peringkat saat bobot subjektif manual digantikan bobot eigenvector AHP.
                </p>
              </div>

              {upwardMovers.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  {upwardMovers.slice(0, 3).map((m) => (
                    <span
                      key={m.code}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#D9E3F0]/60 border border-[#4A90E2]/30 text-xs text-[#2C3E50] tabular-nums"
                    >
                      <span className="font-mono font-bold text-[#2980B9]">{m.code}</span>
                      <span>
                        #{m.topsis_rank} → #{m.ahp_topsis_rank}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-[#50E3C2] text-[#2C3E50] font-bold text-[10px]">
                        +{m.delta}
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {rankDeltaList.length === 0 ? (
              <div className="px-5 py-8 text-center text-sm text-[#333333]/70">
                Belum ada data perbandingan peringkat.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="bg-[#2C3E50] text-white">
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider border-b border-white/10">
                        Kode
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider border-b border-white/10 min-w-[200px]">
                        Alternatif Fitur
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider border-b border-white/10">
                        Rank TOPSIS Manual
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider border-b border-white/10">
                        Rank AHP-TOPSIS
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider border-b border-white/10">
                        Delta Peringkat
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8E8E8]">
                    {rankDeltaList.map((row) => {
                      const isBoosted = Number(row.delta) > 0;
                      return (
                        <tr
                          key={row.code}
                          className={`transition-colors ${
                            isBoosted
                              ? 'bg-[#D9E3F0]/35 hover:bg-[#D9E3F0]/55'
                              : 'hover:bg-[#D9E3F0]/25'
                          }`}
                        >
                          <td className="px-4 py-2.5 font-mono text-xs font-bold text-[#2980B9] whitespace-nowrap">
                            {row.code}
                          </td>
                          <td className="px-4 py-2.5 text-sm text-[#2C3E50] font-medium">
                            {row.name}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums text-xs text-[#333333]/75">
                            #{row.topsis_rank}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums text-xs font-semibold text-[#2C3E50]">
                            {row.ahp_topsis_rank === 1 ? (
                              <span className="inline-flex px-2 py-0.5 rounded bg-[#FFC107] text-[#2C3E50] font-bold">
                                #1
                              </span>
                            ) : (
                              `#${row.ahp_topsis_rank}`
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            {renderDeltaBadge(row.delta)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* All 5 TOPSIS Calculation Blocks */}
          <MatrixTable
            badge="Blok 1"
            title="Matriks Keputusan Awal (X) & Norma Kolom (√Σx²)"
            subtitle="Matriks keputusan awal beserta pembagi Euclidean √Σx²."
            columns={rawColumns}
            rows={rawRows}
            footerRows={rawFooterRows}
            integer
          />

          <MatrixTable
            badge="Blok 2"
            title="Matriks Ternormalisasi Euclidean (R)"
            subtitle="Setiap elemen xij dibagi dengan norma kolom √Σx²."
            columns={normColumns}
            rows={normRows}
            decimals={4}
          />

          <MatrixTable
            badge="Blok 3"
            title="Matriks Terbobot AHP (Y) & Solusi Ideal (A+, A-)"
            subtitle="Perkalian bobot eigenvector AHP terhadap matriks ternormalisasi R beserta solusi ideal A+ dan A-."
            columns={weightedColumns}
            rows={weightedRows}
            footerRows={weightedFooterRows}
            decimals={4}
          />

          <MatrixTable
            badge="Blok 4"
            title="Jarak Solusi Ideal (Di+, Di-) & Koefisien Kedekatan (Vi)"
            subtitle="Jarak Euclidean masing-masing alternatif (A01–A15) menuju A+ dan A-."
            columns={distanceColumns}
            rows={distanceRows}
            decimals={4}
          />

          <RankingTable
            badge="Blok 5"
            title="Peringkat Akhir Metode Hybrid AHP-TOPSIS"
            subtitle="Peringkat final menggunakan bobot konsisten AHP dan jarak solusi ideal TOPSIS."
            results={results}
            scoreLabel="Kedekatan (Vi)"
            scoreKey="score"
            decimals={4}
            extraColumns={[
              { key: 'd_plus', label: 'Di+', decimals: 4 },
              { key: 'd_minus', label: 'Di-', decimals: 4 },
            ]}
          />
        </>
      )}
    </div>
  );
}
