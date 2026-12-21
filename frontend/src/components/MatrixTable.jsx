import React from 'react';
import ScoreCell from './ScoreCell';
import { useLanguage } from '../context/LanguageContext';

/**
 * MatrixTable renders a dual-mode (Dark/Light) SPK matrix with:
 * - Theme-adaptive header row (--table-head-bg)
 * - Solid opaque sticky left label/code column (no bleed-through on horizontal scroll)
 * - Horizontal overflow wrapper (overflow-x-auto)
 * - ScoreCell with tabular-nums and 10-decimal tooltip
 * - Optional footerRows (e.g., Max/Min, √Σx², A+, A-)
 */
export default function MatrixTable({
  title,
  subtitle,
  badge,
  headerRight,
  rowHeaderLabel,
  columns = [],
  rows = [],
  footerRows = [],
  decimals = 4,
  integer = false,
  emptyMessage,
  className = '',
}) {
  const { t } = useLanguage();

  const resolvedRowHeader = rowHeaderLabel || t('table.alternative');
  const resolvedEmptyMessage = emptyMessage || t('table.emptyMatrix');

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
    <section className={`spk-card shadow-sm overflow-hidden ${className}`}>
      {(title || subtitle || badge || headerRight) && (
        <div className="px-5 py-4 border-b border-spk-border flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              {badge && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-semibold spk-badge-phase">
                  {badge}
                </span>
              )}
              {title && (
                <h3 className="text-base font-bold text-spk-text tracking-tight">
                  {title}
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

      {rows.length === 0 ? (
        <div className="px-5 py-10 text-center text-xs sm:text-sm text-spk-secondary">
          {resolvedEmptyMessage}
        </div>
      ) : (
        <div className="overflow-x-auto thin-scrollbar">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-spk-thead text-spk-theadtext">
                <th className="sticky left-0 z-20 bg-spk-thead px-4 py-3 text-left text-xs font-bold uppercase tracking-wider border-b border-r border-spk-theadborder min-w-[175px]">
                  {resolvedRowHeader}
                </th>
                {normalizedCols.map((col) => (
                  <th
                    key={col.key ?? col.index}
                    className={`px-3.5 py-3 text-xs font-bold uppercase tracking-wider border-b border-spk-theadborder whitespace-nowrap ${
                      col.align === 'left'
                        ? 'text-left'
                        : col.align === 'center'
                        ? 'text-center'
                        : 'text-right'
                    }`}
                  >
                    <div
                      className={`inline-flex flex-col gap-0.5 ${
                        col.align === 'left'
                          ? 'items-start'
                          : col.align === 'center'
                          ? 'items-center'
                          : 'items-end'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span>{col.label}</span>
                        {col.badge && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                              col.badge.variant === 'benefit'
                                ? 'bg-[#8CB31D] text-[#0A0C09]'
                                : col.badge.variant === 'cost'
                                ? 'bg-[#F59E0B] text-[#0A0C09]'
                                : 'bg-spk-inset text-spk-text border border-spk-border'
                            }`}
                          >
                            {col.badge.text}
                          </span>
                        )}
                      </div>
                      {col.subLabel && (
                        <span className="text-[11px] font-normal normal-case text-spk-theadsub">
                          {col.subLabel}
                        </span>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-spk-border">
              {rows.map((row, rowIdx) => {
                const rowKey = row.id ?? row.code ?? row.label ?? rowIdx;
                const rowCode = row.code ?? row.label ?? `#${rowIdx + 1}`;
                const rowName = row.name ?? '';

                return (
                  <tr
                    key={rowKey}
                    className="group hover:bg-spk-hover transition-colors duration-150"
                  >
                    <td className="sticky left-0 z-10 bg-spk-surface group-hover:bg-spk-stickyhover px-4 py-2.5 border-r border-spk-border transition-colors duration-150">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-xs font-bold text-spk-accent shrink-0">
                          {rowCode}
                        </span>
                        {rowName && (
                          <span
                            className="text-xs text-spk-text font-medium truncate max-w-[195px]"
                            title={rowName}
                          >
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
                            <span className="text-xs text-spk-text">{val}</span>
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
              <tfoot className="border-t-2 border-spk-borderaccent bg-spk-footer">
                {footerRows.map((footer, fIdx) => {
                  const accentClass =
                    footer.variant === 'positive'
                      ? 'text-spk-accent'
                      : footer.variant === 'negative'
                      ? 'text-spk-amber'
                      : 'text-spk-text';

                  return (
                    <tr key={footer.label ?? fIdx} className="border-t border-spk-border">
                      <td className="sticky left-0 z-10 bg-spk-footer px-4 py-2.5 border-r border-spk-border">
                        <div className="flex flex-col">
                          <span className={`text-xs font-bold ${accentClass}`}>
                            {footer.label}
                          </span>
                          {footer.subLabel && (
                            <span className="text-[11px] text-spk-secondary">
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
                              <span className="text-xs text-spk-muted">—</span>
                            ) : typeof val === 'string' && Number.isNaN(Number(val)) ? (
                              <span className={`text-xs font-semibold ${accentClass}`}>
                                {val}
                              </span>
                            ) : (
                              <ScoreCell
                                value={val}
                                decimals={fDecimals}
                                integer={fInteger}
                                highlight={footer.variant === 'positive'}
                                className={
                                  footer.variant === 'negative'
                                    ? '!text-spk-amber font-bold'
                                    : ''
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
