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
import PageSkeleton from '../components/PageSkeleton';
import { useLanguage } from '../context/LanguageContext';

const SAATY_OPTIONS = [
  { label: '1/9', numerator: 1, denominator: 9, idDesc: 'Mutlak kurang penting (1/9)', enDesc: 'Extremely less important (1/9)' },
  { label: '1/8', numerator: 1, denominator: 8, idDesc: 'Sangat-sangat kurang penting (1/8)', enDesc: 'Very to extremely less important (1/8)' },
  { label: '1/7', numerator: 1, denominator: 7, idDesc: 'Sangat lebih kurang penting (1/7)', enDesc: 'Very strongly less important (1/7)' },
  { label: '1/6', numerator: 1, denominator: 6, idDesc: 'Antara sangat & lebih kurang (1/6)', enDesc: 'Strongly to very strongly less (1/6)' },
  { label: '1/5', numerator: 1, denominator: 5, idDesc: 'Lebih kurang penting (1/5)', enDesc: 'Strongly less important (1/5)' },
  { label: '1/4', numerator: 1, denominator: 4, idDesc: 'Antara sedikit & lebih kurang (1/4)', enDesc: 'Moderately to strongly less (1/4)' },
  { label: '1/3', numerator: 1, denominator: 3, idDesc: 'Sedikit kurang penting (1/3)', enDesc: 'Moderately less important (1/3)' },
  { label: '1/2', numerator: 1, denominator: 2, idDesc: 'Mendekati sama (1/2)', enDesc: 'Equally to moderately less (1/2)' },
  { label: '1', numerator: 1, denominator: 1, idDesc: 'Sama penting (1)', enDesc: 'Equally important (1)' },
  { label: '2', numerator: 2, denominator: 1, idDesc: 'Mendekati sedikit lebih penting (2)', enDesc: 'Equally to moderately more (2)' },
  { label: '3', numerator: 3, denominator: 1, idDesc: 'Sedikit lebih penting (3)', enDesc: 'Moderately more important (3)' },
  { label: '4', numerator: 4, denominator: 1, idDesc: 'Antara sedikit & lebih penting (4)', enDesc: 'Moderately to strongly more (4)' },
  { label: '5', numerator: 5, denominator: 1, idDesc: 'Lebih penting (5)', enDesc: 'Strongly more important (5)' },
  { label: '6', numerator: 6, denominator: 1, idDesc: 'Antara lebih & sangat penting (6)', enDesc: 'Strongly to very strongly more (6)' },
  { label: '7', numerator: 7, denominator: 1, idDesc: 'Sangat lebih penting (7)', enDesc: 'Very strongly more important (7)' },
  { label: '8', numerator: 8, denominator: 1, idDesc: 'Sangat-sangat lebih penting (8)', enDesc: 'Very to extremely more important (8)' },
  { label: '9', numerator: 9, denominator: 1, idDesc: 'Mutlak lebih penting (9)', enDesc: 'Extremely more important (9)' },
];

function pairKey(rowId, colId) {
  return `${rowId}-${colId}`;
}

export default function AhpPage() {
  const { refreshVersion, triggerRefresh } = useAppContext();
  const { lang, t } = useLanguage();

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
      setError(extractApiError(err, t('ahp.loadError')));
    } finally {
      setLoading(false);
    }
  }, [syncDraftFromResponse, t]);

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
          text: t('ahp.saveSuccess', {
            cr: Number(res.ahp_result?.cr ?? 0).toFixed(4),
          }),
        });
      }
    } catch (err) {
      setActionMsg({
        type: 'error',
        text: extractApiError(err, t('ahp.saveError')),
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
    return <PageSkeleton cards={4} rows={6} />;
  }

  const isConsistent = Boolean(ahpResult?.is_consistent ?? true);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-lg text-xs font-semibold spk-badge-phase mb-2">
            <Grid2x2Check className="w-3.5 h-3.5 text-spk-accent" />
            <span>{t('ahp.phaseBadge')}</span>
          </div>
          <h1 className="text-2xl font-bold text-spk-text tracking-tight">
            {t('ahp.title')}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-spk-secondary">
            {t('ahp.subtitle')}
          </p>
        </div>
      </div>

      {/* Consistency Warning / Status Banner */}
      {criteria.length > 0 && (apiWarning || !isConsistent) && (
        <div className="rounded-2xl bg-spk-dangerbg border border-spk-dangerborder p-4 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-spk-danger shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <div className="font-bold text-spk-danger">{t('ahp.warnTitle')}</div>
            <p className="text-spk-dangertext">
              {lang === 'id' && apiWarning
                ? apiWarning
                : t('ahp.warnFallback', {
                    cr: Number(ahpResult.cr ?? 0).toFixed(4),
                  })}
            </p>
          </div>
        </div>
      )}

      {actionMsg && (
        <div
          className={`rounded-2xl px-4 py-3 border text-xs flex items-center gap-2.5 ${
            actionMsg.type === 'error' || actionMsg.type === 'warning'
              ? 'bg-spk-dangerbg border-spk-dangerborder text-spk-dangertext'
              : 'bg-spk-elevated border-spk-borderaccent text-spk-text'
          }`}
        >
          {actionMsg.type === 'error' || actionMsg.type === 'warning' ? (
            <AlertTriangle className="w-4 h-4 text-spk-danger shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-spk-accent shrink-0" />
          )}
          <span>{actionMsg.text}</span>
        </div>
      )}

      {error && (
        <div className="rounded-2xl bg-spk-dangerbg border border-spk-dangerborder p-4 text-xs text-spk-dangertext flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-spk-danger shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Consistency Metrics Card */}
      <section className="spk-card shadow-sm p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            {isConsistent ? (
              <ShieldCheck className="w-5 h-5 text-spk-accent" />
            ) : (
              <ShieldAlert className="w-5 h-5 text-spk-danger" />
            )}
            <h2 className="text-base font-bold text-spk-text">
              {t('ahp.auditTitle')}
            </h2>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-extrabold ${
              isConsistent
                ? 'bg-[#8CB31D] text-[#0A0C09]'
                : 'bg-spk-danger text-[#0A0C09]'
            }`}
          >
            {isConsistent ? t('ahp.badgeConsistent') : t('ahp.badgeInconsistent')}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="spk-inset-box p-3.5">
            <div className="text-[11px] text-spk-secondary">{t('ahp.lambdaMax')}</div>
            <div className="mt-1 text-base font-bold">
              <ScoreCell value={ahpResult.lambda_max} decimals={4} />
            </div>
          </div>

          <div className="spk-inset-box p-3.5">
            <div className="text-[11px] text-spk-secondary">{t('ahp.ci')}</div>
            <div className="mt-1 text-base font-bold">
              <ScoreCell value={ahpResult.ci} decimals={4} />
            </div>
          </div>

          <div className="spk-inset-box p-3.5">
            <div className="text-[11px] text-spk-secondary">
              {t('ahp.ri', { n: ahpResult.matrix_order ?? criteria.length })}
            </div>
            <div className="mt-1 text-base font-bold">
              <ScoreCell value={ahpResult.ri} decimals={2} />
            </div>
          </div>

          <div className="spk-inset-box p-3.5">
            <div className="text-[11px] text-spk-secondary">{t('ahp.cr')}</div>
            <div className="mt-1 text-base font-bold">
              <ScoreCell
                value={ahpResult.cr}
                decimals={4}
                highlight={isConsistent}
                className={!isConsistent ? '!text-spk-danger font-bold' : ''}
              />
            </div>
          </div>

          <div className="sm:col-span-2 lg:col-span-1 rounded-xl bg-spk-elevated border border-spk-borderaccent p-3.5">
            <div className="text-[11px] text-spk-secondary">{t('ahp.convergedIter')}</div>
            <div className="mt-1 text-base font-bold font-mono text-spk-accent tabular-nums">
              {t('ahp.iterLabel', { iter: ahpResult.converged_iter ?? '—' })} (A^
              {ahpResult.converged_iter ? 2 ** ahpResult.converged_iter : '—'})
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Pairwise Matrix */}
      <section className="spk-card shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-spk-border flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-spk-text">
              {t('ahp.pairwiseTitle', { n: criteria.length })}
            </h2>
            <p className="mt-0.5 text-xs text-spk-secondary">
              {t('ahp.pairwiseSub')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isDirty && (
              <button
                type="button"
                onClick={handleDiscardEdits}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-spk-inset text-spk-secondary border border-spk-border hover:text-spk-text"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('ahp.resetChoices')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleSavePairwise}
              disabled={saving || criteria.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs spk-btn-primary disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5 stroke-[2.4]" />
              )}
              <span>{t('ahp.saveRecalc')}</span>
            </button>
          </div>
        </div>

        {criteria.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs sm:text-sm text-spk-secondary">
            {t('table.emptyMatrix')}
          </div>
        ) : (
          <div className="overflow-x-auto thin-scrollbar">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-spk-thead text-spk-theadtext">
                  <th className="sticky left-0 z-20 bg-spk-thead px-4 py-3 text-left font-bold uppercase tracking-wider border-b border-r border-spk-theadborder min-w-[175px]">
                    {t('ahp.colCriterion')}
                  </th>
                  {criteria.map((c) => (
                    <th
                      key={c.id}
                      className="px-3 py-3 text-center font-bold uppercase tracking-wider border-b border-spk-theadborder min-w-[105px]"
                      title={c.name}
                    >
                      {c.code}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-spk-border">
                {criteria.map((rowCrit, rIdx) => (
                  <tr
                    key={rowCrit.id}
                    className="group hover:bg-spk-hover transition-colors duration-150"
                  >
                    <td className="sticky left-0 z-10 bg-spk-surface group-hover:bg-spk-stickyhover px-4 py-2.5 border-r border-spk-border transition-colors duration-150">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-spk-accent">
                          {rowCrit.code}
                        </span>
                        <span
                          className="text-spk-text font-medium truncate max-w-[130px]"
                          title={rowCrit.name}
                        >
                          {rowCrit.name}
                        </span>
                      </div>
                    </td>

                    {criteria.map((colCrit, cIdx) => {
                      if (rIdx === cIdx) {
                        return (
                          <td
                            key={colCrit.id}
                            className="px-3 py-2.5 text-center bg-spk-elevated/60 font-mono text-spk-muted font-semibold tabular-nums"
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
                              aria-label={`${rowCrit.code} vs ${colCrit.code}`}
                              value={currentVal}
                              onChange={(e) =>
                                handlePairChange(rowCrit.id, colCrit.id, e.target.value)
                              }
                              className="w-full px-2 py-1.5 spk-input font-mono text-xs font-semibold tabular-nums text-center cursor-pointer"
                            >
                              {SAATY_OPTIONS.map((opt) => (
                                <option
                                  key={`${opt.numerator}/${opt.denominator}`}
                                  value={`${opt.numerator}/${opt.denominator}`}
                                  title={lang === 'en' ? opt.enDesc : opt.idDesc}
                                >
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </td>
                        );
                      }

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
                          title={t('ahp.reciprocalTooltip', {
                            col: colCrit.code,
                            row: rowCrit.code,
                            val: recVal.toFixed(10),
                          })}
                          className="px-3 py-2.5 text-center bg-spk-inset/70 font-mono text-spk-secondary tabular-nums"
                        >
                          <span>{fracText}</span>
                          <span className="block text-[10px] text-spk-muted">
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
        )}
      </section>

      {/* Matrix Squaring Inspection Tabs */}
      {iterations.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-spk-text">
                {t('ahp.squaringTitle')}
              </h2>
              <p className="text-xs text-spk-secondary">{t('ahp.squaringSub')}</p>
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
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-mono transition-all ${
                      active
                        ? 'bg-[#8CB31D] text-[#0A0C09] font-extrabold shadow-xs'
                        : 'bg-spk-surface text-spk-secondary border border-spk-border hover:border-[#8CB31D] hover:text-spk-text'
                    }`}
                  >
                    <span>{it.label}</span>
                    {isConvergedHere && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-sans uppercase font-bold ${
                          active
                            ? 'bg-[#0A0C09] text-[#8CB31D]'
                            : 'bg-spk-elevated text-spk-accent'
                        }`}
                      >
                        {t('ahp.convergedBadge')}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {selectedIteration && (
            <MatrixTable
              title={t('ahp.iterMatrixTitle', {
                label: selectedIteration.label,
                iter: selectedIteration.iter,
              })}
              subtitle={t('ahp.iterMatrixSub', {
                delta: Number(selectedIteration.delta).toExponential(4),
              })}
              badge={t('ahp.powerBadge', { power: selectedIteration.power })}
              rowHeaderLabel={t('ahp.colCriterion')}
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
        <section className="spk-card shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-spk-border">
            <h3 className="text-base font-bold text-spk-text">
              {t('ahp.convLogTitle')}
            </h3>
            <p className="mt-0.5 text-xs text-spk-secondary">{t('ahp.convLogSub')}</p>
          </div>
          {iterations.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-spk-secondary">
              {t('common.noData')}
            </div>
          ) : (
            <div className="overflow-x-auto thin-scrollbar">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-spk-thead text-spk-theadtext">
                    <th className="px-4 py-3 text-left font-bold uppercase tracking-wider border-b border-spk-theadborder">
                      {t('ahp.colIter')}
                    </th>
                    <th className="px-4 py-3 text-right font-bold uppercase tracking-wider border-b border-spk-theadborder">
                      {t('ahp.colMaxDelta')}
                    </th>
                    <th className="px-4 py-3 text-center font-bold uppercase tracking-wider border-b border-spk-theadborder">
                      {t('ahp.colStatus')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-spk-border">
                  {iterations.map((it) => {
                    const converged = it.iter === ahpResult.converged_iter;
                    const underTol = Number(it.delta) < 1e-5;
                    return (
                      <tr
                        key={it.iter}
                        className={
                          converged
                            ? 'bg-spk-hover'
                            : 'hover:bg-spk-hover transition-colors'
                        }
                      >
                        <td className="px-4 py-2.5 font-mono font-semibold text-spk-text">
                          #{it.iter} ({it.label})
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <ScoreCell value={it.delta} decimals={6} highlight={converged} />
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          {converged ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#8CB31D] text-[#0A0C09] font-extrabold text-[11px]">
                              {t('ahp.statusConverged')}
                            </span>
                          ) : underTol ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md spk-badge-phase font-semibold text-[11px]">
                              {t('ahp.statusStable')}
                            </span>
                          ) : (
                            <span className="text-spk-secondary">
                              {t('ahp.statusProcess')}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Manual vs AHP Weight Comparison Table */}
        <section className="spk-card shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-spk-border">
            <h3 className="text-base font-bold text-spk-text">
              {t('ahp.weightCompTitle')}
            </h3>
            <p className="mt-0.5 text-xs text-spk-secondary">{t('ahp.weightCompSub')}</p>
          </div>
          {weightComparison.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-spk-secondary">
              {t('common.noData')}
            </div>
          ) : (
            <div className="overflow-x-auto thin-scrollbar">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-spk-thead text-spk-theadtext">
                    <th className="px-4 py-3 text-left font-bold uppercase tracking-wider border-b border-spk-theadborder">
                      {t('ahp.colCriterion')}
                    </th>
                    <th className="px-4 py-3 text-right font-bold uppercase tracking-wider border-b border-spk-theadborder">
                      {t('ahp.colManual')}
                    </th>
                    <th className="px-4 py-3 text-right font-bold uppercase tracking-wider border-b border-spk-theadborder">
                      {t('ahp.colAhp')}
                    </th>
                    <th className="px-4 py-3 text-right font-bold uppercase tracking-wider border-b border-spk-theadborder">
                      {t('ahp.colDiff')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-spk-border">
                  {weightComparison.map((row) => (
                    <tr
                      key={row.criterion_id}
                      className="hover:bg-spk-hover transition-colors"
                    >
                      <td className="px-4 py-2.5">
                        <span className="font-mono font-bold text-spk-accent mr-2">
                          {row.code}
                        </span>
                        <span className="text-spk-text font-medium">{row.name}</span>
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
                              ? '!text-spk-accent font-bold'
                              : row.diff < 0
                              ? '!text-spk-amber font-bold'
                              : ''
                          }
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
