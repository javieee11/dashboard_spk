import React from 'react';
import { Trophy } from 'lucide-react';
import ScoreCell from './ScoreCell';

/**
 * RankingTable renders ranked alternatives (Rank 1..m) with:
 * - #FFC107 badge + #2C3E50 bold text for Rank #1 (WCAG compliant)
 * - source_type badge ('wajib_brief' | 'tambahan')
 * - configurable extraColumns (e.g. Si, Di+, Di-, Rank Delta)
 * - ScoreCell with tabular-nums and 10-decimal tooltip
 */
export default function RankingTable({
  title = 'Peringkat Akhir Alternatif',
  subtitle,
  badge,
  headerRight,
  results = [],
  scoreLabel = 'Skor Akhir (Vi)',
  scoreKey = 'score',
  decimals = 4,
  extraColumns = [],
  emptyMessage = 'Belum ada hasil peringkat.',
  className = '',
}) {
  const renderSourceBadge = (sourceType) => {
    if (!sourceType) return null;
    const isWajib = sourceType === 'wajib_brief';
    return (
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap ${
          isWajib
            ? 'bg-[#D9E3F0] text-[#2C3E50] border border-[#4A90E2]/30'
            : 'bg-[#F5F5F5] text-[#333333]/75 border border-[#E8E8E8]'
        }`}
      >
        {isWajib ? 'Wajib Brief' : 'Tambahan'}
      </span>
    );
  };

  const renderRankBadge = (rank) => {
    if (rank === 1) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FFC107] text-[#2C3E50] font-bold text-xs tabular-nums shadow-sm">
          <Trophy className="w-3.5 h-3.5 stroke-[2.4]" />
          #1
        </span>
      );
    }
    if (rank <= 3) {
      return (
        <span className="inline-flex items-center justify-center min-w-[36px] px-2 py-0.5 rounded-md bg-[#D9E3F0] text-[#2C3E50] font-semibold text-xs tabular-nums border border-[#4A90E2]/30">
          #{rank}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center justify-center min-w-[36px] px-2 py-0.5 rounded-md bg-[#F5F5F5] text-[#333333]/75 font-medium text-xs tabular-nums border border-[#E8E8E8]">
        #{rank}
      </span>
    );
  };

  return (
    <section
      className={`rounded-xl bg-white border border-[#E8E8E8] shadow-sm overflow-hidden ${className}`}
    >
      {(title || subtitle || badge || headerRight) && (
        <div className="px-5 py-4 border-b border-[#E8E8E8] flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              {badge && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-[#D9E3F0] text-[#2C3E50] border border-[#4A90E2]/25">
                  {badge}
                </span>
              )}
              {title && (
                <h3 className="text-base font-semibold text-[#2C3E50] tracking-tight">
                  {title}
                </h3>
              )}
            </div>
            {subtitle && (
              <p className="mt-1 text-xs text-[#333333]/75 leading-relaxed">
                {subtitle}
              </p>
            )}
          </div>
          {headerRight && <div className="shrink-0">{headerRight}</div>}
        </div>
      )}

      {results.length === 0 ? (
        <div className="px-5 py-8 text-center text-sm text-[#333333]/70">
          {emptyMessage}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-[#2C3E50] text-white">
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider border-b border-white/10 w-20">
                  Rank
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider border-b border-white/10 w-24">
                  Kode
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider border-b border-white/10 min-w-[200px]">
                  Alternatif Fitur
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider border-b border-white/10">
                  Sumber
                </th>
                {extraColumns.map((col) => (
                  <th
                    key={col.key}
                    className={`px-4 py-3 text-xs font-semibold uppercase tracking-wider border-b border-white/10 whitespace-nowrap ${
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
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider border-b border-white/10 whitespace-nowrap">
                  {scoreLabel}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E8E8]">
              {results.map((row, idx) => {
                const rank = row.rank ?? idx + 1;
                const isFirst = rank === 1;
                return (
                  <tr
                    key={row.alternative_id ?? row.code ?? idx}
                    className={`transition-colors ${
                      isFirst
                        ? 'bg-[#D9E3F0]/45 hover:bg-[#D9E3F0]/65'
                        : 'hover:bg-[#D9E3F0]/25'
                    }`}
                  >
                    <td className="px-4 py-3 whitespace-nowrap">
                      {renderRankBadge(rank)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-mono text-xs font-semibold text-[#2980B9]">
                      {row.code}
                    </td>
                    <td className="px-4 py-3 text-sm font-medium text-[#2C3E50]">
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
