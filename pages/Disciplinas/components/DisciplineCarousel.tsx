import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, LayoutGrid, LayoutList, Maximize2, Minimize2 } from 'lucide-react';
import { useMobileExpandFocus } from '../../../hooks/useMobileExpandFocus';
import { DISCIPLINE_UI, DisciplineViewMode } from './discipline-ui.tokens';

interface DisciplineCarouselProps {
  id?: string;
  title: string;
  subtitle: string;
  count?: number;
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyIcon?: React.ReactNode;
  canAdd?: boolean;
  addLabel?: string;
  onAdd?: () => void;
  headerRightExtra?: React.ReactNode;
  topSlot?: React.ReactNode;
  bottomSlot?: React.ReactNode;
  variant?: 'main' | 'sidebar';
  /** Modo de exibição inicial da caixa ('cards' ou 'list') */
  defaultViewMode?: DisciplineViewMode;
  /** Permite ao usuário alternar entre Lista e Cards dentro da própria caixa */
  allowViewToggle?: boolean;
  /** Classes extras para parear altura/largura na grade estilo Home (ex: h-[360px] ou lg:h-full) */
  className?: string;
  itemCount: number;
  children: React.ReactNode | ((viewMode: DisciplineViewMode) => React.ReactNode);
}

/**
 * Container padronizado das caixas da disciplina com alternância Lista / Cards:
 * - Cada seção nasce no formato mais natural (ex: Avisos/Lembretes em Lista, Aulas/Trabalhos em Cards)
 * - O usuário pode alternar entre Lista (contínua de ponta a ponta) e Cards (carrossel horizontal)
 * - Setas horizontais aparecem apenas no modo Cards e se desabilitam nos limites do scroll
 */
const DisciplineCarousel: React.FC<DisciplineCarouselProps> = ({
  id,
  title,
  subtitle,
  count,
  loading = false,
  emptyTitle = 'Nenhum item publicado ainda',
  emptyDescription,
  emptyIcon,
  canAdd = false,
  addLabel = 'Adicionar',
  onAdd,
  headerRightExtra,
  topSlot,
  bottomSlot,
  variant = 'main',
  defaultViewMode = 'cards',
  allowViewToggle = true,
  className = '',
  itemCount,
  children,
}) => {
  const [viewMode, setViewMode] = useState<DisciplineViewMode>(defaultViewMode);
  const [mobileListExpanded, setMobileListExpanded] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const {
    containerRef: mobileFocusRef,
    isMobile,
    isMobileExpanded,
    mobileExpandedStyle,
  } = useMobileExpandFocus<HTMLElement>(mobileListExpanded && viewMode === 'list', {
    expandedHeight: 'min(74dvh, 540px)',
  });

  const syncScrollBounds = useCallback(() => {
    const el = trackRef.current;
    if (!el || viewMode !== 'cards') {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 6);
    setCanScrollRight(maxScroll - el.scrollLeft > 6);
  }, [viewMode]);

  useEffect(() => {
    syncScrollBounds();
    const onResize = () => syncScrollBounds();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [syncScrollBounds, itemCount, loading, viewMode]);

  const scrollByStep = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const step = variant === 'sidebar' ? 286 : 334;
    el.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  const handleTrackKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      scrollByStep(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      scrollByStep(-1);
    }
  };

  const cardWidthClass =
    variant === 'sidebar' ? DISCIPLINE_UI.CARD_WIDTH_SIDEBAR : DISCIPLINE_UI.CARD_WIDTH_MAIN;

  const renderedChildren = typeof children === 'function' ? children(viewMode) : children;

  return (
    <section
      id={id}
      ref={mobileFocusRef}
      style={mobileExpandedStyle}
      className={`${DISCIPLINE_UI.SECTION_SHELL} transition-all duration-300 ${className} ${
        isMobileExpanded ? 'max-h-none shadow-2xl ring-1 ring-[#006c55]/25' : ''
      }`}
      aria-label={title}
    >
      {/* Cabeçalho arejado padrão Home com alternância Lista / Cards */}
      <div className="px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none truncate">
              {title}
            </h2>
            {typeof count === 'number' && (
              <span className="px-2 py-0.5 rounded-full bg-slate-100/90 dark:bg-white/[0.08] text-[10px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
                {count}
              </span>
            )}
          </div>
          <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1 truncate">
            {subtitle}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {headerRightExtra}

          {isMobile && viewMode === 'list' && itemCount > 1 && (
            <button
              type="button"
              onClick={() => setMobileListExpanded((v) => !v)}
              aria-pressed={mobileListExpanded}
              aria-label={mobileListExpanded ? `Recolher ${title}` : `Expandir ${title}`}
              title={mobileListExpanded ? 'Recolher lista' : 'Expandir lista no celular'}
              className={`w-7 h-7 rounded-full border flex items-center justify-center transition-all active:scale-95 ${DISCIPLINE_UI.FOCUS_RING} ${
                mobileListExpanded
                  ? 'bg-[#006c55] border-[#006c55] text-white'
                  : 'bg-white/80 dark:bg-slate-800/80 border-slate-200/75 dark:border-white/10 text-slate-600 dark:text-slate-300'
              }`}
            >
              {mobileListExpanded ? <Minimize2 size={12.5} /> : <Maximize2 size={12.5} />}
            </button>
          )}

          {allowViewToggle && itemCount > 0 && (
            <div
              role="group"
              aria-label={`Modo de exibição de ${title}`}
              className="inline-flex items-center p-0.5 rounded-full bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/75 dark:border-white/10"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'list'}
                aria-label="Ver em lista"
                title="Ver em lista"
                onClick={() => setViewMode('list')}
                className={`w-7 h-7 rounded-full flex items-center justify-center transition-all ${DISCIPLINE_UI.FOCUS_RING} ${
                  viewMode === 'list'
                    ? 'bg-white dark:bg-slate-700 text-[#006c55] dark:text-emerald-400 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
                }`}
              >
                <LayoutList size={13.5} strokeWidth={2} />
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'cards'}
                aria-label="Ver em cards"
                title="Ver em cards"
                onClick={() => setViewMode('cards')}
                className={`w-7 h-7 rounded-full flex items-center justify-center transition-all ${DISCIPLINE_UI.FOCUS_RING} ${
                  viewMode === 'cards'
                    ? 'bg-white dark:bg-slate-700 text-[#006c55] dark:text-emerald-400 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
                }`}
              >
                <LayoutGrid size={13.5} strokeWidth={2} />
              </button>
            </div>
          )}

          {viewMode === 'cards' && itemCount > 1 && !loading && (
            <div className="hidden sm:flex items-center gap-1" role="group" aria-label={`Navegar em ${title}`}>
              <button
                type="button"
                disabled={!canScrollLeft}
                onClick={() => scrollByStep(-1)}
                aria-label={`Ver itens anteriores em ${title}`}
                className={`w-8 h-8 rounded-full bg-white/80 dark:bg-slate-800/80 border border-slate-200/75 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 flex items-center justify-center transition-all disabled:opacity-35 disabled:pointer-events-none ${DISCIPLINE_UI.FOCUS_RING}`}
              >
                <ChevronLeft size={14} strokeWidth={1.9} />
              </button>
              <button
                type="button"
                disabled={!canScrollRight}
                onClick={() => scrollByStep(1)}
                aria-label={`Ver próximos itens em ${title}`}
                className={`w-8 h-8 rounded-full bg-white/80 dark:bg-slate-800/80 border border-slate-200/75 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 flex items-center justify-center transition-all disabled:opacity-35 disabled:pointer-events-none ${DISCIPLINE_UI.FOCUS_RING}`}
              >
                <ChevronRight size={14} strokeWidth={1.9} />
              </button>
            </div>
          )}

          {canAdd && onAdd && (
            <button
              type="button"
              onClick={onAdd}
              aria-label={addLabel}
              title={addLabel}
              className={`w-8 h-8 rounded-full bg-white/80 dark:bg-slate-800/80 border border-slate-200/75 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:text-[#006c55] dark:hover:text-emerald-400 flex items-center justify-center transition-all active:scale-95 ${DISCIPLINE_UI.FOCUS_RING}`}
            >
              <Plus size={15} strokeWidth={1.9} />
            </button>
          )}
        </div>
      </div>

      {topSlot}

      {/* Conteúdo: Lista contínua (estilo rede social) OU Carrossel de Cards */}
      <div className="relative flex-1 min-h-0 flex flex-col">
        {viewMode === 'cards' && canScrollLeft && (
          <div
            aria-hidden="true"
            className="pointer-events-none hidden sm:block absolute inset-y-0 left-0 w-7 z-10 bg-gradient-to-r from-white/70 dark:from-slate-900/70 to-transparent"
          />
        )}
        {viewMode === 'cards' && canScrollRight && (
          <div
            aria-hidden="true"
            className="pointer-events-none hidden sm:block absolute inset-y-0 right-0 w-8 z-10 bg-gradient-to-l from-white/75 dark:from-slate-900/75 to-transparent"
          />
        )}

        {loading ? (
          viewMode === 'list' ? (
            <div className="divide-y divide-slate-200/60 dark:divide-white/[0.06]" aria-busy="true">
              {[1, 2, 3].map((idx) => (
                <div key={idx} className="px-4 py-3.5 animate-pulse space-y-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3 w-36 rounded bg-slate-200 dark:bg-slate-700" />
                      <div className="h-2.5 w-24 rounded bg-slate-200/70 dark:bg-slate-700/70" />
                    </div>
                  </div>
                  <div className="h-3 w-full rounded bg-slate-200/70 dark:bg-slate-700/70" />
                </div>
              ))}
            </div>
          ) : (
            <div className={DISCIPLINE_UI.CAROUSEL_TRACK} aria-busy="true">
              {[1, 2].map((idx) => (
                <div
                  key={idx}
                  className={`${DISCIPLINE_UI.CARD_SURFACE} ${cardWidthClass} ${DISCIPLINE_UI.CARD_MIN_HEIGHT} animate-pulse`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700" />
                      <div className="flex-1 space-y-1.5">
                        <div className="h-3 w-28 rounded bg-slate-200 dark:bg-slate-700" />
                        <div className="h-2.5 w-20 rounded bg-slate-200/70 dark:bg-slate-700/70" />
                      </div>
                    </div>
                    <div className="h-4 w-4/5 rounded bg-slate-200 dark:bg-slate-700" />
                    <div className="h-3 w-full rounded bg-slate-200/70 dark:bg-slate-700/70" />
                  </div>
                  <div className="pt-3 mt-4 border-t border-slate-100 dark:border-white/10 flex justify-between items-center">
                    <div className="h-8 w-36 rounded-full bg-slate-200/80 dark:bg-slate-700/80" />
                    <div className="h-8 w-16 rounded-full bg-slate-200/80 dark:bg-slate-700/80" />
                  </div>
                </div>
              ))}
            </div>
          )
        ) : itemCount === 0 ? (
          <div className="flex-1 px-4 py-8 text-center flex flex-col items-center justify-center">
            {emptyIcon && (
              <div className="w-10 h-10 rounded-2xl bg-white/80 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-[#006c55] dark:text-emerald-400 mb-2">
                {emptyIcon}
              </div>
            )}
            <p className="text-[12.5px] font-semibold text-slate-700 dark:text-slate-200">
              {emptyTitle}
            </p>
            {emptyDescription && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 max-w-xs leading-relaxed">
                {emptyDescription}
              </p>
            )}
          </div>
        ) : viewMode === 'list' ? (
          <div className="flex-1 min-h-0 p-2.5 space-y-2 max-h-[420px] lg:max-h-none overflow-y-auto no-scrollbar">
            {renderedChildren}
          </div>
        ) : (
          <div
            ref={trackRef}
            tabIndex={0}
            onScroll={syncScrollBounds}
            onKeyDown={handleTrackKeyDown}
            aria-label={`Lista horizontal de ${title}`}
            className={`${DISCIPLINE_UI.CAROUSEL_TRACK} ${DISCIPLINE_UI.FOCUS_RING} rounded-b-[24px]`}
          >
            {renderedChildren}
          </div>
        )}
      </div>

      {bottomSlot}
    </section>
  );
};

export default DisciplineCarousel;
