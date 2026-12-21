import React, { useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Download,
  RotateCcw,
  Menu,
  Database,
  Loader2,
  X,
} from 'lucide-react';
import { downloadQaCsv, extractApiError, resetSystem } from '../api/client';

/**
 * SystemHealthBar displays live DB/SPK health pills, Export QA CSV (234),
 * and Reset Data Freeze with confirmation modal.
 */
export default function SystemHealthBar({
  health,
  loading = false,
  error = null,
  onRefresh,
  onOpenMobileMenu,
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [exportingQa, setExportingQa] = useState(false);
  const [actionBanner, setActionBanner] = useState(null); // { type: 'success'|'error', text: string }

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

  const weightPct =
    typeof manualWeightSum === 'number' && Number.isFinite(manualWeightSum)
      ? `${(manualWeightSum * 100).toFixed(2)}%`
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
        text: extractApiError(err, 'Gagal mengunduh QA CSV.'),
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
        text: res?.message || 'Data Freeze berhasil dipulihkan.',
      });
      if (onRefresh) {
        await onRefresh();
      }
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: extractApiError(err, 'Gagal mereset Data Freeze.'),
      });
    } finally {
      setResetting(false);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#E8E8E8] shadow-sm">
        <div className="px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Left: Mobile Menu Toggle + Live Health Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {onOpenMobileMenu && (
              <button
                type="button"
                onClick={onOpenMobileMenu}
                aria-label="Buka navigasi"
                className="lg:hidden inline-flex items-center justify-center p-2 rounded-lg bg-[#F5F5F5] border border-[#E8E8E8] text-[#2C3E50] hover:border-[#4A90E2] hover:bg-[#D9E3F0]/50 transition-colors"
              >
                <Menu className="w-4 h-4" />
              </button>
            )}

            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F5F5F5] border border-[#E8E8E8] text-xs">
              <Database className="w-3.5 h-3.5 text-[#4A90E2]" />
              <span className="text-[#333333]/75">Kriteria:</span>
              <span className="font-mono font-semibold text-[#2C3E50] tabular-nums">
                {loading && !health ? '...' : criteriaCount}
              </span>
            </div>

            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F5F5F5] border border-[#E8E8E8] text-xs">
              <span className="text-[#333333]/75">Alternatif:</span>
              <span className="font-mono font-semibold text-[#2C3E50] tabular-nums">
                {loading && !health ? '...' : alternativesCount}
              </span>
            </div>

            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs tabular-nums ${
                isScorePositiveValid
                  ? 'bg-[#D9E3F0]/60 text-[#2C3E50] border border-[#4A90E2]/30 font-medium'
                  : 'bg-[#DC2626] text-white font-bold'
              }`}
            >
              {isScorePositiveValid ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-[#2980B9]" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5" />
              )}
              <span>
                {!health
                  ? 'Skor > 0: ...'
                  : isScorePositiveValid
                  ? `Skor > 0: ${scoresCount ?? '—'}/${expectedScores ?? scoresCount ?? '—'}`
                  : 'Skor > 0: Bermasalah'}
              </span>
            </div>

            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs tabular-nums ${
                manualWeightValid
                  ? 'bg-[#D9E3F0]/60 text-[#2C3E50] border border-[#4A90E2]/30 font-medium'
                  : 'bg-[#DC2626] text-white font-bold'
              }`}
            >
              {manualWeightValid ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-[#2980B9]" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5" />
              )}
              <span>Σ Bobot Manual = {weightPct}</span>
            </div>

            <div
              title={
                typeof ahpCr === 'number'
                  ? `Consistency Ratio: ${ahpCr.toFixed(10)}`
                  : 'Consistency Ratio'
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs tabular-nums font-bold ${
                ahpConsistent
                  ? 'bg-[#50E3C2] text-[#2C3E50]'
                  : 'bg-[#DC2626] text-white'
              }`}
            >
              {ahpConsistent ? (
                <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.5]" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 stroke-[2.5]" />
              )}
              <span>
                AHP CR = {crText} ({ahpConsistent ? 'Konsisten' : 'Tidak Konsisten'})
              </span>
            </div>
          </div>

          {/* Right: QA Export + Reset Data Freeze */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportQa}
              disabled={exportingQa}
              title="Unduh 234 titik uji QA Labibah & Aisyah (CSV)"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#D9E3F0] text-[#2C3E50] border border-[#4A90E2]/30 hover:bg-[#4A90E2] hover:text-white disabled:opacity-60 transition-colors"
            >
              {exportingQa ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>Unduh QA CSV</span>
            </button>

            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              disabled={resetting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#4A90E2] text-white hover:bg-[#2980B9] disabled:opacity-60 transition-colors shadow-sm"
            >
              <RotateCcw className="w-3.5 h-3.5 stroke-[2.3]" />
              <span>Reset Data Freeze</span>
            </button>
          </div>
        </div>

        {(error || actionBanner) && (
          <div
            className={`px-4 sm:px-6 py-2 text-xs flex items-center justify-between gap-3 border-t border-[#E8E8E8] ${
              error || actionBanner?.type === 'error'
                ? 'bg-[#DC2626]/10 text-[#B91C1C]'
                : 'bg-[#50E3C2]/20 text-[#2C3E50]'
            }`}
          >
            <div className="flex items-center gap-2">
              {error || actionBanner?.type === 'error' ? (
                <AlertTriangle className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 text-[#2980B9] shrink-0" />
              )}
              <span>{error || actionBanner?.text}</span>
            </div>
            {actionBanner && (
              <button
                type="button"
                onClick={() => setActionBanner(null)}
                aria-label="Tutup notifikasi"
                className="text-[#333333]/65 hover:text-[#2C3E50]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </header>

      {/* Confirmation Modal for Reset Data Freeze */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2C3E50]/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-modal-title"
        >
          <div className="w-full max-w-md rounded-xl bg-white border border-[#E8E8E8] shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E8E8E8] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-[#4A90E2]" />
                <h3 id="reset-modal-title" className="text-sm font-semibold text-[#2C3E50]">
                  Konfirmasi Reset Data Freeze
                </h3>
              </div>
              <button
                type="button"
                onClick={() => !resetting && setConfirmOpen(false)}
                className="text-[#333333]/60 hover:text-[#2C3E50]"
                aria-label="Tutup dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-4 text-sm text-[#333333]/80 space-y-2 leading-relaxed">
              <p>
                Tindakan ini akan memulihkan seluruh data ke kondisi{' '}
                <span className="text-[#2C3E50] font-semibold">Data Freeze Kelompok 6</span>{' '}
                (6 kriteria, 15 alternatif, 90 skor, matriks AHP 6×6 dengan CR = 0.0045, dan 3 skenario sensitivitas).
              </p>
              <p className="text-xs text-[#F39C12] font-medium">
                Perubahan bobot, alternatif, atau catatan kesimpulan yang belum disimpan akan ditimpa secara atomik.
              </p>
            </div>

            <div className="px-5 py-3.5 bg-[#F5F5F5] border-t border-[#E8E8E8] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={resetting}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-white text-[#333333] border border-[#E8E8E8] hover:border-[#4A90E2] hover:text-[#2C3E50] disabled:opacity-50 transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                disabled={resetting}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#4A90E2] text-white hover:bg-[#2980B9] disabled:opacity-60 transition-colors shadow-sm"
              >
                {resetting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Ya, Pulihkan Data Freeze</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
