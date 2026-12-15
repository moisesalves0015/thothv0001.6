import { useState, useMemo, useEffect, useCallback, useRef } from 'react';

interface UseProgressiveListOptions {
  initialCount?: number;
  step?: number;
  resetKey?: string | number;
  autoLoadOnScroll?: boolean;
  rootMargin?: string;
}

/**
 * Controla carregamento parcial / progressivo de listas de cards:
 * renderiza inicialmente poucos itens e expande automaticamente ao rolar
 * (via IntersectionObserver) ou ao clicar em "Ver mais".
 */
export function useProgressiveList<T>(
  items: T[],
  options: UseProgressiveListOptions = {}
) {
  const {
    initialCount = 6,
    step = 6,
    resetKey,
    autoLoadOnScroll = true,
    rootMargin = '180px',
  } = options;

  const [visibleCount, setVisibleCount] = useState(initialCount);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setVisibleCount(initialCount);
  }, [resetKey, initialCount]);

  const visibleItems = useMemo(
    () => items.slice(0, visibleCount),
    [items, visibleCount]
  );

  const hasMore = visibleCount < items.length;
  const remainingCount = Math.max(0, items.length - visibleCount);

  const loadMore = useCallback(() => {
    setVisibleCount((prev) => Math.min(items.length, prev + step));
  }, [items.length, step]);

  const reset = useCallback(() => {
    setVisibleCount(initialCount);
  }, [initialCount]);

  useEffect(() => {
    if (!autoLoadOnScroll || !hasMore) return;
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadMore();
        }
      },
      { rootMargin }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [autoLoadOnScroll, hasMore, loadMore, rootMargin]);

  return {
    visibleItems,
    visibleCount,
    hasMore,
    remainingCount,
    loadMore,
    reset,
    sentinelRef,
  };
}
