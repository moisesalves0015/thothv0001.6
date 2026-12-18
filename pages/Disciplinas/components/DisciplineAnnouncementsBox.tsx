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
  ThumbsUp,
  Star,
  HelpCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { Discipline, DisciplineAnnouncement } from '../../../types';
import { DisciplineService } from '../../../modules/discipline/discipline.service';
import { useAuth } from '../../../contexts/AuthContext';
import { useMobileExpandFocus } from '../../../hooks/useMobileExpandFocus';
import ItemInteractionDrawer from './ItemInteractionDrawer';

interface DisciplineAnnouncementsBoxProps {
  /** Lista de disciplinas (modo página geral agregada) */
  disciplines?: Discipline[];
  /** Disciplina única (modo página individual) */
  discipline?: Discipline | null;
  /** Permite publicar novos avisos (ex: professor da disciplina) */
  canCreate?: boolean;
  /** Callback opcional após publicar um aviso (para atualizar lembretes automáticos) */
  onAnnouncementCreated?: () => void;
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
  className,
}) => {
  const navigate = useNavigate();
  const { user, userProfile } = useAuth();
  const isSingleMode = Boolean(discipline);

  const [announcements, setAnnouncements] = useState<DisciplineAnnouncement[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [isCreating, setIsCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newPriority, setNewPriority] = useState<'normal' | 'important'>('normal');
  const [submitting, setSubmitting] = useState(false);

  const [selectedAnnouncement, setSelectedAnnouncement] = useState<DisciplineAnnouncement | null>(null);
  const [drawerAnnouncement, setDrawerAnnouncement] = useState<DisciplineAnnouncement | null>(null);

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
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    else setRefreshing(true);

    try {
      const data = isSingleMode && discipline
        ? await DisciplineService.getAnnouncements(discipline)
        : await DisciplineService.getAggregatedAnnouncements(targetList);
      setAnnouncements(data);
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

  const handlePublish = async () => {
    if (!discipline || !user || !newContent.trim() || submitting) return;
    setSubmitting(true);
    try {
      const authorName =
        userProfile?.fullName || userProfile?.name || user.displayName || discipline.teacherName || 'Professor(a)';
      const authorAvatar =
        user.photoURL || discipline.teacherAvatar || `https://api.dicebear.com/7.x/initials/svg?seed=${authorName}`;

      const created = await DisciplineService.addAnnouncement(discipline, {
        authorId: user.uid,
        authorName,
        authorAvatar,
        authorRole: 'Responsável',
        title: newTitle.trim() || undefined,
        content: newContent.trim(),
        priority: newPriority,
      });

      setAnnouncements((prev) => [created, ...prev]);
      setNewTitle('');
      setNewContent('');
      setNewPriority('normal');
      setIsCreating(false);
      toast.success('Aviso publicado para a turma!');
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
      setAnnouncements((prev) => prev.filter((a) => a.id !== ann.id));
      setSelectedAnnouncement(null);
      toast.success('Aviso removido.');
    } catch (error) {
      console.error('[DisciplineAnnouncementsBox] Error deleting:', error);
      toast.error('Erro ao remover aviso.');
    }
  };

  const isOverlayOpen = isCreating || Boolean(selectedAnnouncement);
  const { containerRef, mobileExpandedStyle } = useMobileExpandFocus<HTMLDivElement>(
    isOverlayOpen,
    { expandedHeight: 'min(76dvh, 580px)' }
  );

  return (
    <div
      ref={containerRef}
      style={mobileExpandedStyle}
      className={`w-full flex flex-col liquid-glass rounded-[24px] overflow-hidden shadow-2xl relative border border-white/40 dark:border-white/10 transition-[height] duration-300 ease-out ${
        className || 'h-[320px]'
      }`}
    >
      {/* Header Padronizado estilo Home */}
      <div className="flex flex-col px-3 pt-3 pb-2 flex-shrink-0 z-10 border-b border-slate-200/60 dark:border-white/10">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col min-w-0">
            <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none truncate">
              Avisos
            </h2>
            <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1 truncate">
              {isSingleMode ? 'comunicados da turma' : 'mural das disciplinas'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => fetchAnnouncements(true)}
              disabled={refreshing}
              className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 border border-slate-200/70 dark:border-white/10 shadow-sm active:scale-95 flex items-center justify-center transition-all"
              title="Atualizar avisos"
            >
              <RefreshCw size={14} strokeWidth={1.75} className={refreshing ? 'animate-spin' : ''} />
            </button>

            {canCreate && isSingleMode && (
              <button
                type="button"
                onClick={() => setIsCreating(true)}
                className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 border border-slate-200/70 dark:border-white/10 shadow-sm active:scale-95 flex items-center justify-center transition-all"
                title="Publicar novo aviso"
              >
                <Plus size={16} strokeWidth={1.75} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Lista de Avisos (cards com barra esmeralda lateral como no exemplo anexado) */}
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
              {canCreate && isSingleMode
                ? 'Toque no botão + acima para enviar um comunicado à turma.'
                : 'Comunicados oficiais dos professores aparecerão aqui.'}
            </p>
          </div>
        ) : isSingleMode ? (
          <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar py-1 px-0.5">
            {announcements.map((ann) => {
              const isImportant = ann.priority === 'important';
              const reactions = ((ann as any).reactions || {}) as Record<string, string[]>;
              const understood = reactions.understood || [];
              const isUnderstood = Boolean(user?.uid && understood.includes(user.uid));
              return (
                <article
                  key={ann.id}
                  onClick={() => setSelectedAnnouncement(ann)}
                  className="thoth-card-surface select-none flex-shrink-0 snap-center sm:snap-start w-[min(80vw,272px)] sm:w-[272px] min-h-[178px] flex flex-col justify-between bg-white/95 dark:bg-slate-800/95 backdrop-blur-xl rounded-[22px] p-3.5 border border-slate-200/70 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 transition-all cursor-pointer"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <img
                          src={
                            ann.authorAvatar ||
                            `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(ann.authorName)}`
                          }
                          alt={ann.authorName}
                          className="w-8 h-8 rounded-full object-cover border border-white dark:border-slate-700 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <h4 className="text-[11.5px] font-semibold text-slate-800 dark:text-slate-100 truncate leading-tight">
                            {ann.authorName}
                          </h4>
                          <p className="text-[10px] font-medium text-slate-400 dark:text-slate-500 tabular-nums mt-0.5">
                            {formatDateBadge(ann.createdAt)}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[9.5px] font-semibold shrink-0 ${
                          isImportant
                            ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20'
                            : 'bg-[#006c55]/10 text-[#006c55] dark:text-emerald-300 border-[#006c55]/20'
                        }`}
                      >
                        {isImportant ? 'Importante' : 'Aviso'}
                      </span>
                    </div>

                    <div className="space-y-1">
                      {ann.title && (
                        <h5 className="text-[13.5px] font-semibold text-slate-900 dark:text-white tracking-[-0.01em] leading-snug line-clamp-1">
                          {ann.title}
                        </h5>
                      )}
                      <p className="text-[12px] text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                        {ann.content}
                      </p>
                    </div>
                  </div>

                  {/* Dock flutuante único padronizado com o PostCard */}
                  <div className="flex items-center justify-between pt-2.5 mt-2.5 border-t border-slate-100 dark:border-white/10">
                    <div className="inline-flex items-center gap-2.5 px-3 py-1 rounded-full bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/60 dark:border-white/10">
                      <button
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          if (!user?.uid) return;
                          try {
                            const updated = await DisciplineService.toggleAnnouncementReaction(
                              ann.disciplineId,
                              ann.id,
                              user.uid,
                              'understood'
                            );
                            setAnnouncements((prev) =>
                              prev.map((a) => (a.id === ann.id ? ({ ...a, reactions: updated } as any) : a))
                            );
                          } catch {
                            toast.error('Erro ao reagir ao aviso.');
                          }
                        }}
                        className={`flex items-center gap-1.5 transition-colors ${
                          isUnderstood
                            ? 'text-[#006c55] dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400 hover:text-[#006c55]'
                        }`}
                        title="Confirmar que entendeu"
                      >
                        <ThumbsUp size={13.5} strokeWidth={2.1} fill={isUnderstood ? 'currentColor' : 'none'} />
                        <span className="text-[11px] font-semibold tabular-nums">
                          {understood.length > 0 ? understood.length : 'Ciente'}
                        </span>
                      </button>
                      <span className="w-px h-3 bg-slate-200/90 dark:bg-white/10" />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDrawerAnnouncement(ann);
                        }}
                        className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 hover:text-[#006c55] dark:hover:text-emerald-400 transition-colors"
                        title="Comentar aviso"
                      >
                        <MessageCircle size={14} strokeWidth={2.1} />
                        <span className="text-[11px] font-semibold">Comentar</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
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
                } shadow-sm hover:shadow-md hover:border-slate-300 dark:hover:border-white/20 transition-all group`}
              >
                <div className="flex items-center gap-2 mb-1.5">
                  <img
                    src={
                      ann.authorAvatar ||
                      `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(ann.authorName)}`
                    }
                    alt={ann.authorName}
                    className="w-7 h-7 rounded-full object-cover border border-slate-200/80 dark:border-white/15 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1.5">
                      <h4 className="text-[12px] font-semibold text-slate-900 dark:text-white truncate leading-tight">
                        {ann.authorName}
                      </h4>
                      <span className="text-[9.5px] font-medium text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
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

      {/* Overlay: Novo Aviso (Professor) */}
      <AnimatePresence>
        {isCreating && (
          <motion.div
            initial={{ opacity: 0, x: 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 18 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className="absolute inset-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl p-3.5 flex flex-col"
          >
            <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-200/70 dark:border-white/10">
              <div className="flex flex-col">
                <h3 className="text-[14.5px] font-semibold text-slate-900 dark:text-white tracking-[-0.015em] leading-tight">
                  Novo Aviso
                </h3>
                <span className="text-[9.5px] uppercase tracking-[0.18em] font-medium text-[#006c55] dark:text-emerald-400 mt-0.5">
                  comunicado para a turma
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="w-7 h-7 rounded-full bg-slate-100/90 dark:bg-white/10 text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center"
              >
                <X size={14} strokeWidth={1.75} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto no-scrollbar space-y-2.5 pb-1">
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: 'normal', label: 'Comunicado' },
                  { id: 'important', label: 'Importante' },
                ].map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    onClick={() => setNewPriority(p.id as any)}
                    className={`h-8 rounded-xl border text-[11px] font-semibold transition-all ${
                      newPriority === p.id
                        ? p.id === 'important'
                          ? 'bg-amber-50 dark:bg-amber-500/20 border-amber-400 text-amber-700 dark:text-amber-300'
                          : 'bg-emerald-50 dark:bg-emerald-500/20 border-[#006c55] dark:border-emerald-400 text-[#006c55] dark:text-emerald-300'
                        : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200/70 dark:border-white/10 text-slate-500 dark:text-slate-400'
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
                placeholder="Assunto (opcional)"
                className="w-full h-10 px-3 rounded-xl bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-white/10 text-[16px] font-medium text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-[#006c55] dark:focus:border-emerald-400"
              />

              <textarea
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                placeholder="Escreva o aviso para os alunos..."
                className="w-full h-24 p-3 rounded-xl bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-white/10 text-[16px] text-slate-800 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:border-[#006c55] dark:focus:border-emerald-400 resize-none"
              />
            </div>

            <div className="pt-2.5 mt-2 border-t border-slate-200/70 dark:border-white/10 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 text-[11.5px] font-medium"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handlePublish}
                disabled={!newContent.trim() || submitting}
                className="flex-1 h-9 rounded-xl bg-[#006c55] hover:bg-[#005a46] dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 text-[12px] font-semibold flex items-center justify-center gap-1.5 disabled:opacity-45"
              >
                {submitting ? <Loader2 size={14} className="animate-spin" /> : <Send size={13} strokeWidth={1.75} />}
                <span>Publicar Aviso</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Overlay: Detalhe do Aviso */}
      <AnimatePresence>
        {selectedAnnouncement && (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 14 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className="absolute inset-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl p-3.5 flex flex-col"
          >
            <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-200/70 dark:border-white/10">
              <div className="flex items-center gap-2 min-w-0">
                <img
                  src={
                    selectedAnnouncement.authorAvatar ||
                    `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(selectedAnnouncement.authorName)}`
                  }
                  alt={selectedAnnouncement.authorName}
                  className="w-7 h-7 rounded-full object-cover border border-slate-200/80 dark:border-white/15 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-[12px] font-semibold text-slate-900 dark:text-white truncate leading-tight">
                    {selectedAnnouncement.authorName}
                  </p>
                  <p className="text-[10px] font-medium text-[#006c55] dark:text-emerald-400 truncate">
                    {selectedAnnouncement.disciplineName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAnnouncement(null)}
                className="w-7 h-7 rounded-full bg-slate-100/90 dark:bg-white/10 text-slate-500 dark:text-slate-300 flex items-center justify-center shrink-0"
              >
                <X size={14} strokeWidth={1.75} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto no-scrollbar space-y-2">
              {selectedAnnouncement.priority === 'important' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/20 border border-amber-200/70 dark:border-amber-400/25 text-amber-700 dark:text-amber-300 text-[9.5px] font-semibold">
                  <AlertCircle size={10} /> Aviso Importante
                </span>
              )}

              {selectedAnnouncement.title && (
                <h4 className="text-[14.5px] font-semibold text-slate-900 dark:text-white leading-snug">
                  {selectedAnnouncement.title}
                </h4>
              )}

              <div className="p-3 rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/70 dark:border-white/10 text-[12.5px] text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                {selectedAnnouncement.content}
              </div>

              {/* Reações rápidas + Compartilhar + Responder/Nota Privada */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {(
                  [
                    { key: 'understood', label: 'Entendi', icon: ThumbsUp },
                    { key: 'important', label: 'Importante', icon: Star },
                    { key: 'question', label: 'Dúvida', icon: HelpCircle },
                  ] as const
                ).map((rx) => {
                  const list: string[] = ((selectedAnnouncement as any).reactions?.[rx.key]) || [];
                  const active = Boolean(user?.uid && list.includes(user.uid));
                  return (
                    <button
                      key={rx.key}
                      type="button"
                      onClick={async () => {
                        if (!user?.uid) return;
                        try {
                          const updated = await DisciplineService.toggleAnnouncementReaction(
                            selectedAnnouncement.disciplineId,
                            selectedAnnouncement.id,
                            user.uid,
                            rx.key
                          );
                          setSelectedAnnouncement((prev) =>
                            prev ? ({ ...prev, reactions: updated } as any) : prev
                          );
                          setAnnouncements((prev) =>
                            prev.map((a) =>
                              a.id === selectedAnnouncement.id ? ({ ...a, reactions: updated } as any) : a
                            )
                          );
                        } catch {
                          toast.error('Erro ao registrar reação.');
                        }
                      }}
                      className={`h-7 px-2.5 rounded-lg border text-[10.5px] font-semibold inline-flex items-center gap-1 transition-all ${
                        active
                          ? 'bg-[#006c55] text-white border-[#006c55]'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#006c55]/50'
                      }`}
                    >
                      <rx.icon size={11} />
                      <span>{rx.label}</span>
                      {list.length > 0 && <span className="tabular-nums opacity-85">({list.length})</span>}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setDrawerAnnouncement(selectedAnnouncement)}
                  className="h-7 px-2.5 rounded-lg bg-[#006c55]/10 text-[#006c55] dark:text-emerald-300 text-[10.5px] font-semibold inline-flex items-center gap-1 hover:bg-[#006c55]/20 transition-colors"
                >
                  <MessageCircle size={11} />
                  Responder / Nota
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const text = `[${selectedAnnouncement.disciplineName}] ${selectedAnnouncement.title ? `${selectedAnnouncement.title}: ` : ''}${selectedAnnouncement.content}`;
                    navigator.clipboard?.writeText(text).then(() => {
                      toast.success('Aviso copiado para compartilhar!');
                    }).catch(() => {
                      toast.error('Não foi possível copiar o aviso.');
                    });
                  }}
                  className="h-7 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10.5px] font-semibold inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  <Share2 size={11} />
                  Compartilhar
                </button>
              </div>
            </div>

            <div className="pt-2.5 mt-2 border-t border-slate-200/70 dark:border-white/10 flex items-center gap-2">
              {!isSingleMode && (
                <button
                  type="button"
                  onClick={() => {
                    const targetId = selectedAnnouncement.disciplineId;
                    setSelectedAnnouncement(null);
                    navigate(`/disciplinas/${targetId}`);
                  }}
                  className="flex-1 h-9 rounded-xl bg-[#006c55] hover:bg-[#005a46] dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 text-[12px] font-semibold flex items-center justify-center gap-1.5"
                >
                  <span>Abrir Disciplina</span>
                  <ArrowUpRight size={14} strokeWidth={1.85} />
                </button>
              )}

              {user?.uid === selectedAnnouncement.authorId && (
                <button
                  type="button"
                  onClick={() => handleDelete(selectedAnnouncement)}
                  className={`h-9 ${isSingleMode ? 'w-full' : 'px-3'} rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200/70 dark:border-rose-400/25 text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white text-[11.5px] font-semibold flex items-center justify-center gap-1.5 transition-all`}
                >
                  <Trash2 size={13} strokeWidth={1.75} />
                  <span>Excluir Aviso</span>
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {drawerAnnouncement && (
        <ItemInteractionDrawer
          disciplineId={drawerAnnouncement.disciplineId}
          itemId={drawerAnnouncement.id}
          itemType="announcement"
          itemTitle={drawerAnnouncement.title || drawerAnnouncement.content.slice(0, 60)}
          isTeacher={canCreate}
          onClose={() => setDrawerAnnouncement(null)}
        />
      )}
    </div>
  );
};

export default DisciplineAnnouncementsBox;
