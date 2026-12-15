import React from 'react';
import { ChevronDown, Loader2 } from 'lucide-react';

interface LoadMoreTriggerProps {
  hasMore: boolean;
  remainingCount?: number;
  loading?: boolean;
  onLoadMore: () => void;
  sentinelRef?: React.RefObject<HTMLDivElement | null>;
  label?: string;
  compact?: boolean;
}

export const LoadMoreTrigger: React.FC<LoadMoreTriggerProps> = ({
  hasMore,
  remainingCount,
  loading = false,
  onLoadMore,
  sentinelRef,
  label = 'Ver mais',
  compact = false,
}) => {
  if (!hasMore && !loading) return null;

  return (
    <div
      ref={sentinelRef}
      className={`w-full flex items-center justify-center ${compact ? 'py-2' : 'py-4'}`}
    >
      <button
        type="button"
        onClick={onLoadMore}
        disabled={loading}
        className={`inline-flex items-center gap-1.5 rounded-full bg-white/85 dark:bg-slate-800/85 hover:bg-white dark:hover:bg-slate-700 border border-slate-200/80 dark:border-white/10 text-[#006c55] dark:text-emerald-400 font-semibold shadow-sm transition-all active:scale-95 disabled:opacity-60 ${
          compact ? 'px-3 py-1 text-[11px]' : 'px-4 py-2 text-[12px]'
        }`}
      >
        {loading ? (
          <>
            <Loader2 size={compact ? 12 : 14} className="animate-spin" />
            <span>Carregando...</span>
          </>
        ) : (
          <>
            <span>
              {label}
              {typeof remainingCount === 'number' && remainingCount > 0
                ? ` (${remainingCount})`
                : ''}
            </span>
            <ChevronDown size={compact ? 12 : 14} />
          </>
        )}
      </button>
    </div>
  );
};
