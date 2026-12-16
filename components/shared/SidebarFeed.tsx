import React, { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { SidebarConfig } from '../../types';
import PostCard from './PostCard';
import NewPost from './NewPost';
import KineticCard from './KineticCard';
import BoxOverlayAd from './BoxOverlayAd';
import { useMobileExpandFocus } from '../../hooks/useMobileExpandFocus';
import { useFeed } from '../../hooks/useFeed';
import { PostService } from '../../modules/post/post.service';
import { db } from '../../firebase';
import { collection, query, where, orderBy, onSnapshot } from 'firebase/firestore';
import { auth } from '../../firebase'; // Keep auth if used elsewhere, check usage.
import { Post } from '../../types'; // Keep for types if used
import {
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Plus,
  Filter,
  BookOpen,
  X,
  Sparkles,
  Target,
  GraduationCap,
  Calendar,
  Bookmark,
  Maximize2,
  Minimize2,
  Download
} from 'lucide-react';

/**
 * SidebarFeed Component - Feed de conhecimento universitário simplificado
 */
const SidebarFeed: React.FC<SidebarConfig> = ({ title = "Feed do Conhecimento", maxPosts = 50, userId, autoPlay = true }) => {
  const [isPostModalOpen, setPostModalOpen] = useState(false);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'all' | 'study' | 'resource' | 'question' | 'event' | 'bookmarks'>('all');
  const [activeImageViewer, setActiveImageViewer] = useState<{
    images: string[];
    index: number;
    authorName?: string;
    caption?: string;
  } | null>(null);
  const [isImageZoomed, setIsImageZoomed] = useState(false);
  const { posts: feedPosts, loading: feedLoading, refreshing, hasMore: hasMoreFeedPosts, loadMore: loadMoreFeedPosts, handleRefresh: feedRefresh, fetchPosts, setPosts: setFeedPosts } = useFeed(activeFilter);
  const [userPosts, setUserPosts] = useState<Post[]>([]);
  const [userPostsLoading, setUserPostsLoading] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const filterRef = useRef<HTMLDivElement>(null);
  const scrollRafRef = useRef<number | null>(null);
  const isProgrammaticScrollRef = useRef(false);
  const feedBoxRef = useRef<HTMLDivElement>(null);
  const [isFeedVisible, setIsFeedVisible] = useState(true);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [autoPlayProgress, setAutoPlayProgress] = useState(0);
  const [isCarouselPaused, setIsCarouselPaused] = useState(false);

  // Só ativa a rolagem automática quando a caixa do feed está visível na tela e a aba está ativa
  useEffect(() => {
    const node = feedBoxRef.current;
    let inViewport = true;

    const syncVisibility = () => {
      const tabVisible = typeof document === 'undefined' ? true : document.visibilityState === 'visible';
      setIsFeedVisible(inViewport && tabVisible);
    };

    let observer: IntersectionObserver | null = null;
    if (node && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          inViewport = entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.35);
          syncVisibility();
        },
        { threshold: [0, 0.35, 0.6] }
      );
      observer.observe(node);
    }

    document.addEventListener('visibilitychange', syncVisibility);
    syncVisibility();

    return () => {
      if (observer) observer.disconnect();
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, []);

  // If userId is provided, fetch posts for that specific user
  useEffect(() => {
    if (userId) {
      setUserPostsLoading(true);
      const q = query(
        collection(db, 'posts'),
        where('author.id', '==', userId)
      );

      const unsubscribe = onSnapshot(q, (snapshot) => {
        const posts = snapshot.docs
          .map(doc => {
            const data = doc.data();
            return {
              id: doc.id,
              ...data,
              timestamp: data.createdAt || data.timestamp,
            } as Post;
          })
          .sort((a, b) => {
            const aMs = (a.timestamp as any)?.toMillis ? (a.timestamp as any).toMillis() : 0;
            const bMs = (b.timestamp as any)?.toMillis ? (b.timestamp as any).toMillis() : 0;
            return bMs - aMs;
          });
        setUserPosts(posts);
        setUserPostsLoading(false);
      }, (error) => {
        console.error('[SidebarFeed] Error fetching user posts:', error);
        setUserPostsLoading(false);
      });

      return () => unsubscribe();
    }
  }, [userId]);

  // Use userPosts if userId is provided, otherwise use feedPosts
  const posts = userId ? userPosts : feedPosts;
  const loading = userId ? userPostsLoading : feedLoading;
  const handleRefresh = userId ? async () => {
    // Refresh will happen automatically via subscription
  } : feedRefresh;

  // Reset carrossel ao trocar filtro ou lista de posts (efeito de espiadinha removido)
  useEffect(() => {
    setActiveSlideIndex(0);
    setAutoPlayProgress(0);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ left: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, [posts.length, activeFilter]);

  const scrollToSlide = useCallback((index: number) => {
    const container = scrollContainerRef.current;
    const cardEl = cardRefs.current[index];
    if (!container || !cardEl) return;
    isProgrammaticScrollRef.current = true;
    const targetLeft = Math.max(
      0,
      cardEl.offsetLeft - (container.clientWidth - cardEl.clientWidth) / 2
    );
    container.scrollTo({ left: targetLeft, behavior: 'smooth' });
    window.setTimeout(() => {
      isProgrammaticScrollRef.current = false;
    }, 550);
  }, []);

  // Detecta qual card foi centralizado manualmente pelo usuário (dedo/scroll) e passa o timer para ele
  const handleManualScroll = useCallback(() => {
    if (isProgrammaticScrollRef.current) return;
    if (scrollRafRef.current) window.cancelAnimationFrame(scrollRafRef.current);
    scrollRafRef.current = window.requestAnimationFrame(() => {
      const container = scrollContainerRef.current;
      if (!container) return;
      const viewportCenter = container.scrollLeft + container.clientWidth / 2;
      let closestIdx = 0;
      let closestDist = Infinity;

      cardRefs.current.forEach((el, idx) => {
        if (!el) return;
        const cardCenter = el.offsetLeft + el.clientWidth / 2;
        const dist = Math.abs(cardCenter - viewportCenter);
        if (dist < closestDist) {
          closestDist = dist;
          closestIdx = idx;
        }
      });

      setActiveSlideIndex((prev) => {
        if (prev !== closestIdx) {
          setAutoPlayProgress(0);
          return closestIdx;
        }
        return prev;
      });
    });
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(event.target as Node)) {
        setIsFilterOpen(false);
      }
    };

    if (isFilterOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isFilterOpen]);

  useEffect(() => {
    if (!activeImageViewer) {
      setIsImageZoomed(false);
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveImageViewer(null);
      } else if (e.key === 'ArrowLeft' && activeImageViewer.images.length > 1) {
        setActiveImageViewer((prev) =>
          prev
            ? {
              ...prev,
              index: prev.index === 0 ? prev.images.length - 1 : prev.index - 1,
            }
            : null
        );
      } else if (e.key === 'ArrowRight' && activeImageViewer.images.length > 1) {
        setActiveImageViewer((prev) =>
          prev
            ? {
              ...prev,
              index: prev.index === prev.images.length - 1 ? 0 : prev.index + 1,
            }
            : null
        );
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeImageViewer]);

  // handleRefresh removed (from hook)

  const filteredPosts = posts.filter(post => {
    if (activeFilter === 'all') return true;
    if (activeFilter === 'bookmarks') return true; // Bookmarks já são filtrados no fetch
    return post.postType === activeFilter;
  });

  const visiblePosts = filteredPosts.slice(0, maxPosts);

  // Carrega automaticamente o próximo lote de posts do Firestore quando o usuário chega perto do fim
  useEffect(() => {
    if (
      !userId &&
      hasMoreFeedPosts &&
      visiblePosts.length > 0 &&
      activeSlideIndex >= visiblePosts.length - 2
    ) {
      loadMoreFeedPosts();
    }
  }, [userId, hasMoreFeedPosts, activeSlideIndex, visiblePosts.length, loadMoreFeedPosts]);

  const handleScroll = (direction: 'left' | 'right') => {
    if (visiblePosts.length === 0) return;
    const nextIdx =
      direction === 'right'
        ? (activeSlideIndex + 1) % visiblePosts.length
        : (activeSlideIndex - 1 + visiblePosts.length) % visiblePosts.length;
    setActiveSlideIndex(nextIdx);
    setAutoPlayProgress(0);
    scrollToSlide(nextIdx);
  };

  // Temporizador automático do carrossel (7.5s por card) — só roda quando autoPlay=true e visível na tela
  useEffect(() => {
    if (
      !autoPlay ||
      loading ||
      !isFeedVisible ||
      visiblePosts.length <= 1 ||
      isCarouselPaused ||
      isPostModalOpen ||
      Boolean(activeImageViewer)
    ) {
      return;
    }

    const DURATION_MS = 7500;
    const TICK_MS = 60;
    const step = (TICK_MS / DURATION_MS) * 100;

    const timer = window.setInterval(() => {
      setAutoPlayProgress((prev) => {
        if (prev + step >= 100) {
          setActiveSlideIndex((curr) => {
            const next = (curr + 1) % visiblePosts.length;
            scrollToSlide(next);
            return next;
          });
          return 0;
        }
        return prev + step;
      });
    }, TICK_MS);

    return () => window.clearInterval(timer);
  }, [
    loading,
    isFeedVisible,
    visiblePosts.length,
    isCarouselPaused,
    isPostModalOpen,
    activeImageViewer,
    scrollToSlide,
    autoPlay,
  ]);

  const getFilteredCount = (type: string) => {
    if (type === 'bookmarks') {
      // Se estamos visualizando os favoritos, a contagem é o total de posts carregados
      if (activeFilter === 'bookmarks') return posts.length;
      // Se estamos em outra view, não temos a contagem de favoritos carregada localmente -> retorna 0 (oculta badge)
      return 0;
    }
    return posts.filter(post => post.postType === type).length;
  };

  const filters = [
    { id: 'all', label: 'Todos', icon: Sparkles, color: 'text-blue-500', bg: 'bg-blue-50', border: 'border-blue-100' },
    { id: 'study', label: 'Estudos', icon: BookOpen, color: 'text-emerald-500', bg: 'bg-emerald-50', border: 'border-emerald-100' },
    { id: 'resource', label: 'Recursos', icon: GraduationCap, color: 'text-amber-500', bg: 'bg-amber-100', border: 'border-amber-200' },
    { id: 'question', label: 'Dúvidas', icon: Target, color: 'text-red-500', bg: 'bg-red-50', border: 'border-red-100' },
    { id: 'event', label: 'Eventos', icon: Calendar, color: 'text-purple-500', bg: 'bg-purple-50', border: 'border-purple-100' },
    { id: 'bookmarks', label: 'Salvos', icon: Bookmark, color: 'text-[#006c55]', bg: 'bg-emerald-50', border: 'border-emerald-100' }
  ];

  const getActiveFilterLabel = () => {
    const filter = filters.find(f => f.id === activeFilter);
    return filter ? filter.label : 'Todos';
  };

  return (
    <div
      ref={feedBoxRef}
      className="relative h-full min-h-[600px] lg:min-h-[550px] flex flex-col liquid-glass rounded-[24px] px-0 pt-3 pb-0 overflow-hidden shadow-2xl border border-white/40 dark:border-white/10 group/feed select-none"
    >
      <BoxOverlayAd placement="box_overlay_feed" />
      {/* Header Section */}
      <div className="flex flex-col flex-shrink-0 z-10 pb-2 px-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col">
            <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">{title}</h2>
            <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1">
              atualizações da rede
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Botão Refresh */}
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 hover:bg-white dark:hover:bg-slate-700 transition-all border border-slate-200/70 dark:border-white/10 shadow-sm active:scale-95 flex items-center justify-center"
              title="Atualizar feed"
            >
              <RefreshCw size={15} strokeWidth={1.75} className={refreshing ? 'animate-spin' : ''} />
            </button>

            {/* Botão de Filtro */}
            <div className="relative" ref={filterRef}>
              <button
                onClick={() => setIsFilterOpen(!isFilterOpen)}
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${isFilterOpen ?
                  'bg-[#006c55] text-white shadow-md shadow-[#006c55]/20' :
                  'bg-white/75 dark:bg-slate-800/75 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 hover:bg-white dark:hover:bg-slate-700 border border-slate-200/70 dark:border-white/10 shadow-sm'
                  } active:scale-95`}
                title="Filtrar feed"
              >
                <Filter size={15} strokeWidth={1.75} />
              </button>

              {/* Dropdown de Filtros */}
              {isFilterOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-52 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/70 dark:border-white/10 rounded-2xl shadow-2xl z-50 py-1.5 animate-in fade-in slide-in-from-top-2 duration-200">
                  <div className="px-3 py-1.5 border-b border-slate-100 dark:border-white/10">
                    <span className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">Tipo de Conteúdo</span>
                  </div>
                  {filters.map((filter) => {
                    const Icon = filter.icon;
                    const isActive = activeFilter === filter.id;
                    const count = filter.id === 'all' ? posts.length : getFilteredCount(filter.id);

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
                          <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${isActive ? 'bg-white/90 dark:bg-slate-800' : 'bg-slate-100 dark:bg-white/[0.06]'}`}>
                            <Icon size={13} strokeWidth={1.75} className={isActive ? filter.color : 'text-slate-500 dark:text-slate-400'} />
                          </div>
                          <span className="text-[12px] font-medium">{filter.label}</span>
                        </div>
                        {count > 0 && (
                          <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full tabular-nums ${isActive ?
                            'bg-[#006c55] text-white' :
                            'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                            }`}>
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Botão Nova Publicação */}
            <button
              onClick={() => setPostModalOpen(true)}
              className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 hover:bg-white dark:hover:bg-slate-700 transition-all border border-slate-200/70 dark:border-white/10 shadow-sm active:scale-95 flex items-center justify-center"
              title="Nova Publicação"
            >
              <Plus size={16} strokeWidth={1.75} />
            </button>

            {/* Controles de Scroll */}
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

        {/* Badge do Filtro Ativo */}
        {activeFilter !== 'all' && (
          <div className="flex items-center gap-1.5 mt-2">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/85 dark:bg-slate-800/90 border border-slate-200/80 dark:border-white/15 shadow-sm">
              {React.createElement(filters.find(f => f.id === activeFilter)!.icon, {
                size: 12,
                className: filters.find(f => f.id === activeFilter)!.color
              })}
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                {getActiveFilterLabel()}
              </span>
              <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 ml-0.5 tabular-nums">
                ({getFilteredCount(activeFilter)})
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

      {/* Grid de Cards (Carrossel Automático + Sincronia com Deslize Manual + Pausa ao Pressionar) */}
      <div
        ref={scrollContainerRef}
        onScroll={handleManualScroll}
        onMouseEnter={() => setIsCarouselPaused(true)}
        onMouseLeave={() => setIsCarouselPaused(false)}
        onPointerDown={() => setIsCarouselPaused(true)}
        onPointerUp={() => setIsCarouselPaused(false)}
        onPointerCancel={() => setIsCarouselPaused(false)}
        className="relative flex items-stretch gap-3 overflow-x-auto pl-3 pr-3 pt-3.5 pb-4 scroll-pl-3 snap-x snap-mandatory no-scrollbar flex-1 bg-transparent scroll-smooth min-h-0"
      >
        {loading ? (
          <div className="w-full flex justify-center items-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#006c55] dark:border-emerald-400"></div>
          </div>
        ) : visiblePosts.length > 0 ? (
          <>
            {visiblePosts.map((post, idx) => {
              const isActiveCard = idx === activeSlideIndex;
              return (
              <div
                key={post.id}
                ref={(el) => {
                  cardRefs.current[idx] = el;
                }}
                className="relative snap-center shrink-0 flex flex-col"
              >
                <KineticCard
                  scrollContainerRef={scrollContainerRef}
                  axis="x"
                  index={idx}
                  accent="emerald"
                  className="rounded-[22px] flex-1"
                >
                  <PostCard
                    post={post}
                    autoPlayProgress={autoPlay && isActiveCard ? autoPlayProgress : 0}
                    showAutoPlayBar={autoPlay && visiblePosts.length > 1}
                    onBookmarkToggle={(postId, bookmarked) => {
                      if (activeFilter === 'bookmarks' && !bookmarked) {
                        const setPosts = userId ? setUserPosts : setFeedPosts;
                        setPosts(prev => prev.filter(p => p.id !== postId));
                      }
                    }}
                    onLikeToggle={(postId, liked) => {
                      console.log(`Post ${postId} ${liked ? 'liked' : 'unliked'}`);
                    }}
                    onDelete={() => {
                      fetchPosts();
                    }}
                    onRepostSuccess={fetchPosts}
                    onOpenImage={(images, index, meta) =>
                      setActiveImageViewer({
                        images,
                        index,
                        authorName: meta?.authorName,
                        caption: meta?.caption,
                      })
                    }
                  />
                </KineticCard>
              </div>
              );
            })}
            <div className="flex-shrink-0 w-px"></div>
          </>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 px-4 py-6">
            <div className="w-12 h-12 mb-3 rounded-2xl bg-white/75 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 flex items-center justify-center">
              <BookOpen size={22} className="text-slate-400 dark:text-slate-500" />
            </div>
            <p className="text-sm font-semibold mb-1 text-slate-900 dark:text-white">Nenhuma publicação encontrada</p>
            <p className="text-xs text-slate-600 dark:text-slate-400 text-center max-w-sm">
              {activeFilter === 'all'
                ? "O feed está vazio. Seja o primeiro a compartilhar conhecimento!"
                : `Nenhum post do tipo "${getActiveFilterLabel().toLowerCase()}" encontrado.`}
            </p>
            <button
              onClick={() => setPostModalOpen(true)}
              className="mt-3 bg-[#006c55] text-white px-3.5 py-1.5 rounded-lg text-xs font-bold hover:bg-[#005a46] transition-all"
            >
              Criar Publicação
            </button>
          </div>
        )}
      </div>

      {/* Visualizador de Imagem Ocupando Toda a Div do Feed */}
      <AnimatePresence>
        {activeImageViewer && (
          <motion.div
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="absolute inset-0 z-50 rounded-[24px] overflow-hidden bg-slate-950/95 backdrop-blur-2xl flex flex-col"
            onClick={() => setActiveImageViewer(null)}
          >
            {/* Ambient blurred backdrop */}
            <img
              src={activeImageViewer.images[activeImageViewer.index]}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover opacity-25 blur-2xl scale-110 pointer-events-none"
            />

            {/* Top Frosted Control Bar */}
            <div
              className="relative z-20 flex items-center justify-between gap-2 px-4 py-3 bg-gradient-to-b from-slate-950/80 via-slate-950/40 to-transparent"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-white text-[11px] font-semibold tabular-nums">
                  {activeImageViewer.index + 1} / {activeImageViewer.images.length}
                </span>
                {activeImageViewer.authorName && (
                  <span className="text-xs font-semibold text-white/90 truncate">
                    {activeImageViewer.authorName}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-shrink-0">
                <button
                  onClick={() => setIsImageZoomed((z) => !z)}
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/20 flex items-center justify-center transition-all"
                  title={isImageZoomed ? 'Ajustar à tela' : 'Preencher área do feed'}
                >
                  {isImageZoomed ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                </button>
                <a
                  href={activeImageViewer.images[activeImageViewer.index]}
                  target="_blank"
                  rel="noopener noreferrer"
                  download
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/20 flex items-center justify-center transition-all"
                  title="Abrir / Baixar imagem"
                >
                  <Download size={14} />
                </a>
                <button
                  onClick={() => setActiveImageViewer(null)}
                  className="w-8 h-8 rounded-full bg-white text-slate-900 hover:bg-slate-200 flex items-center justify-center transition-all shadow-md"
                  title="Fechar (Esc)"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {/* Full-Div Image Canvas */}
            <div
              className="relative z-10 flex-1 min-h-0 w-full flex items-center justify-center p-2 sm:p-4 overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <AnimatePresence mode="wait">
                <motion.img
                  key={activeImageViewer.images[activeImageViewer.index]}
                  src={activeImageViewer.images[activeImageViewer.index]}
                  alt={`Visualização ${activeImageViewer.index + 1}`}
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.22 }}
                  onClick={() => setIsImageZoomed((z) => !z)}
                  className={`cursor-zoom-in transition-all duration-300 shadow-2xl ${isImageZoomed
                      ? 'w-full h-full object-cover rounded-2xl cursor-zoom-out'
                      : 'max-w-full max-h-full w-auto h-auto object-contain rounded-xl'
                    }`}
                />
              </AnimatePresence>

              {activeImageViewer.images.length > 1 && (
                <>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveImageViewer((prev) =>
                        prev
                          ? {
                            ...prev,
                            index: prev.index === 0 ? prev.images.length - 1 : prev.index - 1,
                          }
                          : null
                      );
                    }}
                    className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-slate-950/60 hover:bg-white text-white hover:text-slate-900 backdrop-blur-md border border-white/20 flex items-center justify-center transition-all active:scale-90 shadow-lg"
                    aria-label="Imagem anterior"
                  >
                    <ChevronLeft size={20} />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveImageViewer((prev) =>
                        prev
                          ? {
                            ...prev,
                            index: prev.index === prev.images.length - 1 ? 0 : prev.index + 1,
                          }
                          : null
                      );
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-slate-950/60 hover:bg-white text-white hover:text-slate-900 backdrop-blur-md border border-white/20 flex items-center justify-center transition-all active:scale-90 shadow-lg"
                    aria-label="Próxima imagem"
                  >
                    <ChevronRight size={20} />
                  </button>
                </>
              )}
            </div>

            {/* Bottom Caption & Thumbnails Strip */}
            {(activeImageViewer.caption || activeImageViewer.images.length > 1) && (
              <div
                className="relative z-20 px-4 py-2.5 bg-gradient-to-t from-slate-950/85 via-slate-950/50 to-transparent flex items-center justify-between gap-3"
                onClick={(e) => e.stopPropagation()}
              >
                {activeImageViewer.caption ? (
                  <p className="text-[11.5px] text-white/85 line-clamp-1 flex-1 min-w-0">
                    {activeImageViewer.caption}
                  </p>
                ) : (
                  <span />
                )}

                {activeImageViewer.images.length > 1 && (
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {activeImageViewer.images.map((img, i) => (
                      <button
                        key={i}
                        onClick={() =>
                          setActiveImageViewer((prev) => (prev ? { ...prev, index: i } : null))
                        }
                        className={`w-8 h-8 rounded-lg overflow-hidden border-2 transition-all ${i === activeImageViewer.index
                            ? 'border-emerald-400 scale-105 shadow-md'
                            : 'border-white/20 opacity-60 hover:opacity-100'
                          }`}
                      >
                        <img src={img} alt="" className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Footer Simples - Removido conforme solicitação */}

      {/* Modal de Nova Postagem */}
      <NewPost
        isOpen={isPostModalOpen}
        onClose={() => setPostModalOpen(false)}
        onPostCreated={() => {
          if (activeFilter === 'bookmarks') {
            setActiveFilter('all');
          } else {
            fetchPosts();
          }
        }}
      />

      <style>{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
        .snap-start { scroll-snap-align: start; }
        .snap-mandatory { scroll-snap-type: x mandatory; }
      `}</style>
    </div>
  );
};

export default SidebarFeed;
