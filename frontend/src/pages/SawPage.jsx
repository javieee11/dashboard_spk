import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Calculator, Loader2 } from 'lucide-react';
import { extractApiError, getSaw } from '../api/client';
import { useAppContext } from '../components/SidebarLayout';
import MatrixTable from '../components/MatrixTable';
import RankingTable from '../components/RankingTable';
import ScoreCell from '../components/ScoreCell';

export default function SawPage() {
  const { refreshVersion } = useAppContext();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadSaw = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getSaw();
      setData(res);
    } catch (err) {
      setError(extractApiError(err, 'Gagal memuat perhitungan metode SAW.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSaw();
  }, [loadSaw, refreshVersion]);

  const criteria = data?.criteria ?? [];
  const weightsUsed = data?.weights_used ?? [];
  const extrema = data?.extrema ?? [];
  const results = data?.results ?? [];

  // Backend matrices (raw_matrix, normalized_matrix, weighted_matrix) follow alternatives sorted by code ASC
  const orderedAlts = useMemo(
    () =>
      [...results].sort((a, b) =>
        a.code < b.code ? -1 : a.code > b.code ? 1 : 0
      ),
    [results]
  );

  const criteriaColumns = useMemo(
    () =>
      criteria.map((c, idx) => ({
        key: c.code,
        label: c.code,
        subLabel: `w=${Number(weightsUsed[idx] ?? c.manual_weight).toFixed(2)}`,
        badge: {
          text: c.type === 'benefit' ? 'Benefit' : 'Cost',
          variant: c.type === 'benefit' ? 'benefit' : 'cost',
        },
        align: 'right',
      })),
    [criteria, weightsUsed]
  );

  const rawRows = useMemo(() => {
    const mat = data?.raw_matrix ?? [];
    return orderedAlts.map((alt, idx) => ({
      id: alt.alternative_id ?? alt.code,
      code: alt.code,
      name: alt.name,
      values: mat[idx] ?? [],
    }));
  }, [orderedAlts, data]);

  const rawFooterRows = useMemo(() => {
    if (extrema.length === 0) return [];
    return [
      {
        label: 'Max (xj⁺)',
        subLabel: 'Acuan Benefit',
        variant: 'positive',
        integer: true,
        decimals: 2,
        values: extrema.map((e) => e.max),
      },
      {
        label: 'Min (xj⁻)',
        subLabel: 'Acuan Cost',
        variant: 'negative',
        integer: true,
        decimals: 2,
        values: extrema.map((e) => e.min),
      },
    ];
  }, [extrema]);

  const normalizedRows = useMemo(() => {
    const mat = data?.normalized_matrix ?? [];
    return orderedAlts.map((alt, idx) => ({
      id: alt.alternative_id ?? alt.code,
      code: alt.code,
      name: alt.name,
      values: mat[idx] ?? [],
    }));
  }, [orderedAlts, data]);

  const weightedColumns = useMemo(
    () => [
      ...criteriaColumns,
      {
        key: 'vi_score',
        label: 'Skor Vi',
        subLabel: 'Σ (wj × rij)',
        align: 'right',
        highlight: true,
      },
    ],
    [criteriaColumns]
  );

  const weightedRows = useMemo(() => {
    const mat = data?.weighted_matrix ?? [];
    return orderedAlts.map((alt, idx) => {
      const rowValues = mat[idx] ?? [];
      const rowObj = {
        id: alt.alternative_id ?? alt.code,
        code: alt.code,
        name: alt.name,
        vi_score: alt.score,
      };
      criteria.forEach((c, cIdx) => {
        rowObj[c.code] = rowValues[cIdx];
      });
      return rowObj;
    });
  }, [orderedAlts, data, criteria]);

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center py-20 text-[#333333]/75 gap-2.5 text-sm">
        <Loader2 className="w-5 h-5 animate-spin text-[#4A90E2]" />
        <span>Menghitung matriks SAW (Simple Additive Weighting)...</span>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="rounded-xl bg-white border border-[#DC2626]/40 shadow-sm p-6 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-[#2C3E50]">Gagal Memuat Metode SAW</h2>
          <p className="text-xs text-[#333333]/75">{error}</p>
          <button
            type="button"
            onClick={loadSaw}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#4A90E2] text-white hover:bg-[#2980B9]"
          >
            Coba Lagi
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div>
        <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-md bg-[#D9E3F0] text-[#2C3E50] text-xs font-semibold border border-[#4A90E2]/25 mb-2">
          <Calculator className="w-3.5 h-3.5 text-[#2980B9]" />
          <span>Phase 2 — Design · Simple Additive Weighting</span>
        </div>
        <h1 className="text-2xl font-bold text-[#2C3E50] tracking-tight">
          Metode SAW (Simple Additive Weighting)
        </h1>
        <p className="mt-1 text-xs text-[#333333]/75">
          Penjumlahan terbobot dengan normalisasi linear Min-Max menggunakan Bobot Manual kriteria.
        </p>
      </div>

      {/* Formula & Weights Card */}
      <section className="rounded-xl bg-white border border-[#E8E8E8] shadow-sm p-5 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="rounded-lg bg-[#F5F5F5] border border-[#E8E8E8] p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#2980B9]">
              1. Normalisasi Benefit
            </div>
            <div className="mt-1.5 font-mono text-sm text-[#2C3E50]">
              r<sub>ij</sub> = x<sub>ij</sub> / max<sub>i</sub>(x<sub>ij</sub>)
            </div>
            <p className="mt-1 text-[11px] text-[#333333]/70">
              Semakin besar nilai mentah, semakin mendekati 1.0000.
            </p>
          </div>

          <div className="rounded-lg bg-[#F5F5F5] border border-[#E8E8E8] p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#F39C12]">
              2. Normalisasi Cost
            </div>
            <div className="mt-1.5 font-mono text-sm text-[#2C3E50]">
              r<sub>ij</sub> = min<sub>i</sub>(x<sub>ij</sub>) / x<sub>ij</sub>
            </div>
            <p className="mt-1 text-[11px] text-[#333333]/70">
              Semakin kecil biaya/waktu/risiko, semakin tinggi nilai r<sub>ij</sub>.
            </p>
          </div>

          <div className="rounded-lg bg-[#F5F5F5] border border-[#E8E8E8] p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#2C3E50]">
              3. Nilai Preferensi Akhir
            </div>
            <div className="mt-1.5 font-mono text-sm text-[#2C3E50]">
              V<sub>i</sub> = Σ<sub>j</sub> (w<sub>j</sub> × r<sub>ij</sub>)
            </div>
            <p className="mt-1 text-[11px] text-[#333333]/70">
              Alternatif terbaik adalah V<sub>i</sub> terbesar.
            </p>
          </div>
        </div>

        {/* Active Manual Weights */}
        <div className="pt-3 border-t border-[#E8E8E8] flex flex-wrap items-center gap-2">
          <span className="text-xs text-[#333333]/75 mr-1">Bobot Manual Aktif:</span>
          {criteria.map((c, idx) => (
            <span
              key={c.id}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F5F5F5] border border-[#E8E8E8] text-xs"
            >
              <span className="font-mono font-bold text-[#2980B9]">{c.code}</span>
              <ScoreCell
                value={weightsUsed[idx] ?? c.manual_weight}
                decimals={4}
                className="text-xs"
              />
            </span>
          ))}
        </div>
      </section>

      {/* Matrix 1: Raw Decision Matrix X with Max & Min Footer */}
      <MatrixTable
        badge="Langkah 1"
        title="Matriks Keputusan Awal (X)"
        subtitle="Nilai mentah tiap alternatif beserta nilai maksimum dan minimum per kolom kriteria."
        columns={criteriaColumns}
        rows={rawRows}
        footerRows={rawFooterRows}
        integer
        decimals={2}
      />

      {/* Matrix 2: Normalized Matrix R */}
      <MatrixTable
        badge="Langkah 2"
        title="Matriks Normalisasi (R)"
        subtitle="Hasil normalisasi Benefit (x / max) dan Cost (min / x) pada rentang (0, 1]."
        columns={criteriaColumns}
        rows={normalizedRows}
        decimals={4}
      />

      {/* Matrix 3: Weighted Matrix w * R + Vi */}
      <MatrixTable
        badge="Langkah 3"
        title="Matriks Terbobot (w × R) & Skor Akhir (Vi)"
        subtitle="Perkalian bobot manual wj dengan rij dan total preferensi Vi = Σ(wj × rij)."
        columns={weightedColumns}
        rows={weightedRows}
        decimals={4}
      />

      {/* Final Ranking Table */}
      <RankingTable
        badge="Langkah 4"
        title="Peringkat Akhir Metode SAW"
        subtitle="Diurutkan berdasarkan skor Vi tertinggi ke terendah (tie-breaker kode ascending)."
        results={results}
        scoreLabel="Skor SAW (Vi)"
        decimals={4}
      />
    </div>
  );
}
