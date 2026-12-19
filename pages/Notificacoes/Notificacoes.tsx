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
  AlertCircle,
  CheckCircle2,
  Trash2,
  CheckCheck,
  Loader2,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { NotificationService, ThothNotification } from '../../modules/notification/notification.service';
import { useAuth } from '../../contexts/AuthContext';
import { ConnectionService } from '../../modules/connection/connection.service';
import { DisciplineService } from '../../modules/discipline/discipline.service';
import { useProgressiveList } from '../../hooks/useProgressiveList';
import { LoadMoreTrigger } from '../../components/shared/LoadMoreTrigger';

type NotifFilter = 'all' | 'unread' | 'connection' | 'academic' | 'system';

const Notificacoes: React.FC = () => {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<NotifFilter>('all');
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
      particleCount: 80,
      spread: 65,
      origin: { y: 0.6 },
      colors: ['#006c55', '#d9f1a2', '#ffffff'],
    });
  };

  const markAsRead = async (id: string) => {
    if (!user) return;
    await NotificationService.markAsRead(user.uid, id);
  };

  const handleMarkAllRead = async () => {
    if (!user || markingAll) return;
    const unreadIds = notifs.filter((n) => !n.isRead).map((n) => n.id);
    if (unreadIds.length === 0) return;

    setMarkingAll(true);
    try {
      await Promise.all(unreadIds.map((id) => (id ? NotificationService.markAsRead(user.uid, id) : Promise.resolve())));
      toast.success('Todas as notificações foram marcadas como lidas.');
    } catch {
      toast.error('Não foi possível marcar todas como lidas.');
    } finally {
      setMarkingAll(false);
    }
  };

  const handleConnectionAction = async (notif: ThothNotification, action: 'accept' | 'reject') => {
    if (!user || !notif.metadata?.fromUserId || processingId) return;
    setProcessingId(notif.id);
    try {
      if (action === 'accept') {
        await ConnectionService.acceptConnectionRequest(user.uid, notif.metadata.fromUserId);
        celebrate();
        toast.success('Conexão aceita!');
      } else {
        await ConnectionService.removeConnection(user.uid, notif.metadata.fromUserId, false);
        toast.info('Solicitação recusada.');
      }
      if (notif.id) {
        await NotificationService.markActionDone(notif.id);
      }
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

  const deleteNotif = async (id: string) => {
    if (!user) return;
    try {
      await NotificationService.deleteNotification(user.uid, id);
    } catch {
      toast.error('Erro ao excluir notificação.');
    }
  };

  const unreadCount = useMemo(() => notifs.filter((n) => !n.isRead).length, [notifs]);

  const filteredNotifs = useMemo(() => {
    return notifs.filter((n) => {
      if (filter === 'all') return true;
      if (filter === 'unread') return !n.isRead;
      if (filter === 'connection') return n.type === 'connection';
      if (filter === 'academic') return n.type === 'academic' || n.type === 'reminder' || n.type === 'badge';
      return n.type !== 'connection' && n.type !== 'academic' && n.type !== 'reminder';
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

  const getIcon = (type: string) => {
    switch (type) {
      case 'like':
        return <Heart size={16} className="text-rose-500" fill="currentColor" />;
      case 'comment':
        return <MessageSquare size={16} className="text-sky-500" />;
      case 'connection':
        return <UserPlus size={16} className="text-[#006c55] dark:text-emerald-400" />;
      case 'badge':
        return <Award size={16} className="text-amber-500" />;
      case 'academic':
        return <AlertCircle size={16} className="text-indigo-500 dark:text-indigo-400" />;
      case 'reminder':
        return <Calendar size={16} className="text-[#006c55] dark:text-emerald-400" />;
      default:
        return <Bell size={16} className="text-[#006c55] dark:text-emerald-400" />;
    }
  };

  return (
    <div className="flex flex-col gap-5 pb-20 animate-in fade-in duration-500 w-full">
      {/* Editorial Header matching Home & Disciplinas */}
      <div className="thoth-page-header flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 mb-1">
            <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#006c55] dark:text-emerald-400">
              Central de Alertas
            </span>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#006c55] text-white text-[10px] font-bold tabular-nums">
                {unreadCount} novas
              </span>
            )}
          </div>
          <h1 className="text-[26px] md:text-[31px] font-semibold text-slate-900 dark:text-white tracking-[-0.025em] leading-tight">
            Notificações
          </h1>
          <p className="text-slate-600 dark:text-slate-300 text-sm">
            Conexões, avisos acadêmicos, lembretes e comunicados da rede Thoth.
          </p>
        </div>

        <button
          type="button"
          onClick={handleMarkAllRead}
          disabled={unreadCount === 0 || markingAll}
          className="self-start sm:self-auto h-9 px-3.5 rounded-xl liquid-glass border border-white/60 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-[#006c55] dark:hover:text-emerald-400 disabled:opacity-45 inline-flex items-center gap-2 transition-all active:scale-95"
        >
          {markingAll ? <Loader2 size={14} className="animate-spin" /> : <CheckCheck size={14} />}
          <span>Marcar todas como lidas</span>
        </button>
      </div>

      {/* Filter Bar (Glass Pills) */}
      <div className="liquid-glass rounded-[20px] p-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {[
          { id: 'all', label: `Todas (${notifs.length})` },
          { id: 'unread', label: `Não lidas (${unreadCount})` },
          { id: 'connection', label: 'Conexões' },
          { id: 'academic', label: 'Acadêmico' },
          { id: 'system', label: 'Sistema' },
        ].map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setFilter(opt.id as NotifFilter)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
              filter === opt.id
                ? 'bg-[#006c55] text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-white/10'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Notifications List (Lista única de alertas com skeleton de carregamento) */}
      <div className="space-y-2.5">
        {loading && (
          <div className="space-y-2.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="liquid-glass rounded-[20px] p-4 sm:p-5 border border-white/60 dark:border-white/10 flex items-center gap-4 animate-pulse"
              >
                <div className="w-11 h-11 rounded-2xl bg-slate-200 dark:bg-slate-800 shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-1/3 bg-slate-200 dark:bg-slate-800 rounded" />
                  <div className="h-3 w-2/3 bg-slate-100 dark:bg-slate-800/70 rounded" />
                </div>
              </div>
            ))}
          </div>
        )}
        <AnimatePresence initial={false}>
          {!loading && visibleNotifs.map((notif) => (
            <motion.div
              key={notif.id}
              layout
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.18 }}
              onClick={() => !notif.isRead && markAsRead(notif.id)}
              className={`thoth-card-surface group rounded-[20px] p-4 sm:p-5 border transition-all flex items-start gap-3.5 sm:gap-4 cursor-pointer ${
                notif.isRead
                  ? 'bg-white/65 dark:bg-slate-900/55 border-white/60 dark:border-white/[0.07]'
                  : 'bg-white/92 dark:bg-slate-900/90 border-[#006c55]/30 dark:border-emerald-400/30 shadow-md'
              }`}
            >
              {/* Avatar / Icon Tile */}
              <div className="relative shrink-0">
                {notif.avatar ? (
                  <img
                    src={notif.avatar}
                    alt=""
                    className="w-11 h-11 rounded-2xl object-cover border border-white dark:border-slate-700 shadow-sm"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-2xl bg-[#006c55]/10 dark:bg-emerald-400/12 border border-[#006c55]/15 dark:border-emerald-400/20 flex items-center justify-center">
                    {getIcon(notif.type)}
                  </div>
                )}
                {!notif.isRead && (
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#006c55] ring-2 ring-white dark:ring-slate-900" />
                )}
              </div>

              {/* Body */}
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <h3
                    className={`text-[13.5px] font-semibold tracking-tight leading-snug ${
                      notif.isRead
                        ? 'text-slate-700 dark:text-slate-300'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {notif.title}
                  </h3>
                  <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0">
                    {notif.time}
                  </span>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mt-0.5">
                  {notif.desc}
                </p>

                {notif.type === 'connection' && !notif.isRead && !notif.actionDone && (
                  <div className="flex items-center gap-2 mt-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleConnectionAction(notif, 'accept');
                      }}
                      disabled={processingId === notif.id}
                      className="h-8 px-3.5 bg-[#006c55] hover:bg-[#005845] text-white rounded-xl text-xs font-semibold transition-all active:scale-95 disabled:opacity-50"
                    >
                      Aceitar
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleConnectionAction(notif, 'reject');
                      }}
                      disabled={processingId === notif.id}
                      className="h-8 px-3.5 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition-all disabled:opacity-50"
                    >
                      Recusar
                    </button>
                  </div>
                )}

                {notif.metadata?.kind === 'discipline_invite' && !notif.actionDone && (
                  <div className="flex items-center gap-2 mt-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDisciplineInviteAction(notif, 'accept');
                      }}
                      disabled={processingId === notif.id}
                      className="h-8 px-3.5 bg-[#006c55] hover:bg-[#005845] text-white rounded-xl text-xs font-semibold transition-all active:scale-95 disabled:opacity-50"
                    >
                      Aceitar convite
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDisciplineInviteAction(notif, 'reject');
                      }}
                      disabled={processingId === notif.id}
                      className="h-8 px-3.5 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition-all disabled:opacity-50"
                    >
                      Recusar
                    </button>
                  </div>
                )}

                {notif.actionDone && (
                  <div className="mt-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#006c55]/10 dark:bg-emerald-400/12 text-[#006c55] dark:text-emerald-300 text-[10.5px] font-semibold">
                    <CheckCircle2 size={12} />
                    <span>Ação concluída</span>
                  </div>
                )}
              </div>

              {/* Delete */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteNotif(notif.id);
                }}
                aria-label="Excluir notificação"
                className="w-8 h-8 rounded-xl bg-slate-100/70 dark:bg-white/[0.06] sm:opacity-0 sm:group-hover:opacity-100 text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center transition-all shrink-0"
              >
                <Trash2 size={14} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>

        {!loading && (
          <LoadMoreTrigger
            hasMore={hasMoreNotifs}
            remainingCount={remainingNotifs}
            onLoadMore={loadMoreNotifs}
            sentinelRef={notifsSentinelRef}
            label="Ver mais notificações"
          />
        )}

        {!loading && filteredNotifs.length === 0 && (
          <div className="liquid-glass rounded-[24px] py-14 px-6 flex flex-col items-center justify-center text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#006c55]/10 dark:bg-emerald-400/12 text-[#006c55] dark:text-emerald-400 flex items-center justify-center mb-3">
              <Bell size={20} />
            </div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Tudo em dia por aqui
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
              Nenhuma notificação encontrada neste filtro.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default Notificacoes;
