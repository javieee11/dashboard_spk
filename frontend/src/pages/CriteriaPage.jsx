import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  createCriterion,
  deleteCriterion,
  extractApiError,
  getCriteria,
  updateCriteriaBulk,
} from '../api/client';
import { useAppContext } from '../components/SidebarLayout';
import ScoreCell from '../components/ScoreCell';

const EMPTY_CREATE_FORM = {
  code: '',
  name: '',
  type: 'benefit',
  unit: '',
  manual_weight: '0',
  sort_order: '',
};

export default function CriteriaPage() {
  const { refreshVersion, triggerRefresh } = useAppContext();

  const [criteria, setCriteria] = useState([]);
  const [draftWeights, setDraftWeights] = useState({});
  const [loading, setLoading] = useState(true);
  const [savingWeights, setSavingWeights] = useState(false);
  const [error, setError] = useState(null);
  const [banner, setBanner] = useState(null);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [createForm, setCreateForm] = useState(EMPTY_CREATE_FORM);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState(null);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadCriteria = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getCriteria();
      const items = res.items ?? [];
      setCriteria(items);
      const initialDraft = {};
      for (const item of items) {
        initialDraft[item.id] = String(item.manual_weight);
      }
      setDraftWeights(initialDraft);
    } catch (err) {
      setError(extractApiError(err, 'Gagal memuat daftar kriteria.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCriteria();
  }, [loadCriteria, refreshVersion]);

  const parsedWeightStats = useMemo(() => {
    let sum = 0;
    let hasInvalid = false;
    for (const c of criteria) {
      const raw = draftWeights[c.id];
      const num = Number(raw);
      if (raw === '' || raw === undefined || !Number.isFinite(num) || num < 0) {
        hasInvalid = true;
      } else {
        sum += num;
      }
    }
    const isExactOne = !hasInvalid && criteria.length > 0 && Math.abs(sum - 1.0) <= 1e-6;
    const isDirty = criteria.some(
      (c) => Math.abs(Number(draftWeights[c.id]) - Number(c.manual_weight)) > 1e-9
    );
    return { sum, hasInvalid, isExactOne, isDirty };
  }, [criteria, draftWeights]);

  const handleWeightChange = (id, val) => {
    setDraftWeights((prev) => ({ ...prev, [id]: val }));
    setBanner(null);
  };

  const handleResetDraft = () => {
    const resetMap = {};
    for (const c of criteria) {
      resetMap[c.id] = String(c.manual_weight);
    }
    setDraftWeights(resetMap);
    setBanner(null);
  };

  const handleEqualizeWeights = () => {
    if (criteria.length === 0) return;
    const n = criteria.length;
    const base = Math.floor((1 / n) * 1e6) / 1e6;
    const remainder = Number((1 - base * (n - 1)).toFixed(6));
    const next = {};
    criteria.forEach((c, idx) => {
      next[c.id] = String(idx === n - 1 ? remainder : base);
    });
    setDraftWeights(next);
    setBanner(null);
  };

  const handleSaveWeights = async () => {
    if (!parsedWeightStats.isExactOne) {
      setBanner({
        type: 'error',
        text: `Jumlah bobot manual harus tepat 1.000000 (100.00%). Saat ini: ${(parsedWeightStats.sum * 100).toFixed(2)}%.`,
      });
      return;
    }

    setSavingWeights(true);
    setBanner(null);
    try {
      const weights = criteria.map((c) => ({
        id: c.id,
        manual_weight: Number(draftWeights[c.id]),
      }));
      await updateCriteriaBulk({ weights });
      await loadCriteria();
      await triggerRefresh();
      setBanner({
        type: 'success',
        text: 'Bobot manual kriteria berhasil disimpan dan diperbarui di seluruh kalkulasi SAW, WP, dan TOPSIS.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractApiError(err, 'Gagal menyimpan bobot manual.'),
      });
    } finally {
      setSavingWeights(false);
    }
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setCreateError(null);
    const mw = Number(createForm.manual_weight || 0);
    if (!Number.isFinite(mw) || mw < 0 || mw > 1) {
      setCreateError('Bobot manual harus berada pada rentang 0 sampai 1.');
      return;
    }

    setCreating(true);
    try {
      const payload = {
        code: createForm.code.trim(),
        name: createForm.name.trim(),
        type: createForm.type,
        unit: createForm.unit.trim(),
        manual_weight: mw,
      };
      if (createForm.sort_order !== '' && createForm.sort_order !== null) {
        payload.sort_order = Number(createForm.sort_order);
      }
      await createCriterion(payload);
      setAddModalOpen(false);
      setCreateForm(EMPTY_CREATE_FORM);
      await loadCriteria();
      await triggerRefresh();
      setBanner({
        type: 'success',
        text: `Kriteria ${payload.code} berhasil ditambahkan (skor default = 1 dan pasangan AHP default = 1/1).`,
      });
    } catch (err) {
      setCreateError(extractApiError(err, 'Gagal menambahkan kriteria baru.'));
    } finally {
      setCreating(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setBanner(null);
    try {
      await deleteCriterion(deleteTarget.id);
      const removedCode = deleteTarget.code;
      setDeleteTarget(null);
      await loadCriteria();
      await triggerRefresh();
      setBanner({
        type: 'success',
        text: `Kriteria ${removedCode} dihapus. Bobot manual tersisa dan bobot AHP telah dinormalisasi ulang.`,
      });
    } catch (err) {
      setDeleteTarget(null);
      setBanner({
        type: 'error',
        text: extractApiError(err, 'Gagal menghapus kriteria.'),
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-md bg-[#D9E3F0] text-[#2C3E50] text-xs font-semibold border border-[#4A90E2]/25 mb-2">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#2980B9]" />
            <span>Phase 1 — Intelligence</span>
          </div>
          <h1 className="text-2xl font-bold text-[#2C3E50] tracking-tight">
            Kriteria &amp; Bobot Keputusan
          </h1>
          <p className="mt-1 text-xs text-[#333333]/75">
            Kelola definisi kriteria Benefit/Cost, satuan, dan bobot preferensi manual.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setCreateForm(EMPTY_CREATE_FORM);
            setCreateError(null);
            setAddModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#4A90E2] text-white hover:bg-[#2980B9] transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>Tambah Kriteria</span>
        </button>
      </div>

      {/* Explicit Weight Role Banner */}
      <div className="rounded-xl bg-[#D9E3F0]/45 border border-[#4A90E2]/30 p-4 flex items-start gap-3">
        <Info className="w-4 h-4 text-[#2980B9] shrink-0 mt-0.5" />
        <div className="text-xs text-[#333333]/85 leading-relaxed">
          <span className="text-[#2C3E50] font-semibold">Pemisahan Sumber Bobot SPK: </span>
          Kolom <span className="text-[#2C3E50] font-semibold">Bobot Manual</span> digunakan langsung oleh metode{' '}
          <span className="text-[#2C3E50] font-semibold">SAW, WP, dan TOPSIS</span> (wajib berjumlah tepat{' '}
          <span className="font-mono text-[#2980B9] font-semibold">100.00%</span> / <span className="font-mono">1.0</span>).
          Sementara itu, kolom <span className="text-[#2C3E50] font-semibold">Bobot AHP</span> dihitung otomatis dari matriks perbandingan berpasangan 6×6 pada halaman{' '}
          <span className="text-[#2C3E50] font-semibold">Pembobotan AHP</span> dan digunakan oleh metode{' '}
          <span className="text-[#2C3E50] font-semibold">AHP-TOPSIS</span>.
        </div>
      </div>

      {banner && (
        <div
          className={`rounded-xl px-4 py-3 border text-xs flex items-center justify-between gap-3 ${
            banner.type === 'error'
              ? 'bg-[#DC2626]/10 border-[#DC2626]/40 text-[#B91C1C]'
              : 'bg-[#50E3C2]/20 border-[#50E3C2] text-[#2C3E50]'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-[#2980B9] shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-[#333333]/65 hover:text-[#2C3E50]"
            aria-label="Tutup pesan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/40 p-4 text-xs text-[#B91C1C] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Live Weight Guard & Criteria Table */}
      <section className="rounded-xl bg-white border border-[#E8E8E8] shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E8E8E8] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-base font-semibold text-[#2C3E50]">
              Daftar Kriteria ({criteria.length})
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold tabular-nums ${
                parsedWeightStats.isExactOne
                  ? 'bg-[#50E3C2] text-[#2C3E50]'
                  : 'bg-[#DC2626] text-white'
              }`}
            >
              {parsedWeightStats.isExactOne ? (
                <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.4]" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 stroke-[2.4]" />
              )}
              <span>
                Total Bobot Manual: {(parsedWeightStats.sum * 100).toFixed(2)}% (
                {parsedWeightStats.sum.toFixed(4)})
              </span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleEqualizeWeights}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#F5F5F5] text-[#2C3E50] border border-[#E8E8E8] hover:border-[#4A90E2] hover:bg-[#D9E3F0]/40 transition-colors"
            >
              Bobot Merata (1/N)
            </button>
            {parsedWeightStats.isDirty && (
              <button
                type="button"
                onClick={handleResetDraft}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#F5F5F5] text-[#333333] border border-[#E8E8E8] hover:border-[#4A90E2] hover:text-[#2C3E50] transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Batal Ubah</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleSaveWeights}
              disabled={savingWeights || !parsedWeightStats.isExactOne}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#4A90E2] text-white hover:bg-[#2980B9] disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
            >
              {savingWeights ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5 stroke-[2.4]" />
              )}
              <span>Simpan Bobot Manual</span>
            </button>
          </div>
        </div>

        {loading && criteria.length === 0 ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-[#333333]/70">
            <Loader2 className="w-4 h-4 animate-spin text-[#4A90E2]" />
            <span>Memuat kriteria...</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-[#2C3E50] text-white">
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider border-b border-white/10">
                    Kode
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider border-b border-white/10">
                    Nama Kriteria
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider border-b border-white/10">
                    Atribut
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider border-b border-white/10">
                    Satuan
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider border-b border-white/10">
                    Bobot Manual (0–1)
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider border-b border-white/10">
                    Persentase
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider border-b border-white/10">
                    Bobot AHP
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wider border-b border-white/10">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E8E8]">
                {criteria.map((c) => {
                  const rawDraft = draftWeights[c.id] ?? String(c.manual_weight);
                  const numericDraft = Number(rawDraft);
                  const pctText = Number.isFinite(numericDraft)
                    ? `${(numericDraft * 100).toFixed(2)}%`
                    : '—';
                  const isBenefit = c.type === 'benefit';

                  return (
                    <tr key={c.id} className="hover:bg-[#D9E3F0]/30 transition-colors">
                      <td className="px-4 py-3 font-mono text-xs font-bold text-[#2980B9] whitespace-nowrap">
                        {c.code}
                      </td>
                      <td className="px-4 py-3 text-sm font-medium text-[#2C3E50]">
                        {c.name}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded text-xs font-bold uppercase ${
                            isBenefit
                              ? 'bg-[#50E3C2] text-[#2C3E50]'
                              : 'bg-[#FFC107] text-[#2C3E50]'
                          }`}
                        >
                          {isBenefit ? 'Benefit' : 'Cost'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#333333]/75 whitespace-nowrap">
                        {c.unit}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <input
                          type="number"
                          min="0"
                          max="1"
                          step="0.01"
                          aria-label={`Bobot manual ${c.code}`}
                          value={rawDraft}
                          onChange={(e) => handleWeightChange(c.id, e.target.value)}
                          className="w-28 px-2.5 py-1.5 rounded-lg bg-white border border-[#E8E8E8] focus:border-[#4A90E2] focus:ring-2 focus:ring-[#4A90E2]/20 focus:outline-none text-right font-mono text-xs text-[#2C3E50] tabular-nums"
                        />
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-[#333333]/85 tabular-nums whitespace-nowrap">
                        {pctText}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <ScoreCell value={c.ahp_weight} decimals={4} />
                      </td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(c)}
                          title={`Hapus kriteria ${c.code}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-white text-[#DC2626] border border-[#DC2626]/30 hover:bg-[#DC2626]/10 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-[#F5F5F5] border-t-2 border-[#D9E3F0]">
                <tr>
                  <td colSpan={4} className="px-4 py-3 text-xs font-semibold text-[#2C3E50]">
                    Total Agregat Bobot
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-bold tabular-nums">
                    <span
                      className={
                        parsedWeightStats.isExactOne ? 'text-[#2980B9]' : 'text-[#DC2626]'
                      }
                    >
                      {parsedWeightStats.sum.toFixed(4)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-bold tabular-nums">
                    <span
                      className={
                        parsedWeightStats.isExactOne ? 'text-[#2980B9]' : 'text-[#DC2626]'
                      }
                    >
                      {(parsedWeightStats.sum * 100).toFixed(2)}%
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <ScoreCell
                      value={criteria.reduce((acc, c) => acc + Number(c.ahp_weight || 0), 0)}
                      decimals={4}
                      highlight
                    />
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* Add Criterion Modal */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2C3E50]/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-criterion-title"
        >
          <div className="w-full max-w-lg rounded-xl bg-white border border-[#E8E8E8] shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E8E8E8] flex items-center justify-between">
              <h3 id="add-criterion-title" className="text-sm font-semibold text-[#2C3E50]">
                Tambah Kriteria Baru
              </h3>
              <button
                type="button"
                onClick={() => !creating && setAddModalOpen(false)}
                className="text-[#333333]/60 hover:text-[#2C3E50]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-5 space-y-4">
              {createError && (
                <div className="rounded-lg bg-[#DC2626]/10 border border-[#DC2626]/40 px-3 py-2 text-xs text-[#B91C1C]">
                  {createError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#2C3E50] mb-1">
                    Kode Kriteria *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="cth: C7"
                    value={createForm.code}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, code: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#E8E8E8] focus:border-[#4A90E2] focus:ring-2 focus:ring-[#4A90E2]/20 focus:outline-none text-xs text-[#333333] font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#2C3E50] mb-1">
                    Atribut *
                  </label>
                  <select
                    value={createForm.type}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, type: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#E8E8E8] focus:border-[#4A90E2] focus:ring-2 focus:ring-[#4A90E2]/20 focus:outline-none text-xs text-[#333333]"
                  >
                    <option value="benefit">Benefit (Lebih tinggi lebih baik)</option>
                    <option value="cost">Cost (Lebih rendah lebih baik)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#2C3E50] mb-1">
                  Nama Kriteria *
                </label>
                <input
                  type="text"
                  required
                  placeholder="cth: Skalabilitas Arsitektur"
                  value={createForm.name}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, name: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg bg-white border border-[#E8E8E8] focus:border-[#4A90E2] focus:ring-2 focus:ring-[#4A90E2]/20 focus:outline-none text-xs text-[#333333]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#2C3E50] mb-1">
                    Satuan *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="cth: Skala 1-5"
                    value={createForm.unit}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, unit: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#E8E8E8] focus:border-[#4A90E2] focus:ring-2 focus:ring-[#4A90E2]/20 focus:outline-none text-xs text-[#333333]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#2C3E50] mb-1">
                    Bobot Manual (0–1)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="1"
                    step="any"
                    value={createForm.manual_weight}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, manual_weight: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#E8E8E8] focus:border-[#4A90E2] focus:ring-2 focus:ring-[#4A90E2]/20 focus:outline-none text-xs text-[#333333] font-mono tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#2C3E50] mb-1">
                    Urutan (Opsional)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="Auto"
                    value={createForm.sort_order}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, sort_order: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#E8E8E8] focus:border-[#4A90E2] focus:ring-2 focus:ring-[#4A90E2]/20 focus:outline-none text-xs text-[#333333] font-mono tabular-nums"
                  />
                </div>
              </div>

              <p className="text-[11px] text-[#333333]/70">
                Jika bobot &gt; 0, bobot kriteria lain akan diskalakan otomatis agar total tetap 1.00. Skor alternatif untuk kriteria baru diisi default 1 dan pasangan AHP diisi 1/1.
              </p>

              <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#E8E8E8]">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  disabled={creating}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[#F5F5F5] text-[#333333] border border-[#E8E8E8] hover:border-[#4A90E2]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#4A90E2] text-white hover:bg-[#2980B9] disabled:opacity-60 shadow-sm"
                >
                  {creating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Simpan Kriteria</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2C3E50]/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl bg-white border border-[#E8E8E8] shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E8E8E8] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#2C3E50]">Konfirmasi Hapus Kriteria</h3>
              <button
                type="button"
                onClick={() => !deleting && setDeleteTarget(null)}
                className="text-[#333333]/60 hover:text-[#2C3E50]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-5 py-4 text-xs text-[#333333]/80 space-y-2 leading-relaxed">
              <p>
                Hapus kriteria{' '}
                <span className="font-mono font-bold text-[#2980B9]">{deleteTarget.code}</span>{' '}
                — <span className="text-[#2C3E50] font-semibold">{deleteTarget.name}</span>?
              </p>
              <p className="text-[#F39C12] font-medium">
                Minimal 3 kriteria harus tetap aktif agar konsistensi AHP (RI &gt; 0) tetap valid.
              </p>
            </div>
            <div className="px-5 py-3.5 bg-[#F5F5F5] border-t border-[#E8E8E8] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-white text-[#333333] border border-[#E8E8E8] hover:border-[#4A90E2]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#DC2626] text-white hover:brightness-110 disabled:opacity-60"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Ya, Hapus</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
