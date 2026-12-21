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
import PageSkeleton from '../components/PageSkeleton';
import { useLanguage } from '../context/LanguageContext';

export default function AlternativesPage() {
  const { refreshVersion, triggerRefresh } = useAppContext();
  const { t } = useLanguage();

  const [criteria, setCriteria] = useState([]);
  const [alternatives, setAlternatives] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [banner, setBanner] = useState(null);

  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [exportingCsv, setExportingCsv] = useState(false);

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
      setError(extractApiError(err, t('alternatives.loadError')));
    } finally {
      setLoading(false);
    }
  }, [search, sourceFilter, t]);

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
          t('alternatives.scorePositiveError', { code: c.code, name: c.name })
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
          text: t('alternatives.createSuccess', {
            code: payload.code,
            name: payload.name,
          }),
        });
      } else {
        await updateAlternative(editingId, payload);
        setBanner({
          type: 'success',
          text: t('alternatives.updateSuccess', {
            code: payload.code,
            name: payload.name,
          }),
        });
      }
      setModalMode(null);
      await loadAlternatives();
      await triggerRefresh();
    } catch (err) {
      setFormError(extractApiError(err, t('alternatives.saveError')));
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
        text: t('alternatives.deleteSuccess', { code: removed }),
      });
    } catch (err) {
      setDeleteTarget(null);
      setBanner({
        type: 'error',
        text: extractApiError(err, t('alternatives.deleteError')),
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
        text: extractApiError(err, t('alternatives.exportError')),
      });
    } finally {
      setExportingCsv(false);
    }
  };

  if (loading && alternatives.length === 0 && !search && sourceFilter === 'all') {
    return <PageSkeleton cards={0} rows={8} />;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-lg text-xs font-semibold spk-badge-phase mb-2">
            <Layers className="w-3.5 h-3.5 text-spk-accent" />
            <span>{t('alternatives.phaseBadge')}</span>
          </div>
          <h1 className="text-2xl font-bold text-spk-text tracking-tight">
            {t('alternatives.title')}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-spk-secondary">
            {t('alternatives.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exportingCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs spk-btn-secondary disabled:opacity-60"
          >
            {exportingCsv ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-spk-accent" />
            ) : (
              <Download className="w-3.5 h-3.5 text-spk-accent" />
            )}
            <span>{t('alternatives.exportCsv')}</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs spk-btn-primary shadow-xs"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>{t('alternatives.addBtn')}</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="spk-card shadow-sm p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-spk-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={t('alternatives.searchPh')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 spk-input text-xs placeholder:text-spk-muted"
          />
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-spk-inset border border-spk-border p-1">
          {[
            { value: 'all', label: t('common.all') },
            { value: 'wajib_brief', label: t('common.wajibBrief') },
            { value: 'tambahan', label: t('common.tambahan') },
          ].map((tab) => {
            const active = sourceFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setSourceFilter(tab.value)}
                className={`px-3 py-1.5 rounded-lg text-xs transition-all ${
                  active
                    ? 'bg-[#8CB31D] text-[#0A0C09] font-extrabold shadow-xs'
                    : 'text-spk-secondary hover:text-spk-text font-medium'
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
          className={`rounded-2xl px-4 py-3 border text-xs flex items-center justify-between gap-3 ${
            banner.type === 'error'
              ? 'bg-spk-dangerbg border-spk-dangerborder text-spk-dangertext'
              : 'bg-spk-elevated border-spk-borderaccent text-spk-text'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-spk-danger shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-spk-accent shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-spk-secondary hover:text-spk-text"
            aria-label={t('common.close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-2xl bg-spk-dangerbg border border-spk-dangerborder p-4 text-xs text-spk-dangertext flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-spk-danger shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Alternatives Matrix Table */}
      <section className="spk-card shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-spk-border flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-spk-text">
            {t('alternatives.showingCount', { count: alternatives.length })}
          </h2>
          <span className="text-[11px] text-spk-secondary">
            {t('common.precisionHint')}
          </span>
        </div>

        {alternatives.length === 0 ? (
          <div className="py-10 px-5 text-center text-xs sm:text-sm text-spk-secondary">
            {search || sourceFilter !== 'all'
              ? t('alternatives.emptySearch')
              : t('table.emptyMatrix')}
          </div>
        ) : (
          <div className="overflow-x-auto thin-scrollbar">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-spk-thead text-spk-theadtext">
                  <th className="sticky left-0 z-20 bg-spk-thead px-4 py-3 text-left text-xs font-bold uppercase tracking-wider border-b border-r border-spk-theadborder min-w-[205px]">
                    {t('table.alternative')}
                  </th>
                  <th className="px-3.5 py-3 text-left text-xs font-bold uppercase tracking-wider border-b border-spk-theadborder whitespace-nowrap">
                    {t('table.source')}
                  </th>
                  {criteria.map((c) => (
                    <th
                      key={c.id}
                      className="px-3.5 py-3 text-right text-xs font-bold uppercase tracking-wider border-b border-spk-theadborder whitespace-nowrap"
                    >
                      <div className="inline-flex flex-col items-end gap-0.5">
                        <div className="flex items-center gap-1.5">
                          <span>{c.code}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                              c.type === 'benefit'
                                ? 'bg-[#8CB31D] text-[#0A0C09]'
                                : 'bg-[#F59E0B] text-[#0A0C09]'
                            }`}
                          >
                            {c.type === 'benefit' ? 'B' : 'C'}
                          </span>
                        </div>
                        <span className="text-[10px] font-normal normal-case text-spk-theadsub">
                          {c.unit}
                        </span>
                      </div>
                    </th>
                  ))}
                  <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider border-b border-spk-theadborder min-w-[220px]">
                    {t('alternatives.colRationale')}
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-bold uppercase tracking-wider border-b border-spk-theadborder whitespace-nowrap">
                    {t('common.actions')}
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-spk-border">
                {alternatives.map((alt) => {
                  const isWajib = alt.source_type === 'wajib_brief';
                  return (
                    <tr
                      key={alt.id}
                      className="group hover:bg-spk-hover transition-colors duration-150"
                    >
                      <td className="sticky left-0 z-10 bg-spk-surface group-hover:bg-spk-stickyhover px-4 py-2.5 border-r border-spk-border transition-colors duration-150">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-xs font-bold text-spk-accent shrink-0">
                            {alt.code}
                          </span>
                          <span
                            className="text-xs font-medium text-spk-text truncate max-w-[175px]"
                            title={alt.name}
                          >
                            {alt.name}
                          </span>
                        </div>
                      </td>

                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                            isWajib
                              ? 'bg-spk-elevated text-spk-text border border-spk-borderaccent'
                              : 'bg-spk-inset text-spk-secondary border border-spk-border'
                          }`}
                        >
                          {isWajib ? t('common.wajibBrief') : t('common.tambahan')}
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

                      <td className="px-4 py-2.5 text-xs text-spk-secondary max-w-[260px]">
                        <span className="line-clamp-2" title={alt.rationale}>
                          {alt.rationale || '—'}
                        </span>
                      </td>

                      <td className="px-4 py-2.5 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(alt)}
                            title={`${t('common.edit')} ${alt.code}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-spk-inset text-spk-text border border-spk-border hover:border-[#8CB31D] transition-colors"
                          >
                            <Edit3 className="w-3 h-3 text-spk-accent" />
                            <span>{t('common.edit')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(alt)}
                            title={`${t('common.delete')} ${alt.code}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-spk-inset text-spk-danger border border-spk-dangerborder hover:bg-spk-dangerbg transition-colors"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>{t('common.delete')}</span>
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) setModalMode(null);
          }}
        >
          <div className="w-[95vw] max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-spk-surface border border-spk-border shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-spk-border flex items-center justify-between shrink-0">
              <h3 className="text-sm font-bold text-spk-text">
                {modalMode === 'create'
                  ? t('alternatives.modalCreateTitle')
                  : t('alternatives.modalEditTitle', { code: formState.code })}
              </h3>
              <button
                type="button"
                onClick={() => !submitting && setModalMode(null)}
                className="p-1 rounded-lg text-spk-secondary hover:text-spk-text hover:bg-spk-elevated"
                aria-label={t('common.close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleFormSubmit}
              className="p-5 space-y-4 overflow-y-auto thin-scrollbar"
            >
              {formError && (
                <div className="rounded-xl bg-spk-dangerbg border border-spk-dangerborder px-3 py-2 text-xs text-spk-dangertext">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-spk-text mb-1">
                    {t('alternatives.fieldCode')}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={t('alternatives.fieldCodePh')}
                    value={formState.code}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, code: e.target.value }))
                    }
                    className="w-full px-3 py-2 spk-input text-xs font-mono"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-spk-text mb-1">
                    {t('alternatives.fieldName')}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={t('alternatives.fieldNamePh')}
                    value={formState.name}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, name: e.target.value }))
                    }
                    className="w-full px-3 py-2 spk-input text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-spk-text mb-1">
                    {t('alternatives.fieldSource')}
                  </label>
                  <select
                    value={formState.source_type}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, source_type: e.target.value }))
                    }
                    className="w-full px-3 py-2 spk-input text-xs"
                  >
                    <option value="wajib_brief">{t('common.wajibBrief')}</option>
                    <option value="tambahan">{t('common.tambahan')}</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-spk-text mb-1">
                    {t('alternatives.fieldRationale')}
                  </label>
                  <input
                    type="text"
                    placeholder={t('alternatives.fieldRationalePh')}
                    value={formState.rationale}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, rationale: e.target.value }))
                    }
                    className="w-full px-3 py-2 spk-input text-xs"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-spk-border">
                <div className="text-xs font-bold text-spk-text mb-2.5">
                  {t('alternatives.scoresSectionTitle')}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {criteria.map((c) => (
                    <div key={c.id} className="spk-inset-box p-3">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="font-mono text-xs font-bold text-spk-accent">
                          {c.code}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                            c.type === 'benefit'
                              ? 'bg-[#8CB31D] text-[#0A0C09]'
                              : 'bg-[#F59E0B] text-[#0A0C09]'
                          }`}
                        >
                          {c.type === 'benefit' ? t('common.benefit') : t('common.cost')}
                        </span>
                      </div>
                      <label
                        className="block text-[11px] text-spk-secondary mb-1.5 truncate"
                        title={`${c.name} (${c.unit})`}
                      >
                        {c.name} ({c.unit})
                      </label>
                      <input
                        type="number"
                        min="0.0001"
                        step="any"
                        required
                        aria-label={`Score ${c.code}`}
                        value={formState.scores[c.code] ?? ''}
                        onChange={(e) =>
                          setFormState((p) => ({
                            ...p,
                            scores: { ...p.scores, [c.code]: e.target.value },
                          }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg bg-spk-surface border border-spk-border focus:border-[#8CB31D] focus:outline-none text-xs text-spk-text font-mono tabular-nums"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-spk-border">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  disabled={submitting}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-spk-inset text-spk-text border border-spk-border hover:border-[#8CB31D]"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs spk-btn-primary disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {modalMode === 'create'
                      ? t('alternatives.saveCreateBtn')
                      : t('alternatives.saveEditBtn')}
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleting) setDeleteTarget(null);
          }}
        >
          <div className="w-[95vw] max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-spk-surface border border-spk-border shadow-2xl">
            <div className="px-5 py-4 border-b border-spk-border flex items-center justify-between">
              <h3 className="text-sm font-bold text-spk-text">
                {t('alternatives.deleteModalTitle')}
              </h3>
              <button
                type="button"
                onClick={() => !deleting && setDeleteTarget(null)}
                className="p-1 rounded-lg text-spk-secondary hover:text-spk-text hover:bg-spk-elevated"
                aria-label={t('common.close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-5 py-4 text-xs text-spk-secondary leading-relaxed">
              {t('alternatives.deleteConfirm1')}{' '}
              <span className="font-mono font-bold text-spk-accent">
                {deleteTarget.code}
              </span>{' '}
              — <span className="text-spk-text font-semibold">{deleteTarget.name}</span>?{' '}
              {t('alternatives.deleteConfirm2')}
            </div>
            <div className="px-5 py-3.5 bg-spk-inset border-t border-spk-border flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-spk-surface text-spk-text border border-spk-border"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-spk-danger text-[#0A0C09] hover:brightness-110 disabled:opacity-60"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{t('common.yesDelete')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
