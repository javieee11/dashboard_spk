import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Info,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  Target,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { extractApiError, getTopsis } from '../api/client';
import { useAppContext } from '../components/SidebarLayout';
import MatrixTable from '../components/MatrixTable';
import RankingTable from '../components/RankingTable';
import ScoreCell from '../components/ScoreCell';

export default function TopsisPage() {
  const { refreshVersion } = useAppContext();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadTopsis = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getTopsis();
      setData(res);
    } catch (err) {
      setError(extractApiError(err, 'Gagal memuat perhitungan metode TOPSIS.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTopsis();
  }, [loadTopsis, refreshVersion]);

  const criteria = data?.criteria ?? [];
  const weightsUsed = data?.weights_used ?? [];
  const columnNorms = data?.column_norms ?? [];
  const idealPositive = data?.ideal_positive ?? [];
  const idealNegative = data?.ideal_negative ?? [];
  const rawMatrix = data?.raw_matrix ?? [];
  const normalizedMatrix = data?.normalized_matrix ?? [];
  const weightedMatrix = data?.weighted_matrix ?? [];
  const results = data?.results ?? [];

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
        subLabel: `w = ${Number(weightsUsed[idx] ?? 0).toFixed(4)}`,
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

  const winner = results[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-[#2D3F0E] text-white border border-[#8CB31D]/30">
            <Target className="w-3.5 h-3.5 text-[#8CB31D]" />
            Phase 2 — Design · TOPSIS (Bobot Manual)
          </span>
          <h1 className="mt-2 text-2xl font-bold text-white tracking-tight">
            Metode TOPSIS (Bobot Manual)
          </h1>
          <p className="mt-1 text-sm text-white/[0.68]">
            Technique for Order Preference by Similarity to Ideal Solution berbasis jarak Euclidean ke solusi ideal positif (A+) dan negatif (A-).
          </p>
        </div>

        <button
          type="button"
          onClick={loadTopsis}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#2D3F0E] text-white border border-[#8CB31D]/40 hover:border-[#8CB31D] disabled:opacity-60 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#8CB31D] ${loading ? 'animate-spin' : ''}`} />
          <span>Muat Ulang</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/40 px-4 py-3 flex items-center justify-between gap-3 text-sm text-[#FCA5A5]">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[#EF4444] shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadTopsis}
            className="px-3 py-1 rounded-md text-xs font-semibold bg-[#EF4444] text-[#0A0C09] hover:brightness-110"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="rounded-xl bg-[#1B1F1A] border border-[#2D3F0E] p-12 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-[#8CB31D]" />
          <p className="text-sm text-white/[0.68]">Menghitung normalisasi Euclidean, A+/A-, dan kedekatan relatif TOPSIS...</p>
        </div>
      ) : (
        <>
          {/* Manual Weight Notice Banner */}
          <section className="rounded-xl bg-[#1B1F1A] border border-[#8CB31D]/40 p-4 sm:p-5 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-[#2D3F0E] text-[#8CB31D] shrink-0">
                  <SlidersHorizontal className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Menggunakan Bobot Manual (Phase 1 — Kriteria & Bobot)
                  </h2>
                  <p className="mt-0.5 text-xs text-white/[0.68]">
                    Halaman ini memakai bobot subjektif/manual (<code className="text-white">manual_weight</code>). Untuk perbandingan dengan bobot eigenvector AHP, lihat halaman{' '}
                    <Link to="/ahp-topsis" className="text-[#8CB31D] font-semibold underline-offset-2 hover:underline">
                      Metode AHP-TOPSIS
                    </Link>
                    .
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-md bg-[#2D3F0E] text-white text-xs font-semibold border border-[#8CB31D]/35 tabular-nums">
                Σ Bobot ={' '}
                {(weightsUsed.reduce((a, b) => a + Number(b || 0), 0) * 100).toFixed(2)}%
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {criteria.map((c, idx) => (
                <div
                  key={c.id ?? c.code}
                  className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#0A0C09] border border-white/[0.08] text-xs"
                >
                  <span className="font-mono font-bold text-[#8CB31D]">{c.code}</span>
                  <span className="text-white/[0.68]">{c.name}:</span>
                  <ScoreCell value={weightsUsed[idx]} decimals={4} highlight />
                </div>
              ))}
            </div>
          </section>

          {/* Formula Card */}
          <section className="rounded-xl bg-[#1B1F1A] border border-[#2D3F0E] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Info className="w-4 h-4 text-[#8CB31D]" />
                <span>Tahapan Matematis TOPSIS (float64)</span>
              </div>
              {winner && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-white/[0.68]">Prioritas #1:</span>
                  <span className="px-2 py-0.5 rounded bg-[#8CB31D] text-[#0A0C09] font-bold">
                    {winner.code}
                  </span>
                  <span className="text-white font-medium">{winner.name}</span>
                  <ScoreCell value={winner.score} decimals={4} highlight />
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 font-mono text-xs tabular-nums">
              <div className="rounded-lg bg-[#0A0C09] border border-white/[0.08] p-3">
                <div className="text-[#8CB31D] font-semibold mb-1">1. Normalisasi R</div>
                <div className="text-white">r<sub>ij</sub> = x<sub>ij</sub> / √(Σ<sub>i</sub> x<sub>ij</sub><sup>2</sup>)</div>
              </div>
              <div className="rounded-lg bg-[#0A0C09] border border-white/[0.08] p-3">
                <div className="text-[#8CB31D] font-semibold mb-1">2. Terbobot Y</div>
                <div className="text-white">y<sub>ij</sub> = w<sub>j</sub> · r<sub>ij</sub></div>
              </div>
              <div className="rounded-lg bg-[#0A0C09] border border-white/[0.08] p-3">
                <div className="text-[#8CB31D] font-semibold mb-1">3. Jarak Ideal</div>
                <div className="text-white">D<sub>i</sub><sup>±</sup> = √(Σ<sub>j</sub> (y<sub>ij</sub> - A<sub>j</sub><sup>±</sup>)<sup>2</sup>)</div>
              </div>
              <div className="rounded-lg bg-[#0A0C09] border border-white/[0.08] p-3">
                <div className="text-[#8CB31D] font-semibold mb-1">4. Kedekatan V</div>
                <div className="text-white">V<sub>i</sub> = D<sub>i</sub><sup>-</sup> / (D<sub>i</sub><sup>+</sup> + D<sub>i</sub><sup>-</sup>)</div>
              </div>
            </div>
          </section>

          {/* Block 1: X with √Σx² footer */}
          <MatrixTable
            badge="Blok 1"
            title="Matriks Keputusan Awal (X) & Norma Kolom (√Σx²)"
            subtitle="Nilai mentah tiap alternatif beserta akar jumlah kuadrat per kolom kriteria sebagai pembagi normalisasi Euclidean."
            columns={rawColumns}
            rows={rawRows}
            footerRows={rawFooterRows}
            integer
          />

          {/* Block 2: Normalized Matrix R */}
          <MatrixTable
            badge="Blok 2"
            title="Matriks Ternormalisasi Euclidean (R)"
            subtitle="Hasil pembagian setiap elemen xij dengan norma kolom √Σx²."
            columns={normColumns}
            rows={normRows}
            decimals={4}
          />

          {/* Block 3: Weighted Matrix Y with A+ and A- */}
          <MatrixTable
            badge="Blok 3"
            title="Matriks Terbobot (Y) & Solusi Ideal (A+, A-)"
            subtitle="Perkalian bobot manual wj terhadap matriks R, beserta solusi ideal positif A+ dan negatif A-."
            columns={weightedColumns}
            rows={weightedRows}
            footerRows={weightedFooterRows}
            decimals={4}
          />

          {/* Block 4: Distances Di+, Di-, Vi */}
          <MatrixTable
            badge="Blok 4"
            title="Jarak Solusi Ideal (Di+, Di-) & Koefisien Kedekatan (Vi)"
            subtitle="Jarak Euclidean terhadap A+ dan A- untuk masing-masing alternatif (A01–A15)."
            columns={distanceColumns}
            rows={distanceRows}
            decimals={4}
          />

          {/* Block 5: Final Ranking */}
          <RankingTable
            badge="Blok 5"
            title="Peringkat Akhir Metode TOPSIS (Bobot Manual)"
            subtitle="Diurutkan berdasarkan koefisien kedekatan relatif Vi tertinggi ke terendah."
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
