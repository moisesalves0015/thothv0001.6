import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import confetti from 'canvas-confetti';
import { toast } from 'sonner';
import {
  Bell,
  MessageSquare,
  Heart,
  UserPlus,
  Award,
  Calendar,
  BookOpen,
  CheckCircle2,
  Trash2,
  CheckCheck,
  Loader2,
  Filter,
  ArrowUpRight,
  Sparkles,
  MoreHorizontal,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { NotificationService, ThothNotification } from '../../modules/notification/notification.service';
import { useAuth } from '../../contexts/AuthContext';
import { ConnectionService } from '../../modules/connection/connection.service';
import { DisciplineService } from '../../modules/discipline/discipline.service';
import { sanitizeInternalRoute } from '../../modules/notification/push.utils';
import { useProgressiveList } from '../../hooks/useProgressiveList';
import { LoadMoreTrigger } from '../../components/shared/LoadMoreTrigger';
import SwipeableCard from '../../components/shared/SwipeableCard';

type NotifFilter = 'all' | 'unread' | 'academic' | 'connection' | 'chat' | 'event';

const ACADEMIC_ACK_CATEGORIES = new Set([
  'material',
  'assignment',
  'evaluation',
  'lesson',
  'announcement',
  'update',
  'academic',
  'reminder',
]);

/**
 * Apenas notificações acadêmicas de disciplina (novo trabalho, material, prova, aula, aviso)
 * exibem o botão "Ciente" para o professor. Mensagens de chat, eventos, curtidas e convites
 * possuem suas próprias ações contextuais na bandeja deslizável.
 */
function requiresDisciplineAck(notif: ThothNotification): boolean {
  const meta = notif.metadata || {};
  if (meta.kind === 'discipline_invite') return false;
  if (meta.category === 'chat' || meta.chatId) return false;
  if (notif.type === 'connection' || notif.type === 'like' || notif.type === 'badge' || notif.type === 'event') {
    return false;
  }
  if (meta.requiresAck === true) return true;
  if (meta.category && ACADEMIC_ACK_CATEGORIES.has(String(meta.category))) return true;
  if (notif.type === 'academic' || notif.type === 'reminder') return true;
  if (meta.disciplineId) return true;
  return false;
}

function isChatNotification(notif: ThothNotification): boolean {
  const meta = notif.metadata || {};
  return meta.category === 'chat' || Boolean(meta.chatId) || notif.type === 'comment';
}

function formatNotifTime(ts: any, fallback?: string): string {
  if (fallback) return fallback;
  if (!ts) return '';
  const ms =
    typeof ts === 'number'
      ? ts
      : typeof ts?.toMillis === 'function'
      ? ts.toMillis()
      : typeof ts?.seconds === 'number'
      ? ts.seconds * 1000
      : Date.parse(String(ts));
  if (!ms || Number.isNaN(ms)) return '';
  const diff = Math.max(0, Date.now() - ms);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'agora';
  if (mins < 60) return `há ${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `há ${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `há ${days}d`;
  return new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

function getCategoryLabel(notif: ThothNotification): string {
  const meta = notif.metadata || {};
  if (meta.kind === 'discipline_invite') return 'Convite';
  if (isChatNotification(notif)) return 'Conversa';
  if (notif.type === 'connection') return 'Conexão';
  if (notif.type === 'event') return 'Evento';
  if (notif.type === 'badge') return 'Emblema';
  if (notif.type === 'like') return 'Interação';
  if (meta.category === 'material') return 'Material';
  if (meta.category === 'assignment') return 'Trabalho';
  if (meta.category === 'evaluation') return 'Prova';
  if (meta.category === 'lesson') return 'Aula';
  if (notif.type === 'academic' || notif.type === 'reminder' || meta.disciplineId) return 'Disciplina';
  return 'Aviso';
}

const Notificacoes: React.FC = () => {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<NotifFilter>('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [swipedId, setSwipedId] = useState<string | null>(null);
  const [notifs, setNotifs] = useState<ThothNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  useEffect(() => {
    if (!user) {
      setNotifs([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    let settled = false;
    const safetyTimer = window.setTimeout(() => {
      if (!settled) setLoading(false);
    }, 2500);

    const unsub = NotificationService.subscribeToNotifications(user.uid, (data) => {
      settled = true;
      window.clearTimeout(safetyTimer);
      setNotifs(data);
      setLoading(false);
    });

    return () => {
      window.clearTimeout(safetyTimer);
      unsub();
    };
  }, [user]);

  const celebrate = () => {
    confetti({
      particleCount: 85,
      spread: 68,
      origin: { y: 0.6 },
      colors: ['#006c55', '#10b981', '#d9f1a2', '#ffffff'],
    });
  };

  const isPendingNotif = (n: ThothNotification) =>
    !n.isRead || (requiresDisciplineAck(n) && !n.acknowledged);

  const pendingCount = useMemo(() => notifs.filter(isPendingNotif).length, [notifs]);
  const unreadCount = useMemo(() => notifs.filter((n) => !n.isRead).length, [notifs]);

  const checkAllClearedAndCelebrate = (justResolvedId: string) => {
    const remainingPending = notifs.filter((n) => n.id !== justResolvedId && isPendingNotif(n));
    if (remainingPending.length === 0 && notifs.length > 0) {
      celebrate();
      toast.success('Todas as notificações estão em dia!');
    }
  };

  const markAsRead = async (id?: string) => {
    if (!user || !id) return;
    await NotificationService.markAsRead(user.uid, id);
  };

  const handleMarkAllRead = async () => {
    if (!user || markingAll) return;
    const targets = notifs.filter((n) => !n.isRead);
    if (targets.length === 0) return;

    setMarkingAll(true);
    try {
      await Promise.all(
        targets.map((n) => (n.id ? NotificationService.markAsRead(user.uid, n.id) : Promise.resolve()))
      );
      celebrate();
      toast.success('Tudo limpo! Todas as notificações foram marcadas como lidas.');
    } catch {
      toast.error('Não foi possível marcar todas como lidas.');
    } finally {
      setMarkingAll(false);
    }
  };

  const handleConnectionAction = async (notif: ThothNotification, action: 'accept' | 'reject') => {
    if (!user || !notif.metadata?.fromUserId || processingId || !notif.id) return;
    setProcessingId(notif.id);
    setSwipedId(null);
    try {
      if (action === 'accept') {
        await ConnectionService.acceptConnectionRequest(user.uid, notif.metadata.fromUserId);
        celebrate();
        toast.success('Conexão aceita!');
      } else {
        await ConnectionService.removeConnection(user.uid, notif.metadata.fromUserId, false);
        toast.info('Solicitação recusada.');
      }
      await NotificationService.markActionDone(notif.id);
      checkAllClearedAndCelebrate(notif.id);
    } catch (e) {
      console.error('Error handling connection request:', e);
      toast.error('Erro ao processar solicitação.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleDisciplineInviteAction = async (
    notif: ThothNotification,
    action: 'accept' | 'reject'
  ) => {
    const discId = notif.metadata?.disciplineId;
    if (!user || !discId || processingId) return;
    setProcessingId(notif.id || discId);
    setSwipedId(null);
    try {
      if (action === 'accept') {
        await DisciplineService.acceptDisciplineInvite(discId, user.uid);
        celebrate();
        toast.success(`Convite aceito! Você entrou em ${notif.metadata?.disciplineName || 'a disciplina'}.`);
      } else {
        await DisciplineService.declineDisciplineInvite(discId, user.uid);
        toast.info('Convite da disciplina recusado.');
      }
      if (notif.id) {
        await NotificationService.markActionDone(notif.id);
      }
      if (action === 'accept') {
        navigate(`/disciplinas/${discId}`);
      }
    } catch (e) {
      console.error('Error handling discipline invite:', e);
      toast.error('Erro ao processar convite da disciplina.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleAcknowledgeNotif = async (notif: ThothNotification) => {
    if (!user || !notif?.id) return;
    const nextAck = !Boolean(notif.acknowledged);
    setSwipedId(null);
    try {
      await NotificationService.acknowledgeNotification(notif.id, nextAck);
      if (nextAck) {
        checkAllClearedAndCelebrate(notif.id);
      }
    } catch {
      toast.error('Não foi possível registrar ciência.');
    }
  };

  const handleOpenContextualTarget = async (notif: ThothNotification) => {
    setSwipedId(null);
    if (notif.id && !notif.isRead) {
      markAsRead(notif.id).catch(() => {});
    }
    const meta = notif.metadata || {};
    if (meta.chatId) {
      navigate(`/mensagens?chatId=${meta.chatId}`);
      return;
    }
    if (meta.disciplineId) {
      navigate(`/disciplinas/${meta.disciplineId}`);
      return;
    }
    if (meta.eventId) {
      navigate(`/eventos/${meta.eventId}`);
      return;
    }
    if (meta.route || meta.url) {
      navigate(sanitizeInternalRoute(String(meta.route || meta.url)));
      return;
    }
    if (notif.type === 'badge') {
      navigate('/badges');
    } else if (isChatNotification(notif)) {
      navigate('/mensagens');
    }
  };

  const deleteNotif = async (id?: string) => {
    if (!user || !id) return;
    setSwipedId(null);
    try {
      await NotificationService.deleteNotification(user.uid, id);
      checkAllClearedAndCelebrate(id);
    } catch {
      toast.error('Erro ao excluir notificação.');
    }
  };

  const filteredNotifs = useMemo(() => {
    return notifs.filter((n) => {
      if (filter === 'all') return true;
      if (filter === 'unread') return isPendingNotif(n);
      if (filter === 'academic') return requiresDisciplineAck(n) || n.metadata?.kind === 'discipline_invite';
      if (filter === 'connection') return n.type === 'connection';
      if (filter === 'chat') return isChatNotification(n);
      if (filter === 'event') return n.type === 'event' || n.type === 'badge' || n.type === 'like';
      return true;
    });
  }, [notifs, filter]);

  const {
    visibleItems: visibleNotifs,
    hasMore: hasMoreNotifs,
    remainingCount: remainingNotifs,
    loadMore: loadMoreNotifs,
    sentinelRef: notifsSentinelRef,
  } = useProgressiveList(filteredNotifs, {
    initialCount: 10,
    step: 10,
    resetKey: filter,
  });

  const getIcon = (notif: ThothNotification) => {
    if (isChatNotification(notif)) return <MessageSquare size={14} className="text-sky-600 dark:text-sky-400" />;
    switch (notif.type) {
      case 'like':
        return <Heart size={14} className="text-rose-500" fill="currentColor" />;
      case 'connection':
        return <UserPlus size={14} className="text-[#006c55] dark:text-emerald-400" />;
      case 'badge':
        return <Award size={14} className="text-amber-500" />;
      case 'academic':
        return <BookOpen size={14} className="text-[#006c55] dark:text-emerald-400" />;
      case 'reminder':
      case 'event':
        return <Calendar size={14} className="text-[#006c55] dark:text-emerald-400" />;
      default:
        return <Bell size={14} className="text-[#006c55] dark:text-emerald-400" />;
    }
  };

  return (
    <div className="flex flex-col gap-4 pb-20 animate-in fade-in duration-500 w-full">
      {/* Cabeçalho editorial padrão Home */}
      <div className="thoth-page-header flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 mb-1">
            <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#006c55] dark:text-emerald-400">
              Central de Alertas
            </span>
            {pendingCount > 0 ? (
              <span className="px-2 py-0.5 rounded-full bg-[#006c55] text-white text-[10px] font-bold tabular-nums">
                {pendingCount} pendente{pendingCount > 1 ? 's' : ''}
              </span>
            ) : (
              !loading && notifs.length > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 text-[10px] font-semibold">
                  <Sparkles size={10} />
                  Tudo em dia
                </span>
              )
            )}
          </div>
          <h1 className="text-[26px] md:text-[31px] font-semibold text-slate-900 dark:text-white tracking-[-0.025em] leading-tight">
            Notificações
          </h1>
          <p className="text-slate-600 dark:text-slate-300 text-sm">
            Arraste para o lado ou toque no menu para responder, dar ciência ou abrir.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
            aria-label="Abrir filtros de notificações"
            className={`relative h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-all active:scale-95 ${
              filtersOpen || filter !== 'all'
                ? 'bg-[#006c55] border-[#006c55] text-white shadow-sm'
                : 'liquid-glass border-white/50 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:text-[#006c55]'
            }`}
          >
            <Filter size={13.5} />
            <span>Filtros</span>
            {filter !== 'all' && !filtersOpen && (
              <span className="w-1.5 h-1.5 rounded-full bg-white" />
            )}
          </button>

          <button
            type="button"
            onClick={handleMarkAllRead}
            disabled={unreadCount === 0 || markingAll}
            title="Marcar todas como lidas"
            className="h-9 px-3.5 rounded-xl liquid-glass border border-white/50 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-[#006c55] dark:hover:text-emerald-400 disabled:opacity-45 inline-flex items-center gap-1.5 transition-all active:scale-95"
          >
            {markingAll ? <Loader2 size={14} className="animate-spin" /> : <CheckCheck size={14} />}
            <span>Marcar todas como lidas</span>
          </button>
        </div>
      </div>

      {/* Filtros Retráteis em Vidro */}
      <AnimatePresence initial={false}>
        {filtersOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden"
          >
            <div className="liquid-glass rounded-[20px] p-2 border border-white/45 dark:border-white/10 backdrop-blur-xl flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {[
                { id: 'all', label: `Todas (${notifs.length})` },
                { id: 'unread', label: `Pendentes (${pendingCount})` },
                { id: 'academic', label: 'Disciplinas' },
                { id: 'chat', label: 'Conversas' },
                { id: 'connection', label: 'Conexões' },
                { id: 'event', label: 'Eventos & Rede' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilter(opt.id as NotifFilter)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                    filter === opt.id
                      ? 'bg-[#006c55] text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Container de Vidro estilo Home (Lembretes / Impressões) com cards ultra-finos deslizáveis */}
      <div className="liquid-glass rounded-[24px] p-3 border border-white/40 dark:border-white/10 shadow-xl space-y-2">
        {loading && (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="rounded-2xl p-2.5 bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/10 flex items-center gap-3 animate-pulse"
              >
                <div className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-800 shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-1/3 bg-slate-200 dark:bg-slate-800 rounded" />
                  <div className="h-2.5 w-2/3 bg-slate-100 dark:bg-slate-800/70 rounded" />
                </div>
              </div>
            ))}
          </div>
        )}

        <AnimatePresence initial={false}>
          {!loading &&
            visibleNotifs.map((notif) => {
              const id = notif.id || '';
              const isSwiped = swipedId === id;
              const needsAck = requiresDisciplineAck(notif);
              const isChat = isChatNotification(notif);
              const isConnectionPending = notif.type === 'connection' && !notif.actionDone;
              const isDiscInvitePending = notif.metadata?.kind === 'discipline_invite' && !notif.actionDone;
              const isResolved = Boolean(notif.acknowledged || notif.actionDone);
              const isNew = !notif.isRead && !isResolved;
              const categoryLabel = getCategoryLabel(notif);
              const relativeTime = formatNotifTime(notif.timestamp, (notif as any).time);
              const hasTargetRoute = Boolean(
                notif.metadata?.chatId ||
                  notif.metadata?.disciplineId ||
                  notif.metadata?.eventId ||
                  notif.metadata?.route ||
                  notif.metadata?.url ||
                  isChat ||
                  notif.type === 'badge'
              );

              // Bandeja deslizável idêntica aos Lembretes/Impressões do Home (bg-slate-900)
              const trayButtons = (
                <>
                  {(isConnectionPending || isDiscInvitePending) && (
                    <>
                      <button
                        type="button"
                        disabled={processingId === id}
                        onClick={(e) => {
                          e.stopPropagation();
                          isDiscInvitePending
                            ? handleDisciplineInviteAction(notif, 'accept')
                            : handleConnectionAction(notif, 'accept');
                        }}
                        className="flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl text-emerald-400 hover:bg-white/10 transition-colors"
                      >
                        <CheckCircle2 size={14} />
                        <span className="text-[9px] font-semibold">Aceitar</span>
                      </button>
                      <button
                        type="button"
                        disabled={processingId === id}
                        onClick={(e) => {
                          e.stopPropagation();
                          isDiscInvitePending
                            ? handleDisciplineInviteAction(notif, 'reject')
                            : handleConnectionAction(notif, 'reject');
                        }}
                        className="flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl text-slate-300 hover:bg-white/10 transition-colors"
                      >
                        <X size={14} />
                        <span className="text-[9px] font-semibold">Recusar</span>
                      </button>
                    </>
                  )}

                  {needsAck && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAcknowledgeNotif(notif);
                      }}
                      className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl transition-colors ${
                        notif.acknowledged
                          ? 'text-emerald-400 bg-emerald-500/15'
                          : 'text-white hover:bg-white/10'
                      }`}
                    >
                      <CheckCircle2 size={14} />
                      <span className="text-[9px] font-semibold">
                        {notif.acknowledged ? 'Ciente ✓' : 'Ciente'}
                      </span>
                    </button>
                  )}

                  {hasTargetRoute && !isDiscInvitePending && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenContextualTarget(notif);
                      }}
                      className="flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl text-sky-300 hover:bg-white/10 transition-colors"
                    >
                      <ArrowUpRight size={14} />
                      <span className="text-[9px] font-semibold">{isChat ? 'Chat' : 'Abrir'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteNotif(id);
                    }}
                    aria-label="Excluir notificação"
                    className="flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl text-rose-400 hover:bg-white/10 transition-colors"
                  >
                    <Trash2 size={14} />
                    <span className="text-[9px] font-semibold">Excluir</span>
                  </button>
                </>
              );

              const trayWidth =
                isConnectionPending || isDiscInvitePending
                  ? 182
                  : needsAck && hasTargetRoute
                  ? 176
                  : 136;

              return (
                <SwipeableCard
                  key={id}
                  isOpen={isSwiped}
                  onOpenChange={(open) => setSwipedId(open ? id : null)}
                  trayWidth={trayWidth}
                  tray={trayButtons}
                >
                  {/* Cópia fiel da superfície do card de Lembretes / Impressões do Home */}
                  <div
                    onClick={() => {
                      if (isSwiped) {
                        setSwipedId(null);
                        return;
                      }
                      if (!notif.isRead) markAsRead(id);
                      if (hasTargetRoute && !isConnectionPending && !isDiscInvitePending) {
                        handleOpenContextualTarget(notif);
                      }
                    }}
                    className={`group/card rounded-2xl p-2.5 border transition-all cursor-pointer select-none ${
                      isResolved
                        ? 'bg-slate-50/90 dark:bg-slate-900/60 border-slate-200/65 dark:border-white/[0.06] opacity-75 hover:opacity-100'
                        : isNew
                        ? 'bg-white dark:bg-slate-900 border-[#006c55]/40 dark:border-emerald-400/35 shadow-sm'
                        : 'bg-white dark:bg-slate-900 border-slate-200/85 dark:border-white/[0.1] hover:border-slate-300 dark:hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      {/* Foto / Ícone compacto */}
                      <div className="relative shrink-0">
                        {notif.avatar ? (
                          <img
                            src={notif.avatar}
                            alt=""
                            className="w-9 h-9 rounded-full object-cover border border-white dark:border-slate-700 shadow-xs"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-white/[0.06] border border-slate-200/70 dark:border-white/10 flex items-center justify-center">
                            {getIcon(notif)}
                          </div>
                        )}
                        {isNew && (
                          <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#006c55] dark:bg-emerald-400 ring-2 ring-white dark:ring-slate-900" />
                        )}
                      </div>

                      {/* Apenas o básico: Título + Selo/Hora + Menu (...) + 1 linha de descrição */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1.5">
                          <h4
                            className={`text-[12.5px] font-semibold tracking-[-0.015em] leading-snug line-clamp-1 transition-colors ${
                              isResolved
                                ? 'text-slate-500 dark:text-slate-400'
                                : 'text-slate-900 dark:text-white group-hover/card:text-[#006c55] dark:group-hover/card:text-emerald-400'
                            }`}
                          >
                            {notif.title}
                          </h4>

                          <div className="flex items-center gap-1 shrink-0">
                            <span className="px-1.5 py-0.5 rounded-full bg-slate-100/90 dark:bg-white/[0.06] text-[9.5px] font-medium text-slate-600 dark:text-slate-300">
                              {isResolved ? (notif.acknowledged ? 'Ciente ✓' : 'Tratada') : categoryLabel}
                            </span>
                            {relativeTime && (
                              <span className="text-[9.5px] font-medium text-slate-400 dark:text-slate-500 tabular-nums hidden sm:inline">
                                {relativeTime}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSwipedId(isSwiped ? null : id);
                              }}
                              aria-label="Abrir ações da notificação"
                              title="Arraste para o lado ou clique para ações"
                              className={`w-5 h-5 flex items-center justify-center rounded-full transition-colors ${
                                isSwiped
                                  ? 'bg-[#006c55] text-white'
                                  : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                              }`}
                            >
                              <MoreHorizontal size={12} />
                            </button>
                          </div>
                        </div>

                        {notif.desc && (
                          <p className="text-[11px] font-normal text-slate-500 dark:text-slate-400 line-clamp-1 leading-snug mt-0.5">
                            {notif.desc}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </SwipeableCard>
              );
            })}
        </AnimatePresence>

        {!loading && (
          <LoadMoreTrigger
            hasMore={hasMoreNotifs}
            remainingCount={remainingNotifs}
            onLoadMore={loadMoreNotifs}
            sentinelRef={notifsSentinelRef}
            label="Ver mais notificações"
            compact
          />
        )}

        {!loading && filteredNotifs.length === 0 && (
          <div className="py-12 px-6 flex flex-col items-center justify-center text-center">
            <div className="w-11 h-11 rounded-2xl bg-[#006c55]/10 dark:bg-emerald-400/12 text-[#006c55] dark:text-emerald-400 flex items-center justify-center mb-2.5">
              <Bell size={18} />
            </div>
            <h3 className="text-[13px] font-semibold text-slate-900 dark:text-white">
              Tudo em dia por aqui
            </h3>
            <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
              Nenhuma notificação pendente neste filtro.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default Notificacoes;
