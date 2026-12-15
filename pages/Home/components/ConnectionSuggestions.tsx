import React, { useRef } from 'react';
import { useConnectionSuggestions } from '../../../hooks/useConnectionSuggestions';
import { auth } from '../../../firebase';
import {
  ChevronLeft,
  ChevronRight,
  Users,
  RefreshCw,
  Search,
  Filter,
  X,
  UserPlus,
  Sparkles
} from 'lucide-react';
import ConnectionCard from '../../../components/shared/ConnectionCard';
import ConnectionCardSkeleton from '../../../components/shared/ConnectionCardSkeleton';
import KineticCard from '../../../components/shared/KineticCard';
import { useProgressiveList } from '../../../hooks/useProgressiveList';

interface ConnectionSuggestionsProps {
  className?: string;
}

const ConnectionSuggestions: React.FC<ConnectionSuggestionsProps> = ({ className }) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const {
    suggestions,
    loading,
    refreshing,
    searchQuery,
    setSearchQuery,
    isFilterOpen,
    setIsFilterOpen,
    activeFilter,
    setActiveFilter,
    refresh,
    removeSuggestion,
    getFilterCount,
    currentUserData,
    allSuggestionsCount
  } = useConnectionSuggestions();

  // Alias for compatibility with existing JSX or just use 'suggestions' directly
  const filteredSuggestions = suggestions;
  const {
    visibleItems: visibleSuggestions,
    hasMore: hasMoreSuggestions,
    remainingCount: remainingSuggestions,
    loadMore: loadMoreSuggestions,
    sentinelRef: suggestionsSentinelRef,
  } = useProgressiveList(filteredSuggestions, {
    initialCount: 6,
    step: 6,
    resetKey: `${activeFilter}_${searchQuery}`,
  });

  const handleScroll = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const scrollAmount = 198;
      scrollRef.current.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth'
      });
    }
  };

  const handleConnectionAction = (userId: string) => {
    removeSuggestion(userId);
  };

  if (loading) {
    return (
      <div className={`relative w-full flex flex-col liquid-glass rounded-[24px] pt-3 pb-0 overflow-hidden shadow-2xl ${className || 'h-[340px]'}`}>
        <div className="flex flex-col px-3 pb-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-col gap-1">
              <div className="h-5 w-44 bg-slate-200 dark:bg-slate-700 rounded animate-pulse"></div>
              <div className="h-3 w-32 bg-slate-200 dark:bg-slate-700 rounded animate-pulse"></div>
            </div>
            <div className="flex gap-1.5">
              <div className="w-8 h-8 bg-slate-200 dark:bg-slate-700 rounded-full animate-pulse"></div>
              <div className="w-8 h-8 bg-slate-200 dark:bg-slate-700 rounded-full animate-pulse"></div>
            </div>
          </div>
        </div>
        <div className="flex gap-2 px-3 pt-0.5 pb-3">
          {[1, 2, 3].map(i => (
            <div key={i} className="w-[190px] h-[260px] flex-shrink-0 bg-slate-100 dark:bg-slate-800/40 rounded-2xl animate-pulse"></div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={`relative w-full flex flex-col liquid-glass rounded-[24px] px-0 pt-3 pb-0 overflow-hidden shadow-2xl border border-white/40 dark:border-white/10 group ${className || 'h-auto lg:h-[345px]'}`}>
      {/* Header */}
      <div className="flex flex-col flex-shrink-0 z-10 pb-2 px-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col">
            <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">Conexões Sugeridas</h2>
            <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1">
              expanda sua rede acadêmica
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Refresh Button */}
            <button
              onClick={refresh}
              disabled={refreshing}
              className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 hover:bg-white dark:hover:bg-slate-700 transition-all border border-slate-200/70 dark:border-white/10 shadow-sm active:scale-95 flex items-center justify-center"
              title="Atualizar sugestões"
            >
              <RefreshCw size={15} strokeWidth={1.75} className={refreshing ? 'animate-spin' : ''} />
            </button>

            {/* Filter Button */}
            <div className="relative">
              <button
                onClick={() => setIsFilterOpen(!isFilterOpen)}
                className={`w-8 h-8 flex items-center justify-center rounded-full transition-all ${isFilterOpen ?
                  'bg-[#006c55] text-white shadow-md shadow-[#006c55]/20' :
                  'bg-white/75 dark:bg-slate-800/75 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 hover:bg-white dark:hover:bg-slate-700 border border-slate-200/70 dark:border-white/10 shadow-sm'
                  } active:scale-95`}
                title="Filtrar conexões"
              >
                <Filter size={15} strokeWidth={1.75} />
              </button>

              {isFilterOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-48 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/70 dark:border-white/10 rounded-2xl shadow-2xl z-50 py-1.5 animate-in fade-in slide-in-from-top-2 duration-200">
                  <div className="px-3 py-1.5 border-b border-slate-100 dark:border-white/10">
                    <span className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">Filtrar por</span>
                  </div>
                  {[
                    { id: 'all', label: 'Todas', icon: Sparkles, count: allSuggestionsCount },
                    { id: 'university', label: 'Mesma Universidade', icon: Users, count: getFilterCount('university') },
                    { id: 'course', label: 'Mesmo Curso', icon: Users, count: getFilterCount('course') }
                  ].map((filter) => {
                    const Icon = filter.icon;
                    const isActive = activeFilter === filter.id;
                    return (
                      <button
                        key={filter.id}
                        onClick={() => {
                          setActiveFilter(filter.id as any);
                          setIsFilterOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 text-left transition-colors ${isActive ?
                          'bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 font-semibold' :
                          'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]'
                          }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <Icon size={13} strokeWidth={1.75} className={isActive ? 'text-[#006c55] dark:text-emerald-400' : 'text-slate-400'} />
                          <span className="text-[12px] font-medium">{filter.label}</span>
                        </div>
                        {filter.count > 0 && (
                          <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full tabular-nums ${isActive ?
                            'bg-[#006c55] text-white' :
                            'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                            }`}>
                            {filter.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Scroll Controls */}
            <div className="hidden md:flex gap-1.5">
              <button
                onClick={() => handleScroll('left')}
                className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 text-[#006c55] dark:text-emerald-400 hover:bg-white dark:hover:bg-slate-700 flex items-center justify-center transition-all border border-slate-200/70 dark:border-white/10 shadow-sm active:scale-95"
                aria-label="Rolar para esquerda"
              >
                <ChevronLeft size={15} strokeWidth={1.75} />
              </button>
              <button
                onClick={() => handleScroll('right')}
                className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 text-[#006c55] dark:text-emerald-400 hover:bg-white dark:hover:bg-slate-700 flex items-center justify-center transition-all border border-slate-200/70 dark:border-white/10 shadow-sm active:scale-95"
                aria-label="Rolar para direita"
              >
                <ChevronRight size={15} strokeWidth={1.75} />
              </button>
            </div>
          </div>
        </div>

        {/* Active Filter Badge */}
        {activeFilter !== 'all' && (
          <div className="flex items-center gap-1.5 mt-2">
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-white/85 dark:bg-slate-800/90 rounded-full border border-slate-200/80 dark:border-white/15 shadow-sm">
              <Users size={12} className="text-[#006c55] dark:text-emerald-400" />
              <span className="text-[10px] font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider">
                {activeFilter === 'university' ? 'Mesma Universidade' : 'Mesmo Curso'}
              </span>
              <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 ml-0.5 tabular-nums">
                ({getFilterCount(activeFilter)})
              </span>
              <button
                onClick={() => setActiveFilter('all')}
                className="ml-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X size={11} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Connection Cards */}
      <div
        ref={scrollRef}
        className="relative flex items-start gap-2 overflow-x-auto overflow-y-hidden pt-3.5 pb-4 pl-3 pr-3 scroll-pl-3 snap-x snap-mandatory no-scrollbar scroll-smooth flex-1 touch-pan-x bg-transparent"
        onScroll={() => setIsFilterOpen(false)}
      >
        {filteredSuggestions.length === 0 ? (
          <div className="w-full h-full flex flex-col items-center justify-center text-center px-4 py-6">
            <div className="w-12 h-12 mb-3 rounded-2xl bg-white/75 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 flex items-center justify-center">
              <Users size={22} className="text-slate-400 dark:text-slate-500" />
            </div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
              {searchQuery ? 'Nenhum resultado encontrado' : 'Nenhuma sugestão disponível'}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-sm">
              {searchQuery
                ? 'Tente buscar por termos diferentes ou limpe os filtros.'
                : 'Conecte-se com mais pessoas ou atualize para novas sugestões.'}
            </p>
            {(searchQuery || activeFilter !== 'all') && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setActiveFilter('all');
                }}
                className="mt-3 bg-[#006c55] text-white px-3.5 py-1.5 rounded-lg text-xs font-bold hover:bg-[#005a46] transition-all"
              >
                Limpar Filtros
              </button>
            )}
          </div>
        ) : (
          <>
            {visibleSuggestions.map((author, idx) => (
              <KineticCard
                key={author.id}
                scrollContainerRef={scrollRef}
                axis="x"
                index={idx}
                accent="emerald"
                className="snap-center h-[260px] flex items-start justify-center rounded-[20px]"
              >
                <ConnectionCard
                  author={author}
                  currentUid={auth.currentUser?.uid}
                  currentUserData={currentUserData}
                  onActionComplete={() => handleConnectionAction(author.id)}
                />
              </KineticCard>
            ))}
            {hasMoreSuggestions && (
              <div
                ref={suggestionsSentinelRef}
                className="flex-shrink-0 w-[140px] h-[260px] flex items-center justify-center snap-center"
              >
                <button
                  type="button"
                  onClick={loadMoreSuggestions}
                  className="px-3.5 py-2.5 rounded-2xl bg-white/85 dark:bg-slate-800/85 hover:bg-white dark:hover:bg-slate-700 border border-slate-200/80 dark:border-white/10 text-[#006c55] dark:text-emerald-400 text-[11.5px] font-semibold shadow-sm transition-all active:scale-95"
                >
                  Ver mais (+{remainingSuggestions})
                </button>
              </div>
            )}
            <div className="flex-shrink-0 w-1"></div>
          </>
        )}
      </div>

      {/* Footer - Removido conforme solicitação */}

      <style jsx="true">{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
        .snap-center { scroll-snap-align: center; }
        .snap-mandatory { scroll-snap-type: x mandatory; }
      `}</style>
    </div>
  );
};

export default ConnectionSuggestions;
