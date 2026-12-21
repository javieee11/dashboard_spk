import React from 'react';
import ScoreCell from './ScoreCell';

/**
 * MatrixTable renders a dark-executive SPK matrix with:
 * - #2D3F0E header row
 * - Sticky left label/code column (bg-[#1B1F1A] / header bg-[#2D3F0E])
 * - Horizontal overflow wrapper (overflow-x-auto)
 * - ScoreCell with tabular-nums and 10-decimal tooltip
 * - Optional footerRows (e.g., Max/Min, √Σx², A+, A-)
 */
export default function MatrixTable({
  title,
  subtitle,
  badge,
  headerRight,
  rowHeaderLabel = 'Alternatif',
  columns = [],
  rows = [],
  footerRows = [],
  decimals = 4,
  integer = false,
  emptyMessage = 'Belum ada data matriks.',
  className = '',
}) {
  const normalizedCols = columns.map((col, idx) =>
    typeof col === 'string' ? { key: col, label: col, index: idx } : { ...col, index: idx }
  );

  const getCellValue = (row, col, colIdx) => {
    if (row && col.key !== undefined && row[col.key] !== undefined) {
      return row[col.key];
    }
    if (row?.scores && col.key !== undefined && row.scores[col.key] !== undefined) {
      return row.scores[col.key];
    }
    if (Array.isArray(row?.values)) {
      return row.values[colIdx];
    }
    return null;
  };

  const getFooterValue = (footer, col, colIdx) => {
    if (Array.isArray(footer?.values)) {
      return footer.values[colIdx];
    }
    if (footer?.values && typeof footer.values === 'object' && col.key !== undefined) {
      return footer.values[col.key];
    }
    return null;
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

      {rows.length === 0 ? (
        <div className="px-5 py-8 text-center text-sm text-[#333333]/70">
          {emptyMessage}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-[#2C3E50] text-white">
                <th className="sticky left-0 z-20 bg-[#2C3E50] px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider border-b border-r border-white/10 min-w-[180px]">
                  {rowHeaderLabel}
                </th>
                {normalizedCols.map((col) => (
                  <th
                    key={col.key ?? col.index}
                    className={`px-3.5 py-3 text-xs font-semibold uppercase tracking-wider border-b border-white/10 whitespace-nowrap ${
                      col.align === 'left'
                        ? 'text-left'
                        : col.align === 'center'
                        ? 'text-center'
                        : 'text-right'
                    }`}
                  >
                    <div className="inline-flex flex-col items-end gap-0.5">
                      <div className="flex items-center gap-1.5">
                        <span>{col.label}</span>
                        {col.badge && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                              col.badge.variant === 'benefit'
                                ? 'bg-[#50E3C2] text-[#2C3E50]'
                                : col.badge.variant === 'cost'
                                ? 'bg-[#FFC107] text-[#2C3E50]'
                                : 'bg-white/15 text-white border border-white/20'
                            }`}
                          >
                            {col.badge.text}
                          </span>
                        )}
                      </div>
                      {col.subLabel && (
                        <span className="text-[11px] font-normal normal-case text-[#D9E3F0]/85">
                          {col.subLabel}
                        </span>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-[#E8E8E8]">
              {rows.map((row, rowIdx) => {
                const rowKey = row.id ?? row.code ?? row.label ?? rowIdx;
                const rowCode = row.code ?? row.label ?? `#${rowIdx + 1}`;
                const rowName = row.name ?? '';

                return (
                  <tr
                    key={rowKey}
                    className="group hover:bg-[#D9E3F0]/35 transition-colors"
                  >
                    <td className="sticky left-0 z-10 bg-white group-hover:bg-[#EEF3F9] px-4 py-2.5 border-r border-[#E8E8E8] transition-colors">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-xs font-semibold text-[#2980B9] shrink-0">
                          {rowCode}
                        </span>
                        {rowName && (
                          <span className="text-xs text-[#333333] font-medium truncate max-w-[200px]" title={rowName}>
                            {rowName}
                          </span>
                        )}
                      </div>
                    </td>

                    {normalizedCols.map((col, colIdx) => {
                      const val = getCellValue(row, col, colIdx);
                      const cellDecimals = col.decimals ?? decimals;
                      const cellInteger = col.integer ?? integer;
                      const alignClass =
                        col.align === 'left'
                          ? 'text-left'
                          : col.align === 'center'
                          ? 'text-center'
                          : 'text-right';

                      return (
                        <td
                          key={col.key ?? colIdx}
                          className={`px-3.5 py-2.5 whitespace-nowrap ${alignClass}`}
                        >
                          {col.render ? (
                            col.render(val, row, rowIdx)
                          ) : typeof val === 'string' && Number.isNaN(Number(val)) ? (
                            <span className="text-xs text-[#333333]">{val}</span>
                          ) : (
                            <ScoreCell
                              value={val}
                              decimals={cellDecimals}
                              integer={cellInteger}
                              highlight={col.highlight}
                            />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>

            {footerRows.length > 0 && (
              <tfoot className="border-t-2 border-[#D9E3F0] bg-[#F5F5F5]">
                {footerRows.map((footer, fIdx) => {
                  const accentClass =
                    footer.variant === 'positive'
                      ? 'text-[#2980B9]'
                      : footer.variant === 'negative'
                      ? 'text-[#F39C12]'
                      : 'text-[#2C3E50]';

                  return (
                    <tr key={footer.label ?? fIdx} className="border-t border-[#E8E8E8]">
                      <td className="sticky left-0 z-10 bg-[#F5F5F5] px-4 py-2.5 border-r border-[#E8E8E8]">
                        <div className="flex flex-col">
                          <span className={`text-xs font-semibold ${accentClass}`}>
                            {footer.label}
                          </span>
                          {footer.subLabel && (
                            <span className="text-[11px] text-[#333333]/70">
                              {footer.subLabel}
                            </span>
                          )}
                        </div>
                      </td>
                      {normalizedCols.map((col, colIdx) => {
                        const val = getFooterValue(footer, col, colIdx);
                        const fDecimals = footer.decimals ?? col.decimals ?? decimals;
                        const fInteger = footer.integer ?? col.integer ?? integer;
                        return (
                          <td
                            key={col.key ?? colIdx}
                            className="px-3.5 py-2.5 text-right whitespace-nowrap"
                          >
                            {val === null || val === undefined ? (
                              <span className="text-xs text-[#333333]/35">—</span>
                            ) : typeof val === 'string' && Number.isNaN(Number(val)) ? (
                              <span className={`text-xs font-medium ${accentClass}`}>
                                {val}
                              </span>
                            ) : (
                              <ScoreCell
                                value={val}
                                decimals={fDecimals}
                                integer={fInteger}
                                highlight={footer.variant === 'positive'}
                                className={
                                  footer.variant === 'negative' ? '!text-[#F39C12] font-semibold' : ''
                                }
                              />
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tfoot>
            )}
          </table>
        </div>
      )}
    </section>
  );
}
