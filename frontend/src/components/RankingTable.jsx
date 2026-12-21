import React from 'react';
import { Trophy } from 'lucide-react';
import ScoreCell from './ScoreCell';
import { useLanguage } from '../context/LanguageContext';

/**
 * RankingTable renders ranked alternatives (Rank 1..m) with:
 * - #8CB31D badge + #0A0C09 bold text for Rank #1 (WCAG compliant in Dark & Light modes)
 * - Bilingual source_type badge ('wajib_brief' | 'tambahan')
 * - Sticky left Rank/Code columns on narrow screens
 * - ScoreCell with tabular-nums and 10-decimal tooltip
 */
export default function RankingTable({
  title,
  subtitle,
  badge,
  headerRight,
  results = [],
  scoreLabel,
  scoreKey = 'score',
  decimals = 4,
  extraColumns = [],
  emptyMessage,
  className = '',
}) {
  const { t } = useLanguage();

  const resolvedTitle = title ?? t('table.finalScore');
  const resolvedScoreLabel = scoreLabel ?? t('table.finalScore');
  const resolvedEmptyMessage = emptyMessage ?? t('table.emptyRanking');

  const renderSourceBadge = (sourceType) => {
    if (!sourceType) return null;
    const isWajib = sourceType === 'wajib_brief';
    return (
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${
          isWajib
            ? 'bg-spk-elevated text-spk-text border border-spk-borderaccent'
            : 'bg-spk-inset text-spk-secondary border border-spk-border'
        }`}
      >
        {isWajib ? t('common.wajibBrief') : t('common.tambahan')}
      </span>
    );
  };

  const renderRankBadge = (rank) => {
    if (rank === 1) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#8CB31D] text-[#0A0C09] font-extrabold text-xs tabular-nums shadow-xs">
          <Trophy className="w-3.5 h-3.5 stroke-[2.5]" />
          #1
        </span>
      );
    }
    if (rank <= 3) {
      return (
        <span className="inline-flex items-center justify-center min-w-[36px] px-2 py-0.5 rounded-lg bg-spk-elevated text-spk-text font-bold text-xs tabular-nums border border-spk-borderaccent">
          #{rank}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center justify-center min-w-[36px] px-2 py-0.5 rounded-lg bg-spk-inset text-spk-secondary font-medium text-xs tabular-nums border border-spk-border">
        #{rank}
      </span>
    );
  };

  return (
    <section className={`spk-card shadow-sm overflow-hidden ${className}`}>
      {(resolvedTitle || subtitle || badge || headerRight) && (
        <div className="px-5 py-4 border-b border-spk-border flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              {badge && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-semibold spk-badge-phase">
                  {badge}
                </span>
              )}
              {resolvedTitle && (
                <h3 className="text-base font-bold text-spk-text tracking-tight">
                  {resolvedTitle}
                </h3>
              )}
            </div>
            {subtitle && (
              <p className="mt-1 text-xs text-spk-secondary leading-relaxed">
                {subtitle}
              </p>
            )}
          </div>
          {headerRight && <div className="shrink-0">{headerRight}</div>}
        </div>
      )}

      {results.length === 0 ? (
        <div className="px-5 py-10 text-center text-xs sm:text-sm text-spk-secondary">
          {resolvedEmptyMessage}
        </div>
      ) : (
        <div className="overflow-x-auto thin-scrollbar">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-spk-thead text-spk-theadtext">
                <th className="sticky left-0 z-20 bg-spk-thead px-4 py-3 text-left text-xs font-bold uppercase tracking-wider border-b border-r border-spk-theadborder w-20">
                  {t('table.rank')}
                </th>
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider border-b border-spk-theadborder w-24">
                  {t('table.code')}
                </th>
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider border-b border-spk-theadborder min-w-[200px]">
                  {t('table.featureAlternative')}
                </th>
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider border-b border-spk-theadborder whitespace-nowrap">
                  {t('table.source')}
                </th>
                {extraColumns.map((col) => (
                  <th
                    key={col.key}
                    className={`px-4 py-3 text-xs font-bold uppercase tracking-wider border-b border-spk-theadborder whitespace-nowrap ${
                      col.align === 'left'
                        ? 'text-left'
                        : col.align === 'center'
                        ? 'text-center'
                        : 'text-right'
                    }`}
                  >
                    {col.label}
                  </th>
                ))}
                <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-wider border-b border-spk-theadborder whitespace-nowrap">
                  {resolvedScoreLabel}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-spk-border">
              {results.map((row, idx) => {
                const rank = row.rank ?? idx + 1;
                const isFirst = rank === 1;
                return (
                  <tr
                    key={row.alternative_id ?? row.code ?? idx}
                    className={`group transition-colors duration-150 ${
                      isFirst
                        ? 'bg-spk-hover hover:bg-spk-stickyhover'
                        : 'hover:bg-spk-hover'
                    }`}
                  >
                    <td
                      className={`sticky left-0 z-10 px-4 py-3 whitespace-nowrap border-r border-spk-border transition-colors duration-150 ${
                        isFirst
                          ? 'bg-spk-stickyhover'
                          : 'bg-spk-surface group-hover:bg-spk-stickyhover'
                      }`}
                    >
                      {renderRankBadge(rank)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-mono text-xs font-bold text-spk-accent">
                      {row.code}
                    </td>
                    <td className="px-4 py-3 text-sm font-medium text-spk-text">
                      {row.name}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {renderSourceBadge(row.source_type)}
                    </td>
                    {extraColumns.map((col) => (
                      <td
                        key={col.key}
                        className={`px-4 py-3 whitespace-nowrap ${
                          col.align === 'left'
                            ? 'text-left'
                            : col.align === 'center'
                            ? 'text-center'
                            : 'text-right'
                        }`}
                      >
                        {col.render ? (
                          col.render(row)
                        ) : (
                          <ScoreCell
                            value={row[col.key]}
                            decimals={col.decimals ?? decimals}
                          />
                        )}
                      </td>
                    ))}
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <ScoreCell
                        value={row[scoreKey]}
                        decimals={decimals}
                        highlight={isFirst}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
