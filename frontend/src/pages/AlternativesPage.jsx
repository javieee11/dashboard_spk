import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  Layers,
  Loader2,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  createAlternative,
  deleteAlternative,
  downloadAlternativesCsv,
  extractApiError,
  getAlternatives,
  updateAlternative,
} from '../api/client';
import { useAppContext } from '../components/SidebarLayout';
import ScoreCell from '../components/ScoreCell';

export default function AlternativesPage() {
  const { refreshVersion, triggerRefresh } = useAppContext();

  const [criteria, setCriteria] = useState([]);
  const [alternatives, setAlternatives] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [banner, setBanner] = useState(null);

  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [exportingCsv, setExportingCsv] = useState(false);

  // Add / Edit modal state
  const [modalMode, setModalMode] = useState(null); // null | 'create' | 'edit'
  const [editingId, setEditingId] = useState(null);
  const [formState, setFormState] = useState({
    code: '',
    name: '',
    source_type: 'tambahan',
    rationale: '',
    scores: {},
  });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadAlternatives = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getAlternatives({
        search,
        source_type: sourceFilter,
      });
      setCriteria(res.criteria ?? []);
      setAlternatives(res.items ?? []);
    } catch (err) {
      setError(extractApiError(err, 'Gagal memuat daftar alternatif.'));
    } finally {
      setLoading(false);
    }
  }, [search, sourceFilter]);

  useEffect(() => {
    loadAlternatives();
  }, [loadAlternatives, refreshVersion]);

  const openCreateModal = () => {
    const defaultScores = {};
    for (const c of criteria) {
      defaultScores[c.code] = '1';
    }
    setModalMode('create');
    setEditingId(null);
    setFormError(null);
    setFormState({
      code: '',
      name: '',
      source_type: 'tambahan',
      rationale: '',
      scores: defaultScores,
    });
  };

  const openEditModal = (alt) => {
    const scoresMap = {};
    for (const c of criteria) {
      const val = alt.scores?.[c.code];
      scoresMap[c.code] = val !== undefined && val !== null ? String(val) : '';
    }
    setModalMode('edit');
    setEditingId(alt.id);
    setFormError(null);
    setFormState({
      code: alt.code,
      name: alt.name,
      source_type: alt.source_type,
      rationale: alt.rationale || '',
      scores: scoresMap,
    });
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setFormError(null);

    const parsedScores = {};
    for (const c of criteria) {
      const raw = formState.scores[c.code];
      const num = Number(raw);
      if (raw === '' || raw === undefined || !Number.isFinite(num) || num <= 0) {
        setFormError(
          `Skor ${c.code} (${c.name}) wajib bernilai lebih besar dari 0 (min 0.0001).`
        );
        return;
      }
      parsedScores[c.code] = num;
    }

    const payload = {
      code: formState.code.trim(),
      name: formState.name.trim(),
      source_type: formState.source_type,
      rationale: formState.rationale.trim(),
      scores: parsedScores,
    };

    setSubmitting(true);
    try {
      if (modalMode === 'create') {
        await createAlternative(payload);
        setBanner({
          type: 'success',
          text: `Alternatif ${payload.code} (${payload.name}) berhasil ditambahkan.`,
        });
      } else {
        await updateAlternative(editingId, payload);
        setBanner({
          type: 'success',
          text: `Alternatif ${payload.code} (${payload.name}) berhasil diperbarui.`,
        });
      }
      setModalMode(null);
      await loadAlternatives();
      await triggerRefresh();
    } catch (err) {
      setFormError(extractApiError(err, 'Gagal menyimpan alternatif.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setBanner(null);
    try {
      await deleteAlternative(deleteTarget.id);
      const removed = deleteTarget.code;
      setDeleteTarget(null);
      await loadAlternatives();
      await triggerRefresh();
      setBanner({
        type: 'success',
        text: `Alternatif ${removed} berhasil dihapus dan seluruh peringkat dihitung ulang.`,
      });
    } catch (err) {
      setDeleteTarget(null);
      setBanner({
        type: 'error',
        text: extractApiError(err, 'Gagal menghapus alternatif.'),
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    setBanner(null);
    try {
      await downloadAlternativesCsv();
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractApiError(err, 'Gagal mengunduh CSV alternatif.'),
      });
    } finally {
      setExportingCsv(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-md bg-[#D9E3F0] text-[#2C3E50] text-xs font-semibold border border-[#4A90E2]/25 mb-2">
            <Layers className="w-3.5 h-3.5 text-[#2980B9]" />
            <span>Phase 1 — Intelligence</span>
          </div>
          <h1 className="text-2xl font-bold text-[#2C3E50] tracking-tight">
            Alternatif Fitur &amp; Matriks Skor
          </h1>
          <p className="mt-1 text-xs text-[#333333]/75">
            Seluruh nilai skor mentah wajib &gt; 0 (divalidasi oleh UI, FastAPI Pydantic, dan MySQL CHECK constraint).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exportingCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#D9E3F0] text-[#2C3E50] border border-[#4A90E2]/30 hover:bg-[#4A90E2] hover:text-white disabled:opacity-60 transition-colors"
          >
            {exportingCsv ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#4A90E2] text-white hover:bg-[#2980B9] transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Tambah Alternatif</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="rounded-xl bg-white border border-[#E8E8E8] shadow-sm p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#333333]/50 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari kode (A05) atau nama fitur..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#F5F5F5] border border-[#E8E8E8] focus:bg-white focus:border-[#4A90E2] focus:ring-2 focus:ring-[#4A90E2]/20 focus:outline-none text-xs text-[#333333] placeholder:text-[#333333]/50"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { value: 'all', label: 'Semua' },
            { value: 'wajib_brief', label: 'Wajib Brief' },
            { value: 'tambahan', label: 'Tambahan' },
          ].map((tab) => {
            const active = sourceFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setSourceFilter(tab.value)}
                className={`px-3 py-1.5 rounded-lg text-xs transition-all ${
                  active
                    ? 'bg-[#4A90E2] text-white font-semibold shadow-sm'
                    : 'bg-[#F5F5F5] text-[#333333]/80 border border-[#E8E8E8] hover:border-[#4A90E2] hover:text-[#2C3E50]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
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

      {/* Alternatives Matrix Table */}
      <section className="rounded-xl bg-white border border-[#E8E8E8] shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E8E8E8] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#2C3E50]">
            Menampilkan {alternatives.length} Alternatif
          </h2>
          <span className="text-[11px] text-[#333333]/70">
            Hover nilai untuk melihat presisi IEEE-754 (10 desimal)
          </span>
        </div>

        {loading && alternatives.length === 0 ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-[#333333]/70">
            <Loader2 className="w-4 h-4 animate-spin text-[#4A90E2]" />
            <span>Memuat alternatif...</span>
          </div>
        ) : alternatives.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#333333]/70">
            Tidak ada alternatif yang cocok dengan filter pencarian.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-[#2C3E50] text-white">
                  <th className="sticky left-0 z-20 bg-[#2C3E50] px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider border-b border-r border-white/10 min-w-[210px]">
                    Alternatif
                  </th>
                  <th className="px-3.5 py-3 text-left text-xs font-semibold uppercase tracking-wider border-b border-white/10 whitespace-nowrap">
                    Sumber
                  </th>
                  {criteria.map((c) => (
                    <th
                      key={c.id}
                      className="px-3.5 py-3 text-right text-xs font-semibold uppercase tracking-wider border-b border-white/10 whitespace-nowrap"
                    >
                      <div className="inline-flex flex-col items-end gap-0.5">
                        <div className="flex items-center gap-1.5">
                          <span>{c.code}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                              c.type === 'benefit'
                                ? 'bg-[#50E3C2] text-[#2C3E50]'
                                : 'bg-[#FFC107] text-[#2C3E50]'
                            }`}
                          >
                            {c.type === 'benefit' ? 'B' : 'C'}
                          </span>
                        </div>
                        <span className="text-[10px] font-normal normal-case text-[#D9E3F0]/85">
                          {c.unit}
                        </span>
                      </div>
                    </th>
                  ))}
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider border-b border-white/10 min-w-[220px]">
                    Rasional
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wider border-b border-white/10 whitespace-nowrap">
                    Aksi
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[#E8E8E8]">
                {alternatives.map((alt) => {
                  const isWajib = alt.source_type === 'wajib_brief';
                  return (
                    <tr
                      key={alt.id}
                      className="group hover:bg-[#D9E3F0]/35 transition-colors"
                    >
                      <td className="sticky left-0 z-10 bg-white group-hover:bg-[#EEF3F9] px-4 py-2.5 border-r border-[#E8E8E8] transition-colors">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-xs font-bold text-[#2980B9] shrink-0">
                            {alt.code}
                          </span>
                          <span className="text-xs font-medium text-[#2C3E50] truncate max-w-[175px]" title={alt.name}>
                            {alt.name}
                          </span>
                        </div>
                      </td>

                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium ${
                            isWajib
                              ? 'bg-[#D9E3F0] text-[#2C3E50] border border-[#4A90E2]/30'
                              : 'bg-[#F5F5F5] text-[#333333]/75 border border-[#E8E8E8]'
                          }`}
                        >
                          {isWajib ? 'Wajib Brief' : 'Tambahan'}
                        </span>
                      </td>

                      {criteria.map((c) => (
                        <td
                          key={c.id}
                          className="px-3.5 py-2.5 text-right whitespace-nowrap"
                        >
                          <ScoreCell
                            value={alt.scores?.[c.code]}
                            integer
                            decimals={2}
                          />
                        </td>
                      ))}

                      <td className="px-4 py-2.5 text-xs text-[#333333]/75 max-w-[260px]">
                        <span className="line-clamp-2" title={alt.rationale}>
                          {alt.rationale || '—'}
                        </span>
                      </td>

                      <td className="px-4 py-2.5 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(alt)}
                            title={`Edit ${alt.code}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-[#F5F5F5] text-[#2C3E50] border border-[#E8E8E8] hover:border-[#4A90E2] hover:bg-[#D9E3F0]/50 transition-colors"
                          >
                            <Edit3 className="w-3 h-3 text-[#2980B9]" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(alt)}
                            title={`Hapus ${alt.code}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-white text-[#DC2626] border border-[#DC2626]/30 hover:bg-[#DC2626]/10 transition-colors"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Add / Edit Alternative Modal */}
      {modalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2C3E50]/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-xl bg-white border border-[#E8E8E8] shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E8E8E8] flex items-center justify-between shrink-0">
              <h3 className="text-sm font-semibold text-[#2C3E50]">
                {modalMode === 'create' ? 'Tambah Alternatif Baru' : `Edit Alternatif ${formState.code}`}
              </h3>
              <button
                type="button"
                onClick={() => !submitting && setModalMode(null)}
                className="text-[#333333]/60 hover:text-[#2C3E50]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="p-5 space-y-4 overflow-y-auto">
              {formError && (
                <div className="rounded-lg bg-[#DC2626]/10 border border-[#DC2626]/40 px-3 py-2 text-xs text-[#B91C1C]">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#2C3E50] mb-1">
                    Kode *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="cth: A16"
                    value={formState.code}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, code: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#E8E8E8] focus:border-[#4A90E2] focus:ring-2 focus:ring-[#4A90E2]/20 focus:outline-none text-xs text-[#333333] font-mono"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#2C3E50] mb-1">
                    Nama Fitur *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="cth: Integrasi POS Kasir"
                    value={formState.name}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, name: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#E8E8E8] focus:border-[#4A90E2] focus:ring-2 focus:ring-[#4A90E2]/20 focus:outline-none text-xs text-[#333333]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#2C3E50] mb-1">
                    Sumber Fitur
                  </label>
                  <select
                    value={formState.source_type}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, source_type: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#E8E8E8] focus:border-[#4A90E2] focus:ring-2 focus:ring-[#4A90E2]/20 focus:outline-none text-xs text-[#333333]"
                  >
                    <option value="wajib_brief">Wajib Brief</option>
                    <option value="tambahan">Tambahan</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#2C3E50] mb-1">
                    Rasional / Catatan
                  </label>
                  <input
                    type="text"
                    placeholder="Alasan bisnis / estimasi teknis..."
                    value={formState.rationale}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, rationale: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#E8E8E8] focus:border-[#4A90E2] focus:ring-2 focus:ring-[#4A90E2]/20 focus:outline-none text-xs text-[#333333]"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-[#E8E8E8]">
                <div className="text-xs font-semibold text-[#2C3E50] mb-2.5">
                  Skor per Kriteria (Wajib &gt; 0)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {criteria.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-lg bg-[#F5F5F5] border border-[#E8E8E8] p-3"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="font-mono text-xs font-bold text-[#2980B9]">
                          {c.code}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                            c.type === 'benefit'
                              ? 'bg-[#50E3C2] text-[#2C3E50]'
                              : 'bg-[#FFC107] text-[#2C3E50]'
                          }`}
                        >
                          {c.type}
                        </span>
                      </div>
                      <label className="block text-[11px] text-[#333333]/75 mb-1.5 truncate" title={`${c.name} (${c.unit})`}>
                        {c.name} ({c.unit})
                      </label>
                      <input
                        type="number"
                        min="0.0001"
                        step="any"
                        required
                        aria-label={`Skor ${c.code}`}
                        value={formState.scores[c.code] ?? ''}
                        onChange={(e) =>
                          setFormState((p) => ({
                            ...p,
                            scores: { ...p.scores, [c.code]: e.target.value },
                          }))
                        }
                        className="w-full px-2.5 py-1.5 rounded bg-white border border-[#E8E8E8] focus:border-[#4A90E2] focus:ring-2 focus:ring-[#4A90E2]/20 focus:outline-none text-xs text-[#333333] font-mono tabular-nums"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-[#E8E8E8]">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  disabled={submitting}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[#F5F5F5] text-[#333333] border border-[#E8E8E8] hover:border-[#4A90E2]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#4A90E2] text-white hover:bg-[#2980B9] disabled:opacity-60 shadow-sm"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {modalMode === 'create' ? 'Simpan Alternatif' : 'Perbarui Alternatif'}
                  </span>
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
              <h3 className="text-sm font-semibold text-[#2C3E50]">
                Konfirmasi Hapus Alternatif
              </h3>
              <button
                type="button"
                onClick={() => !deleting && setDeleteTarget(null)}
                className="text-[#333333]/60 hover:text-[#2C3E50]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-5 py-4 text-xs text-[#333333]/80 leading-relaxed">
              Apakah Anda yakin ingin menghapus alternatif{' '}
              <span className="font-mono font-bold text-[#2980B9]">{deleteTarget.code}</span>{' '}
              — <span className="text-[#2C3E50] font-semibold">{deleteTarget.name}</span>? Seluruh skor terkait juga akan terhapus.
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
