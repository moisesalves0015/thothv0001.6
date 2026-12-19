import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Megaphone,
  Plus,
  RefreshCw,
  X,
  Send,
  Trash2,
  ArrowUpRight,
  AlertCircle,
  Loader2,
  MessageCircle,
  Share2,
  Heart,
  CheckCircle2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Discipline, DisciplineAnnouncement } from '../../../types';
import { DisciplineService } from '../../../modules/discipline/discipline.service';
import { useAuth } from '../../../contexts/AuthContext';
import { useMobileExpandFocus } from '../../../hooks/useMobileExpandFocus';
import { resolveUserAvatar } from '../../../modules/user/avatar.utils';
import ItemInteractionDrawer from './ItemInteractionDrawer';
import DisciplineCarousel from './DisciplineCarousel';
import DisciplineSocialCard from './DisciplineSocialCard';
import {
  buildParticipationSummary,
  DISCIPLINE_UI,
  PersonalNoteSummary,
} from './discipline-ui.tokens';

interface DisciplineAnnouncementsBoxProps {
  /** Lista de disciplinas (modo página geral agregada) */
  disciplines?: Discipline[];
  /** Disciplina única (modo página individual) */
  discipline?: Discipline | null;
  /** Permite publicar novos avisos (ex: professor da disciplina) */
  canCreate?: boolean;
  /** Callback opcional após publicar um aviso (para atualizar lembretes automáticos) */
  onAnnouncementCreated?: () => void;
  /** Callbacks e dados compartilhados pela página de disciplina */
  commentCounts?: Record<string, number>;
  personalNotesMap?: Record<string, PersonalNoteSummary>;
  onOpenDrawer?: (ann: DisciplineAnnouncement, initialTab: 'comments' | 'note') => void;
  onAnnouncementsLoaded?: (items: DisciplineAnnouncement[]) => void;
  variant?: 'main' | 'sidebar';
  id?: string;
  className?: string;
}

function formatDateBadge(ts: number): string {
  const diff = Math.max(0, Date.now() - ts);
  const hrs = Math.floor(diff / 3600000);
  if (hrs < 1) return 'agora';
  if (hrs < 24) return `há ${hrs}h`;
  return new Date(ts).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

const DisciplineAnnouncementsBox: React.FC<DisciplineAnnouncementsBoxProps> = ({
  disciplines,
  discipline,
  canCreate = false,
  onAnnouncementCreated,
  commentCounts = {},
  personalNotesMap = {},
  onOpenDrawer,
  onAnnouncementsLoaded,
  variant = 'main',
  id,
  className,
}) => {
  const navigate = useNavigate();
  const { user, userProfile } = useAuth();
  const isSingleMode = Boolean(discipline);

  const [announcements, setAnnouncements] = useState<DisciplineAnnouncement[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pendingKeys, setPendingKeys] = useState<Record<string, boolean>>({});

  const [isCreating, setIsCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newPriority, setNewPriority] = useState<'normal' | 'important'>('normal');
  const [submitting, setSubmitting] = useState(false);

  const [selectedAnnouncement, setSelectedAnnouncement] = useState<DisciplineAnnouncement | null>(null);
  const [drawerAnnouncement, setDrawerAnnouncement] = useState<{
    ann: DisciplineAnnouncement;
    tab: 'comments' | 'note';
  } | null>(null);

  const targetList = useMemo(() => {
    if (discipline) return [discipline];
    return disciplines || [];
  }, [discipline, disciplines]);

  const targetKey = useMemo(
    () => targetList.map((d) => d.id).sort().join(','),
    [targetList]
  );

  const fetchAnnouncements = async (silent = false) => {
    if (!targetList.length) {
      setAnnouncements([]);
      onAnnouncementsLoaded?.([]);
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    else setRefreshing(true);

    try {
      const data =
        isSingleMode && discipline
          ? await DisciplineService.getAnnouncements(discipline)
          : await DisciplineService.getAggregatedAnnouncements(targetList);
      setAnnouncements(data);
      onAnnouncementsLoaded?.(data);
    } catch (error) {
      console.error('[DisciplineAnnouncementsBox] Error loading:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchAnnouncements(false);
  }, [targetKey]);

  const handleToggleReaction = async (
    ann: DisciplineAnnouncement,
    reactionKey: 'like' | 'understood'
  ) => {
    if (!user?.uid) return;
    const lockKey = `${ann.id}:${reactionKey}`;
    if (pendingKeys[lockKey]) return;

    const prevReactions = (((ann as any).reactions || {}) as Record<string, string[]>);
    const prevList = Array.isArray(prevReactions[reactionKey]) ? prevReactions[reactionKey] : [];
    const exists = prevList.includes(user.uid);
    const optimisticReactions = {
      ...prevReactions,
      [reactionKey]: exists
        ? prevList.filter((uid) => uid !== user.uid)
        : [...prevList, user.uid],
    };

    setPendingKeys((p) => ({ ...p, [lockKey]: true }));
    setAnnouncements((prev) =>
      prev.map((a) => (a.id === ann.id ? ({ ...a, reactions: optimisticReactions } as any) : a))
    );
    setSelectedAnnouncement((prev) =>
      prev && prev.id === ann.id ? ({ ...prev, reactions: optimisticReactions } as any) : prev
    );

    try {
      const updated = await DisciplineService.toggleAnnouncementReaction(
        ann.disciplineId,
        ann.id,
        user.uid,
        reactionKey
      );
      setAnnouncements((prev) =>
        prev.map((a) => (a.id === ann.id ? ({ ...a, reactions: updated } as any) : a))
      );
      setSelectedAnnouncement((prev) =>
        prev && prev.id === ann.id ? ({ ...prev, reactions: updated } as any) : prev
      );
    } catch {
      // Rollback visual em caso de falha no Firebase
      setAnnouncements((prev) =>
        prev.map((a) => (a.id === ann.id ? ({ ...a, reactions: prevReactions } as any) : a))
      );
      setSelectedAnnouncement((prev) =>
        prev && prev.id === ann.id ? ({ ...prev, reactions: prevReactions } as any) : prev
      );
      toast.error('Não foi possível registrar sua reação.');
    } finally {
      setPendingKeys((p) => {
        const next = { ...p };
        delete next[lockKey];
        return next;
      });
    }
  };

  const handlePublish = async () => {
    if (!discipline || !user || !newContent.trim() || submitting) return;
    setSubmitting(true);
    try {
      const authorName =
        userProfile?.fullName ||
        userProfile?.name ||
        user.displayName ||
        discipline.teacherName ||
        'Professor(a)';
      const authorAvatar = resolveUserAvatar(
        userProfile?.photoURL || user.photoURL || discipline.teacherAvatar,
        authorName
      );

      const created = await DisciplineService.addAnnouncement(discipline, {
        authorId: user.uid,
        authorName,
        authorAvatar,
        authorRole: 'Professor',
        title: newTitle.trim() || undefined,
        content: newContent.trim(),
        priority: newPriority,
      });

      const nextList = [created, ...announcements];
      setAnnouncements(nextList);
      onAnnouncementsLoaded?.(nextList);
      setNewTitle('');
      setNewContent('');
      setNewPriority('normal');
      setIsCreating(false);
      toast.success('Aviso publicado para a turma.');
      onAnnouncementCreated?.();
    } catch (error) {
      console.error('[DisciplineAnnouncementsBox] Error publishing:', error);
      toast.error('Não foi possível publicar o aviso.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (ann: DisciplineAnnouncement) => {
    try {
      await DisciplineService.deleteAnnouncement(ann.disciplineId, ann.id);
      const nextList = announcements.filter((a) => a.id !== ann.id);
      setAnnouncements(nextList);
      onAnnouncementsLoaded?.(nextList);
      setSelectedAnnouncement(null);
      toast.success('Aviso removido.');
    } catch (error) {
      console.error('[DisciplineAnnouncementsBox] Error deleting:', error);
      toast.error('Erro ao remover aviso.');
    }
  };

  const openContextualDrawer = (ann: DisciplineAnnouncement, tab: 'comments' | 'note') => {
    if (onOpenDrawer) {
      onOpenDrawer(ann, tab);
    } else {
      setDrawerAnnouncement({ ann, tab });
    }
  };

  const isOverlayOpen = isCreating || Boolean(selectedAnnouncement);
  const { containerRef, mobileExpandedStyle } = useMobileExpandFocus<HTMLDivElement>(
    isOverlayOpen,
    { expandedHeight: 'min(76dvh, 580px)' }
  );

  // Modo individual na página de disciplina: usa DisciplineCarousel + DisciplineSocialCard
  if (isSingleMode) {
    return (
      <div className={`relative flex flex-col ${className || ''}`}>
        <DisciplineCarousel
          id={id}
          title="Avisos"
          subtitle="comunicados oficiais da turma"
          count={announcements.length}
          loading={loading}
          itemCount={announcements.length}
          variant={variant}
          defaultViewMode="list"
          className="h-full"
          canAdd={canCreate}
          addLabel="Publicar novo aviso"
          onAdd={() => setIsCreating((v) => !v)}
          emptyIcon={<Megaphone size={18} strokeWidth={1.7} />}
          emptyTitle="Nenhum aviso publicado"
          emptyDescription={
            canCreate
              ? 'Toque no botão + acima para enviar um comunicado oficial à turma.'
              : 'Comunicados oficiais do professor aparecerão aqui.'
          }
          headerRightExtra={
            <button
              type="button"
              onClick={() => fetchAnnouncements(true)}
              disabled={refreshing}
              aria-label="Atualizar avisos"
              title="Atualizar avisos"
              className={`w-8 h-8 rounded-full bg-white/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 border border-slate-200/75 dark:border-white/10 flex items-center justify-center transition-all active:scale-95 ${DISCIPLINE_UI.FOCUS_RING}`}
            >
              <RefreshCw size={13.5} strokeWidth={1.9} className={refreshing ? 'animate-spin' : ''} />
            </button>
          }
          topSlot={
            isCreating && canCreate ? (
              <div className="mx-4 mb-3 p-3.5 rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-white/10 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#006c55] dark:text-emerald-400">
                    Novo comunicado oficial
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsCreating(false)}
                    aria-label="Cancelar novo aviso"
                    className="w-7 h-7 rounded-full bg-slate-100 dark:bg-white/10 text-slate-500 flex items-center justify-center"
                  >
                    <X size={13} />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'normal', label: 'Comunicado' },
                    { id: 'important', label: 'Importante' },
                  ].map((p) => (
                    <button
                      type="button"
                      key={p.id}
                      aria-pressed={newPriority === p.id}
                      onClick={() => setNewPriority(p.id as any)}
                      className={`min-h-[36px] rounded-xl border text-[11.5px] font-semibold transition-all ${
                        newPriority === p.id
                          ? p.id === 'important'
                            ? 'bg-amber-500/15 border-amber-400 text-amber-700 dark:text-amber-300'
                            : 'bg-[#006c55]/15 border-[#006c55] text-[#006c55] dark:text-emerald-300'
                          : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200/70 dark:border-white/10 text-slate-500'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Assunto do aviso (opcional)"
                  className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-[16px] text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-[#006c55]"
                />

                <textarea
                  rows={3}
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  placeholder="Escreva o aviso para a turma..."
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-[16px] text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-[#006c55] resize-none"
                />

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsCreating(false)}
                    className="h-9 px-3.5 rounded-full text-xs font-semibold text-slate-500 hover:text-slate-800"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handlePublish}
                    disabled={!newContent.trim() || submitting}
                    className="h-9 px-4 rounded-full bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45"
                  >
                    {submitting ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                    <span>Publicar Aviso</span>
                  </button>
                </div>
              </div>
            ) : undefined
          }
        >
          {(viewMode) =>
            announcements.map((ann) => {
              const isImportant = ann.priority === 'important';
              const reactions = (((ann as any).reactions || {}) as Record<string, string[]>);
              const acks = reactions.understood || [];
              const commentsQty = commentCounts[ann.id] || 0;
              const personal = personalNotesMap[ann.id];

              return (
                <DisciplineSocialCard
                  key={ann.id}
                  variant={variant}
                  viewMode={viewMode}
                  officialAccent={isImportant ? 'amber' : 'emerald'}
                  leading={
                    <img
                      src={resolveUserAvatar(ann.authorAvatar, ann.authorName)}
                      alt={ann.authorName}
                      className="w-8 h-8 rounded-full object-cover border border-white dark:border-slate-700"
                    />
                  }
                  metaTop={ann.authorName}
                  metaSub={`Comunicado oficial · ${formatDateBadge(ann.createdAt)}`}
                  statusLabel={isImportant ? 'Importante' : 'Oficial'}
                  statusTone={isImportant ? 'amber' : 'emerald'}
                  title={ann.title || 'Comunicado da disciplina'}
                  description={ann.content}
                  participationSummary={buildParticipationSummary({
                    currentUid: user?.uid,
                    acks,
                    commentCount: commentsQty,
                  })}
                  personalStatus={personal?.studyStatus}
                  hasPersonalNote={Boolean(personal?.hasNote)}
                  onOpenDetails={() => openContextualDrawer(ann, 'comments')}
                  actions={{
                    acknowledge: {
                      label: 'Ciente',
                      count: acks.length,
                      active: Boolean(user?.uid && acks.includes(user.uid)),
                      loading: Boolean(pendingKeys[`${ann.id}:understood`]),
                      onClick: () => handleToggleReaction(ann, 'understood'),
                    },
                    comment: {
                      count: commentsQty,
                      onClick: () => openContextualDrawer(ann, 'comments'),
                    },
                    share: {
                      onClick: () => {
                        const text = `[${ann.disciplineName}] ${ann.title ? `${ann.title}: ` : ''}${ann.content}`;
                        navigator.clipboard
                          ?.writeText(text)
                          .then(() => toast.success('Aviso copiado para compartilhar.'))
                          .catch(() => toast.error('Não foi possível copiar o aviso.'));
                      },
                    },
                  }}
                />
              );
            })
          }
        </DisciplineCarousel>

        {/* Modal de detalhes do aviso oficial */}
        <AnimatePresence>
          {selectedAnnouncement && (
            <div
              className="fixed inset-0 z-[115] bg-slate-950/50 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
              onClick={() => setSelectedAnnouncement(null)}
            >
              <motion.div
                role="dialog"
                aria-modal="true"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 16 }}
                className="w-full sm:max-w-lg bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-t-[28px] sm:rounded-[28px] border border-white/50 dark:border-white/10 shadow-2xl p-5 space-y-4 max-h-[86dvh] overflow-y-auto"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-white/10">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={resolveUserAvatar(
                        selectedAnnouncement.authorAvatar,
                        selectedAnnouncement.authorName
                      )}
                      alt={selectedAnnouncement.authorName}
                      className="w-9 h-9 rounded-full object-cover border border-white dark:border-slate-700 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">
                        {selectedAnnouncement.authorName}
                      </p>
                      <p className="text-[10.5px] font-medium text-[#006c55] dark:text-emerald-400 truncate">
                        {selectedAnnouncement.disciplineName} · {formatDateBadge(selectedAnnouncement.createdAt)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Fechar detalhes do aviso"
                    onClick={() => setSelectedAnnouncement(null)}
                    className="w-9 h-9 rounded-full bg-slate-100 dark:bg-white/10 text-slate-500 flex items-center justify-center shrink-0"
                  >
                    <X size={16} />
                  </button>
                </div>

                {selectedAnnouncement.priority === 'important' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-700 dark:text-amber-300 text-[10px] font-semibold">
                    <AlertCircle size={11} /> Aviso Importante
                  </span>
                )}

                {selectedAnnouncement.title && (
                  <h4 className="text-[16px] font-semibold text-slate-900 dark:text-white leading-snug">
                    {selectedAnnouncement.title}
                  </h4>
                )}

                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-white/10 text-[13px] text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                  {selectedAnnouncement.content}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {(() => {
                    const rx = (((selectedAnnouncement as any).reactions || {}) as Record<string, string[]>);
                    const likes = rx.like || [];
                    const acks = rx.understood || [];
                    const liked = Boolean(user?.uid && likes.includes(user.uid));
                    const acked = Boolean(user?.uid && acks.includes(user.uid));
                    return (
                      <>
                        <button
                          type="button"
                          aria-pressed={liked}
                          onClick={() => handleToggleReaction(selectedAnnouncement, 'like')}
                          className={`min-h-[36px] px-3 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-all ${
                            liked
                              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-400/40'
                              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <Heart size={13} fill={liked ? 'currentColor' : 'none'} />
                          <span>Curtir</span>
                          {likes.length > 0 && <span className="tabular-nums">({likes.length})</span>}
                        </button>
                        <button
                          type="button"
                          aria-pressed={acked}
                          onClick={() => handleToggleReaction(selectedAnnouncement, 'understood')}
                          className={`min-h-[36px] px-3 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-all ${
                            acked
                              ? 'bg-[#006c55] text-white border-[#006c55]'
                              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <CheckCircle2 size={13} />
                          <span>Ciente</span>
                          {acks.length > 0 && <span className="tabular-nums">({acks.length})</span>}
                        </button>
                      </>
                    );
                  })()}

                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedAnnouncement;
                      setSelectedAnnouncement(null);
                      openContextualDrawer(target, 'comments');
                    }}
                    className="min-h-[36px] px-3 rounded-full bg-[#006c55]/10 text-[#006c55] dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1.5 hover:bg-[#006c55]/20 transition-colors"
                  >
                    <MessageCircle size={13} />
                    Responder / Nota
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const text = `[${selectedAnnouncement.disciplineName}] ${
                        selectedAnnouncement.title ? `${selectedAnnouncement.title}: ` : ''
                      }${selectedAnnouncement.content}`;
                      navigator.clipboard
                        ?.writeText(text)
                        .then(() => toast.success('Aviso copiado para compartilhar.'))
                        .catch(() => toast.error('Não foi possível copiar o aviso.'));
                    }}
                    className="min-h-[36px] px-3 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-semibold inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    <Share2 size={13} />
                    Compartilhar
                  </button>
                </div>

                {user?.uid === selectedAnnouncement.authorId && (
                  <div className="pt-2 border-t border-slate-200/70 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => handleDelete(selectedAnnouncement)}
                      className="w-full h-10 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200/70 dark:border-rose-400/25 text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all"
                    >
                      <Trash2 size={14} />
                      <span>Excluir Aviso</span>
                    </button>
                  </div>
                )}
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {drawerAnnouncement && (
          <ItemInteractionDrawer
            disciplineId={drawerAnnouncement.ann.disciplineId}
            itemId={drawerAnnouncement.ann.id}
            itemType="announcement"
            itemTitle={
              drawerAnnouncement.ann.title || drawerAnnouncement.ann.content.slice(0, 60)
            }
            initialTab={drawerAnnouncement.tab}
            isTeacher={canCreate}
            onClose={() => setDrawerAnnouncement(null)}
          />
        )}
      </div>
    );
  }

  // Modo agregado na página geral de Disciplinas (preservado)
  return (
    <div
      ref={containerRef}
      style={mobileExpandedStyle}
      className={`w-full flex flex-col liquid-glass rounded-[24px] overflow-hidden shadow-2xl relative border border-white/40 dark:border-white/10 transition-[height] duration-300 ease-out ${
        className || 'h-[320px]'
      }`}
    >
      <div className="flex flex-col px-3 pt-3 pb-2 flex-shrink-0 z-10 border-b border-slate-200/60 dark:border-white/10">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col min-w-0">
            <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none truncate">
              Avisos
            </h2>
            <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1 truncate">
              mural das disciplinas
            </span>
          </div>

          <button
            type="button"
            onClick={() => fetchAnnouncements(true)}
            disabled={refreshing}
            aria-label="Atualizar avisos"
            className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 border border-slate-200/70 dark:border-white/10 shadow-sm active:scale-95 flex items-center justify-center transition-all"
            title="Atualizar avisos"
          >
            <RefreshCw size={14} strokeWidth={1.75} className={refreshing ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto no-scrollbar p-2.5 space-y-2">
        {loading ? (
          <div className="space-y-2">
            {[1, 2].map((i) => (
              <div key={i} className="p-3 rounded-2xl bg-white/60 dark:bg-white/5 animate-pulse space-y-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700" />
                  <div className="space-y-1 flex-1">
                    <div className="h-3 w-28 bg-slate-200 dark:bg-slate-700 rounded" />
                    <div className="h-2 w-20 bg-slate-200/70 dark:bg-slate-800 rounded" />
                  </div>
                </div>
                <div className="h-2.5 w-full bg-slate-200/70 dark:bg-slate-800 rounded" />
              </div>
            ))}
          </div>
        ) : announcements.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8">
            <div className="w-11 h-11 rounded-2xl bg-white/80 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 flex items-center justify-center mb-2.5 text-[#006c55] dark:text-emerald-400">
              <Megaphone size={18} strokeWidth={1.6} />
            </div>
            <p className="text-[12px] font-semibold text-slate-700 dark:text-slate-200">
              Nenhum aviso publicado
            </p>
            <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-1 max-w-[200px]">
              Comunicados oficiais dos professores aparecerão aqui.
            </p>
          </div>
        ) : (
          announcements.map((ann) => {
            const isImportant = ann.priority === 'important';
            return (
              <button
                type="button"
                key={ann.id}
                onClick={() => setSelectedAnnouncement(ann)}
                className={`w-full text-left p-2.5 rounded-2xl bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-white/10 border-l-[3px] ${
                  isImportant
                    ? 'border-l-amber-500 dark:border-l-amber-400'
                    : 'border-l-[#006c55] dark:border-l-emerald-400'
                } shadow-sm hover:shadow-md transition-all`}
              >
                <div className="flex items-center gap-2 mb-1.5">
                  <img
                    src={resolveUserAvatar(ann.authorAvatar, ann.authorName)}
                    alt={ann.authorName}
                    className="w-7 h-7 rounded-full object-cover border border-slate-200/80 dark:border-white/15 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1.5">
                      <h4 className="text-[12px] font-semibold text-slate-900 dark:text-white truncate leading-tight">
                        {ann.authorName}
                      </h4>
                      <span className="text-[9.5px] font-medium text-slate-400 tabular-nums shrink-0">
                        {formatDateBadge(ann.createdAt)}
                      </span>
                    </div>
                    <p className="text-[10px] font-medium text-[#006c55] dark:text-emerald-400 truncate leading-tight mt-0.5">
                      {ann.disciplineName}
                    </p>
                  </div>
                </div>
                {ann.title && (
                  <p className="text-[11.5px] font-semibold text-slate-800 dark:text-slate-100 line-clamp-1 mb-0.5">
                    {ann.title}
                  </p>
                )}
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                  {ann.content}
                </p>
              </button>
            );
          })
        )}
      </div>

      <AnimatePresence>
        {selectedAnnouncement && (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 14 }}
            className="absolute inset-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl p-3.5 flex flex-col"
          >
            <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-200/70 dark:border-white/10">
              <div className="min-w-0">
                <p className="text-[12px] font-semibold text-slate-900 dark:text-white truncate">
                  {selectedAnnouncement.authorName}
                </p>
                <p className="text-[10px] font-medium text-[#006c55] dark:text-emerald-400 truncate">
                  {selectedAnnouncement.disciplineName}
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar aviso"
                onClick={() => setSelectedAnnouncement(null)}
                className="w-7 h-7 rounded-full bg-slate-100 dark:bg-white/10 text-slate-500 flex items-center justify-center shrink-0"
              >
                <X size={14} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto no-scrollbar space-y-2">
              {selectedAnnouncement.title && (
                <h4 className="text-[14px] font-semibold text-slate-900 dark:text-white">
                  {selectedAnnouncement.title}
                </h4>
              )}
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-white/10 text-[12.5px] text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                {selectedAnnouncement.content}
              </div>
            </div>
            <div className="pt-2.5 mt-2 border-t border-slate-200/70 dark:border-white/10">
              <button
                type="button"
                onClick={() => {
                  const targetId = selectedAnnouncement.disciplineId;
                  setSelectedAnnouncement(null);
                  navigate(`/disciplinas/${targetId}`);
                }}
                className="w-full h-9 rounded-xl bg-[#006c55] hover:bg-[#005a46] text-white text-[12px] font-semibold flex items-center justify-center gap-1.5"
              >
                <span>Abrir Disciplina</span>
                <ArrowUpRight size={14} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default DisciplineAnnouncementsBox;
