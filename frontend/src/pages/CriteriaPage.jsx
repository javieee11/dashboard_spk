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
import PageSkeleton from '../components/PageSkeleton';
import { useLanguage } from '../context/LanguageContext';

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
  const { t } = useLanguage();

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
      setError(extractApiError(err, t('criteria.loadError')));
    } finally {
      setLoading(false);
    }
  }, [t]);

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
        text: t('criteria.weightSumError', {
          pct: (parsedWeightStats.sum * 100).toFixed(2),
        }),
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
        text: t('criteria.saveSuccess'),
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractApiError(err, t('criteria.saveError')),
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
      setCreateError(t('criteria.rangeError'));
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
        text: t('criteria.createSuccess', { code: payload.code }),
      });
    } catch (err) {
      setCreateError(extractApiError(err, t('criteria.createError')));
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
        text: t('criteria.deleteSuccess', { code: removedCode }),
      });
    } catch (err) {
      setDeleteTarget(null);
      setBanner({
        type: 'error',
        text: extractApiError(err, t('criteria.deleteError')),
      });
    } finally {
      setDeleting(false);
    }
  };

  if (loading && criteria.length === 0) {
    return <PageSkeleton cards={0} rows={6} />;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-lg text-xs font-semibold spk-badge-phase mb-2">
            <SlidersHorizontal className="w-3.5 h-3.5 text-spk-accent" />
            <span>{t('criteria.phaseBadge')}</span>
          </div>
          <h1 className="text-2xl font-bold text-spk-text tracking-tight">
            {t('criteria.title')}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-spk-secondary">
            {t('criteria.subtitle')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setCreateForm(EMPTY_CREATE_FORM);
            setCreateError(null);
            setAddModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs spk-btn-primary shadow-xs"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>{t('criteria.addBtn')}</span>
        </button>
      </div>

      {/* Explicit Weight Role Banner */}
      <div className="spk-card p-4 flex items-start gap-3">
        <Info className="w-4 h-4 text-spk-accent shrink-0 mt-0.5" />
        <div className="text-xs text-spk-secondary leading-relaxed">
          <span className="text-spk-text font-semibold">{t('criteria.roleTitle')} </span>
          {t('criteria.rolePart1')}{' '}
          <span className="text-spk-text font-semibold">{t('criteria.roleManual')}</span>{' '}
          {t('criteria.rolePart2')}{' '}
          <span className="text-spk-text font-semibold">{t('criteria.roleMethods1')}</span>{' '}
          {t('criteria.rolePart3')}{' '}
          <span className="font-mono font-bold text-spk-accent">100.00%</span> /{' '}
          <span className="font-mono">1.0</span>
          {t('criteria.rolePart4')}{' '}
          <span className="text-spk-text font-semibold">{t('criteria.roleAhp')}</span>{' '}
          {t('criteria.rolePart5')}{' '}
          <span className="text-spk-text font-semibold">{t('criteria.roleAhpPage')}</span>{' '}
          {t('criteria.rolePart6')}{' '}
          <span className="text-spk-text font-semibold">AHP-TOPSIS</span>.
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

      {/* Live Weight Guard & Criteria Table */}
      <section className="spk-card shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-spk-border flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-base font-bold text-spk-text">
              {t('criteria.listTitle', { count: criteria.length })}
            </h2>
            {criteria.length > 0 && (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-extrabold tabular-nums ${
                  parsedWeightStats.isExactOne
                    ? 'bg-[#8CB31D] text-[#0A0C09]'
                    : 'bg-spk-danger text-[#0A0C09]'
                }`}
              >
                {parsedWeightStats.isExactOne ? (
                  <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.4]" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 stroke-[2.4]" />
                )}
                <span>
                  {t('criteria.totalManualBadge', {
                    pct: (parsedWeightStats.sum * 100).toFixed(2),
                    raw: parsedWeightStats.sum.toFixed(4),
                  })}
                </span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleEqualizeWeights}
              disabled={criteria.length === 0}
              className="px-3 py-1.5 text-xs spk-btn-secondary disabled:opacity-50"
            >
              {t('criteria.equalizeBtn')}
            </button>
            {parsedWeightStats.isDirty && (
              <button
                type="button"
                onClick={handleResetDraft}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-spk-inset text-spk-secondary border border-spk-border hover:text-spk-text transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('criteria.discardBtn')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleSaveWeights}
              disabled={savingWeights || !parsedWeightStats.isExactOne}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs spk-btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {savingWeights ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5 stroke-[2.4]" />
              )}
              <span>{t('criteria.saveWeightsBtn')}</span>
            </button>
          </div>
        </div>

        {criteria.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs sm:text-sm text-spk-secondary">
            {t('table.emptyMatrix')}
          </div>
        ) : (
          <div className="overflow-x-auto thin-scrollbar">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-spk-thead text-spk-theadtext">
                  <th className="sticky left-0 z-20 bg-spk-thead px-4 py-3 text-left text-xs font-bold uppercase tracking-wider border-b border-r border-spk-theadborder">
                    {t('criteria.colCode')}
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider border-b border-spk-theadborder min-w-[190px]">
                    {t('criteria.colName')}
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider border-b border-spk-theadborder">
                    {t('criteria.colType')}
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider border-b border-spk-theadborder">
                    {t('criteria.colUnit')}
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-wider border-b border-spk-theadborder whitespace-nowrap">
                    {t('criteria.colManualWeight')}
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-wider border-b border-spk-theadborder">
                    {t('criteria.colPercent')}
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-wider border-b border-spk-theadborder whitespace-nowrap">
                    {t('criteria.colAhpWeight')}
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-bold uppercase tracking-wider border-b border-spk-theadborder">
                    {t('common.actions')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-spk-border">
                {criteria.map((c) => {
                  const rawDraft = draftWeights[c.id] ?? String(c.manual_weight);
                  const numericDraft = Number(rawDraft);
                  const pctText = Number.isFinite(numericDraft)
                    ? `${(numericDraft * 100).toFixed(2)}%`
                    : '—';
                  const isBenefit = c.type === 'benefit';

                  return (
                    <tr key={c.id} className="group hover:bg-spk-hover transition-colors duration-150">
                      <td className="sticky left-0 z-10 bg-spk-surface group-hover:bg-spk-stickyhover px-4 py-3 font-mono text-xs font-bold text-spk-accent border-r border-spk-border whitespace-nowrap transition-colors duration-150">
                        {c.code}
                      </td>
                      <td className="px-4 py-3 text-sm font-medium text-spk-text">
                        {c.name}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-extrabold uppercase ${
                            isBenefit
                              ? 'bg-[#8CB31D] text-[#0A0C09]'
                              : 'bg-[#F59E0B] text-[#0A0C09]'
                          }`}
                        >
                          {isBenefit ? t('common.benefit') : t('common.cost')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-spk-secondary whitespace-nowrap">
                        {c.unit}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <input
                          type="number"
                          min="0"
                          max="1"
                          step="0.01"
                          aria-label={`${t('criteria.colManualWeight')} ${c.code}`}
                          value={rawDraft}
                          onChange={(e) => handleWeightChange(c.id, e.target.value)}
                          className="w-28 px-2.5 py-1.5 spk-input text-right font-mono text-xs tabular-nums"
                        />
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-spk-secondary tabular-nums whitespace-nowrap">
                        {pctText}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <ScoreCell value={c.ahp_weight} decimals={4} />
                      </td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(c)}
                          title={`${t('common.delete')} ${c.code}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-spk-inset text-spk-danger border border-spk-dangerborder hover:bg-spk-dangerbg transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{t('common.delete')}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-spk-footer border-t-2 border-spk-borderaccent">
                <tr>
                  <td className="sticky left-0 z-10 bg-spk-footer px-4 py-3 text-xs font-bold text-spk-text border-r border-spk-border">
                    Σ
                  </td>
                  <td colSpan={3} className="px-4 py-3 text-xs font-bold text-spk-text">
                    {t('criteria.totalFooter')}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-bold tabular-nums">
                    <span
                      className={
                        parsedWeightStats.isExactOne ? 'text-spk-accent' : 'text-spk-danger'
                      }
                    >
                      {parsedWeightStats.sum.toFixed(4)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-bold tabular-nums">
                    <span
                      className={
                        parsedWeightStats.isExactOne ? 'text-spk-accent' : 'text-spk-danger'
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-criterion-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !creating) setAddModalOpen(false);
          }}
        >
          <div className="w-[95vw] max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-spk-surface border border-spk-border shadow-2xl">
            <div className="px-5 py-4 border-b border-spk-border flex items-center justify-between">
              <h3 id="add-criterion-title" className="text-sm font-bold text-spk-text">
                {t('criteria.modalAddTitle')}
              </h3>
              <button
                type="button"
                onClick={() => !creating && setAddModalOpen(false)}
                className="p-1 rounded-lg text-spk-secondary hover:text-spk-text hover:bg-spk-elevated"
                aria-label={t('common.close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-5 space-y-4">
              {createError && (
                <div className="rounded-xl bg-spk-dangerbg border border-spk-dangerborder px-3 py-2 text-xs text-spk-dangertext">
                  {createError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-spk-text mb-1">
                    {t('criteria.fieldCode')}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={t('criteria.fieldCodePh')}
                    value={createForm.code}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, code: e.target.value }))
                    }
                    className="w-full px-3 py-2 spk-input text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-spk-text mb-1">
                    {t('criteria.fieldType')}
                  </label>
                  <select
                    value={createForm.type}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, type: e.target.value }))
                    }
                    className="w-full px-3 py-2 spk-input text-xs"
                  >
                    <option value="benefit">{t('criteria.optBenefit')}</option>
                    <option value="cost">{t('criteria.optCost')}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-spk-text mb-1">
                  {t('criteria.fieldName')}
                </label>
                <input
                  type="text"
                  required
                  placeholder={t('criteria.fieldNamePh')}
                  value={createForm.name}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, name: e.target.value }))
                  }
                  className="w-full px-3 py-2 spk-input text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-spk-text mb-1">
                    {t('criteria.fieldUnit')}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={t('criteria.fieldUnitPh')}
                    value={createForm.unit}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, unit: e.target.value }))
                    }
                    className="w-full px-3 py-2 spk-input text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-spk-text mb-1">
                    {t('criteria.fieldWeight')}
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
                    className="w-full px-3 py-2 spk-input text-xs font-mono tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-spk-text mb-1">
                    {t('criteria.fieldOrder')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    placeholder={t('criteria.fieldOrderPh')}
                    value={createForm.sort_order}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, sort_order: e.target.value }))
                    }
                    className="w-full px-3 py-2 spk-input text-xs font-mono tabular-nums"
                  />
                </div>
              </div>

              <p className="text-[11px] text-spk-secondary leading-relaxed">
                {t('criteria.modalHelper')}
              </p>

              <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-spk-border">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  disabled={creating}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-spk-inset text-spk-text border border-spk-border hover:border-[#8CB31D]"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs spk-btn-primary disabled:opacity-60"
                >
                  {creating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{t('criteria.saveCriterionBtn')}</span>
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
                {t('criteria.deleteModalTitle')}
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
            <div className="px-5 py-4 text-xs text-spk-secondary space-y-2 leading-relaxed">
              <p>
                {t('criteria.deleteQuestion')}{' '}
                <span className="font-mono font-bold text-spk-accent">
                  {deleteTarget.code}
                </span>{' '}
                — <span className="text-spk-text font-semibold">{deleteTarget.name}</span>?
              </p>
              <p className="text-spk-amber font-medium">{t('criteria.deleteWarn')}</p>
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
