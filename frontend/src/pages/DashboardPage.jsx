import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  BarChart3,
  Clock,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Coins,
  Layers,
  Loader2,
  Sparkles,
  Store,
  TrendingDown,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { extractApiError, getDashboard } from '../api/client';
import { useAppContext } from '../components/SidebarLayout';
import ScoreCell from '../components/ScoreCell';

const METHOD_META = [
  {
    key: 'AHP-TOPSIS',
    label: 'AHP-TOPSIS',
    subtitle: 'Bobot AHP · Jarak Ideal',
    badgeClass: 'bg-[#4A90E2] text-white font-bold',
    to: '/ahp-topsis',
  },
  {
    key: 'TOPSIS',
    label: 'TOPSIS',
    subtitle: 'Bobot Manual · Jarak Ideal',
    badgeClass: 'bg-[#D9E3F0] text-[#2C3E50] border border-[#4A90E2]/30',
    to: '/topsis',
  },
  {
    key: 'WP',
    label: 'Weighted Product (WP)',
    subtitle: 'Bobot Manual · Perkalian Pangkat',
    badgeClass: 'bg-[#D9E3F0] text-[#2C3E50] border border-[#4A90E2]/30',
    to: '/wp',
  },
  {
    key: 'SAW',
    label: 'Simple Additive (SAW)',
    subtitle: 'Bobot Manual · Penjumlahan Terbobot',
    badgeClass: 'bg-[#D9E3F0] text-[#2C3E50] border border-[#4A90E2]/30',
    to: '/saw',
  },
];

function CustomChartTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;

  return (
    <div className="rounded-lg bg-white border border-[#D9E3F0] px-3.5 py-2.5 shadow-xl text-xs min-w-[220px]">
      <div className="font-semibold text-[#2C3E50] pb-1.5 mb-1.5 border-b border-[#E8E8E8]">
        <span className="font-mono text-[#2980B9] mr-1.5">{label}</span>
        <span>{row?.name}</span>
      </div>
      <div className="space-y-1">
        {payload.map((entry) => {
          const rankKey =
            entry.dataKey === 'ahp_topsis_score'
              ? 'ahp_topsis_rank'
              : entry.dataKey === 'topsis_score'
              ? 'topsis_rank'
              : entry.dataKey === 'wp_score'
              ? 'wp_rank'
              : 'saw_rank';
          const rank = row?.[rankKey];
          return (
            <div
              key={entry.dataKey}
              className="flex items-center justify-between gap-4 tabular-nums"
            >
              <span className="flex items-center gap-1.5 text-[#333333]/85">
                <span
                  className="inline-block w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: entry.color }}
                />
                {entry.name}
              </span>
              <span className="font-mono font-semibold text-[#2C3E50]">
                {Number(entry.value).toFixed(4)}
                {rank ? (
                  <span className="ml-1.5 text-[11px] text-[#333333]/65">
                    (#{rank})
                  </span>
                ) : null}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { refreshVersion } = useAppContext();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [wpOnlyChart, setWpOnlyChart] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getDashboard();
      setData(res);
    } catch (err) {
      setError(extractApiError(err, 'Gagal memuat ringkasan dashboard.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, refreshVersion]);

  const config = data?.project_config ?? {};
  const health = data?.health ?? {};
  const heroMetrics = data?.hero_metrics ?? {};
  const consensus = data?.consensus ?? {};
  const top3ByMethod = data?.top3_by_method ?? {};

  const activeFeaturesCount =
    heroMetrics.active_alternatives_count ?? health.alternatives_count ?? 15;
  const totalQueueCost = Number(heroMetrics.total_queue_cost ?? 0);
  const totalQueueCostMiliar = Number(
    heroMetrics.total_queue_cost_miliar ?? totalQueueCost / 1000
  );
  const totalQueueWeeks = Number(heroMetrics.total_queue_weeks ?? 0);

  const chartData = useMemo(() => {
    const items = data?.chart_summary ?? [];
    return [...items].sort((a, b) => a.code.localeCompare(b.code));
  }, [data]);

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center py-20 text-[#333333]/75 gap-2.5 text-sm">
        <Loader2 className="w-5 h-5 animate-spin text-[#4A90E2]" />
        <span>Memuat ringkasan SPK Warungin...</span>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="rounded-xl bg-white border border-[#DC2626]/40 shadow-sm p-6 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-[#2C3E50]">Gagal Memuat Dashboard</h2>
          <p className="text-xs text-[#333333]/75">{error}</p>
          <button
            type="button"
            onClick={loadDashboard}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#4A90E2] text-white hover:bg-[#2980B9] transition-colors"
          >
            Coba Lagi
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Warungin Profile Hero */}
      <section className="rounded-xl bg-white border border-[#E8E8E8] shadow-sm p-6 space-y-5">
        <div className="space-y-3 max-w-4xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-[#4A90E2] text-white">
              Overview · Executive DSS
            </span>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium bg-[#D9E3F0] text-[#2C3E50] border border-[#4A90E2]/25">
              SAW vs WP vs TOPSIS vs AHP-TOPSIS
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#2C3E50] tracking-tight">
            {config.startup_name || 'Warungin'} — Prioritas Pengembangan Fitur
          </h1>
          <p className="text-sm text-[#333333]/75 leading-relaxed">
            {config.startup_summary ||
              'Startup aplikasi pemesanan makanan & manajemen kios UMKM kuliner di Jabodetabek.'}
          </p>
        </div>

        {/* 5 Warungin Profile & Queue KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="rounded-lg bg-[#F5F5F5] border border-[#E8E8E8] p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-[#333333]/75">
              <Users className="w-3.5 h-3.5 text-[#4A90E2]" />
              <span>MAU Aktif</span>
            </div>
            <div className="mt-1.5 text-lg font-bold text-[#2C3E50] tabular-nums font-mono">
              {heroMetrics.mau_display ?? '±85.000'}
            </div>
            <div className="text-[11px] text-[#333333]/65">Pengguna aktif bulanan</div>
          </div>

          <div className="rounded-lg bg-[#F5F5F5] border border-[#E8E8E8] p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-[#333333]/75">
              <Store className="w-3.5 h-3.5 text-[#4A90E2]" />
              <span>Merchant</span>
            </div>
            <div className="mt-1.5 text-lg font-bold text-[#2C3E50] tabular-nums font-mono">
              {heroMetrics.merchant_display ?? '±1.800'}
            </div>
            <div className="text-[11px] text-[#333333]/65">Mitra kios UMKM kuliner</div>
          </div>

          <div className="rounded-lg bg-[#F5F5F5] border border-[#E8E8E8] p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-[#333333]/75">
              <Coins className="w-3.5 h-3.5 text-[#F39C12]" />
              <span>Budget Kuartal</span>
            </div>
            <div className="mt-1.5 text-lg font-bold text-[#2C3E50] tabular-nums font-mono">
              Rp{' '}
              {Number(
                heroMetrics.budget_limit_quarter ?? config.budget_limit_quarter ?? 500
              ).toLocaleString('id-ID')}{' '}
              jt/kuartal
            </div>
            <div className="text-[11px] text-[#333333]/65">Batas biaya C2/kuartal</div>
          </div>

          <div className="rounded-lg bg-[#F5F5F5] border border-[#E8E8E8] p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-[#333333]/75">
              <Clock className="w-3.5 h-3.5 text-[#4A90E2]" />
              <span>Kapasitas Tim</span>
            </div>
            <div className="mt-1.5 text-lg font-bold text-[#2C3E50] tabular-nums font-mono">
              {Number(
                heroMetrics.capacity_weeks_quarter ?? config.capacity_weeks_quarter ?? 41
              ).toLocaleString('id-ID')}{' '}
              mgg-squad
            </div>
            <div className="text-[11px] text-[#333333]/65">Kapasitas waktu C3/kuartal</div>
          </div>

          <div className="rounded-lg bg-[#D9E3F0]/55 border border-[#4A90E2]/35 p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-[#2C3E50] font-medium">
              <Layers className="w-3.5 h-3.5 text-[#2980B9]" />
              <span className="tabular-nums">Total Antrean ({activeFeaturesCount} Fitur)</span>
            </div>
            <div className="mt-1.5 text-base font-bold text-[#2980B9] tabular-nums font-mono leading-snug">
              Rp {totalQueueCost.toLocaleString('id-ID')} Jt (Rp{' '}
              {totalQueueCostMiliar.toLocaleString('id-ID', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}{' '}
              M)
            </div>
            <div className="mt-0.5 text-xs font-semibold text-[#2C3E50] tabular-nums font-mono">
              {totalQueueWeeks.toLocaleString('id-ID')} minggu
            </div>
          </div>
        </div>
      </section>

      {/* Consensus Winner & Last Insight Cards */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Consensus Winner */}
        <div className="lg:col-span-2 rounded-xl bg-white border border-[#4A90E2]/45 shadow-sm p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FFC107] text-[#2C3E50] text-xs font-bold shadow-xs">
                  <Award className="w-3.5 h-3.5 stroke-[2.4]" />
                  Peringkat #1 Konsensus
                </span>
                {consensus.unanimous_winner && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#50E3C2]/35 text-[#2C3E50] text-xs font-semibold border border-[#50E3C2]">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#2C3E50]" />
                    4/4 Metode Sepakat
                  </span>
                )}
              </div>
              <h2 className="text-xl font-bold text-[#2C3E50] pt-1">
                <span className="font-mono text-[#2980B9] mr-2">
                  {consensus.winner_code || 'A05'}
                </span>
                {consensus.winner_name || 'Integrasi pembayaran'}
              </h2>
              <p className="text-xs text-[#333333]/75 leading-relaxed">
                Memimpin di seluruh 4 metode MADM (SAW, WP, TOPSIS, dan AHP-TOPSIS) berkat
                kombinasi Kebutuhan Pengguna tertinggi (C1 = 5) dan Potensi Revenue paling
                dominan (C4 = 150 Juta Rp/bulan).
              </p>
            </div>

            <Link
              to="/comparison"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#4A90E2] text-white hover:bg-[#2980B9] transition-colors shadow-sm shrink-0"
            >
              <span>Analisis Komparasi</span>
              <ArrowRight className="w-3.5 h-3.5 stroke-[2.4]" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3 border-t border-[#E8E8E8]">
            {METHOD_META.map((m) => {
              const top1 = top3ByMethod[m.key]?.[0];
              return (
                <div
                  key={m.key}
                  className="rounded-lg bg-[#F5F5F5] border border-[#E8E8E8] px-3 py-2"
                >
                  <div className="text-[11px] text-[#333333]/70 truncate">{m.key}</div>
                  <div className="mt-0.5 flex items-baseline justify-between gap-1">
                    <span className="font-mono text-xs font-bold text-[#2980B9]">
                      {top1?.code || '—'}
                    </span>
                    <ScoreCell
                      value={top1?.score}
                      decimals={4}
                      className="text-xs font-semibold"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Consensus Last (#15) & System Snapshot */}
        <div className="rounded-xl bg-white border border-[#E8E8E8] shadow-sm p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#FFC107]/25 text-[#2C3E50] text-xs font-semibold border border-[#F39C12]/35">
                <TrendingDown className="w-3.5 h-3.5 text-[#F39C12]" />
                Peringkat Terakhir (#{health.alternatives_count ?? 15})
              </span>
              {consensus.unanimous_last && (
                <span className="text-[11px] text-[#F39C12] font-semibold">
                  Konsensus 4/4
                </span>
              )}
            </div>
            <h3 className="text-lg font-bold text-[#2C3E50]">
              <span className="font-mono text-[#F39C12] mr-2">
                {consensus.last_code || 'A14'}
              </span>
              {consensus.last_name || 'Mode offline'}
            </h3>
            <p className="text-xs text-[#333333]/75 leading-relaxed">
              Selalu menempati posisi paling bawah karena risiko teknis tertinggi (C5 = 5),
              waktu implementasi panjang (14 minggu), dan potensi revenue rendah (20 Jt/bln).
            </p>
          </div>

          <div className="rounded-lg bg-[#F5F5F5] border border-[#E8E8E8] p-3 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 text-[#333333]/75">
              <Layers className="w-4 h-4 text-[#4A90E2]" />
              <span>Matriks Aktif</span>
            </div>
            <span className="font-mono font-semibold text-[#2C3E50] tabular-nums">
              {health.alternatives_count ?? 15} × {health.criteria_count ?? 6} ={' '}
              {health.scores_count ?? 90} skor
            </span>
          </div>
        </div>
      </section>

      {/* Top 3 Cards Across All 4 Methods */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#2C3E50]">
              Top 3 Fitur Prioritas per Metode SPK
            </h2>
            <p className="text-xs text-[#333333]/70">
              Perbandingan peringkat teratas secara dinamis dari basis data MySQL ({health.alternatives_count ?? 15} alternatif).
            </p>
          </div>
          <Link
            to="/conclusion"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2980B9] hover:text-[#4A90E2] hover:underline"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Buka Roadmap Q1–Q3</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {METHOD_META.map((method) => {
            const list = top3ByMethod[method.key] ?? [];
            return (
              <div
                key={method.key}
                className="rounded-xl bg-white border border-[#E8E8E8] shadow-sm flex flex-col justify-between overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-[#E8E8E8] bg-[#D9E3F0]/45 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#2C3E50] truncate">
                      {method.label}
                    </div>
                    <div className="text-[11px] text-[#333333]/70 truncate">
                      {method.subtitle}
                    </div>
                  </div>
                  <Link
                    to={method.to}
                    className="text-xs font-semibold text-[#2980B9] hover:text-[#4A90E2] hover:underline shrink-0"
                  >
                    Detail →
                  </Link>
                </div>

                <div className="p-3.5 space-y-2.5 flex-1">
                  {list.length === 0 ? (
                    <div className="text-xs text-[#333333]/65 py-4 text-center">
                      Belum ada hasil.
                    </div>
                  ) : (
                    list.map((item) => {
                      const isRank1 = item.rank === 1;
                      return (
                        <div
                          key={item.code}
                          className={`rounded-lg p-2.5 border flex items-center justify-between gap-2.5 ${
                            isRank1
                              ? 'bg-[#D9E3F0]/45 border-[#4A90E2]/40'
                              : 'bg-[#F5F5F5] border-[#E8E8E8]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`inline-flex items-center justify-center w-7 h-7 rounded-md text-xs tabular-nums shrink-0 ${
                                isRank1
                                  ? 'bg-[#FFC107] text-[#2C3E50] font-bold'
                                  : 'bg-[#D9E3F0] text-[#2C3E50] font-semibold'
                              }`}
                            >
                              #{item.rank}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-mono font-bold text-[#2980B9]">
                                {item.code}
                              </div>
                              <div
                                className="text-xs font-medium text-[#2C3E50] truncate"
                                title={item.name}
                              >
                                {item.name}
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <ScoreCell
                              value={item.score}
                              decimals={4}
                              highlight={isRank1}
                              className="text-xs font-semibold"
                            />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recharts Comparative Grouped Bar Chart */}
      <section className="rounded-xl bg-white border border-[#E8E8E8] shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E8E8E8] flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#4A90E2]" />
              <h2 className="text-base font-semibold text-[#2C3E50]">
                Grafik Komparasi Skor 15 Alternatif (4 Metode MADM)
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#333333]/75">
              Catatan skala: Skor relatif WP (V<sub>i</sub> = S<sub>i</sub>/ΣS) bernilai ~0.04–0.08 karena jumlah seluruh alternatif = 1.0, sedangkan SAW/TOPSIS/AHP-TOPSIS berada pada rentang ~0.22–0.77.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setWpOnlyChart(false)}
              className={`px-3 py-1.5 rounded-lg text-xs transition-all ${
                !wpOnlyChart
                  ? 'bg-[#4A90E2] text-white font-semibold shadow-sm'
                  : 'bg-[#F5F5F5] text-[#333333]/80 border border-[#E8E8E8] hover:border-[#4A90E2] hover:text-[#2C3E50]'
              }`}
            >
              Semua 4 Metode
            </button>
            <button
              type="button"
              onClick={() => setWpOnlyChart(true)}
              className={`px-3 py-1.5 rounded-lg text-xs transition-all ${
                wpOnlyChart
                  ? 'bg-[#4A90E2] text-white font-semibold shadow-sm'
                  : 'bg-[#F5F5F5] text-[#333333]/80 border border-[#E8E8E8] hover:border-[#4A90E2] hover:text-[#2C3E50]'
              }`}
            >
              Fokus Skala WP
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="w-full h-[360px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 10, right: 16, left: 0, bottom: 8 }}
              >
                <CartesianGrid stroke="#E8E8E8" strokeDasharray="3 3" />
                <XAxis
                  dataKey="code"
                  stroke="#E8E8E8"
                  tick={{ fill: '#333333', fontSize: 12 }}
                />
                <YAxis
                  stroke="#E8E8E8"
                  tick={{ fill: '#333333', fontSize: 12 }}
                  domain={wpOnlyChart ? [0, 'auto'] : [0, 0.85]}
                />
                <Tooltip content={<CustomChartTooltip />} cursor={{ fill: 'rgba(217,227,240,0.45)' }} />
                <Legend
                  wrapperStyle={{ fontSize: '12px', color: '#2C3E50', paddingTop: '8px' }}
                />
                {!wpOnlyChart && (
                  <Bar
                    dataKey="ahp_topsis_score"
                    name="AHP-TOPSIS"
                    fill="#4A90E2"
                    radius={[3, 3, 0, 0]}
                  />
                )}
                {!wpOnlyChart && (
                  <Bar
                    dataKey="topsis_score"
                    name="TOPSIS"
                    fill="#2C3E50"
                    radius={[3, 3, 0, 0]}
                  />
                )}
                <Bar
                  dataKey="wp_score"
                  name="WP"
                  fill="#50E3C2"
                  radius={[3, 3, 0, 0]}
                />
                {!wpOnlyChart && (
                  <Bar
                    dataKey="saw_score"
                    name="SAW"
                    fill="#F39C12"
                    radius={[3, 3, 0, 0]}
                  />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>
    </div>
  );
}
