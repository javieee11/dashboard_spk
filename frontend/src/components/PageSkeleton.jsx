import React from 'react';

/**
 * PageSkeleton renders a clean shimmer skeleton for KPI cards and data matrices
 * while API data loads, eliminating blank flashes.
 */
export default function PageSkeleton({ cards = 4, rows = 6 }) {
  return (
    <div className="space-y-6" aria-busy="true" aria-live="polite">
      {/* Header Skeleton */}
      <div className="space-y-2.5">
        <div className="h-5 w-44 spk-skeleton" />
        <div className="h-7 w-72 sm:w-96 spk-skeleton" />
        <div className="h-4 w-64 sm:w-[480px] spk-skeleton" />
      </div>

      {/* KPI Cards Grid Skeleton */}
      {cards > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: cards }).map((_, i) => (
            <div key={i} className="spk-card p-4 space-y-2.5">
              <div className="h-3.5 w-24 spk-skeleton" />
              <div className="h-6 w-32 spk-skeleton" />
              <div className="h-3 w-40 spk-skeleton" />
            </div>
          ))}
        </div>
      )}

      {/* Table / Matrix Skeleton */}
      <div className="spk-card p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-4 pb-2 border-b border-spk-border">
          <div className="h-5 w-56 spk-skeleton" />
          <div className="h-8 w-28 spk-skeleton" />
        </div>
        <div className="space-y-2.5">
          {Array.from({ length: rows }).map((_, rIdx) => (
            <div key={rIdx} className="h-9 w-full spk-skeleton" />
          ))}
        </div>
      </div>
    </div>
  );
}
