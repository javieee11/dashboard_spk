import React from 'react';

/**
 * ScoreCell displays a numeric score with fixed decimal formatting (default 4 decimals),
 * tabular-nums alignment, and a hover tooltip showing 10-decimal IEEE-754 precision.
 */
export default function ScoreCell({
  value,
  decimals = 4,
  tooltipDecimals = 10,
  prefix = '',
  suffix = '',
  integer = false,
  highlight = false,
  className = '',
}) {
  if (value === null || value === undefined || value === '') {
    return (
      <span className={`tabular-nums text-[#333333]/40 ${className}`}>—</span>
    );
  }

  const num = Number(value);
  if (!Number.isFinite(num)) {
    return (
      <span className={`tabular-nums text-[#DC2626] ${className}`}>NaN</span>
    );
  }

  const formatted = integer
    ? Number.isInteger(num)
      ? String(num)
      : num.toFixed(decimals)
    : num.toFixed(decimals);

  const exactTooltip = `${prefix}${num.toFixed(tooltipDecimals)}${suffix}`;

  return (
    <span
      title={exactTooltip}
      className={`inline-block tabular-nums font-mono ${
        highlight ? 'text-[#2980B9] font-semibold' : 'text-[#333333]'
      } ${className}`}
    >
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
