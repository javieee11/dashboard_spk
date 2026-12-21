import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Grid2x2Check,
  Loader2,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { extractApiError, getAhp, updateAhpPairwise } from '../api/client';
import { useAppContext } from '../components/SidebarLayout';
import MatrixTable from '../components/MatrixTable';
import ScoreCell from '../components/ScoreCell';

const SAATY_OPTIONS = [
  { label: '1/9', numerator: 1, denominator: 9, desc: 'Mutlak kurang penting (1/9)' },
  { label: '1/8', numerator: 1, denominator: 8, desc: 'Sangat-sangat kurang penting (1/8)' },
  { label: '1/7', numerator: 1, denominator: 7, desc: 'Sangat lebih kurang penting (1/7)' },
  { label: '1/6', numerator: 1, denominator: 6, desc: 'Antara sangat & lebih kurang (1/6)' },
  { label: '1/5', numerator: 1, denominator: 5, desc: 'Lebih kurang penting (1/5)' },
  { label: '1/4', numerator: 1, denominator: 4, desc: 'Antara sedikit & lebih kurang (1/4)' },
  { label: '1/3', numerator: 1, denominator: 3, desc: 'Sedikit kurang penting (1/3)' },
  { label: '1/2', numerator: 1, denominator: 2, desc: 'Mendekati sama (1/2)' },
  { label: '1', numerator: 1, denominator: 1, desc: 'Sama penting (1)' },
  { label: '2', numerator: 2, denominator: 1, desc: 'Mendekati sedikit lebih penting (2)' },
  { label: '3', numerator: 3, denominator: 1, desc: 'Sedikit lebih penting (3)' },
  { label: '4', numerator: 4, denominator: 1, desc: 'Antara sedikit & lebih penting (4)' },
  { label: '5', numerator: 5, denominator: 1, desc: 'Lebih penting (5)' },
  { label: '6', numerator: 6, denominator: 1, desc: 'Antara lebih & sangat penting (6)' },
  { label: '7', numerator: 7, denominator: 1, desc: 'Sangat lebih penting (7)' },
  { label: '8', numerator: 8, denominator: 1, desc: 'Sangat-sangat lebih penting (8)' },
  { label: '9', numerator: 9, denominator: 1, desc: 'Mutlak lebih penting (9)' },
];

function pairKey(rowId, colId) {
  return `${rowId}-${colId}`;
}

export default function AhpPage() {
  const { refreshVersion, triggerRefresh } = useAppContext();

  const [data, setData] = useState(null);
  const [draftPairs, setDraftPairs] = useState({});
  const [activeTab, setActiveTab] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [actionMsg, setActionMsg] = useState(null);

  const syncDraftFromResponse = useCallback((res) => {
    const grid = res?.pairwise_matrix ?? [];
    const nextDraft = {};
    for (let i = 0; i < grid.length; i += 1) {
      for (let j = i + 1; j < grid[i].length; j += 1) {
        const cell = grid[i][j];
        nextDraft[pairKey(cell.row_criterion_id, cell.col_criterion_id)] = {
          row_criterion_id: cell.row_criterion_id,
          col_criterion_id: cell.col_criterion_id,
          numerator: cell.numerator,
          denominator: cell.denominator,
        };
      }
    }
    setDraftPairs(nextDraft);
  }, []);

  const loadAhp = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getAhp();
      setData(res);
      syncDraftFromResponse(res);
    } catch (err) {
      setError(extractApiError(err, 'Gagal memuat data AHP.'));
    } finally {
      setLoading(false);
    }
  }, [syncDraftFromResponse]);

  useEffect(() => {
    loadAhp();
  }, [loadAhp, refreshVersion]);

  const criteria = data?.criteria ?? [];
  const pairwiseGrid = data?.pairwise_matrix ?? [];
  const ahpResult = data?.ahp_result ?? {};
  const iterations = ahpResult?.iterations ?? [];
  const weightComparison = data?.weight_comparison ?? [];
  const apiWarning = data?.warning ?? null;

  const isDirty = useMemo(() => {
    for (let i = 0; i < pairwiseGrid.length; i += 1) {
      for (let j = i + 1; j < pairwiseGrid[i].length; j += 1) {
        const cell = pairwiseGrid[i][j];
        const draft = draftPairs[pairKey(cell.row_criterion_id, cell.col_criterion_id)];
        if (
          draft &&
          (Number(draft.numerator) !== Number(cell.numerator) ||
            Number(draft.denominator) !== Number(cell.denominator))
        ) {
          return true;
        }
      }
    }
    return false;
  }, [pairwiseGrid, draftPairs]);

  const handlePairChange = (rowId, colId, valueStr) => {
    const [numStr, denStr] = valueStr.split('/');
    const numerator = Number(numStr);
    const denominator = Number(denStr);
    setDraftPairs((prev) => ({
      ...prev,
      [pairKey(rowId, colId)]: {
        row_criterion_id: rowId,
        col_criterion_id: colId,
        numerator,
        denominator,
      },
    }));
    setActionMsg(null);
  };

  const handleDiscardEdits = () => {
    if (data) {
      syncDraftFromResponse(data);
      setActionMsg(null);
    }
  };

  const handleSavePairwise = async () => {
    setSaving(true);
    setActionMsg(null);
    setError(null);
    try {
      const updates = Object.values(draftPairs);
      const res = await updateAhpPairwise({ updates });
      setData(res);
      syncDraftFromResponse(res);
      await triggerRefresh();
      if (res.warning) {
        setActionMsg(null);
      } else {
        setActionMsg({
          type: 'success',
          text: `Matriks AHP disimpan. Bobot eigenvector & audit konsistensi diperbarui (CR = ${Number(
            res.ahp_result?.cr ?? 0
          ).toFixed(4)}).`,
        });
      }
    } catch (err) {
      setActionMsg({
        type: 'error',
        text: extractApiError(err, 'Gagal menyimpan matriks berpasangan AHP.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const selectedIteration = iterations[activeTab] ?? iterations[0] ?? null;

  const squaredMatrixColumns = useMemo(
    () =>
      criteria.map((c) => ({
        key: c.code,
        label: c.code,
        subLabel: c.name,
        align: 'right',
      })),
    [criteria]
  );

  const squaredMatrixRows = useMemo(() => {
    if (!selectedIteration || !Array.isArray(selectedIteration.matrix)) return [];
    return criteria.map((c, idx) => ({
      id: c.id,
      code: c.code,
      name: c.name,
      values: selectedIteration.matrix[idx] ?? [],
    }));
  }, [criteria, selectedIteration]);

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center py-20 text-[#333333]/75 gap-2.5 text-sm">
        <Loader2 className="w-5 h-5 animate-spin text-[#4A90E2]" />
        <span>Memuat matriks AHP &amp; iterasi Matrix Squaring...</span>
      </div>
    );
  }

  const isConsistent = Boolean(ahpResult?.is_consistent);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-md bg-[#D9E3F0] text-[#2C3E50] text-xs font-semibold border border-[#4A90E2]/25 mb-2">
            <Grid2x2Check className="w-3.5 h-3.5 text-[#2980B9]" />
            <span>Phase 2 — Design · Analytic Hierarchy Process</span>
          </div>
          <h1 className="text-2xl font-bold text-[#2C3E50] tracking-tight">
            Pembobotan Kriteria AHP (Matrix Squaring)
          </h1>
          <p className="mt-1 text-xs text-[#333333]/75">
            Ubah nilai perbandingan berpasangan skala Saaty (1/9–9) pada segitiga atas; segitiga bawah otomatis terhitung resiprokal (1/a<sub>ij</sub>).
          </p>
        </div>
      </div>

      {/* Consistency Warning / Status Banner */}
      {(apiWarning || !isConsistent) && (
        <div className="rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/40 p-4 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <div className="font-bold text-[#B91C1C]">
              Peringatan Konsistensi AHP (CR &gt; 0.10)
            </div>
            <p className="text-[#333333]/85">
              {apiWarning ||
                `Consistency Ratio saat ini (${Number(ahpResult.cr ?? 0).toFixed(4)}) melebihi batas 0.10. Harap sesuaikan perbandingan berpasangan agar penilaian konsisten.`}
            </p>
          </div>
        </div>
      )}

      {actionMsg && (
        <div
          className={`rounded-xl px-4 py-3 border text-xs flex items-center gap-2.5 ${
            actionMsg.type === 'error' || actionMsg.type === 'warning'
              ? 'bg-[#DC2626]/10 border-[#DC2626]/40 text-[#B91C1C]'
              : 'bg-[#50E3C2]/20 border-[#50E3C2] text-[#2C3E50]'
          }`}
        >
          {actionMsg.type === 'error' || actionMsg.type === 'warning' ? (
            <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#2980B9] shrink-0" />
          )}
          <span>{actionMsg.text}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/40 p-4 text-xs text-[#B91C1C] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Consistency Metrics Card */}
      <section className="rounded-xl bg-white border border-[#E8E8E8] shadow-sm p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            {isConsistent ? (
              <ShieldCheck className="w-5 h-5 text-[#2980B9]" />
            ) : (
              <ShieldAlert className="w-5 h-5 text-[#DC2626]" />
            )}
            <h2 className="text-base font-semibold text-[#2C3E50]">
              Audit Konsistensi &amp; Konvergensi Eigenvector
            </h2>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold ${
              isConsistent
                ? 'bg-[#50E3C2] text-[#2C3E50]'
                : 'bg-[#DC2626] text-white'
            }`}
          >
            {isConsistent ? 'KONSISTEN (CR ≤ 0.10)' : 'TIDAK KONSISTEN (CR > 0.10)'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="rounded-lg bg-[#F5F5F5] border border-[#E8E8E8] p-3">
            <div className="text-[11px] text-[#333333]/70">λ maks (Lambda Max)</div>
            <div className="mt-1 text-base font-bold">
              <ScoreCell value={ahpResult.lambda_max} decimals={4} />
            </div>
          </div>

          <div className="rounded-lg bg-[#F5F5F5] border border-[#E8E8E8] p-3">
            <div className="text-[11px] text-[#333333]/70">Consistency Index (CI)</div>
            <div className="mt-1 text-base font-bold">
              <ScoreCell value={ahpResult.ci} decimals={4} />
            </div>
          </div>

          <div className="rounded-lg bg-[#F5F5F5] border border-[#E8E8E8] p-3">
            <div className="text-[11px] text-[#333333]/70">
              Random Index (RI, n={ahpResult.matrix_order ?? criteria.length})
            </div>
            <div className="mt-1 text-base font-bold">
              <ScoreCell value={ahpResult.ri} decimals={2} />
            </div>
          </div>

          <div className="rounded-lg bg-[#F5F5F5] border border-[#E8E8E8] p-3">
            <div className="text-[11px] text-[#333333]/70">Consistency Ratio (CR)</div>
            <div className="mt-1 text-base font-bold">
              <ScoreCell
                value={ahpResult.cr}
                decimals={4}
                highlight={isConsistent}
                className={!isConsistent ? '!text-[#DC2626]' : ''}
              />
            </div>
          </div>

          <div className="rounded-lg bg-[#D9E3F0]/50 border border-[#4A90E2]/30 p-3">
            <div className="text-[11px] text-[#2C3E50]/75">Iterasi Konvergen</div>
            <div className="mt-1 text-base font-bold font-mono text-[#2980B9] tabular-nums">
              Iterasi #{ahpResult.converged_iter ?? '—'} (A^
              {ahpResult.converged_iter ? 2 ** ahpResult.converged_iter : '—'})
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Pairwise Matrix */}
      <section className="rounded-xl bg-white border border-[#E8E8E8] shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E8E8E8] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#2C3E50]">
              Matriks Perbandingan Berpasangan ({criteria.length}×{criteria.length})
            </h2>
            <p className="mt-0.5 text-xs text-[#333333]/75">
              Pilih rasio Saaty pada sel segitiga atas. Sel segitiga bawah menampilkan nilai resiprokal secara langsung.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isDirty && (
              <button
                type="button"
                onClick={handleDiscardEdits}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#F5F5F5] text-[#333333] border border-[#E8E8E8] hover:border-[#4A90E2] hover:text-[#2C3E50]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Pilihan</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleSavePairwise}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#4A90E2] text-white hover:bg-[#2980B9] disabled:opacity-60 transition-colors shadow-sm"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5 stroke-[2.4]" />
              )}
              <span>Simpan &amp; Hitung Ulang AHP</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-[#2C3E50] text-white">
                <th className="sticky left-0 z-20 bg-[#2C3E50] px-4 py-3 text-left font-semibold uppercase tracking-wider border-b border-r border-white/10 min-w-[170px]">
                  Kriteria
                </th>
                {criteria.map((c) => (
                  <th
                    key={c.id}
                    className="px-3 py-3 text-center font-semibold uppercase tracking-wider border-b border-white/10 min-w-[105px]"
                    title={c.name}
                  >
                    {c.code}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E8E8]">
              {criteria.map((rowCrit, rIdx) => (
                <tr key={rowCrit.id} className="hover:bg-[#D9E3F0]/25 transition-colors">
                  <td className="sticky left-0 z-10 bg-white px-4 py-2.5 border-r border-[#E8E8E8]">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-[#2980B9]">
                        {rowCrit.code}
                      </span>
                      <span className="text-[#2C3E50] font-medium truncate max-w-[130px]" title={rowCrit.name}>
                        {rowCrit.name}
                      </span>
                    </div>
                  </td>

                  {criteria.map((colCrit, cIdx) => {
                    if (rIdx === cIdx) {
                      return (
                        <td
                          key={colCrit.id}
                          className="px-3 py-2.5 text-center bg-[#D9E3F0]/45 font-mono text-[#2C3E50]/70 font-semibold tabular-nums"
                        >
                          1 (1/1)
                        </td>
                      );
                    }

                    if (rIdx < cIdx) {
                      const draft =
                        draftPairs[pairKey(rowCrit.id, colCrit.id)] ??
                        pairwiseGrid[rIdx]?.[cIdx];
                      const currentVal = draft
                        ? `${draft.numerator}/${draft.denominator}`
                        : '1/1';
                      return (
                        <td key={colCrit.id} className="px-2 py-2 text-center">
                          <select
                            aria-label={`Perbandingan ${rowCrit.code} vs ${colCrit.code}`}
                            value={currentVal}
                            onChange={(e) =>
                              handlePairChange(rowCrit.id, colCrit.id, e.target.value)
                            }
                            className="w-full px-2 py-1.5 rounded-md bg-white border border-[#4A90E2]/45 focus:border-[#4A90E2] focus:ring-2 focus:ring-[#4A90E2]/20 focus:outline-none text-[#2C3E50] font-mono text-xs font-semibold tabular-nums text-center cursor-pointer"
                          >
                            {SAATY_OPTIONS.map((opt) => (
                              <option
                                key={`${opt.numerator}/${opt.denominator}`}
                                value={`${opt.numerator}/${opt.denominator}`}
                                title={opt.desc}
                              >
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </td>
                      );
                    }

                    // Lower triangle: live auto-reciprocal of upper cell (cIdx, rIdx)
                    const upperDraft =
                      draftPairs[pairKey(colCrit.id, rowCrit.id)] ??
                      pairwiseGrid[cIdx]?.[rIdx];
                    const recNum = upperDraft?.denominator ?? 1;
                    const recDen = upperDraft?.numerator ?? 1;
                    const recVal = recNum / recDen;
                    const fracText = recDen === 1 ? `${recNum}` : `${recNum}/${recDen}`;

                    return (
                      <td
                        key={colCrit.id}
                        title={`Resiprokal ${colCrit.code} vs ${rowCrit.code}: ${recVal.toFixed(10)}`}
                        className="px-3 py-2.5 text-center bg-[#F5F5F5] font-mono text-[#333333]/75 tabular-nums"
                      >
                        <span>{fracText}</span>
                        <span className="block text-[10px] text-[#333333]/55">
                          ({recVal.toFixed(4)})
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Matrix Squaring Inspection Tabs */}
      {iterations.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#2C3E50]">
                Inspeksi Iterasi Matrix Squaring (A² – A³²)
              </h2>
              <p className="text-xs text-[#333333]/75">
                Eigenvector prioritas dihitung dari kuadrat berulang matriks dengan guard overflow (&gt; 10¹⁵⁰) hingga Δ &lt; 10⁻⁵.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {iterations.map((it, idx) => {
                const active = activeTab === idx;
                const isConvergedHere = it.iter === ahpResult.converged_iter;
                return (
                  <button
                    key={it.label}
                    type="button"
                    onClick={() => setActiveTab(idx)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono transition-all ${
                      active
                        ? 'bg-[#4A90E2] text-white font-bold shadow-sm'
                        : 'bg-white text-[#2C3E50] border border-[#E8E8E8] hover:border-[#4A90E2]'
                    }`}
                  >
                    <span>{it.label}</span>
                    {isConvergedHere && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-sans uppercase font-bold ${
                          active
                            ? 'bg-[#50E3C2] text-[#2C3E50]'
                            : 'bg-[#50E3C2]/40 text-[#2C3E50]'
                        }`}
                      >
                        Konvergen
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {selectedIteration && (
            <MatrixTable
              title={`Matriks ${selectedIteration.label} (Iterasi #${selectedIteration.iter})`}
              subtitle={`Max Delta Eigenvector (Δ) = ${Number(selectedIteration.delta).toExponential(4)}`}
              badge={`Power ${selectedIteration.power}`}
              rowHeaderLabel="Kriteria"
              columns={squaredMatrixColumns}
              rows={squaredMatrixRows}
              decimals={4}
            />
          )}
        </section>
      )}

      {/* Convergence Log & Weight Comparison Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Convergence Delta Table */}
        <section className="rounded-xl bg-white border border-[#E8E8E8] shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E8E8E8]">
            <h3 className="text-base font-semibold text-[#2C3E50]">
              Log Konvergensi Eigenvector
            </h3>
            <p className="mt-0.5 text-xs text-[#333333]/75">
              Perubahan maksimum bobot antar iterasi (toleransi Δ &lt; 0.00001).
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-[#2C3E50] text-white">
                  <th className="px-4 py-3 text-left font-semibold uppercase tracking-wider border-b border-white/10">
                    Iterasi
                  </th>
                  <th className="px-4 py-3 text-right font-semibold uppercase tracking-wider border-b border-white/10">
                    Max Delta (Δ)
                  </th>
                  <th className="px-4 py-3 text-center font-semibold uppercase tracking-wider border-b border-white/10">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E8E8]">
                {iterations.map((it) => {
                  const converged = it.iter === ahpResult.converged_iter;
                  const underTol = Number(it.delta) < 1e-5;
                  return (
                    <tr
                      key={it.iter}
                      className={
                        converged
                          ? 'bg-[#D9E3F0]/45'
                          : 'hover:bg-[#D9E3F0]/25 transition-colors'
                      }
                    >
                      <td className="px-4 py-2.5 font-mono font-semibold text-[#2C3E50]">
                        #{it.iter} ({it.label})
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <ScoreCell value={it.delta} decimals={6} highlight={converged} />
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        {converged ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#50E3C2] text-[#2C3E50] font-bold text-[11px]">
                            Titik Konvergen
                          </span>
                        ) : underTol ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#D9E3F0] text-[#2C3E50] font-medium text-[11px]">
                            Stabil (&lt;1e-5)
                          </span>
                        ) : (
                          <span className="text-[#333333]/65">Proses</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Manual vs AHP Weight Comparison Table */}
        <section className="rounded-xl bg-white border border-[#E8E8E8] shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E8E8E8]">
            <h3 className="text-base font-semibold text-[#2C3E50]">
              Perbandingan Bobot Manual vs Bobot AHP
            </h3>
            <p className="mt-0.5 text-xs text-[#333333]/75">
              Selisih antara bobot subjektif manual (SAW/WP/TOPSIS) dan eigenvector AHP (AHP-TOPSIS).
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-[#2C3E50] text-white">
                  <th className="px-4 py-3 text-left font-semibold uppercase tracking-wider border-b border-white/10">
                    Kriteria
                  </th>
                  <th className="px-4 py-3 text-right font-semibold uppercase tracking-wider border-b border-white/10">
                    Manual
                  </th>
                  <th className="px-4 py-3 text-right font-semibold uppercase tracking-wider border-b border-white/10">
                    AHP
                  </th>
                  <th className="px-4 py-3 text-right font-semibold uppercase tracking-wider border-b border-white/10">
                    Selisih (Δ)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E8E8]">
                {weightComparison.map((row) => (
                  <tr key={row.criterion_id} className="hover:bg-[#D9E3F0]/25 transition-colors">
                    <td className="px-4 py-2.5">
                      <span className="font-mono font-bold text-[#2980B9] mr-2">
                        {row.code}
                      </span>
                      <span className="text-[#2C3E50] font-medium">{row.name}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <ScoreCell value={row.manual_weight} decimals={4} />
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <ScoreCell value={row.ahp_weight} decimals={4} highlight />
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <ScoreCell
                        value={row.diff}
                        decimals={4}
                        prefix={row.diff > 0 ? '+' : ''}
                        className={
                          row.diff > 0
                            ? '!text-[#2980B9] font-semibold'
                            : row.diff < 0
                            ? '!text-[#F39C12] font-semibold'
                            : ''
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
