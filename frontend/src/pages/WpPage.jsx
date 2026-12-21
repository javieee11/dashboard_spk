import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Info,
  Loader2,
  RefreshCw,
  Sigma,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { extractApiError, getWp } from '../api/client';
import { useAppContext } from '../components/SidebarLayout';
import MatrixTable from '../components/MatrixTable';
import RankingTable from '../components/RankingTable';
import ScoreCell from '../components/ScoreCell';

export default function WpPage() {
  const { refreshVersion } = useAppContext();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadWp = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getWp();
      setData(res);
    } catch (err) {
      setError(extractApiError(err, 'Gagal memuat perhitungan metode WP.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWp();
  }, [loadWp, refreshVersion]);

  const criteria = data?.criteria ?? [];
  const signedWeights = data?.signed_weights ?? [];
  const results = data?.results ?? [];
  const rawMatrix = data?.raw_matrix ?? [];
  const powerMatrix = data?.power_matrix ?? [];

  // Backend matrices (raw_matrix, power_matrix) align with alternatives sorted by code ASC
  const sortedByCode = useMemo(
    () =>
      [...results].sort((a, b) =>
        a.code < b.code ? -1 : a.code > b.code ? 1 : 0
      ),
    [results]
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

  const powerColumns = useMemo(() => {
    const critCols = criteria.map((c, idx) => {
      const sw = signedWeights[idx] ?? 0;
      const signPrefix = sw >= 0 ? '+' : '';
      return {
        key: c.code,
        label: `${c.code}^Wj`,
        subLabel: `Wj = ${signPrefix}${Number(sw).toFixed(4)}`,
        badge: {
          variant: c.type === 'benefit' ? 'benefit' : 'cost',
          text: c.type === 'benefit' ? '+' : '-',
        },
        decimals: 4,
      };
    });
    return [
      ...critCols,
      {
        key: 's_value',
        label: 'Vektor Si',
        subLabel: 'Π (xij^Wj)',
        decimals: 4,
      },
      {
        key: 'score',
        label: 'Skor Vi',
        subLabel: 'Si / ΣSi',
        decimals: 4,
        highlight: true,
      },
    ];
  }, [criteria, signedWeights]);

  const powerRows = useMemo(
    () =>
      sortedByCode.map((alt, idx) => {
        const scoresMap = {};
        criteria.forEach((c, cIdx) => {
          scoresMap[c.code] = powerMatrix[idx]?.[cIdx];
        });
        return {
          id: alt.alternative_id ?? alt.code,
          code: alt.code,
          name: alt.name,
          scores: scoresMap,
          s_value: alt.s_value,
          score: alt.score,
        };
      }),
    [sortedByCode, criteria, powerMatrix]
  );

  const totalS = useMemo(
    () => results.reduce((acc, item) => acc + Number(item.s_value || 0), 0),
    [results]
  );

  const totalV = useMemo(
    () => results.reduce((acc, item) => acc + Number(item.score || 0), 0),
    [results]
  );

  const powerFooterRows = useMemo(() => {
    if (sortedByCode.length === 0) return [];
    const values = {};
    criteria.forEach((c) => {
      values[c.code] = null;
    });
    values.s_value = totalS;
    values.score = totalV;
    return [
      {
        label: 'Total (Σ)',
        subLabel: 'Jumlah Si & Vi',
        variant: 'positive',
        decimals: 4,
        values,
      },
    ];
  }, [sortedByCode.length, criteria, totalS, totalV]);

  const winner = results[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-[#D9E3F0] text-[#2C3E50] border border-[#4A90E2]/25">
            <Sigma className="w-3.5 h-3.5 text-[#2980B9]" />
            Phase 2 — Design · Weighted Product
          </span>
          <h1 className="mt-2 text-2xl font-bold text-[#2C3E50] tracking-tight">
            Metode Weighted Product (WP)
          </h1>
          <p className="mt-1 text-sm text-[#333333]/75">
            Model perkalian eksponensial dengan pangkat bertanda (+Benefit / -Cost) menggunakan bobot manual dan ketahanan terhadap rank reversal (IIA).
          </p>
        </div>

        <button
          type="button"
          onClick={loadWp}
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
            onClick={loadWp}
            className="px-3 py-1 rounded-md text-xs font-semibold bg-[#DC2626] text-white hover:brightness-110"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="rounded-xl bg-white border border-[#E8E8E8] shadow-sm p-12 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-[#4A90E2]" />
          <p className="text-sm text-[#333333]/75">Menghitung vektor Si dan preferensi Vi metode WP...</p>
        </div>
      ) : (
        <>
          {/* Formula & Signed Weights Card */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <section className="lg:col-span-5 rounded-xl bg-white border border-[#E8E8E8] shadow-sm p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#2C3E50]">
                <Info className="w-4 h-4 text-[#4A90E2]" />
                <span>Formulasi Matematis WP (float64)</span>
              </div>
              <div className="rounded-lg bg-[#F5F5F5] border border-[#E8E8E8] p-3.5 font-mono text-xs text-[#2C3E50] space-y-2 tabular-nums">
                <div>
                  <span className="text-[#2980B9] font-semibold">1. Bobot Bertanda:</span>{' '}
                  W<sub>j</sub> = +w<sub>j</sub> (Benefit), W<sub>j</sub> = -w<sub>j</sub> (Cost)
                </div>
                <div>
                  <span className="text-[#2980B9] font-semibold">2. Vektor S:</span>{' '}
                  S<sub>i</sub> = ∏<sub>j=1..n</sub> (x<sub>ij</sub>)<sup>W<sub>j</sub></sup>
                </div>
                <div>
                  <span className="text-[#2980B9] font-semibold">3. Preferensi Relatif:</span>{' '}
                  V<sub>i</sub> = S<sub>i</sub> / Σ<sub>k=1..m</sub> S<sub>k</sub>
                </div>
              </div>
              {winner && (
                <div className="rounded-lg bg-[#D9E3F0]/50 border border-[#4A90E2]/35 px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <span className="text-xs text-[#2C3E50]/80 font-medium">Prioritas #1 WP:</span>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="px-2 py-0.5 rounded bg-[#FFC107] text-[#2C3E50] font-bold">
                      {winner.code}
                    </span>
                    <span className="font-semibold text-[#2C3E50] truncate max-w-[160px]">
                      {winner.name}
                    </span>
                    <ScoreCell value={winner.score} decimals={4} highlight />
                  </div>
                </div>
              )}
            </section>

            {/* Signed Weights Badges */}
            <section className="lg:col-span-7 rounded-xl bg-white border border-[#E8E8E8] shadow-sm p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#2C3E50]">
                  Eksponen Bobot Bertanda (W<sub>j</sub>) · Bobot Manual
                </h2>
                <span className="text-xs text-[#333333]/75 tabular-nums">
                  Σ |W<sub>j</sub>| ={' '}
                  <ScoreCell
                    value={signedWeights.reduce((a, b) => a + Math.abs(Number(b || 0)), 0)}
                    decimals={4}
                    highlight
                  />
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                {criteria.map((c, idx) => {
                  const isBenefit = c.type === 'benefit';
                  const sw = signedWeights[idx] ?? 0;
                  return (
                    <div
                      key={c.id ?? c.code}
                      className="rounded-lg bg-[#F5F5F5] border border-[#E8E8E8] px-3 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-[#2980B9]">
                            {c.code}
                          </span>
                          <span
                            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                              isBenefit
                                ? 'bg-[#50E3C2] text-[#2C3E50]'
                                : 'bg-[#FFC107] text-[#2C3E50]'
                            }`}
                          >
                            {isBenefit ? (
                              <TrendingUp className="w-2.5 h-2.5" />
                            ) : (
                              <TrendingDown className="w-2.5 h-2.5" />
                            )}
                            {isBenefit ? '+ Benefit' : '- Cost'}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#333333]/75 truncate" title={c.name}>
                          {c.name}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={`font-mono text-xs font-bold tabular-nums ${
                            isBenefit ? 'text-[#2980B9]' : 'text-[#F39C12]'
                          }`}
                          title={`W_${c.code} = ${Number(sw).toFixed(10)}`}
                        >
                          {sw >= 0 ? `+${Number(sw).toFixed(4)}` : Number(sw).toFixed(4)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Step 1: Decision Matrix X */}
          <MatrixTable
            badge="Langkah 1"
            title="Matriks Keputusan Awal (X)"
            subtitle="Nilai mentah alternatif terhadap setiap kriteria sebelum dipangkatkan dengan eksponen bertanda Wj."
            columns={rawColumns}
            rows={rawRows}
            integer
          />

          {/* Step 2 & 3: Power Matrix x_ij^Wj + Si + Vi */}
          <MatrixTable
            badge="Langkah 2 & 3"
            title="Matriks Pangkat (xij^Wj), Vektor Si, dan Preferensi Vi"
            subtitle="Setiap sel dihitung sebagai xij^(Wj), dikalikan per baris menjadi Si, lalu dinormalisasi terhadap ΣSi menjadi Vi."
            columns={powerColumns}
            rows={powerRows}
            footerRows={powerFooterRows}
            decimals={4}
          />

          {/* Step 4: Ranking Table */}
          <RankingTable
            badge="Langkah 4"
            title="Peringkat Akhir Metode Weighted Product (WP)"
            subtitle="Diurutkan berdasarkan nilai preferensi relatif Vi tertinggi ke terendah (tie-breaker kode ascending)."
            results={results}
            scoreLabel="Preferensi (Vi)"
            scoreKey="score"
            decimals={4}
            extraColumns={[
              {
                key: 's_value',
                label: 'Vektor Si',
                decimals: 4,
              },
            ]}
          />
        </>
      )}
    </div>
  );
}
