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
import PageSkeleton from '../components/PageSkeleton';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';

function CustomChartTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;

  return (
    <div className="rounded-xl bg-spk-surface border border-spk-border px-3.5 py-2.5 shadow-xl text-xs min-w-[220px]">
      <div className="font-semibold text-spk-text pb-1.5 mb-1.5 border-b border-spk-border">
        <span className="font-mono text-spk-accent mr-1.5">{label}</span>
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
              <span className="flex items-center gap-1.5 text-spk-secondary">
                <span
                  className="inline-block w-2.5 h-2.5 rounded-sm shrink-0 border border-black/10"
                  style={{ backgroundColor: entry.color }}
                />
                {entry.name}
              </span>
              <span className="font-mono font-semibold text-spk-text">
                {Number(entry.value).toFixed(4)}
                {rank ? (
                  <span className="ml-1.5 text-[11px] text-spk-secondary">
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
  const { isDark } = useTheme();
  const { lang, t } = useLanguage();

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
      setError(extractApiError(err, t('dashboard.loadError')));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, refreshVersion]);

  const methodMeta = useMemo(
    () => [
      {
        key: 'AHP-TOPSIS',
        label: 'AHP-TOPSIS',
        subtitle: t('dashboard.methodSubAhpTopsis'),
        to: '/ahp-topsis',
      },
      {
        key: 'TOPSIS',
        label: 'TOPSIS',
        subtitle: t('dashboard.methodSubTopsis'),
        to: '/topsis',
      },
      {
        key: 'WP',
        label: 'Weighted Product (WP)',
        subtitle: t('dashboard.methodSubWp'),
        to: '/wp',
      },
      {
        key: 'SAW',
        label: 'Simple Additive (SAW)',
        subtitle: t('dashboard.methodSubSaw'),
        to: '/saw',
      },
    ],
    [t]
  );

  const config = data?.project_config ?? {};
  const health = data?.health ?? {};
  const heroMetrics = data?.hero_metrics ?? {};
  const consensus = data?.consensus ?? {};
  const top3ByMethod = data?.top3_by_method ?? {};

  const activeFeaturesCount =
    heroMetrics.active_alternatives_count ?? health.alternatives_count ?? 0;
  const totalQueueCost = Number(heroMetrics.total_queue_cost ?? 0);
  const totalQueueCostMiliar = Number(
    heroMetrics.total_queue_cost_miliar ?? totalQueueCost / 1000
  );
  const totalQueueWeeks = Number(heroMetrics.total_queue_weeks ?? 0);

  const chartData = useMemo(() => {
    const items = data?.chart_summary ?? [];
    return [...items].sort((a, b) => a.code.localeCompare(b.code));
  }, [data]);

  const chartTheme = useMemo(
    () => ({
      grid: isDark ? 'rgba(255,255,255,0.09)' : '#DCE3D3',
      axis: isDark ? 'rgba(255,255,255,0.72)' : '#4A5247',
      cursor: isDark ? 'rgba(45,63,14,0.36)' : 'rgba(237,243,225,0.75)',
      legendText: isDark ? '#FFFFFF' : '#0A0C09',
      ahpTopsis: '#8CB31D',
      topsis: isDark ? '#FFFFFF' : '#2D3F0E',
      wp: isDark ? '#A3E635' : '#5E7D12',
      saw: isDark ? '#788473' : '#8A9486',
    }),
    [isDark]
  );

  if (loading && !data) {
    return <PageSkeleton cards={4} rows={6} />;
  }

  if (error && !data) {
    return (
      <div className="spk-card border-spk-dangerborder p-6 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-spk-danger shrink-0 mt-0.5" />
        <div className="space-y-2">
          <h2 className="text-sm font-bold text-spk-text">{t('dashboard.errorTitle')}</h2>
          <p className="text-xs text-spk-secondary">{error}</p>
          <button
            type="button"
            onClick={loadDashboard}
            className="px-3.5 py-1.5 text-xs spk-btn-primary"
          >
            {t('common.retry')}
          </button>
        </div>
      </div>
    );
  }

  const localeStr = lang === 'en' ? 'en-US' : 'id-ID';
  const startupSummary =
    lang === 'en'
      ? t('dashboard.defaultSummary')
      : config.startup_summary || t('dashboard.defaultSummary');

  return (
    <div className="space-y-6">
      {/* Warungin Profile Hero */}
      <section className="spk-card shadow-sm p-5 sm:p-6 space-y-5">
        <div className="space-y-3 max-w-4xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-extrabold bg-[#8CB31D] text-[#0A0C09]">
              {t('dashboard.heroBadge1')}
            </span>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-semibold spk-badge-phase">
              {t('dashboard.heroBadge2')}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-spk-text tracking-tight">
            {config.startup_name || 'Warungin'} — {t('dashboard.heroTitleSuffix')}
          </h1>
          <p className="text-sm text-spk-secondary leading-relaxed">
            {startupSummary}
          </p>
        </div>

        {/* 5 Warungin Profile & Queue KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3.5">
          <div className="spk-inset-box p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-spk-secondary">
              <Users className="w-3.5 h-3.5 text-spk-accent" />
              <span>{t('dashboard.kpiMau')}</span>
            </div>
            <div className="mt-1.5 text-lg font-bold text-spk-text tabular-nums font-mono">
              {heroMetrics.mau_display ?? '±85.000'}
            </div>
            <div className="text-[11px] text-spk-secondary">{t('dashboard.kpiMauSub')}</div>
          </div>

          <div className="spk-inset-box p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-spk-secondary">
              <Store className="w-3.5 h-3.5 text-spk-accent" />
              <span>{t('dashboard.kpiMerchant')}</span>
            </div>
            <div className="mt-1.5 text-lg font-bold text-spk-text tabular-nums font-mono">
              {heroMetrics.merchant_display ?? '±1.800'}
            </div>
            <div className="text-[11px] text-spk-secondary">{t('dashboard.kpiMerchantSub')}</div>
          </div>

          <div className="spk-inset-box p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-spk-secondary">
              <Coins className="w-3.5 h-3.5 text-spk-accent" />
              <span>{t('dashboard.kpiBudget')}</span>
            </div>
            <div className="mt-1.5 text-lg font-bold text-spk-text tabular-nums font-mono">
              Rp{' '}
              {Number(
                heroMetrics.budget_limit_quarter ?? config.budget_limit_quarter ?? 500
              ).toLocaleString(localeStr)}{' '}
              {t('dashboard.kpiBudgetUnit')}
            </div>
            <div className="text-[11px] text-spk-secondary">{t('dashboard.kpiBudgetSub')}</div>
          </div>

          <div className="spk-inset-box p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-spk-secondary">
              <Clock className="w-3.5 h-3.5 text-spk-accent" />
              <span>{t('dashboard.kpiCapacity')}</span>
            </div>
            <div className="mt-1.5 text-lg font-bold text-spk-text tabular-nums font-mono">
              {Number(
                heroMetrics.capacity_weeks_quarter ?? config.capacity_weeks_quarter ?? 41
              ).toLocaleString(localeStr)}{' '}
              {t('dashboard.kpiCapacityUnit')}
            </div>
            <div className="text-[11px] text-spk-secondary">{t('dashboard.kpiCapacitySub')}</div>
          </div>

          <div className="sm:col-span-2 xl:col-span-1 rounded-xl bg-spk-elevated border border-spk-borderaccent p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-spk-secondary font-medium">
              <Layers className="w-3.5 h-3.5 text-spk-accent" />
              <span className="tabular-nums">
                {t('dashboard.kpiQueue', { count: activeFeaturesCount })}
              </span>
            </div>
            <div className="mt-1.5 text-base font-bold text-spk-accent tabular-nums font-mono leading-snug">
              Rp {totalQueueCost.toLocaleString(localeStr)} {t('common.millionShort')} (Rp{' '}
              {totalQueueCostMiliar.toLocaleString(localeStr, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}{' '}
              {t('common.billionShort')})
            </div>
            <div className="mt-0.5 text-xs font-semibold text-spk-text tabular-nums font-mono">
              {totalQueueWeeks.toLocaleString(localeStr)} {t('common.weeks')}
            </div>
          </div>
        </div>
      </section>

      {/* Consensus Winner & Last Insight Cards */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Consensus Winner */}
        <div className="lg:col-span-2 spk-card border-spk-borderaccent shadow-sm p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#8CB31D] text-[#0A0C09] text-xs font-extrabold">
                  <Award className="w-3.5 h-3.5 stroke-[2.4]" />
                  {t('dashboard.consensusBadge')}
                </span>
                {consensus.unanimous_winner && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg spk-badge-phase text-xs font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5 text-spk-accent" />
                    {t('dashboard.unanimousAgree')}
                  </span>
                )}
              </div>
              <h2 className="text-xl font-bold text-spk-text pt-1">
                <span className="font-mono text-spk-accent mr-2">
                  {consensus.winner_code || 'A05'}
                </span>
                {consensus.winner_name || 'Integrasi pembayaran'}
              </h2>
              <p className="text-xs text-spk-secondary leading-relaxed">
                {t('dashboard.winnerDesc')}
              </p>
            </div>

            <Link
              to="/comparison"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs spk-btn-primary shrink-0 shadow-xs"
            >
              <span>{t('dashboard.compareCta')}</span>
              <ArrowRight className="w-3.5 h-3.5 stroke-[2.4]" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3 border-t border-spk-border">
            {methodMeta.map((m) => {
              const top1 = top3ByMethod[m.key]?.[0];
              return (
                <div key={m.key} className="spk-inset-box px-3 py-2">
                  <div className="text-[11px] text-spk-secondary truncate">{m.key}</div>
                  <div className="mt-0.5 flex items-baseline justify-between gap-1">
                    <span className="font-mono text-xs font-bold text-spk-accent">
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

        {/* Consensus Last & System Snapshot */}
        <div className="spk-card shadow-sm p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-spk-elevated text-spk-text text-xs font-semibold border border-spk-border">
                <TrendingDown className="w-3.5 h-3.5 text-spk-amber" />
                {t('dashboard.lastRankBadge', {
                  count: health.alternatives_count ?? 15,
                })}
              </span>
              {consensus.unanimous_last && (
                <span className="text-[11px] text-spk-amber font-semibold">
                  {t('dashboard.consensus4of4')}
                </span>
              )}
            </div>
            <h3 className="text-lg font-bold text-spk-text">
              <span className="font-mono text-spk-amber mr-2">
                {consensus.last_code || 'A14'}
              </span>
              {consensus.last_name || 'Mode offline'}
            </h3>
            <p className="text-xs text-spk-secondary leading-relaxed">
              {t('dashboard.lastDesc')}
            </p>
          </div>

          <div className="spk-inset-box p-3 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 text-spk-secondary">
              <Layers className="w-4 h-4 text-spk-accent" />
              <span>{t('dashboard.activeMatrix')}</span>
            </div>
            <span className="font-mono font-semibold text-spk-text tabular-nums">
              {health.alternatives_count ?? 0} × {health.criteria_count ?? 0} ={' '}
              {health.scores_count ?? 0} {t('dashboard.scoresWord')}
            </span>
          </div>
        </div>
      </section>

      {/* Top 3 Cards Across All 4 Methods */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-spk-text">
              {t('dashboard.top3Title')}
            </h2>
            <p className="text-xs text-spk-secondary">
              {t('dashboard.top3Sub', { count: health.alternatives_count ?? 0 })}
            </p>
          </div>
          <Link
            to="/conclusion"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-spk-accent hover:underline"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t('dashboard.openRoadmap')}</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {methodMeta.map((method) => {
            const list = top3ByMethod[method.key] ?? [];
            return (
              <div
                key={method.key}
                className="spk-card shadow-sm flex flex-col justify-between overflow-hidden hover:border-spk-borderaccent"
              >
                <div className="px-4 py-3 border-b border-spk-border bg-spk-elevated/65 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-spk-text truncate">
                      {method.label}
                    </div>
                    <div className="text-[11px] text-spk-secondary truncate">
                      {method.subtitle}
                    </div>
                  </div>
                  <Link
                    to={method.to}
                    className="text-xs font-bold text-spk-accent hover:underline shrink-0"
                  >
                    {t('dashboard.detailsLink')}
                  </Link>
                </div>

                <div className="p-3.5 space-y-2.5 flex-1">
                  {list.length === 0 ? (
                    <div className="text-xs text-spk-secondary py-5 text-center">
                      {t('dashboard.noResults')}
                    </div>
                  ) : (
                    list.map((item) => {
                      const isRank1 = item.rank === 1;
                      return (
                        <div
                          key={item.code}
                          className={`rounded-xl p-2.5 border flex items-center justify-between gap-2.5 transition-colors ${
                            isRank1
                              ? 'bg-spk-elevated border-spk-borderaccent'
                              : 'bg-spk-inset border-spk-border'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`inline-flex items-center justify-center w-7 h-7 rounded-lg text-xs tabular-nums shrink-0 ${
                                isRank1
                                  ? 'bg-[#8CB31D] text-[#0A0C09] font-extrabold'
                                  : 'bg-spk-surface text-spk-text font-semibold border border-spk-border'
                              }`}
                            >
                              #{item.rank}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-mono font-bold text-spk-accent">
                                {item.code}
                              </div>
                              <div
                                className="text-xs font-medium text-spk-text truncate"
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
      <section className="spk-card shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-spk-border flex flex-wrap items-center justify-between gap-3">
          <div className="max-w-3xl">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-spk-accent" />
              <h2 className="text-base font-bold text-spk-text">
                {t('dashboard.chartTitle')}
              </h2>
            </div>
            <p className="mt-1 text-xs text-spk-secondary">
              {t('dashboard.chartNote')}
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-spk-inset border border-spk-border p-1 shrink-0">
            <button
              type="button"
              onClick={() => setWpOnlyChart(false)}
              className={`px-3 py-1.5 rounded-lg text-xs transition-all ${
                !wpOnlyChart
                  ? 'bg-[#8CB31D] text-[#0A0C09] font-extrabold shadow-xs'
                  : 'text-spk-secondary hover:text-spk-text font-medium'
              }`}
            >
              {t('dashboard.all4Methods')}
            </button>
            <button
              type="button"
              onClick={() => setWpOnlyChart(true)}
              className={`px-3 py-1.5 rounded-lg text-xs transition-all ${
                wpOnlyChart
                  ? 'bg-[#8CB31D] text-[#0A0C09] font-extrabold shadow-xs'
                  : 'text-spk-secondary hover:text-spk-text font-medium'
              }`}
            >
              {t('dashboard.wpFocus')}
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5">
          {chartData.length === 0 ? (
            <div className="py-12 text-center text-xs sm:text-sm text-spk-secondary">
              {t('table.emptyMatrix')}
            </div>
          ) : (
            <div className="w-full h-[340px] sm:h-[370px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 10, right: 16, left: -8, bottom: 8 }}
                >
                  <CartesianGrid stroke={chartTheme.grid} strokeDasharray="3 3" />
                  <XAxis
                    dataKey="code"
                    stroke={chartTheme.axis}
                    tick={{ fill: chartTheme.axis, fontSize: 12 }}
                  />
                  <YAxis
                    stroke={chartTheme.axis}
                    tick={{ fill: chartTheme.axis, fontSize: 12 }}
                    domain={wpOnlyChart ? [0, 'auto'] : [0, 0.85]}
                  />
                  <Tooltip
                    content={<CustomChartTooltip />}
                    cursor={{ fill: chartTheme.cursor }}
                  />
                  <Legend
                    wrapperStyle={{
                      fontSize: '12px',
                      color: chartTheme.legendText,
                      paddingTop: '8px',
                    }}
                  />
                  {!wpOnlyChart && (
                    <Bar
                      dataKey="ahp_topsis_score"
                      name="AHP-TOPSIS"
                      fill={chartTheme.ahpTopsis}
                      radius={[4, 4, 0, 0]}
                    />
                  )}
                  {!wpOnlyChart && (
                    <Bar
                      dataKey="topsis_score"
                      name="TOPSIS"
                      fill={chartTheme.topsis}
                      radius={[4, 4, 0, 0]}
                    />
                  )}
                  <Bar
                    dataKey="wp_score"
                    name="WP"
                    fill={chartTheme.wp}
                    radius={[4, 4, 0, 0]}
                  />
                  {!wpOnlyChart && (
                    <Bar
                      dataKey="saw_score"
                      name="SAW"
                      fill={chartTheme.saw}
                      radius={[4, 4, 0, 0]}
                    />
                  )}
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
