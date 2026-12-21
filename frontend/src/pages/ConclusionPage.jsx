import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  Clock,
  HelpCircle,
  Loader2,
  RefreshCw,
  Rocket,
  Save,
  Wallet,
} from 'lucide-react';
import {
  extractApiError,
  getConclusion,
  updateConclusion,
} from '../api/client';
import { useAppContext } from '../components/SidebarLayout';
import ScoreCell from '../components/ScoreCell';

export default function ConclusionPage() {
  const { refreshVersion, triggerRefresh } = useAppContext();

  const [selectedMethod, setSelectedMethod] = useState('AHP-TOPSIS');
  const [roadmapMode, setRoadmapMode] = useState('constraint'); // 'constraint' | 'rigid'
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Editable form state
  const [budgetInput, setBudgetInput] = useState('500');
  const [capacityInput, setCapacityInput] = useState('41');
  const [notesInput, setNotesInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState(null); // { type: 'success'|'error', text: string }

  const loadConclusion = useCallback(async (method) => {
    setLoading(true);
    setError(null);
    try {
      const res = await getConclusion(method);
      setData(res);
      const cfg = res?.project_config ?? {};
      setBudgetInput(String(cfg.budget_limit_quarter ?? 500));
      setCapacityInput(String(cfg.capacity_weeks_quarter ?? 41));
      setNotesInput(String(cfg.conclusion_notes ?? ''));
    } catch (err) {
      setError(extractApiError(err, 'Gagal memuat kesimpulan & roadmap.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConclusion(selectedMethod);
  }, [loadConclusion, selectedMethod, refreshVersion]);

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    setSaveFeedback(null);

    const budgetNum = Number(budgetInput);
    const capacityNum = Number(capacityInput);

    if (!Number.isFinite(budgetNum) || budgetNum <= 0) {
      setSaveFeedback({
        type: 'error',
        text: 'Batas anggaran kuartal harus berupa angka positif (> 0).',
      });
      return;
    }
    if (!Number.isFinite(capacityNum) || capacityNum <= 0) {
      setSaveFeedback({
        type: 'error',
        text: 'Kapasitas waktu kuartal (minggu) harus berupa angka positif (> 0).',
      });
      return;
    }

    setSaving(true);
    try {
      await updateConclusion({
        budget_limit_quarter: budgetNum,
        capacity_weeks_quarter: capacityNum,
        conclusion_notes: notesInput.trim(),
      });
      await loadConclusion(selectedMethod);
      await triggerRefresh();
      setSaveFeedback({
        type: 'success',
        text: 'Konfigurasi batas kuartal & catatan eksekutif berhasil disimpan. Roadmap telah diperbarui.',
      });
    } catch (err) {
      setSaveFeedback({
        type: 'error',
        text: extractApiError(err, 'Gagal menyimpan konfigurasi kesimpulan.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const qaItems = data?.qa_items ?? [];
  const activeRoadmap =
    roadmapMode === 'rigid' ? data?.rigid_roadmap : data?.constraint_roadmap;
  const quarters = activeRoadmap?.quarters ?? [];

  const getStatusBadgeClass = (status, hasItems) => {
    if (status === 'OK') {
      return 'bg-[#50E3C2] text-[#2C3E50] font-bold';
    }
    if (
      status === 'OVER BUDGET' ||
      status === 'OVER CAPACITY' ||
      status === 'OVER BUDGET & CAPACITY'
    ) {
      return 'bg-[#DC2626] text-white font-bold';
    }
    if (status === 'BACKLOG') {
      return hasItems
        ? 'bg-[#FFC107] text-[#2C3E50] font-bold'
        : 'bg-[#F5F5F5] text-[#333333]/65 font-semibold border border-[#E8E8E8]';
    }
    return 'bg-[#D9E3F0] text-[#2C3E50] font-semibold';
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-[#D9E3F0] text-[#2C3E50] border border-[#4A90E2]/25">
            <Rocket className="w-3.5 h-3.5 text-[#2980B9]" />
            Phase 4 — Implementation · Kesimpulan & Roadmap Q1–Q3
          </span>
          <h1 className="mt-2 text-2xl font-bold text-[#2C3E50] tracking-tight">
            Kesimpulan Eksekutif & Roadmap Implementasi
          </h1>
          <p className="mt-1 text-sm text-[#333333]/75">
            Ringkasan jawaban brief strategis, parameter batasan kuartal Warungin, dan penjadwalan fitur ke Q1–Q3 & Backlog.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadConclusion(selectedMethod)}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#D9E3F0] text-[#2C3E50] border border-[#4A90E2]/30 hover:bg-[#4A90E2] hover:text-white disabled:opacity-60 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Muat Ulang</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/40 px-4 py-3 flex items-center justify-between gap-3 text-sm text-[#B91C1C]">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => loadConclusion(selectedMethod)}
            className="px-3 py-1 rounded-md text-xs font-semibold bg-[#DC2626] text-white hover:brightness-110"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="rounded-xl bg-white border border-[#E8E8E8] shadow-sm p-12 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-[#4A90E2]" />
          <p className="text-sm text-[#333333]/75">Menyusun kesimpulan eksekutif dan alokasi roadmap kuartal...</p>
        </div>
      ) : (
        <>
          {/* 1. 3 Executive Brief Q&A Cards */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {qaItems.map((qa, idx) => (
              <article
                key={qa.id}
                className="rounded-xl bg-white border border-[#E8E8E8] shadow-sm p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-[#4A90E2] text-white font-bold text-xs shrink-0">
                      Q{idx + 1}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#2980B9]">
                      <HelpCircle className="w-3.5 h-3.5" />
                      Pertanyaan Brief
                    </span>
                  </div>
                  <h2 className="text-sm font-semibold text-[#2C3E50] leading-snug">
                    {qa.question}
                  </h2>
                  <p className="text-xs text-[#333333]/85 leading-relaxed">
                    {qa.answer}
                  </p>
                </div>

                <div className="rounded-lg bg-[#F5F5F5] border border-[#E8E8E8] px-3 py-2.5 text-[11px] text-[#333333]/80 leading-relaxed">
                  <span className="font-semibold text-[#2980B9]">Bukti Data: </span>
                  {qa.evidence}
                </div>
              </article>
            ))}
          </section>

          {/* 2. Editable Quarter Constraints & Notes Form */}
          <section className="rounded-xl bg-white border border-[#E8E8E8] shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E8E8E8]">
              <h2 className="text-base font-semibold text-[#2C3E50]">
                Parameter Batasan Kuartal & Catatan Keputusan
              </h2>
              <p className="mt-0.5 text-xs text-[#333333]/75">
                Ubah batas anggaran (C2) dan kapasitas waktu tim (C3) per kuartal untuk menyimulasikan ulang penjadwalan roadmap.
              </p>
            </div>

            <form onSubmit={handleSaveConfig} className="p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="budget-limit-input"
                    className="block text-xs font-semibold text-[#2C3E50] mb-1.5"
                  >
                    Batas Anggaran per Kuartal (Juta Rp)
                  </label>
                  <input
                    id="budget-limit-input"
                    type="number"
                    min="0.0001"
                    step="any"
                    required
                    value={budgetInput}
                    onChange={(e) => setBudgetInput(e.target.value)}
                    className="w-full rounded-lg bg-white border border-[#E8E8E8] px-3.5 py-2 text-sm font-mono text-[#2C3E50] tabular-nums focus:outline-none focus:border-[#4A90E2] focus:ring-2 focus:ring-[#4A90E2]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="capacity-weeks-input"
                    className="block text-xs font-semibold text-[#2C3E50] mb-1.5"
                  >
                    Kapasitas Waktu Tim per Kuartal (Minggu)
                  </label>
                  <input
                    id="capacity-weeks-input"
                    type="number"
                    min="0.0001"
                    step="any"
                    required
                    value={capacityInput}
                    onChange={(e) => setCapacityInput(e.target.value)}
                    className="w-full rounded-lg bg-white border border-[#E8E8E8] px-3.5 py-2 text-sm font-mono text-[#2C3E50] tabular-nums focus:outline-none focus:border-[#4A90E2] focus:ring-2 focus:ring-[#4A90E2]/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="conclusion-notes-input"
                  className="block text-xs font-semibold text-[#2C3E50] mb-1.5"
                >
                  Catatan Kesimpulan Eksekutif
                </label>
                <textarea
                  id="conclusion-notes-input"
                  rows={3}
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  className="w-full rounded-lg bg-white border border-[#E8E8E8] px-3.5 py-2.5 text-sm text-[#333333] leading-relaxed focus:outline-none focus:border-[#4A90E2] focus:ring-2 focus:ring-[#4A90E2]/20"
                  placeholder="Tuliskan ringkasan keputusan manajemen..."
                />
              </div>

              {saveFeedback && (
                <div
                  className={`rounded-lg px-3.5 py-2.5 text-xs flex items-center gap-2 border ${
                    saveFeedback.type === 'error'
                      ? 'bg-[#DC2626]/10 border-[#DC2626]/40 text-[#B91C1C]'
                      : 'bg-[#50E3C2]/20 border-[#50E3C2] text-[#2C3E50]'
                  }`}
                >
                  {saveFeedback.type === 'error' ? (
                    <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-[#2980B9] shrink-0" />
                  )}
                  <span>{saveFeedback.text}</span>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-[#4A90E2] text-white hover:bg-[#2980B9] disabled:opacity-60 transition-colors shadow-sm"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5 stroke-[2.4]" />
                  )}
                  <span>Simpan Konfigurasi & Perbarui Roadmap</span>
                </button>
              </div>
            </form>
          </section>

          {/* 3. Interactive Q1-Q3 Roadmap Builder */}
          <section className="space-y-4">
            <div className="rounded-xl bg-white border border-[#E8E8E8] shadow-sm px-5 py-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-[#D9E3F0] text-[#2C3E50] border border-[#4A90E2]/25">
                  <CalendarRange className="w-3.5 h-3.5 text-[#2980B9]" />
                  Roadmap Builder Q1–Q3 & Backlog
                </span>
                <h2 className="mt-1.5 text-base font-semibold text-[#2C3E50]">
                  Alokasi Rencana Implementasi Fitur
                </h2>
                <p className="mt-0.5 text-xs text-[#333333]/75">
                  Bandingkan penjadwalan berbasis batasan kapasitas (<span className="text-[#2C3E50] font-semibold">Constraint-Based First-Fit</span>) dengan pemotongan kaku peringkat (<span className="text-[#2C3E50] font-semibold">Rigid Rank 1–5</span>).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {/* Method Selector */}
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="roadmap-method-select"
                    className="text-xs text-[#333333]/75 font-medium"
                  >
                    Metode:
                  </label>
                  <select
                    id="roadmap-method-select"
                    value={selectedMethod}
                    onChange={(e) => setSelectedMethod(e.target.value)}
                    className="rounded-lg bg-white border border-[#E8E8E8] px-3 py-1.5 text-xs font-semibold text-[#2C3E50] focus:outline-none focus:border-[#4A90E2] focus:ring-2 focus:ring-[#4A90E2]/20"
                  >
                    <option value="AHP-TOPSIS">AHP-TOPSIS</option>
                    <option value="TOPSIS">TOPSIS</option>
                    <option value="SAW">SAW</option>
                    <option value="WP">WP</option>
                  </select>
                </div>

                {/* Mode Toggle */}
                <div className="inline-flex rounded-lg bg-[#F5F5F5] border border-[#E8E8E8] p-1">
                  <button
                    type="button"
                    onClick={() => setRoadmapMode('constraint')}
                    className={`px-3 py-1 rounded-md text-xs transition-colors ${
                      roadmapMode === 'constraint'
                        ? 'bg-[#4A90E2] text-white font-semibold shadow-sm'
                        : 'text-[#333333]/75 hover:text-[#2C3E50] font-medium'
                    }`}
                  >
                    Constraint-Based
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoadmapMode('rigid')}
                    className={`px-3 py-1 rounded-md text-xs transition-colors ${
                      roadmapMode === 'rigid'
                        ? 'bg-[#4A90E2] text-white font-semibold shadow-sm'
                        : 'text-[#333333]/75 hover:text-[#2C3E50] font-medium'
                    }`}
                  >
                    Rigid Rank 1–5
                  </button>
                </div>
              </div>
            </div>

            {/* Quarter Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {quarters.map((q) => {
                const isBacklog = q.quarter === 'Backlog';
                const budgetLimit = Number(q.budget_limit || 1);
                const capacityWeeks = Number(q.capacity_weeks || 1);
                const budgetPct = Math.min(100, (q.total_cost / budgetLimit) * 100);
                const weeksPct = Math.min(100, (q.total_weeks / capacityWeeks) * 100);

                return (
                  <div
                    key={q.quarter}
                    className={`rounded-xl bg-white border shadow-sm flex flex-col overflow-hidden ${
                      q.over_budget || q.over_capacity
                        ? 'border-[#DC2626]'
                        : 'border-[#E8E8E8]'
                    }`}
                  >
                    {/* Quarter Card Header */}
                    <div className="px-4 py-3.5 bg-[#D9E3F0]/45 border-b border-[#E8E8E8] flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-base font-bold text-[#2C3E50]">
                          {q.quarter}
                        </h3>
                        <p className="text-[11px] text-[#333333]/70 tabular-nums">
                          {q.items.length} fitur dialokasikan
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] uppercase tracking-wide whitespace-nowrap ${getStatusBadgeClass(
                          q.status,
                          q.items.length > 0
                        )}`}
                      >
                        {q.status}
                      </span>
                    </div>

                    {/* Budget & Capacity Progress Bars */}
                    <div className="px-4 py-3.5 border-b border-[#E8E8E8] space-y-3 bg-[#F5F5F5]">
                      {/* Budget Bar */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs tabular-nums">
                          <span className="inline-flex items-center gap-1 text-[#333333]/75">
                            <Wallet className="w-3.5 h-3.5 text-[#4A90E2]" />
                            Anggaran
                          </span>
                          <span
                            className={`font-mono font-semibold ${
                              q.over_budget ? 'text-[#DC2626]' : 'text-[#2C3E50]'
                            }`}
                          >
                            Rp {Number(q.total_cost).toFixed(0)}
                            {!isBacklog && ` / ${Number(q.budget_limit).toFixed(0)} Jt`}
                            {isBacklog && ' Jt'}
                          </span>
                        </div>
                        {!isBacklog && (
                          <div className="h-2 rounded-full bg-[#E8E8E8] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                q.over_budget ? 'bg-[#DC2626]' : 'bg-[#4A90E2]'
                              }`}
                              style={{ width: `${budgetPct}%` }}
                            />
                          </div>
                        )}
                      </div>

                      {/* Capacity Bar */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs tabular-nums">
                          <span className="inline-flex items-center gap-1 text-[#333333]/75">
                            <Clock className="w-3.5 h-3.5 text-[#4A90E2]" />
                            Kapasitas
                          </span>
                          <span
                            className={`font-mono font-semibold ${
                              q.over_capacity ? 'text-[#DC2626]' : 'text-[#2C3E50]'
                            }`}
                          >
                            {Number(q.total_weeks).toFixed(0)}
                            {!isBacklog && ` / ${Number(q.capacity_weeks).toFixed(0)} Mg`}
                            {isBacklog && ' Mg'}
                          </span>
                        </div>
                        {!isBacklog && (
                          <div className="h-2 rounded-full bg-[#E8E8E8] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                q.over_capacity ? 'bg-[#DC2626]' : 'bg-[#50E3C2]'
                              }`}
                              style={{ width: `${weeksPct}%` }}
                            />
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Quarter Items */}
                    <div className="p-3.5 flex-1 space-y-2">
                      {q.items.length === 0 ? (
                        <div className="py-6 text-center text-xs text-[#333333]/55">
                          Tidak ada fitur pada kuartal ini.
                        </div>
                      ) : (
                        q.items.map((item) => (
                          <div
                            key={item.code}
                            className="rounded-lg bg-[#F5F5F5] border border-[#E8E8E8] p-2.5 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] tabular-nums shrink-0 ${
                                    item.rank === 1
                                      ? 'bg-[#FFC107] text-[#2C3E50] font-bold'
                                      : 'bg-[#D9E3F0] text-[#2C3E50] font-semibold'
                                  }`}
                                >
                                  #{item.rank}
                                </span>
                                <span className="font-mono text-xs font-bold text-[#2980B9] shrink-0">
                                  {item.code}
                                </span>
                              </div>
                              <ScoreCell value={item.score} decimals={4} />
                            </div>
                            <div className="text-xs font-medium text-[#2C3E50] leading-snug">
                              {item.name}
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-[#333333]/70 tabular-nums">
                              <span>Rp {Number(item.cost).toFixed(0)} Jt</span>
                              <span>{Number(item.weeks).toFixed(0)} minggu</span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
