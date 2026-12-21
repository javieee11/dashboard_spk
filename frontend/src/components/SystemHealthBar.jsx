import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Download,
  RotateCcw,
  Menu,
  Database,
  Loader2,
  X,
  Sun,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { downloadQaCsv, extractApiError, resetSystem } from '../api/client';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';

/**
 * SystemHealthBar provides a sticky responsive top header with:
 * - Mobile hamburger + Desktop sidebar toggle + Active page title
 * - Adaptive live SPK health status indicators
 * - Segmented Language Toggle (ID | EN)
 * - Theme Mode Toggle (Dark / Light)
 * - QA CSV Export & Reset Data Freeze with aesthetic confirmation modal
 */
export default function SystemHealthBar({
  health,
  loading = false,
  error = null,
  pageTitle = '',
  pagePhase = '',
  sidebarCollapsed = false,
  onToggleDesktopSidebar,
  onRefresh,
  onOpenMobileMenu,
}) {
  const { isDark, toggleTheme } = useTheme();
  const { lang, setLang, t } = useLanguage();

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [exportingQa, setExportingQa] = useState(false);
  const [actionBanner, setActionBanner] = useState(null);

  useEffect(() => {
    if (!confirmOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !resetting) {
        setConfirmOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmOpen, resetting]);

  const criteriaCount = health?.criteria_count ?? '—';
  const alternativesCount = health?.alternatives_count ?? '—';
  const scoresCount = health?.scores_count;
  const minRawValue = health?.min_raw_value;
  const expectedScores =
    typeof health?.criteria_count === 'number' &&
    typeof health?.alternatives_count === 'number'
      ? health.criteria_count * health.alternatives_count
      : null;

  const isScorePositiveValid = !health
    ? true
    : typeof minRawValue === 'number' &&
      minRawValue > 0 &&
      (expectedScores === null || scoresCount === expectedScores);

  const manualWeightSum = health?.manual_weight_sum;
  const manualWeightValid = health?.manual_weight_valid ?? true;
  const ahpCr = health?.ahp_cr;
  const ahpConsistent = health?.ahp_consistent ?? true;

  const allSystemHealthy =
    Boolean(health) &&
    isScorePositiveValid &&
    manualWeightValid &&
    ahpConsistent &&
    Number(health?.criteria_count ?? 0) > 0 &&
    Number(health?.alternatives_count ?? 0) > 0;

  const weightPct =
    typeof manualWeightSum === 'number' && Number.isFinite(manualWeightSum)
      ? `${(manualWeightSum * 100).toFixed(0)}%`
      : '—';

  const crText =
    typeof ahpCr === 'number' && Number.isFinite(ahpCr)
      ? ahpCr.toFixed(4)
      : '—';

  const handleExportQa = async () => {
    setExportingQa(true);
    setActionBanner(null);
    try {
      await downloadQaCsv();
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: extractApiError(err, t('header.exportQaError')),
      });
    } finally {
      setExportingQa(false);
    }
  };

  const handleConfirmReset = async () => {
    setResetting(true);
    setActionBanner(null);
    try {
      const res = await resetSystem();
      setConfirmOpen(false);
      setActionBanner({
        type: 'success',
        text: res?.message || t('header.resetSuccess'),
      });
      if (onRefresh) {
        await onRefresh();
      }
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: extractApiError(err, t('header.resetError')),
      });
    } finally {
      setResetting(false);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-20 bg-spk-surface/90 backdrop-blur-md border-b border-spk-border transition-colors duration-200">
        <div className="px-3.5 sm:px-6 min-h-[64px] py-2.5 flex items-center justify-between gap-2.5">
          {/* Left: Hamburger (Mobile/Tablet) + Desktop Collapse Toggle + Active Page Title */}
          <div className="flex items-center gap-2.5 min-w-0">
            {onOpenMobileMenu && (
              <button
                type="button"
                onClick={onOpenMobileMenu}
                aria-label={t('nav.openMenu')}
                className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-xl bg-spk-inset border border-spk-border text-spk-text hover:border-[#8CB31D] transition-colors shrink-0"
              >
                <Menu className="w-4 h-4" />
              </button>
            )}

            {onToggleDesktopSidebar && (
              <button
                type="button"
                onClick={onToggleDesktopSidebar}
                title={sidebarCollapsed ? t('nav.expandSidebar') : t('nav.collapseSidebar')}
                aria-label={sidebarCollapsed ? t('nav.expandSidebar') : t('nav.collapseSidebar')}
                className="hidden lg:inline-flex items-center justify-center w-9 h-9 rounded-xl bg-spk-inset border border-spk-border text-spk-secondary hover:text-spk-text hover:border-[#8CB31D] transition-colors shrink-0"
              >
                {sidebarCollapsed ? (
                  <PanelLeftOpen className="w-4 h-4" />
                ) : (
                  <PanelLeftClose className="w-4 h-4" />
                )}
              </button>
            )}

            <div className="min-w-0">
              {pagePhase && (
                <div className="hidden sm:block text-[10px] font-semibold uppercase tracking-wider text-spk-muted truncate leading-tight">
                  {pagePhase}
                </div>
              )}
              <div className="text-sm sm:text-base font-bold text-spk-text tracking-tight truncate">
                {pageTitle || 'Warungin DSS'}
              </div>
            </div>
          </div>

          {/* Right: Health Status + Lang Toggle (ID|EN) + Theme Toggle + QA CSV + Reset Freeze */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Desktop Detailed Health Pills (2xl / xl) */}
            <div className="hidden xl:flex items-center gap-1.5">
              <div
                title={`${t('header.criteria')}: ${criteriaCount} · ${t('header.alternatives')}: ${alternativesCount}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-spk-inset border border-spk-border text-xs tabular-nums"
              >
                <Database className="w-3.5 h-3.5 text-spk-accent shrink-0" />
                <span className="text-spk-secondary">
                  {loading && !health ? '...' : `${alternativesCount}×${criteriaCount}`}
                </span>
              </div>

              <div
                title={`${t('header.weightSum')}: ${weightPct}`}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs tabular-nums ${
                  manualWeightValid && isScorePositiveValid
                    ? 'bg-spk-elevated text-spk-text border border-spk-borderaccent font-medium'
                    : 'bg-spk-danger text-[#0A0C09] font-bold'
                }`}
              >
                {manualWeightValid && isScorePositiveValid ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-spk-accent shrink-0" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>
                  {isScorePositiveValid
                    ? `${t('header.weightSum')} ${weightPct}`
                    : t('header.scoresInvalid')}
                </span>
              </div>

              <div
                title={
                  typeof ahpCr === 'number'
                    ? `Consistency Ratio: ${ahpCr.toFixed(10)}`
                    : 'Consistency Ratio'
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs tabular-nums font-bold ${
                  ahpConsistent
                    ? 'bg-[#8CB31D] text-[#0A0C09]'
                    : 'bg-spk-danger text-[#0A0C09]'
                }`}
              >
                {ahpConsistent ? (
                  <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
                )}
                <span>
                  CR {crText} ({ahpConsistent ? t('common.consistent') : t('common.inconsistent')})
                </span>
              </div>
            </div>

            {/* Compact Health Pill for Tablet / Small Laptop (sm..xl) */}
            <div
              title={`Matrix: ${alternativesCount}×${criteriaCount} · ${t('header.weightSum')}: ${weightPct} · AHP CR: ${crText}`}
              className={`hidden sm:inline-flex xl:hidden items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold tabular-nums ${
                allSystemHealthy
                  ? 'bg-[#8CB31D] text-[#0A0C09]'
                  : !health && loading
                  ? 'bg-spk-inset text-spk-secondary border border-spk-border'
                  : 'bg-spk-danger text-[#0A0C09]'
              }`}
            >
              {allSystemHealthy ? (
                <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
              )}
              <span>CR {crText}</span>
            </div>

            {/* Ultra-Compact Health Dot on Mobile (< sm) */}
            <div
              title={`Matrix: ${alternativesCount}×${criteriaCount} · AHP CR: ${crText}`}
              className="sm:hidden inline-flex items-center justify-center w-7 h-7 rounded-lg bg-spk-inset border border-spk-border"
            >
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  allSystemHealthy
                    ? 'bg-[#8CB31D]'
                    : loading && !health
                    ? 'bg-spk-muted animate-pulse'
                    : 'bg-spk-danger'
                }`}
              />
            </div>

            {/* Segmented Language Toggle (ID | EN) */}
            <div
              role="group"
              aria-label="Language Switcher"
              className="inline-flex items-center rounded-xl bg-spk-inset border border-spk-border p-0.5"
            >
              <button
                type="button"
                onClick={() => setLang('id')}
                aria-pressed={lang === 'id'}
                className={`px-2 py-1 rounded-lg text-[11px] leading-none transition-all ${
                  lang === 'id'
                    ? 'bg-[#8CB31D] text-[#0A0C09] font-extrabold shadow-xs'
                    : 'text-spk-secondary hover:text-spk-text font-semibold'
                }`}
              >
                ID
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                aria-pressed={lang === 'en'}
                className={`px-2 py-1 rounded-lg text-[11px] leading-none transition-all ${
                  lang === 'en'
                    ? 'bg-[#8CB31D] text-[#0A0C09] font-extrabold shadow-xs'
                    : 'text-spk-secondary hover:text-spk-text font-semibold'
                }`}
              >
                EN
              </button>
            </div>

            {/* Theme Mode Toggle (Dark / Light) */}
            <button
              type="button"
              onClick={toggleTheme}
              title={isDark ? t('common.switchToLight') : t('common.switchToDark')}
              aria-label={isDark ? t('common.switchToLight') : t('common.switchToDark')}
              className="inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-spk-inset border border-spk-border text-spk-text hover:border-[#8CB31D] transition-all"
            >
              {isDark ? (
                <Sun className="w-4 h-4 text-[#8CB31D]" />
              ) : (
                <Moon className="w-4 h-4 text-[#2D3F0E]" />
              )}
            </button>

            {/* Export QA CSV Button */}
            <button
              type="button"
              onClick={handleExportQa}
              disabled={exportingQa}
              title={t('header.exportQaTitle')}
              aria-label={t('header.exportQa')}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 h-8 sm:h-9 rounded-xl text-xs spk-btn-secondary disabled:opacity-60"
            >
              {exportingQa ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-spk-accent" />
              ) : (
                <Download className="w-3.5 h-3.5 text-spk-accent shrink-0" />
              )}
              <span className="hidden md:inline">{t('header.exportQa')}</span>
            </button>

            {/* Reset Data Freeze Button */}
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              disabled={resetting}
              title={t('header.resetFreeze')}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 h-8 sm:h-9 rounded-xl text-xs spk-btn-primary disabled:opacity-60 shadow-xs"
            >
              <RotateCcw className="w-3.5 h-3.5 stroke-[2.4] shrink-0" />
              <span className="hidden sm:inline">{t('header.resetFreeze')}</span>
            </button>
          </div>
        </div>

        {(error || actionBanner) && (
          <div
            className={`px-4 sm:px-6 py-2 text-xs flex items-center justify-between gap-3 border-t border-spk-border ${
              error || actionBanner?.type === 'error'
                ? 'bg-spk-dangerbg text-spk-dangertext'
                : 'bg-spk-elevated text-spk-text'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {error || actionBanner?.type === 'error' ? (
                <AlertTriangle className="w-3.5 h-3.5 text-spk-danger shrink-0" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 text-spk-accent shrink-0" />
              )}
              <span className="truncate">{error || actionBanner?.text}</span>
            </div>
            {actionBanner && (
              <button
                type="button"
                onClick={() => setActionBanner(null)}
                aria-label={t('common.close')}
                className="text-spk-secondary hover:text-spk-text shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </header>

      {/* Responsive Confirmation Modal for Reset Data Freeze */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !resetting) {
              setConfirmOpen(false);
            }
          }}
        >
          <div className="w-[95vw] max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-spk-surface border border-spk-border shadow-2xl">
            <div className="px-5 py-4 border-b border-spk-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-spk-accent" />
                <h3 id="reset-modal-title" className="text-sm font-bold text-spk-text">
                  {t('header.modalTitle')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => !resetting && setConfirmOpen(false)}
                className="p-1 rounded-lg text-spk-secondary hover:text-spk-text hover:bg-spk-elevated"
                aria-label={t('common.close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-4 text-sm text-spk-secondary space-y-2.5 leading-relaxed">
              <p>
                {t('header.modalBody1')}{' '}
                <span className="text-spk-text font-semibold">
                  {t('header.modalBodyHighlight')}
                </span>{' '}
                {t('header.modalBody2')}
              </p>
              <p className="text-xs text-spk-amber font-medium">
                {t('header.modalWarn')}
              </p>
            </div>

            <div className="px-5 py-3.5 bg-spk-inset border-t border-spk-border flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={resetting}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-spk-surface text-spk-text border border-spk-border hover:border-[#8CB31D] disabled:opacity-50 transition-colors"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                disabled={resetting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs spk-btn-primary disabled:opacity-60"
              >
                {resetting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{t('header.modalConfirm')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
