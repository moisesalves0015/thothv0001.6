import { useEffect, useRef, useState } from 'react';

const MOBILE_QUERY = '(max-width: 1023px)';

/**
 * Alonga verticalmente e centraliza suavemente uma div da Home no mobile (< 1024px)
 * quando entra em estados abertos (criação, edição, detalhes, agenda, checkout, chat, mídia).
 * No desktop (>= 1024px) e no estado inicial fechado, mantém exatamente os tamanhos originais.
 */
export function useMobileExpandFocus<T extends HTMLElement = HTMLDivElement>(
  isExpanded: boolean,
  options?: {
    expandedHeight?: string;
    scrollDelayMs?: number;
  }
) {
  const containerRef = useRef<T | null>(null);
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia(MOBILE_QUERY).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia(MOBILE_QUERY);
    const update = (e: MediaQueryListEvent | MediaQueryList) => setIsMobile(e.matches);

    update(mq);
    if (mq.addEventListener) {
      mq.addEventListener('change', update);
      return () => mq.removeEventListener('change', update);
    }
    mq.addListener(update);
    return () => mq.removeListener(update);
  }, []);

  const isMobileExpanded = isMobile && isExpanded;

  useEffect(() => {
    if (!isMobileExpanded) return;

    const delay = options?.scrollDelayMs ?? 140;
    const timer = window.setTimeout(() => {
      containerRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
        inline: 'nearest',
      });
    }, delay);

    return () => window.clearTimeout(timer);
  }, [isMobileExpanded, options?.scrollDelayMs]);

  const expandedHeight = options?.expandedHeight ?? 'min(78dvh, 610px)';

  return {
    containerRef,
    isMobile,
    isMobileExpanded,
    mobileExpandedStyle: isMobileExpanded ? { height: expandedHeight } : undefined,
  };
}
