import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  UserPlus,
  Clock,
  Users,
  RefreshCw,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  Sparkles,
} from 'lucide-react';
import ConnectionCard from '../../components/shared/ConnectionCard';
import ConnectionCardSkeleton from '../../components/shared/ConnectionCardSkeleton';
import KineticCard from '../../components/shared/KineticCard';
import PlatformAdSlot from '../../components/shared/PlatformAdSlot';
import BoxOverlayAd from '../../components/shared/BoxOverlayAd';
import { ConnectionService } from '../../modules/connection/connection.service';
import { saveOrbitPeopleCache } from '../../modules/connection/orbit-cache.utils';
import { resolveUserAvatar } from '../../modules/user/avatar.utils';
import { useProgressiveList } from '../../hooks/useProgressiveList';
import { Author } from '../../types';
import { useAuth } from '../../contexts/AuthContext';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../firebase';

// Subcomponents
import FeedbackToast, { ToastProps } from './components/FeedbackToast';

const isActiveAccountAuthor = (a?: Author | null): boolean =>
  Boolean(
    a &&
      a.deleted !== true &&
      a.status !== 'deleted' &&
      a.suspended !== true &&
      a.status !== 'suspended'
  );

type ConnectionAuthor = Author & { connectedAt?: string };

interface HorizontalShelfBoxProps {
  title: string;
  subtitle: string;
  count: number;
  loading: boolean;
  emptyIcon: React.ReactNode;
  emptyTitle: string;
  emptyDescription: string;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  headerExtra?: React.ReactNode;
  overlayPlacement?: 'box_overlay_connections';
  children: React.ReactNode;
}

const HorizontalShelfBox: React.FC<HorizontalShelfBoxProps> = ({
  title,
  subtitle,
  count,
  loading,
  emptyIcon,
  emptyTitle,
  emptyDescription,
  scrollRef,
  headerExtra,
  overlayPlacement,
  children,
}) => {
  const handleScroll = (direction: 'left' | 'right') => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollBy({
      left: direction === 'left' ? -212 : 212,
      behavior: 'smooth',
    });
  };

  return (
    <section className="relative w-full flex flex-col liquid-glass rounded-[24px] px-0 pt-3.5 pb-1 overflow-hidden shadow-2xl border border-white/40 dark:border-white/10">
      {/* Header padronizado com as caixas da Home */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-2.5 border-b border-slate-200/60 dark:border-white/10 z-10">
        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
              {title}
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 text-[10px] font-semibold tabular-nums">
              {count}
            </span>
          </div>
          <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1">
            {subtitle}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {headerExtra}
          {!loading && count > 0 && (
            <div className="hidden md:flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleScroll('left')}
                className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 text-[#006c55] dark:text-emerald-400 hover:bg-white dark:hover:bg-slate-700 flex items-center justify-center transition-all border border-slate-200/70 dark:border-white/10 shadow-sm active:scale-95"
                aria-label={`Rolar ${title} para a esquerda`}
              >
                <ChevronLeft size={15} strokeWidth={1.7} />
              </button>
              <button
                type="button"
                onClick={() => handleScroll('right')}
                className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 text-[#006c55] dark:text-emerald-400 hover:bg-white dark:hover:bg-slate-700 flex items-center justify-center transition-all border border-slate-200/70 dark:border-white/10 shadow-sm active:scale-95"
                aria-label={`Rolar ${title} para a direita`}
              >
                <ChevronRight size={15} strokeWidth={1.7} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Trilha horizontal de cards */}
      {loading ? (
        <div className="flex items-start gap-2.5 overflow-x-auto px-4 pt-3.5 pb-4 no-scrollbar">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="flex-shrink-0">
              <ConnectionCardSkeleton />
            </div>
          ))}
        </div>
      ) : count === 0 ? (
        <div className="w-full flex flex-col items-center justify-center text-center px-6 py-10">
          <div className="w-11 h-11 mb-2.5 rounded-2xl bg-white/75 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-slate-400 dark:text-slate-500">
            {emptyIcon}
          </div>
          <p className="text-[13.5px] font-semibold text-slate-800 dark:text-slate-100">
            {emptyTitle}
          </p>
          <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
            {emptyDescription}
          </p>
        </div>
      ) : (
        <div
          ref={scrollRef}
          className="relative flex items-start gap-2.5 overflow-x-auto overflow-y-hidden pt-3.5 pb-4 px-4 scroll-pl-4 snap-x snap-mandatory no-scrollbar scroll-smooth touch-pan-x bg-transparent"
        >
          {children}
          <div className="flex-shrink-0 w-1" />
        </div>
      )}

      {overlayPlacement && <BoxOverlayAd placement={overlayPlacement} />}
    </section>
  );
};

const Conexoes: React.FC = () => {
  const { user } = useAuth();
  const [currentUserData, setCurrentUserData] = useState<Author | undefined>(undefined);

  // Dados
  const [pendingRequests, setPendingRequests] = useState<Author[]>([]);
  const [sentRequests, setSentRequests] = useState<Author[]>([]);
  const [connections, setConnections] = useState<ConnectionAuthor[]>([]);
  const [suggestions, setSuggestions] = useState<Author[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Controles discretos (sem barra de busca interna — busca global fica no UtilityHeader)
  const [sortBy, setSortBy] = useState<'recent' | 'az'>('recent');
  const [suggestionScope, setSuggestionScope] = useState<'all' | 'university' | 'course'>('all');
  const [toast, setToast] = useState<ToastProps | null>(null);

  // Refs das trilhas horizontais
  const pendingScrollRef = useRef<HTMLDivElement>(null);
  const connectionsScrollRef = useRef<HTMLDivElement>(null);
  const suggestionsScrollRef = useRef<HTMLDivElement>(null);
  const sentScrollRef = useRef<HTMLDivElement>(null);

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ message, type, onClose: () => setToast(null) });
  };

  const fetchData = useCallback(async (isRefresh = false) => {
    if (!user) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setErrorMsg(null);
    try {
      const [userDoc, reqs, sentData, conns, suggs] = await Promise.all([
        getDoc(doc(db, 'users', user.uid)),
        ConnectionService.getPendingRequests(user.uid),
        ConnectionService.getSentRequests(user.uid),
        ConnectionService.getConnections(user.uid),
        ConnectionService.getSuggestions(user.uid, 16),
      ]);

      if (userDoc.exists()) {
        const data = userDoc.data();
        const myName = data.fullName || data.name || user.displayName || 'Usuário';
        setCurrentUserData({
          id: user.uid,
          name: myName,
          username: data.username,
          avatar: resolveUserAvatar(data.photoURL, myName, user.photoURL),
          university: data.university,
          course: data.course,
          stats: data.stats,
        });
      }

      // Garante que contas excluídas ou suspensas NUNCA apareçam em nenhuma caixa
      const activeConns = conns.filter(isActiveAccountAuthor);
      const activeSuggs = suggs.filter(isActiveAccountAuthor);
      setPendingRequests(reqs.filter(isActiveAccountAuthor));
      setSentRequests(sentData.filter(isActiveAccountAuthor));
      setConnections(activeConns);
      setSuggestions(activeSuggs);

      // Atualiza cache leve da tela de carregamento com amigos + pessoas que talvez conheça
      const orbitPool = [...activeConns, ...activeSuggs].slice(0, 6).map((person) => ({
        id: person.id,
        name: person.fullName || person.name || 'Estudante',
        course: person.course || person.university || '',
        avatar: resolveUserAvatar(person.avatar, person.fullName || person.name || 'Estudante'),
        verified: Boolean(person.verified),
      }));
      if (orbitPool.length > 0) {
        saveOrbitPeopleCache(orbitPool);
      }
    } catch (error) {
      console.error(error);
      setErrorMsg('Não foi possível carregar suas conexões no momento.');
      showToast('Erro ao carregar dados.', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Ordenação de Minhas Conexões
  const sortedConnections = useMemo(() => {
    const result = [...connections];
    if (sortBy === 'az') {
      result.sort((a, b) => a.name.localeCompare(b.name));
    } else {
      result.sort((a, b) => {
        const da = a.connectedAt ? new Date(a.connectedAt).getTime() : 0;
        const dbTime = b.connectedAt ? new Date(b.connectedAt).getTime() : 0;
        return dbTime - da;
      });
    }
    return result;
  }, [connections, sortBy]);

  // Filtro leve de Sugestões (Todas / Mesma Universidade / Mesmo Curso)
  const filteredSuggestions = useMemo(() => {
    if (suggestionScope === 'all') return suggestions;
    return suggestions.filter((s) => {
      if (suggestionScope === 'university') {
        return Boolean(s.university && s.university === currentUserData?.university);
      }
      return Boolean(s.course && s.course === currentUserData?.course);
    });
  }, [suggestions, suggestionScope, currentUserData]);

  // Carregamento progressivo horizontal (poucos cards por vez: 4 iniciais + 4 ao rolar)
  const {
    visibleItems: visiblePending,
    hasMore: hasMorePending,
    remainingCount: remainingPending,
    loadMore: loadMorePending,
    sentinelRef: pendingSentinelRef,
  } = useProgressiveList(pendingRequests, {
    initialCount: 4,
    step: 4,
    resetKey: pendingRequests.length,
  });

  const {
    visibleItems: visibleConnections,
    hasMore: hasMoreConnections,
    remainingCount: remainingConnections,
    loadMore: loadMoreConnections,
    sentinelRef: connectionsSentinelRef,
  } = useProgressiveList(sortedConnections, {
    initialCount: 4,
    step: 4,
    resetKey: `conn_${sortBy}`,
  });

  const {
    visibleItems: visibleSuggestions,
    hasMore: hasMoreSuggestions,
    remainingCount: remainingSuggestions,
    loadMore: loadMoreSuggestions,
    sentinelRef: suggestionsSentinelRef,
  } = useProgressiveList(filteredSuggestions, {
    initialCount: 4,
    step: 4,
    resetKey: `sugg_${suggestionScope}`,
  });

  const {
    visibleItems: visibleSent,
    hasMore: hasMoreSent,
    remainingCount: remainingSent,
    loadMore: loadMoreSent,
    sentinelRef: sentSentinelRef,
  } = useProgressiveList(sentRequests, {
    initialCount: 4,
    step: 4,
    resetKey: sentRequests.length,
  });

  // Ações disparadas exclusivamente pelos botões internos do ConnectionCard
  const handlePendingActionComplete = (author: Author) => {
    setPendingRequests((prev) => prev.filter((p) => p.id !== author.id));
    fetchData(true);
  };

  const handleConnectionRemoved = (author: Author) => {
    setConnections((prev) => prev.filter((c) => c.id !== author.id));
    showToast(`Conexão com ${author.name.split(' ')[0]} removida.`, 'success');
  };

  const handleSentCancelled = (author: Author) => {
    setSentRequests((prev) => prev.filter((p) => p.id !== author.id));
    showToast(`Convite para ${author.name.split(' ')[0]} cancelado.`, 'success');
  };

  return (
    <div className="flex flex-col gap-[20px] mt-0 animate-in fade-in duration-500 pb-16 w-full">
      {/* Header Editorial Padronizado com a Home */}
      <div className="thoth-page-header hidden lg:flex items-center justify-between gap-4">
        <div className="inline-flex flex-col">
          <h1 className="text-[28px] md:text-[31px] font-semibold text-slate-900 dark:text-white tracking-[-0.025em] leading-tight drop-shadow-[0_1px_1px_rgba(255,255,255,0.75)] dark:drop-shadow-none">
            Conexões
          </h1>
          <p className="text-slate-600 dark:text-slate-300 text-sm font-normal drop-shadow-[0_1px_1px_rgba(255,255,255,0.65)] dark:drop-shadow-none">
            Sua rede acadêmica, sugestões personalizadas e convites em andamento.
          </p>
        </div>

        <button
          type="button"
          onClick={() => fetchData(true)}
          disabled={refreshing}
          className="h-9 px-3.5 rounded-full liquid-glass border border-white/50 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:text-[#006c55] dark:hover:text-emerald-400 text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition-all active:scale-95"
        >
          <RefreshCw size={14} strokeWidth={1.7} className={refreshing ? 'animate-spin' : ''} />
          <span>Atualizar</span>
        </button>
      </div>

      {errorMsg && (
        <div className="liquid-glass rounded-[20px] p-4 border border-rose-200/70 dark:border-rose-500/30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
            <AlertCircle size={16} strokeWidth={1.7} />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchData(true)}
            className="h-8 px-3 rounded-xl bg-rose-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-rose-700 transition-colors"
          >
            <RefreshCw size={12} />
            Tentar novamente
          </button>
        </div>
      )}

      {/* Solicitações Recebidas (aparece em destaque no topo quando houver pedidos pendentes) */}
      {pendingRequests.length > 0 && (
        <HorizontalShelfBox
          title="Solicitações Recebidas"
          subtitle="pessoas aguardando sua aprovação"
          count={pendingRequests.length}
          loading={loading}
          scrollRef={pendingScrollRef}
          emptyIcon={<UserPlus size={20} strokeWidth={1.5} />}
          emptyTitle="Nenhuma solicitação pendente"
          emptyDescription="Novos pedidos recebidos aparecerão aqui com prioridade."
        >
          {visiblePending.map((req, idx) => (
            <KineticCard
              key={req.id}
              scrollContainerRef={pendingScrollRef}
              axis="x"
              index={idx}
              accent="amber"
              className="snap-center flex-shrink-0 rounded-[20px]"
            >
              <ConnectionCard
                author={req}
                currentUid={user?.uid}
                currentUserData={currentUserData}
                initialStatus="pending_received"
                onActionComplete={() => handlePendingActionComplete(req)}
              />
            </KineticCard>
          ))}
          {hasMorePending && (
            <div
              ref={pendingSentinelRef}
              className="flex-shrink-0 w-[138px] h-[260px] flex items-center justify-center snap-center"
            >
              <button
                type="button"
                onClick={loadMorePending}
                className="px-3.5 py-2.5 rounded-2xl bg-white/85 dark:bg-slate-800/85 hover:bg-white dark:hover:bg-slate-700 border border-slate-200/80 dark:border-white/10 text-[#006c55] dark:text-emerald-400 text-[11.5px] font-semibold shadow-sm transition-all active:scale-95"
              >
                Ver mais (+{remainingPending})
              </button>
            </div>
          )}
        </HorizontalShelfBox>
      )}

      {/* CAIXA 1: MINHAS CONEXÕES */}
      <HorizontalShelfBox
        title="Minhas Conexões"
        subtitle="sua rede acadêmica ativa"
        count={sortedConnections.length}
        loading={loading}
        scrollRef={connectionsScrollRef}
        emptyIcon={<Users size={20} strokeWidth={1.5} />}
        emptyTitle="Você ainda não possui conexões"
        emptyDescription="Explore as sugestões logo abaixo para começar a conectar com colegas."
        headerExtra={
          <button
            type="button"
            onClick={() => setSortBy((prev) => (prev === 'recent' ? 'az' : 'recent'))}
            className="h-8 px-2.5 rounded-full bg-white/75 dark:bg-slate-800/75 border border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 text-[11px] font-semibold inline-flex items-center gap-1 shadow-sm transition-all active:scale-95"
            title="Alternar ordenação"
          >
            <ArrowUpDown size={12} strokeWidth={1.7} />
            <span>{sortBy === 'recent' ? 'Recentes' : 'A–Z'}</span>
          </button>
        }
      >
        {visibleConnections.map((conn, idx) => (
          <KineticCard
            key={conn.id}
            scrollContainerRef={connectionsScrollRef}
            axis="x"
            index={idx}
            accent="emerald"
            className="snap-center flex-shrink-0 rounded-[20px]"
          >
            <ConnectionCard
              author={conn}
              currentUid={user?.uid}
              currentUserData={currentUserData}
              initialStatus="accepted"
              onActionComplete={() => handleConnectionRemoved(conn)}
            />
          </KineticCard>
        ))}
        {hasMoreConnections && (
          <div
            ref={connectionsSentinelRef}
            className="flex-shrink-0 w-[138px] h-[260px] flex items-center justify-center snap-center"
          >
            <button
              type="button"
              onClick={loadMoreConnections}
              className="px-3.5 py-2.5 rounded-2xl bg-white/85 dark:bg-slate-800/85 hover:bg-white dark:hover:bg-slate-700 border border-slate-200/80 dark:border-white/10 text-[#006c55] dark:text-emerald-400 text-[11.5px] font-semibold shadow-sm transition-all active:scale-95"
            >
              Ver mais (+{remainingConnections})
            </button>
          </div>
        )}
      </HorizontalShelfBox>

      {/* Espaço de Propaganda / Anúncio entre Minhas Conexões e Sugestões */}
      <PlatformAdSlot placement="connections_inline" />

      {/* CAIXA 2: SUGESTÕES */}
      <HorizontalShelfBox
        title="Sugestões"
        subtitle="expanda sua rede acadêmica"
        count={filteredSuggestions.length}
        loading={loading}
        scrollRef={suggestionsScrollRef}
        overlayPlacement="box_overlay_connections"
        emptyIcon={<Sparkles size={20} strokeWidth={1.5} />}
        emptyTitle="Nenhuma sugestão disponível neste filtro"
        emptyDescription="Troque o filtro ou volte em breve conforme novos estudantes entrarem na rede."
        headerExtra={
          <div className="flex items-center gap-1 bg-white/60 dark:bg-slate-800/60 p-0.5 rounded-full border border-slate-200/70 dark:border-white/10">
            {(
              [
                { id: 'all', label: 'Todas' },
                { id: 'university', label: 'Campus' },
                { id: 'course', label: 'Curso' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSuggestionScope(opt.id)}
                className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold transition-all ${
                  suggestionScope === opt.id
                    ? 'bg-[#006c55] text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        }
      >
        {visibleSuggestions.map((sugg, idx) => (
          <KineticCard
            key={sugg.id}
            scrollContainerRef={suggestionsScrollRef}
            axis="x"
            index={idx}
            accent="emerald"
            className="snap-center flex-shrink-0 rounded-[20px]"
          >
            <ConnectionCard
              author={sugg}
              currentUid={user?.uid}
              currentUserData={currentUserData}
              initialStatus="none"
              onActionComplete={() => {
                setSuggestions((prev) => prev.filter((s) => s.id !== sugg.id));
                setSentRequests((prev) => [sugg, ...prev]);
                showToast(`Convite enviado para ${sugg.name.split(' ')[0]}`, 'success');
              }}
            />
          </KineticCard>
        ))}
        {hasMoreSuggestions && (
          <div
            ref={suggestionsSentinelRef}
            className="flex-shrink-0 w-[138px] h-[260px] flex items-center justify-center snap-center"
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
      </HorizontalShelfBox>

      {/* CAIXA 3: CONVITES ENVIADOS */}
      <HorizontalShelfBox
        title="Convites Enviados"
        subtitle="solicitações aguardando resposta"
        count={sentRequests.length}
        loading={loading}
        scrollRef={sentScrollRef}
        emptyIcon={<Clock size={20} strokeWidth={1.5} />}
        emptyTitle="Nenhum convite enviado pendente"
        emptyDescription="Quando você enviar uma solicitação de conexão, ela aparecerá aqui até ser aceita."
      >
        {visibleSent.map((req, idx) => (
          <KineticCard
            key={req.id}
            scrollContainerRef={sentScrollRef}
            axis="x"
            index={idx}
            accent="sky"
            className="snap-center flex-shrink-0 rounded-[20px]"
          >
            <ConnectionCard
              author={req}
              currentUid={user?.uid}
              currentUserData={currentUserData}
              initialStatus="pending_sent"
              onActionComplete={() => handleSentCancelled(req)}
            />
          </KineticCard>
        ))}
        {hasMoreSent && (
          <div
            ref={sentSentinelRef}
            className="flex-shrink-0 w-[138px] h-[260px] flex items-center justify-center snap-center"
          >
            <button
              type="button"
              onClick={loadMoreSent}
              className="px-3.5 py-2.5 rounded-2xl bg-white/85 dark:bg-slate-800/85 hover:bg-white dark:hover:bg-slate-700 border border-slate-200/80 dark:border-white/10 text-[#006c55] dark:text-emerald-400 text-[11.5px] font-semibold shadow-sm transition-all active:scale-95"
            >
              Ver mais (+{remainingSent})
            </button>
          </div>
        )}
      </HorizontalShelfBox>

      {/* Feedback Toast */}
      {toast && <FeedbackToast {...toast} />}

      <style jsx="true">{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
        .snap-center { scroll-snap-align: center; }
        .snap-mandatory { scroll-snap-type: x mandatory; }
      `}</style>
    </div>
  );
};

export default Conexoes;
