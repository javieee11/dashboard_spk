import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  GitCompareArrows,
  Loader2,
  Minus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  extractApiError,
  getComparison,
  getCriteria,
  getScenarios,
  runRankReversal,
  runSensitivity,
} from '../api/client';
import { useAppContext } from '../components/SidebarLayout';
import ScoreCell from '../components/ScoreCell';

const METHODS = ['SAW', 'WP', 'TOPSIS', 'AHP-TOPSIS'];

const SERIES_COLORS = {
  'AHP-TOPSIS': '#4A90E2',
  TOPSIS: '#2C3E50',
  WP: '#50E3C2',
  SAW: '#F39C12',
};

function CustomChartTooltip({ active, payload, label, chartMode }) {
  if (!active || !payload || payload.length === 0) return null;
  const rowName = payload[0]?.payload?.name ?? '';
  return (
    <div className="rounded-lg bg-white border border-[#D9E3F0] px-3.5 py-2.5 shadow-xl text-xs space-y-1.5">
      <div className="font-semibold text-[#2C3E50]">
        <span className="font-mono text-[#2980B9]">{label}</span>
        {rowName ? ` · ${rowName}` : ''}
      </div>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div
            key={entry.dataKey}
            className="flex items-center justify-between gap-4 tabular-nums"
          >
            <span className="flex items-center gap-1.5 text-[#333333]/85">
              <span
                className="w-2.5 h-2.5 rounded-sm inline-block"
                style={{ backgroundColor: entry.color }}
              />
              {entry.name}
            </span>
            <span className="font-mono font-semibold text-[#2C3E50]">
              {chartMode === 'rank'
                ? `#${entry.value}`
                : Number(entry.value).toFixed(4)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ComparisonPage() {
  const { refreshVersion } = useAppContext();

  const [comparison, setComparison] = useState(null);
  const [criteria, setCriteria] = useState([]);
  const [scenarios, setScenarios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Chart toggle: 'score' | 'rank'
  const [chartMode, setChartMode] = useState('score');

  // Sensitivity Simulator state
  const [simMethod, setSimMethod] = useState('AHP-TOPSIS');
  const simMethodRef = useRef(simMethod);
  simMethodRef.current = simMethod;
  const [simWeights, setSimWeights] = useState({});
  const [activePresetId, setActivePresetId] = useState(null);
  const [simResult, setSimResult] = useState(null);
  const [simLoading, setSimLoading] = useState(false);
  const [simError, setSimError] = useState(null);
  const debounceTimerRef = useRef(null);
  const simRequestIdRef = useRef(0);

  // Rank Reversal state
  const [excludedCode, setExcludedCode] = useState('A05');
  const [rrResult, setRrResult] = useState(null);
  const [rrLoading, setRrLoading] = useState(false);
  const [rrError, setRrError] = useState(null);
  const [rrActiveMethod, setRrActiveMethod] = useState('WP');

  const getBaselineWeightsMap = useCallback((critList, method) => {
    const map = {};
    critList.forEach((c) => {
      map[c.code] =
        method === 'AHP-TOPSIS'
          ? Number(c.ahp_weight ?? 0)
          : Number(c.manual_weight ?? 0);
    });
    return map;
  }, []);

  const executeSensitivity = useCallback(async (weightsMap, method) => {
    const reqId = ++simRequestIdRef.current;
    setSimLoading(true);
    setSimError(null);
    try {
      const res = await runSensitivity({
        weights: weightsMap,
        method,
      });
      if (reqId === simRequestIdRef.current) {
        setSimResult(res);
      }
    } catch (err) {
      if (reqId === simRequestIdRef.current) {
        setSimError(extractApiError(err, 'Gagal menjalankan simulasi sensitivitas.'));
      }
    } finally {
      if (reqId === simRequestIdRef.current) {
        setSimLoading(false);
      }
    }
  }, []);

  const executeRankReversal = useCallback(async (codeToExclude) => {
    setRrLoading(true);
    setRrError(null);
    try {
      const res = await runRankReversal(codeToExclude);
      setRrResult(res);
    } catch (err) {
      setRrError(extractApiError(err, 'Gagal menjalankan analisis rank reversal.'));
    } finally {
      setRrLoading(false);
    }
  }, []);

  const loadAll = useCallback(async () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    setLoading(true);
    setError(null);
    try {
      const [compRes, critRes, scenRes] = await Promise.all([
        getComparison(),
        getCriteria(),
        getScenarios(),
      ]);
      setComparison(compRes);
      const critItems = critRes?.items ?? [];
      setCriteria(critItems);
      const scenItems = scenRes?.scenarios ?? [];
      setScenarios(scenItems);

      const currentMethod = simMethodRef.current;

      // Initialize sensitivity weights from first preset (if present) or baseline
      const initialWeights =
        scenItems.length > 0 && scenItems[0].weights
          ? { ...scenItems[0].weights }
          : getBaselineWeightsMap(critItems, currentMethod);

      setSimWeights(initialWeights);
      setActivePresetId(scenItems[0]?.id ?? null);

      const defaultExcluded =
        compRes?.rows?.some((r) => r.code === 'A05')
          ? 'A05'
          : compRes?.rows?.[0]?.code ?? 'A05';
      setExcludedCode(defaultExcluded);

      // Load initial sensitivity & rank reversal results in parallel
      await Promise.all([
        Object.keys(initialWeights).length > 0
          ? executeSensitivity(initialWeights, currentMethod)
          : Promise.resolve(),
        compRes?.rows?.length >= 3
          ? executeRankReversal(defaultExcluded)
          : Promise.resolve(),
      ]);
    } catch (err) {
      setError(extractApiError(err, 'Gagal memuat data komparasi & sensitivitas.'));
    } finally {
      setLoading(false);
    }
  }, [executeRankReversal, executeSensitivity, getBaselineWeightsMap]);

  useEffect(() => {
    loadAll();
  }, [loadAll, refreshVersion]);

  useEffect(
    () => () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    },
    []
  );

  const rows = comparison?.rows ?? [];
  const spearmanMap = comparison?.spearman_map ?? {};
  const consensusWinner = comparison?.consensus_winner;
  const consensusLast = comparison?.consensus_last;

  const chartData = useMemo(
    () =>
      rows.map((r) => ({
        code: r.code,
        name: r.name,
        'AHP-TOPSIS':
          chartMode === 'rank'
            ? r.methods?.['AHP-TOPSIS']?.rank
            : r.methods?.['AHP-TOPSIS']?.score,
        TOPSIS:
          chartMode === 'rank'
            ? r.methods?.TOPSIS?.rank
            : r.methods?.TOPSIS?.score,
        WP: chartMode === 'rank' ? r.methods?.WP?.rank : r.methods?.WP?.score,
        SAW: chartMode === 'rank' ? r.methods?.SAW?.rank : r.methods?.SAW?.score,
      })),
    [rows, chartMode]
  );

  const simTotalWeight = useMemo(
    () =>
      criteria.reduce((sum, c) => sum + Math.max(0, Number(simWeights[c.code] ?? 0)), 0),
    [criteria, simWeights]
  );

  const handleWeightChange = (code, rawVal) => {
    const parsed = rawVal === '' ? 0 : Number(rawVal);
    const safeVal = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    const nextWeights = { ...simWeights, [code]: safeVal };
    setActivePresetId(null);
    setSimWeights(nextWeights);

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    const nextSum = Object.values(nextWeights).reduce(
      (sum, v) => sum + Math.max(0, Number(v ?? 0)),
      0
    );

    if (nextSum <= 0) {
      ++simRequestIdRef.current;
      setSimLoading(false);
      setSimError('Minimal satu bobot kriteria harus lebih dari 0 untuk simulasi.');
      return;
    }

    setSimError(null);
    debounceTimerRef.current = setTimeout(() => {
      executeSensitivity(nextWeights, simMethodRef.current);
    }, 250);
  };

  const handleApplyPreset = async (scenario) => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const nextWeights = { ...scenario.weights };
    setSimWeights(nextWeights);
    setActivePresetId(scenario.id);
    await executeSensitivity(nextWeights, simMethod);
  };

  const handleResetBaselineWeights = async () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const baseMap = getBaselineWeightsMap(criteria, simMethod);
    setSimWeights(baseMap);
    setActivePresetId('baseline');
    await executeSensitivity(baseMap, simMethod);
  };

  const handleSimMethodChange = async (newMethod) => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    setSimMethod(newMethod);
    if (Object.keys(simWeights).length > 0) {
      await executeSensitivity(simWeights, newMethod);
    }
  };

  const handleExcludedCodeChange = async (newCode) => {
    setExcludedCode(newCode);
    await executeRankReversal(newCode);
  };

  const getHeatmapStyle = (rho, isDiagonal) => {
    if (isDiagonal) {
      return 'bg-[#4A90E2] text-white border-[#2980B9] font-bold';
    }
    const val = Number(rho ?? 0);
    if (val >= 0.95) {
      return 'bg-[#50E3C2]/45 text-[#2C3E50] border-[#50E3C2] font-semibold';
    }
    if (val >= 0.85) {
      return 'bg-[#D9E3F0] text-[#2C3E50] border-[#4A90E2]/35 font-medium';
    }
    return 'bg-[#F5F5F5] text-[#333333] border-[#E8E8E8]';
  };

  const renderDeltaPill = (delta) => {
    const d = Number(delta || 0);
    if (d > 0) {
      return (
        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-[#50E3C2] text-[#2C3E50] font-bold text-xs tabular-nums">
          <ArrowUpRight className="w-3 h-3 stroke-[2.5]" />+{d}
        </span>
      );
    }
    if (d < 0) {
      return (
        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-[#FFC107]/25 text-[#F39C12] border border-[#F39C12]/40 font-semibold text-xs tabular-nums">
          <ArrowDownRight className="w-3 h-3" />
          {d}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-[#F5F5F5] text-[#333333]/70 border border-[#E8E8E8] text-xs tabular-nums">
        <Minus className="w-3 h-3" />0
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-[#D9E3F0] text-[#2C3E50] border border-[#4A90E2]/25">
            <GitCompareArrows className="w-3.5 h-3.5 text-[#2980B9]" />
            Phase 3 — Choice · Komparasi, Sensitivitas & Rank Reversal
          </span>
          <h1 className="mt-2 text-2xl font-bold text-[#2C3E50] tracking-tight">
            Komparasi 4 Metode & Analisis Sensitivitas
          </h1>
          <p className="mt-1 text-sm text-[#333333]/75">
            Evaluasi konsensus lintas metode (SAW, WP, TOPSIS, AHP-TOPSIS), korelasi Spearman, simulasi what-if bobot, dan uji Rank Reversal (IIA).
          </p>
        </div>

        <button
          type="button"
          onClick={loadAll}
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
            onClick={loadAll}
            className="px-3 py-1 rounded-md text-xs font-semibold bg-[#DC2626] text-white hover:brightness-110"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {loading && !comparison ? (
        <div className="rounded-xl bg-white border border-[#E8E8E8] shadow-sm p-12 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-[#4A90E2]" />
          <p className="text-sm text-[#333333]/75">Memuat matriks komparasi 4 metode dan korelasi Spearman...</p>
        </div>
      ) : (
        <>
          {/* Consensus Cards */}
          {(consensusWinner || consensusLast) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {consensusWinner && (
                <div className="rounded-xl bg-white border border-[#4A90E2]/45 shadow-sm p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#2980B9]">
                      Konsensus Prioritas #1
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-[#FFC107] text-[#2C3E50] font-bold text-xs font-mono">
                        {consensusWinner.code}
                      </span>
                      <span className="text-base font-bold text-[#2C3E50]">
                        {consensusWinner.name}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#50E3C2]/35 text-[#2C3E50] text-xs font-semibold border border-[#50E3C2] tabular-nums">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#2C3E50]" />
                      {consensusWinner.agreement_count}/{consensusWinner.total_methods} Metode
                    </span>
                  </div>
                </div>
              )}

              {consensusLast && (
                <div className="rounded-xl bg-white border border-[#E8E8E8] shadow-sm p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#333333]/70">
                      Konsensus Peringkat Terakhir
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-[#FFC107]/25 text-[#F39C12] font-bold text-xs font-mono">
                        {consensusLast.code}
                      </span>
                      <span className="text-base font-semibold text-[#2C3E50]">
                        {consensusLast.name}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-[#F5F5F5] text-[#333333]/75 text-xs font-semibold border border-[#E8E8E8] tabular-nums">
                      {consensusLast.agreement_count}/{consensusLast.total_methods} Metode
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 1. 15x4 Unified Score & Rank Matrix */}
          <section className="rounded-xl bg-white border border-[#E8E8E8] shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E8E8E8] flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-[#D9E3F0] text-[#2C3E50] border border-[#4A90E2]/25">
                  Matriks 15 × 4
                </span>
                <h2 className="mt-1.5 text-base font-semibold text-[#2C3E50]">
                  Tabel Komparasi Skor & Peringkat Lintas Metode
                </h2>
                <p className="mt-0.5 text-xs text-[#333333]/75">
                  Nilai skor Vi (4 desimal, tooltip 10 desimal) dan peringkat (#1–#15) pada SAW, WP, TOPSIS, dan AHP-TOPSIS.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-[#2C3E50] text-white">
                    <th className="sticky left-0 z-20 bg-[#2C3E50] px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider border-b border-r border-white/10 min-w-[200px]">
                      Alternatif
                    </th>
                    {METHODS.map((m) => (
                      <th
                        key={m}
                        className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider border-b border-white/10 whitespace-nowrap"
                      >
                        {m}
                      </th>
                    ))}
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider border-b border-white/10 whitespace-nowrap">
                      Spread
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider border-b border-white/10 whitespace-nowrap">
                      Rata-rata Rank
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E8E8]">
                  {rows.map((row) => (
                    <tr
                      key={row.code}
                      className="group hover:bg-[#D9E3F0]/35 transition-colors"
                    >
                      <td className="sticky left-0 z-10 bg-white group-hover:bg-[#EEF3F9] px-4 py-2.5 border-r border-[#E8E8E8] transition-colors">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-xs font-bold text-[#2980B9] shrink-0">
                            {row.code}
                          </span>
                          <span className="text-xs text-[#2C3E50] font-medium truncate max-w-[180px]" title={row.name}>
                            {row.name}
                          </span>
                        </div>
                      </td>

                      {METHODS.map((m) => {
                        const cell = row.methods?.[m];
                        const isRankOne = cell?.rank === 1;
                        return (
                          <td
                            key={m}
                            className="px-4 py-2.5 text-right whitespace-nowrap"
                          >
                            <div className="inline-flex items-center justify-end gap-2">
                              <ScoreCell
                                value={cell?.score}
                                decimals={4}
                                highlight={m === 'AHP-TOPSIS' && isRankOne}
                              />
                              <span
                                className={`inline-flex items-center justify-center min-w-[30px] px-1.5 py-0.5 rounded text-[11px] tabular-nums ${
                                  isRankOne
                                    ? 'bg-[#FFC107] text-[#2C3E50] font-bold'
                                    : cell?.rank <= 3
                                    ? 'bg-[#D9E3F0] text-[#2C3E50] font-semibold border border-[#4A90E2]/30'
                                    : 'bg-[#F5F5F5] text-[#333333]/75 border border-[#E8E8E8]'
                                }`}
                              >
                                #{cell?.rank ?? '—'}
                              </span>
                            </div>
                          </td>
                        );
                      })}

                      <td className="px-4 py-2.5 text-right tabular-nums text-xs text-[#333333]/75 whitespace-nowrap">
                        {row.rank_spread}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <ScoreCell value={row.avg_rank} decimals={2} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 2. 4x4 Spearman Heatmap + Recharts Score/Rank Chart */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Spearman 4x4 Heatmap */}
            <section className="xl:col-span-5 rounded-xl bg-white border border-[#E8E8E8] shadow-sm overflow-hidden flex flex-col">
              <div className="px-5 py-4 border-b border-[#E8E8E8]">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-[#D9E3F0] text-[#2C3E50] border border-[#4A90E2]/25">
                  Spearman ρ (4 × 4)
                </span>
                <h2 className="mt-1.5 text-base font-semibold text-[#2C3E50]">
                  Heatmap Korelasi Peringkat Spearman
                </h2>
                <p className="mt-0.5 text-xs text-[#333333]/75">
                  Mengukur keselarasan urutan peringkat antar metode (1.0000 = identik sempurna).
                </p>
              </div>

              <div className="p-4 overflow-x-auto flex-1 flex flex-col justify-center">
                <table className="w-full border-separate border-spacing-1.5 text-xs">
                  <thead>
                    <tr>
                      <th className="px-2 py-2 text-left text-[#333333]/70 font-medium">
                        Metode
                      </th>
                      {METHODS.map((m) => (
                        <th
                          key={m}
                          className="px-2 py-2 text-center text-[#2C3E50] font-semibold whitespace-nowrap"
                        >
                          {m}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {METHODS.map((m1) => (
                      <tr key={m1}>
                        <td className="px-2 py-2 font-semibold text-[#2C3E50] whitespace-nowrap">
                          {m1}
                        </td>
                        {METHODS.map((m2) => {
                          const rho = spearmanMap?.[m1]?.[m2] ?? (m1 === m2 ? 1 : 0);
                          const isDiag = m1 === m2;
                          return (
                            <td key={m2} className="p-0">
                              <div
                                title={`${m1} vs ${m2}: ρ = ${Number(rho).toFixed(10)}`}
                                className={`rounded-lg border px-2.5 py-3 text-center font-mono tabular-nums transition-colors ${getHeatmapStyle(
                                  rho,
                                  isDiag
                                )}`}
                              >
                                {Number(rho).toFixed(4)}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Recharts Score/Rank Toggle Chart */}
            <section className="xl:col-span-7 rounded-xl bg-white border border-[#E8E8E8] shadow-sm overflow-hidden flex flex-col">
              <div className="px-5 py-4 border-b border-[#E8E8E8] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-[#2C3E50]">
                    Visualisasi Komparasi Lintas Metode
                  </h2>
                  <p className="mt-0.5 text-xs text-[#333333]/75">
                    {chartMode === 'score'
                      ? 'Perbandingan skor Vi (catatan: skala WP ternormalisasi terhadap ΣSi sehingga berada di kisaran 0.04–0.09).'
                      : 'Perbandingan peringkat (#1 di puncak sumbu Y) untuk menyetarakan skala seluruh 4 metode.'}
                  </p>
                </div>

                <div className="inline-flex rounded-lg bg-[#F5F5F5] border border-[#E8E8E8] p-1">
                  <button
                    type="button"
                    onClick={() => setChartMode('score')}
                    className={`px-3 py-1 rounded-md text-xs transition-colors ${
                      chartMode === 'score'
                        ? 'bg-[#4A90E2] text-white font-semibold shadow-sm'
                        : 'text-[#333333]/75 hover:text-[#2C3E50] font-medium'
                    }`}
                  >
                    Skor (Vi)
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode('rank')}
                    className={`px-3 py-1 rounded-md text-xs transition-colors ${
                      chartMode === 'rank'
                        ? 'bg-[#4A90E2] text-white font-semibold shadow-sm'
                        : 'text-[#333333]/75 hover:text-[#2C3E50] font-medium'
                    }`}
                  >
                    Peringkat (Rank)
                  </button>
                </div>
              </div>

              <div className="p-4 h-[340px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  {chartMode === 'score' ? (
                    <BarChart
                      data={chartData}
                      margin={{ top: 10, right: 16, left: 0, bottom: 8 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="#E8E8E8"
                      />
                      <XAxis
                        dataKey="code"
                        stroke="#E8E8E8"
                        tick={{ fill: '#333333', fontSize: 11 }}
                      />
                      <YAxis
                        stroke="#E8E8E8"
                        tick={{ fill: '#333333', fontSize: 11 }}
                      />
                      <Tooltip
                        content={<CustomChartTooltip chartMode="score" />}
                        cursor={{ fill: 'rgba(217, 227, 240, 0.45)' }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px', color: '#2C3E50', paddingTop: '8px' }} />
                      <Bar dataKey="AHP-TOPSIS" fill={SERIES_COLORS['AHP-TOPSIS']} radius={[3, 3, 0, 0]} />
                      <Bar dataKey="TOPSIS" fill={SERIES_COLORS.TOPSIS} radius={[3, 3, 0, 0]} />
                      <Bar dataKey="WP" fill={SERIES_COLORS.WP} radius={[3, 3, 0, 0]} />
                      <Bar dataKey="SAW" fill={SERIES_COLORS.SAW} radius={[3, 3, 0, 0]} />
                    </BarChart>
                  ) : (
                    <LineChart
                      data={chartData}
                      margin={{ top: 10, right: 16, left: 0, bottom: 8 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="#E8E8E8"
                      />
                      <XAxis
                        dataKey="code"
                        stroke="#E8E8E8"
                        tick={{ fill: '#333333', fontSize: 11 }}
                      />
                      <YAxis
                        reversed
                        domain={[1, Math.max(15, rows.length)]}
                        allowDecimals={false}
                        stroke="#E8E8E8"
                        tick={{ fill: '#333333', fontSize: 11 }}
                      />
                      <Tooltip content={<CustomChartTooltip chartMode="rank" />} />
                      <Legend wrapperStyle={{ fontSize: '12px', color: '#2C3E50', paddingTop: '8px' }} />
                      <Line
                        type="monotone"
                        dataKey="AHP-TOPSIS"
                        stroke={SERIES_COLORS['AHP-TOPSIS']}
                        strokeWidth={2.5}
                        dot={{ r: 3.5 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="TOPSIS"
                        stroke={SERIES_COLORS.TOPSIS}
                        strokeWidth={2}
                        dot={{ r: 3 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="WP"
                        stroke={SERIES_COLORS.WP}
                        strokeWidth={2}
                        dot={{ r: 3 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="SAW"
                        stroke={SERIES_COLORS.SAW}
                        strokeWidth={2}
                        dot={{ r: 3 }}
                      />
                    </LineChart>
                  )}
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* 3. Interactive Sensitivity Simulator */}
          <section className="rounded-xl bg-white border border-[#E8E8E8] shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E8E8E8] flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-[#D9E3F0] text-[#2C3E50] border border-[#4A90E2]/25">
                  <Sliders className="w-3.5 h-3.5 text-[#2980B9]" />
                  Simulasi Sensitivitas (What-If)
                </span>
                <h2 className="mt-1.5 text-base font-semibold text-[#2C3E50]">
                  Simulator Perubahan Bobot Kriteria
                </h2>
                <p className="mt-0.5 text-xs text-[#333333]/75">
                  Pilih skenario preset atau geser slider bobot; sistem otomatis menormalisasi proporsional jika total ≠ 100%.
                </p>
              </div>

              {/* Method Selector */}
              <div className="flex flex-wrap items-center gap-2">
                <label
                  htmlFor="sim-method-select"
                  className="text-xs text-[#333333]/75 font-medium"
                >
                  Metode Target:
                </label>
                <select
                  id="sim-method-select"
                  value={simMethod}
                  onChange={(e) => handleSimMethodChange(e.target.value)}
                  className="rounded-lg bg-white border border-[#E8E8E8] px-3 py-1.5 text-xs font-semibold text-[#2C3E50] focus:outline-none focus:border-[#4A90E2] focus:ring-2 focus:ring-[#4A90E2]/20"
                >
                  <option value="AHP-TOPSIS">AHP-TOPSIS</option>
                  <option value="TOPSIS">TOPSIS</option>
                  <option value="SAW">SAW</option>
                  <option value="WP">WP</option>
                </select>
              </div>
            </div>

            <div className="p-5 space-y-5">
              {/* Preset Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                {scenarios.map((scen) => {
                  const isSelected = activePresetId === scen.id;
                  return (
                    <button
                      key={scen.id}
                      type="button"
                      onClick={() => handleApplyPreset(scen)}
                      disabled={simLoading}
                      title={scen.description}
                      className={`px-3 py-1.5 rounded-lg text-xs transition-all ${
                        isSelected
                          ? 'bg-[#4A90E2] text-white font-semibold shadow-sm'
                          : 'bg-[#D9E3F0]/60 text-[#2C3E50] border border-[#4A90E2]/30 hover:bg-[#4A90E2] hover:text-white font-medium'
                      }`}
                    >
                      {scen.name}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={handleResetBaselineWeights}
                  disabled={simLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#F5F5F5] text-[#2C3E50] border border-[#E8E8E8] hover:border-[#4A90E2] transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#2980B9]" />
                  <span>Bobot Baseline ({simMethod === 'AHP-TOPSIS' ? 'AHP' : 'Manual'})</span>
                </button>
              </div>

              {/* 6 Sliders Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {criteria.map((c) => {
                  const rawW = Number(simWeights[c.code] ?? 0);
                  const normPct =
                    simTotalWeight > 0 ? (rawW / simTotalWeight) * 100 : 0;
                  return (
                    <div
                      key={c.id ?? c.code}
                      className="rounded-lg bg-[#F5F5F5] border border-[#E8E8E8] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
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
                              {c.type === 'benefit' ? 'Benefit' : 'Cost'}
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs text-[#2C3E50] font-medium truncate" title={c.name}>
                            {c.name}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-[11px] text-[#333333]/65">Normalisasi</div>
                          <div className="font-mono text-xs font-bold text-[#2980B9] tabular-nums">
                            {normPct.toFixed(2)}%
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <input
                          type="range"
                          min="0"
                          max="1"
                          step="0.01"
                          aria-label={`Slider bobot ${c.code}`}
                          value={Math.min(1, Math.max(0, rawW))}
                          onChange={(e) => handleWeightChange(c.code, e.target.value)}
                          className="w-full accent-[#4A90E2] cursor-pointer"
                        />
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          aria-label={`Input bobot ${c.code}`}
                          value={Number.isFinite(rawW) ? rawW : 0}
                          onChange={(e) => handleWeightChange(c.code, e.target.value)}
                          className="w-20 rounded-md bg-white border border-[#E8E8E8] px-2 py-1 text-right font-mono text-xs text-[#2C3E50] tabular-nums focus:outline-none focus:border-[#4A90E2]"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Action Bar & Live Sum */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="text-[#333333]/75 tabular-nums">
                    Total Input Mentah:{' '}
                    <span className="font-mono font-semibold text-[#2C3E50]">
                      {(simTotalWeight * 100).toFixed(2)}%
                    </span>
                  </span>
                  {Math.abs(simTotalWeight - 1) > 1e-6 && simTotalWeight > 0 && (
                    <span className="px-2 py-0.5 rounded bg-[#FFC107]/25 text-[#F39C12] border border-[#F39C12]/40 font-medium">
                      Akan dinormalisasi proporsional ke 100.00%
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (debounceTimerRef.current) {
                      clearTimeout(debounceTimerRef.current);
                      debounceTimerRef.current = null;
                    }
                    executeSensitivity(simWeights, simMethod);
                  }}
                  disabled={simLoading}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-[#4A90E2] text-white hover:bg-[#2980B9] disabled:opacity-60 transition-colors shadow-sm"
                >
                  {simLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Activity className="w-3.5 h-3.5 stroke-[2.4]" />
                  )}
                  <span>Jalankan Simulasi</span>
                </button>
              </div>

              {simError && (
                <div className="rounded-lg bg-[#DC2626]/10 border border-[#DC2626]/40 px-3.5 py-2.5 text-xs text-[#B91C1C] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0" />
                  <span>{simError}</span>
                </div>
              )}

              {/* Sensitivity Result Output */}
              {simResult && (
                <div className="space-y-4 pt-3 border-t border-[#E8E8E8]">
                  {simResult.most_stable_method && (
                    <div className="rounded-xl bg-[#D9E3F0]/55 border border-[#4A90E2]/40 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold uppercase tracking-wider text-[#2C3E50]">
                            Metode Paling Stabil pada Skenario Aktif:
                          </span>
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#50E3C2] text-[#2C3E50] text-xs font-bold">
                            <ShieldCheck className="w-3.5 h-3.5 stroke-[2.4]" />
                            {simResult.most_stable_method}
                          </span>
                        </div>
                        {simResult.stability_conclusion && (
                          <p className="text-xs text-[#333333]/85 leading-relaxed">
                            {simResult.stability_conclusion}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="rounded-lg bg-[#F5F5F5] border border-[#E8E8E8] p-3.5">
                      <div className="text-[11px] text-[#333333]/70">
                        Alternatif Berubah Rank ({simResult.method})
                      </div>
                      <div className="mt-1 text-xl font-bold text-[#2C3E50] tabular-nums">
                        {simResult.changed_count} / {simResult.total_alternatives}
                      </div>
                    </div>

                    <div className="rounded-lg bg-[#F5F5F5] border border-[#E8E8E8] p-3.5">
                      <div className="text-[11px] text-[#333333]/70">
                        Korelasi Spearman (ρ)
                      </div>
                      <div className="mt-1 text-xl font-bold text-[#2980B9] tabular-nums">
                        <ScoreCell value={simResult.spearman_rho} decimals={4} highlight />
                      </div>
                    </div>

                    <div className="rounded-lg bg-[#F5F5F5] border border-[#E8E8E8] p-3.5">
                      <div className="text-[11px] text-[#333333]/70">
                        Stabilitas Pemenang #1
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        {simResult.winner_changed ? (
                          <span className="px-2 py-0.5 rounded bg-[#FFC107] text-[#2C3E50] font-bold text-xs">
                            Berubah: {simResult.baseline_winner} → {simResult.new_winner}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-[#50E3C2] text-[#2C3E50] font-bold text-xs">
                            Tetap {simResult.new_winner}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="rounded-lg bg-[#F5F5F5] border border-[#E8E8E8] p-3.5">
                      <div className="text-[11px] text-[#333333]/70">
                        Ringkasan 4 Metode (Berubah · ρ)
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {METHODS.map((m) => {
                          const ms = simResult.all_methods_summary?.[m];
                          const isMostStable = simResult.most_stable_method === m;
                          return (
                            <span
                              key={m}
                              className={`px-2 py-0.5 rounded text-[10px] tabular-nums ${
                                isMostStable
                                  ? 'bg-[#4A90E2] text-white font-bold'
                                  : 'bg-white border border-[#E8E8E8] text-[#2C3E50]'
                              }`}
                            >
                              {m}: {ms?.changed_count ?? 0} (ρ=
                              {typeof ms?.spearman_rho === 'number'
                                ? ms.spearman_rho.toFixed(4)
                                : '—'}
                              )
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Sensitivity Delta Table */}
                  <div className="rounded-xl border border-[#E8E8E8] overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-sm">
                        <thead>
                          <tr className="bg-[#2C3E50] text-white">
                            <th className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wider border-b border-white/10">
                              Kode
                            </th>
                            <th className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wider border-b border-white/10 min-w-[180px]">
                              Alternatif
                            </th>
                            <th className="px-4 py-2.5 text-right text-xs font-semibold uppercase tracking-wider border-b border-white/10">
                              Rank Awal
                            </th>
                            <th className="px-4 py-2.5 text-right text-xs font-semibold uppercase tracking-wider border-b border-white/10">
                              Rank Simulasi
                            </th>
                            <th className="px-4 py-2.5 text-right text-xs font-semibold uppercase tracking-wider border-b border-white/10">
                              Delta Rank
                            </th>
                            <th className="px-4 py-2.5 text-right text-xs font-semibold uppercase tracking-wider border-b border-white/10">
                              Skor Awal
                            </th>
                            <th className="px-4 py-2.5 text-right text-xs font-semibold uppercase tracking-wider border-b border-white/10">
                              Skor Baru
                            </th>
                            <th className="px-4 py-2.5 text-right text-xs font-semibold uppercase tracking-wider border-b border-white/10">
                              Delta Skor
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E8E8E8]">
                          {(simResult.rows ?? []).map((r) => (
                            <tr
                              key={r.code}
                              className="hover:bg-[#D9E3F0]/30 transition-colors"
                            >
                              <td className="px-4 py-2 font-mono text-xs font-bold text-[#2980B9] whitespace-nowrap">
                                {r.code}
                              </td>
                              <td className="px-4 py-2 text-xs text-[#2C3E50] font-medium">
                                {r.name}
                              </td>
                              <td className="px-4 py-2 text-right tabular-nums text-xs text-[#333333]/75">
                                #{r.baseline_rank}
                              </td>
                              <td className="px-4 py-2 text-right tabular-nums text-xs font-semibold text-[#2C3E50]">
                                #{r.new_rank}
                              </td>
                              <td className="px-4 py-2 text-right whitespace-nowrap">
                                {renderDeltaPill(r.rank_delta)}
                              </td>
                              <td className="px-4 py-2 text-right whitespace-nowrap">
                                <ScoreCell value={r.baseline_score} decimals={4} />
                              </td>
                              <td className="px-4 py-2 text-right whitespace-nowrap">
                                <ScoreCell
                                  value={r.new_score}
                                  decimals={4}
                                  highlight={r.new_rank === 1}
                                />
                              </td>
                              <td className="px-4 py-2 text-right whitespace-nowrap">
                                <ScoreCell
                                  value={r.score_delta}
                                  decimals={4}
                                  prefix={r.score_delta > 0 ? '+' : ''}
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* 4. Rank Reversal Analyzer */}
          <section className="rounded-xl bg-white border border-[#E8E8E8] shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E8E8E8] flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-[#D9E3F0] text-[#2C3E50] border border-[#4A90E2]/25">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#2980B9]" />
                  Uji Rank Reversal (Independence of Irrelevant Alternatives)
                </span>
                <h2 className="mt-1.5 text-base font-semibold text-[#2C3E50]">
                  Analyzer Rank Reversal (Pengecualian Alternatif)
                </h2>
                <p className="mt-0.5 text-xs text-[#333333]/75">
                  Mengeluarkan 1 alternatif (default A05) dan membandingkan ulang peringkat 14 alternatif tersisa pada seluruh 4 metode.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label
                  htmlFor="rr-exclude-select"
                  className="text-xs text-[#333333]/75 font-medium"
                >
                  Kecualikan Alternatif:
                </label>
                <select
                  id="rr-exclude-select"
                  value={excludedCode}
                  onChange={(e) => handleExcludedCodeChange(e.target.value)}
                  disabled={rrLoading}
                  className="rounded-lg bg-white border border-[#E8E8E8] px-3 py-1.5 text-xs font-semibold text-[#2C3E50] focus:outline-none focus:border-[#4A90E2] focus:ring-2 focus:ring-[#4A90E2]/20"
                >
                  {rows.map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.code} — {r.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => executeRankReversal(excludedCode)}
                  disabled={rrLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#4A90E2] text-white hover:bg-[#2980B9] disabled:opacity-60 shadow-sm"
                >
                  {rrLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Uji</span>
                </button>
              </div>
            </div>

            <div className="p-5 space-y-5">
              {rrError && (
                <div className="rounded-lg bg-[#DC2626]/10 border border-[#DC2626]/40 px-3.5 py-2.5 text-xs text-[#B91C1C] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0" />
                  <span>{rrError}</span>
                </div>
              )}

              {rrResult && (
                <>
                  {/* Summary Cards across all 4 methods */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {['WP', 'TOPSIS', 'AHP-TOPSIS', 'SAW'].map((mName) => {
                      const mData = rrResult.methods?.[mName];
                      const changes = mData?.rank_changes ?? 0;
                      const totalRem = mData?.total_remaining ?? rrResult.remaining_count;
                      const rho = mData?.spearman_rho ?? 1;
                      const isZeroChange = changes === 0;
                      const isSelected = rrActiveMethod === mName;

                      return (
                        <button
                          key={mName}
                          type="button"
                          onClick={() => setRrActiveMethod(mName)}
                          className={`text-left rounded-xl p-4 border transition-all ${
                            isSelected
                              ? 'bg-[#D9E3F0]/60 border-[#4A90E2] shadow-sm'
                              : 'bg-[#F5F5F5] border-[#E8E8E8] hover:border-[#4A90E2]/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#2C3E50]">{mName}</span>
                            {isZeroChange ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#50E3C2] text-[#2C3E50] font-bold text-[10px]">
                                <ShieldCheck className="w-3 h-3" />
                                Bebas Reversal
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FFC107]/30 text-[#F39C12] border border-[#F39C12]/40 font-semibold text-[10px]">
                                <ShieldAlert className="w-3 h-3" />
                                Terjadi Reversal
                              </span>
                            )}
                          </div>

                          <div className="mt-2.5 text-2xl font-bold text-[#2C3E50] tabular-nums">
                            {changes}/{totalRem}{' '}
                            <span className="text-xs font-normal text-[#333333]/70">
                              berubah
                            </span>
                          </div>

                          <div className="mt-1 text-xs text-[#333333]/75 tabular-nums">
                            Spearman ρ ={' '}
                            <ScoreCell
                              value={rho}
                              decimals={4}
                              highlight={isZeroChange}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Detail Table for Selected Method */}
                  {rrResult.methods?.[rrActiveMethod] && (
                    <div className="rounded-xl border border-[#E8E8E8] overflow-hidden">
                      <div className="px-4 py-3 bg-[#F5F5F5] border-b border-[#E8E8E8] flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#2C3E50]">
                          Detail Peringkat {rrActiveMethod} tanpa{' '}
                          <span className="font-mono text-[#2980B9]">
                            {rrResult.excluded_code}
                          </span>{' '}
                          ({rrResult.excluded_name})
                        </span>
                        <span className="text-xs text-[#333333]/75 tabular-nums">
                          {rrResult.methods[rrActiveMethod].rank_changes} dari{' '}
                          {rrResult.methods[rrActiveMethod].total_remaining} alternatif berubah peringkat
                        </span>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-sm">
                          <thead>
                            <tr className="bg-[#2C3E50] text-white">
                              <th className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wider border-b border-white/10">
                                Kode
                              </th>
                              <th className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wider border-b border-white/10 min-w-[180px]">
                                Alternatif
                              </th>
                              <th className="px-4 py-2.5 text-right text-xs font-semibold uppercase tracking-wider border-b border-white/10">
                                Rank Asal (15)
                              </th>
                              <th className="px-4 py-2.5 text-right text-xs font-semibold uppercase tracking-wider border-b border-white/10">
                                Sub-Rank Baseline (14)
                              </th>
                              <th className="px-4 py-2.5 text-right text-xs font-semibold uppercase tracking-wider border-b border-white/10">
                                Rank Baru (14)
                              </th>
                              <th className="px-4 py-2.5 text-right text-xs font-semibold uppercase tracking-wider border-b border-white/10">
                                Delta
                              </th>
                              <th className="px-4 py-2.5 text-right text-xs font-semibold uppercase tracking-wider border-b border-white/10">
                                Skor Baru
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E8E8E8]">
                            {(rrResult.methods[rrActiveMethod].rows ?? []).map((r) => (
                              <tr
                                key={r.code}
                                className={`transition-colors ${
                                  r.changed
                                    ? 'bg-[#FFC107]/15 hover:bg-[#FFC107]/25'
                                    : 'hover:bg-[#D9E3F0]/25'
                                }`}
                              >
                                <td className="px-4 py-2 font-mono text-xs font-bold text-[#2980B9] whitespace-nowrap">
                                  {r.code}
                                </td>
                                <td className="px-4 py-2 text-xs text-[#2C3E50] font-medium">
                                  {r.name}
                                </td>
                                <td className="px-4 py-2 text-right tabular-nums text-xs text-[#333333]/75">
                                  #{r.original_rank}
                                </td>
                                <td className="px-4 py-2 text-right tabular-nums text-xs text-[#333333]/75">
                                  #{r.baseline_sub_rank}
                                </td>
                                <td className="px-4 py-2 text-right tabular-nums text-xs font-semibold text-[#2C3E50]">
                                  #{r.new_rank}
                                </td>
                                <td className="px-4 py-2 text-right whitespace-nowrap">
                                  {renderDeltaPill(r.rank_delta)}
                                </td>
                                <td className="px-4 py-2 text-right whitespace-nowrap">
                                  <ScoreCell
                                    value={r.new_score}
                                    decimals={4}
                                    highlight={r.new_rank === 1}
                                  />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
