import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  LayoutGrid,
  LayoutList,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  NotebookPen,
  Paperclip,
  Pencil,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Author, DisciplineLesson, DisciplineMaterial } from '../../../types';
import { DisciplineService } from '../../../modules/discipline/discipline.service';
import { resolveUserAvatar } from '../../../modules/user/avatar.utils';
import { DISCIPLINE_UI, DisciplineViewMode, PersonalNoteSummary } from './discipline-ui.tokens';
import PersonalStudyBadge from './PersonalStudyBadge';
import SwipeableCard from '../../../components/shared/SwipeableCard';

interface LessonCommentRecord {
  id: string;
  itemId: string;
  itemType: string;
  authorId: string;
  authorName: string;
  authorRole?: string;
  text: string;
  createdAt: number;
  editedAt?: number;
  upvotes?: string[];
  downvotes?: string[];
}

interface LessonRoadmapBoxProps {
  disciplineId: string;
  lessons: DisciplineLesson[];
  materials: DisciplineMaterial[];
  members?: Author[];
  currentUser?: { uid: string; name: string; role?: string } | null;
  canManage: boolean;
  itemReactions: Record<string, Record<string, string[]>>;
  pendingReactions: Record<string, boolean>;
  commentCounts: Record<string, number>;
  personalNotesMap: Record<string, PersonalNoteSummary>;
  onToggleAck: (lessonId: string) => void;
  onOpenNote: (lesson: DisciplineLesson, index: number) => void;
  onOpenFilePreview?: (file: DisciplineMaterial) => void;
  onAddLesson: () => void;
  onCommentAdded: (lessonId: string) => void;
}

function parseDateParts(dateStr?: string): { day: string; month: string } {
  if (!dateStr) return { day: '—', month: 'DATA' };
  const parts = dateStr.split('/');
  if (parts.length >= 2) {
    const months = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
    const mIdx = Math.max(0, Math.min(11, parseInt(parts[1], 10) - 1));
    return { day: parts[0].padStart(2, '0'), month: months[mIdx] || parts[1] };
  }
  return { day: dateStr.slice(0, 2), month: 'AULA' };
}

/**
 * Roteiro de Aulas em 3 colunas (largura total 1005px) com prioridade para Lista Apple-style:
 * - Mostra data editorial, aula, arquivo vinculado, reações, nota privada e comentários expansíveis inline
 * - Comentários ordenados por relevância com votação ↑ / ↓ persistida no Firestore
 */
const LessonRoadmapBox: React.FC<LessonRoadmapBoxProps> = ({
  disciplineId,
  lessons,
  materials,
  members = [],
  currentUser,
  canManage,
  itemReactions,
  pendingReactions,
  commentCounts,
  personalNotesMap,
  onToggleAck,
  onOpenNote,
  onOpenFilePreview,
  onAddLesson,
  onCommentAdded,
}) => {
  const [viewMode, setViewMode] = useState<DisciplineViewMode>('list');
  const [swipedLessonId, setSwipedLessonId] = useState<string | null>(null);
  const [expandedLessonId, setExpandedLessonId] = useState<string | null>(null);
  const [commentsByLesson, setCommentsByLesson] = useState<Record<string, LessonCommentRecord[]>>({});
  const [loadingLessonId, setLoadingLessonId] = useState<string | null>(null);
  const [draftByLesson, setDraftByLesson] = useState<Record<string, string>>({});
  const [submittingLessonId, setSubmittingLessonId] = useState<string | null>(null);
  const [votingKey, setVotingKey] = useState<string | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const handleSaveCommentEdit = async (lessonId: string, commentId: string) => {
    const trimmed = editingCommentText.trim();
    if (!trimmed || savingEdit) return;
    setSavingEdit(true);
    try {
      const updated = await DisciplineService.updateItemComment(disciplineId, commentId, trimmed);
      setCommentsByLesson((prev) => ({
        ...prev,
        [lessonId]: (prev[lessonId] || []).map((c) =>
          c.id === commentId ? { ...c, text: updated.text, editedAt: updated.editedAt } : c
        ),
      }));
      setEditingCommentId(null);
      setEditingCommentText('');
      toast.success('Comentário atualizado.');
    } catch {
      toast.error('Não foi possível editar o comentário.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteComment = async (lessonId: string, commentId: string) => {
    try {
      await DisciplineService.deleteItemComment(disciplineId, commentId);
      setCommentsByLesson((prev) => ({
        ...prev,
        [lessonId]: (prev[lessonId] || []).filter((c) => c.id !== commentId),
      }));
      toast.success('Comentário removido.');
    } catch {
      toast.error('Não foi possível remover o comentário.');
    }
  };

  // Vincula materiais correspondentes à data ou título da aula (quando houver)
  const materialsByLessonId = useMemo(() => {
    const map: Record<string, DisciplineMaterial[]> = {};
    lessons.forEach((lesson) => {
      const lessonTitleLower = (lesson.title || '').toLowerCase();
      const matched = materials.filter(
        (m) =>
          (lesson.date && m.date === lesson.date) ||
          (lessonTitleLower.length >= 4 && (m.name || '').toLowerCase().includes(lessonTitleLower.slice(0, 10)))
      );
      map[lesson.id] = matched;
    });
    return map;
  }, [lessons, materials]);

  const toggleExpandComments = async (lessonId: string) => {
    if (expandedLessonId === lessonId) {
      setExpandedLessonId(null);
      return;
    }
    setExpandedLessonId(lessonId);
    if (!commentsByLesson[lessonId]) {
      setLoadingLessonId(lessonId);
      try {
        const list = await DisciplineService.getItemComments(disciplineId, lessonId);
        setCommentsByLesson((prev) => ({ ...prev, [lessonId]: list }));
      } catch {
        toast.error('Não foi possível carregar os comentários desta aula.');
      } finally {
        setLoadingLessonId(null);
      }
    }
  };

  const handlePostComment = async (lessonId: string) => {
    const text = (draftByLesson[lessonId] || '').trim();
    if (!currentUser || !text || submittingLessonId === lessonId) return;
    setSubmittingLessonId(lessonId);
    try {
      const created = await DisciplineService.addItemComment(disciplineId, {
        itemId: lessonId,
        itemType: 'lesson',
        authorId: currentUser.uid,
        authorName: currentUser.name,
        authorRole: currentUser.role,
        text,
      });
      setCommentsByLesson((prev) => ({
        ...prev,
        [lessonId]: [...(prev[lessonId] || []), created],
      }));
      setDraftByLesson((prev) => ({ ...prev, [lessonId]: '' }));
      onCommentAdded(lessonId);
    } catch {
      toast.error('Erro ao publicar comentário.');
    } finally {
      setSubmittingLessonId(null);
    }
  };

  const handleVoteComment = async (
    lessonId: string,
    commentId: string,
    direction: 'up' | 'down'
  ) => {
    if (!currentUser) return;
    const lock = `${commentId}:${direction}`;
    if (votingKey === lock) return;

    const currentList = commentsByLesson[lessonId] || [];
    const target = currentList.find((c) => c.id === commentId);
    if (!target) return;

    const prevUp = target.upvotes || [];
    const prevDown = target.downvotes || [];
    let nextUp = prevUp.filter((id) => id !== currentUser.uid);
    let nextDown = prevDown.filter((id) => id !== currentUser.uid);
    if (direction === 'up' && !prevUp.includes(currentUser.uid)) nextUp = [...nextUp, currentUser.uid];
    if (direction === 'down' && !prevDown.includes(currentUser.uid)) nextDown = [...nextDown, currentUser.uid];

    // Otimista
    setVotingKey(lock);
    setCommentsByLesson((prev) => ({
      ...prev,
      [lessonId]: (prev[lessonId] || []).map((c) =>
        c.id === commentId ? { ...c, upvotes: nextUp, downvotes: nextDown } : c
      ),
    }));

    try {
      const updated = await DisciplineService.voteItemComment(
        disciplineId,
        commentId,
        currentUser.uid,
        direction
      );
      setCommentsByLesson((prev) => ({
        ...prev,
        [lessonId]: (prev[lessonId] || []).map((c) =>
          c.id === commentId ? { ...c, upvotes: updated.upvotes, downvotes: updated.downvotes } : c
        ),
      }));
    } catch {
      setCommentsByLesson((prev) => ({
        ...prev,
        [lessonId]: (prev[lessonId] || []).map((c) =>
          c.id === commentId ? { ...c, upvotes: prevUp, downvotes: prevDown } : c
        ),
      }));
      toast.error('Não foi possível registrar seu voto.');
    } finally {
      setVotingKey(null);
    }
  };

  const sortCommentsByRelevance = (list: LessonCommentRecord[]) => {
    return [...list].sort((a, b) => {
      const scoreA = (a.upvotes?.length || 0) - (a.downvotes?.length || 0);
      const scoreB = (b.upvotes?.length || 0) - (b.downvotes?.length || 0);
      if (scoreB !== scoreA) return scoreB - scoreA;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  };

  return (
    <section
      id="section-lessons"
      aria-label="Roteiro de Aulas"
      className={`${DISCIPLINE_UI.SECTION_SHELL} w-full`}
    >
      {/* Cabeçalho Apple-style */}
      <div className="px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none truncate">
              Roteiro de Aulas
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-slate-100/90 dark:bg-white/[0.08] text-[10px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
              {lessons.length}
            </span>
          </div>
          <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1 truncate">
            cronologia, arquivos e discussões votadas pela turma
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {lessons.length > 0 && (
            <div
              role="group"
              aria-label="Modo de exibição do Roteiro de Aulas"
              className="inline-flex items-center p-0.5 rounded-full bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/75 dark:border-white/10"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'list'}
                aria-label="Ver roteiro em lista"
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
                aria-label="Ver roteiro em cards"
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

          {canManage && (
            <button
              type="button"
              onClick={onAddLesson}
              aria-label="Adicionar aula"
              title="Adicionar aula"
              className={`w-8 h-8 rounded-full bg-white/80 dark:bg-slate-800/80 border border-slate-200/75 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:text-[#006c55] dark:hover:text-emerald-400 flex items-center justify-center transition-all active:scale-95 ${DISCIPLINE_UI.FOCUS_RING}`}
            >
              <Plus size={15} strokeWidth={1.9} />
            </button>
          )}
        </div>
      </div>

      {/* Corpo */}
      {lessons.length === 0 ? (
        <div className="px-4 py-8 text-center flex flex-col items-center justify-center border-t border-slate-200/50 dark:border-white/[0.06]">
          <div className="w-10 h-10 rounded-2xl bg-white/80 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-[#006c55] dark:text-emerald-400 mb-2">
            <BookOpen size={18} strokeWidth={1.7} />
          </div>
          <p className="text-[12.5px] font-semibold text-slate-700 dark:text-slate-200">
            Nenhuma aula registrada ainda
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
            As aulas do plano de ensino aparecerão aqui com arquivos e comentários votáveis da turma.
          </p>
        </div>
      ) : viewMode === 'cards' ? (
        <div className={DISCIPLINE_UI.CAROUSEL_TRACK}>
          {lessons.map((lesson, idx) => {
            const { day, month } = parseDateParts(lesson.date);
            const r = itemReactions[lesson.id] || {};
            const acks = r.acknowledged || [];
            const isAck = Boolean(currentUser?.uid && acks.includes(currentUser.uid));
            const countComments = commentsByLesson[lesson.id]?.length ?? (commentCounts[lesson.id] || 0);
            const personal = personalNotesMap[lesson.id];

            return (
              <article
                key={lesson.id}
                className={`${DISCIPLINE_UI.CARD_SURFACE} ${DISCIPLINE_UI.CARD_WIDTH_MAIN} min-h-[154px]`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#006c55] dark:text-emerald-400 tabular-nums">
                      Aula {String(idx + 1).padStart(2, '0')} · {day} {month}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[9.5px] font-semibold uppercase tracking-[0.11em] text-slate-500 dark:text-slate-400">
                      <span
                        className={`w-[2.5px] h-2.5 rounded-full ${
                          lesson.watched ? 'bg-[#006c55] dark:bg-emerald-400' : 'bg-slate-400'
                        }`}
                      />
                      {lesson.watched ? 'Concluída' : 'Roteiro'}
                    </span>
                  </div>
                  <h3 className="text-[13.5px] font-semibold text-slate-900 dark:text-white leading-snug line-clamp-2">
                    {lesson.title}
                  </h3>
                  {(personal?.studyStatus || personal?.hasNote) && (
                    <PersonalStudyBadge
                      studyStatus={personal?.studyStatus}
                      hasNote={Boolean(personal?.hasNote)}
                      onClick={() => onOpenNote(lesson, idx)}
                    />
                  )}
                </div>

                <div className="pt-2.5 mt-2.5 border-t border-slate-100 dark:border-white/[0.07] flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1 px-1 py-0.5 rounded-full bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/60 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => onToggleAck(lesson.id)}
                      disabled={Boolean(pendingReactions[`${lesson.id}:acknowledged`])}
                      className={`h-7 px-2 rounded-full inline-flex items-center gap-1 text-[10.5px] font-semibold transition-colors ${
                        isAck
                          ? 'text-[#006c55] dark:text-emerald-400 bg-[#006c55]/10'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      <CheckCircle2 size={13} />
                      <span>Presente</span>
                      {acks.length > 0 && <span className="tabular-nums">{acks.length}</span>}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode('list');
                        toggleExpandComments(lesson.id);
                      }}
                      className="h-7 px-2 rounded-full inline-flex items-center gap-1 text-[10.5px] font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                    >
                      <MessageCircle size={13} />
                      {countComments > 0 && <span className="tabular-nums">{countComments}</span>}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenNote(lesson, idx)}
                    className="h-7 px-2.5 rounded-full bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/60 dark:border-white/10 text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 hover:text-[#006c55] inline-flex items-center gap-1"
                  >
                    <NotebookPen size={12.5} />
                    <span>Nota</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* MODO LISTA PRIORITÁRIO EM 3 COLUNAS (PADRÃO SWIPEABLECARD DO HOME + EXPANSÍVEL) */
        <div className="p-2.5 space-y-2">
          {lessons.map((lesson, idx) => {
            const { day, month } = parseDateParts(lesson.date);
            const r = itemReactions[lesson.id] || {};
            const acks = r.acknowledged || [];
            const isAck = Boolean(currentUser?.uid && acks.includes(currentUser.uid));
            const linkedFiles = materialsByLessonId[lesson.id] || [];
            const isExpanded = expandedLessonId === lesson.id;
            const isSwiped = swipedLessonId === lesson.id;
            const loadedComments = commentsByLesson[lesson.id];
            const sortedComments = loadedComments ? sortCommentsByRelevance(loadedComments) : [];
            const commentsTotal = loadedComments ? loadedComments.length : commentCounts[lesson.id] || 0;
            const personal = personalNotesMap[lesson.id];

            return (
              <div key={lesson.id} className="space-y-1.5">
                <SwipeableCard
                  isOpen={isSwiped}
                  onOpenChange={(open) => setSwipedLessonId(open ? lesson.id : null)}
                  trayWidth={172}
                  tray={
                    <>
                      <button
                        type="button"
                        disabled={Boolean(pendingReactions[`${lesson.id}:acknowledged`])}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleAck(lesson.id);
                          setSwipedLessonId(null);
                        }}
                        className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl transition-colors ${
                          isAck
                            ? 'text-emerald-400 bg-emerald-500/15'
                            : 'text-white hover:bg-white/10'
                        }`}
                      >
                        <CheckCircle2 size={14} />
                        <span className="text-[9px] font-semibold">Presente</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSwipedLessonId(null);
                          toggleExpandComments(lesson.id);
                        }}
                        className="flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl text-sky-300 hover:bg-white/10 transition-colors"
                      >
                        <MessageCircle size={14} />
                        <span className="text-[9px] font-semibold">
                          {isExpanded ? 'Fechar' : `Ver (${commentsTotal})`}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSwipedLessonId(null);
                          onOpenNote(lesson, idx);
                        }}
                        className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl transition-colors ${
                          personal?.hasNote || personal?.studyStatus
                            ? 'text-emerald-400 bg-emerald-500/15'
                            : 'text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        <NotebookPen size={14} />
                        <span className="text-[9px] font-semibold">Nota</span>
                      </button>
                    </>
                  }
                >
                  {/* Card padrão Home (Lembretes/Impressões) — clicar expande a aula e comentários */}
                  <div
                    onClick={() => {
                      if (isSwiped) {
                        setSwipedLessonId(null);
                        return;
                      }
                      toggleExpandComments(lesson.id);
                    }}
                    className="group/card rounded-2xl p-2.5 bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-white/[0.1] hover:border-slate-300 dark:hover:border-white/20 transition-all cursor-pointer select-none"
                  >
                    <div className="flex items-center gap-2.5">
                      {/* Bloco compacto de Data */}
                      <div className="w-10 h-10 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200/75 dark:border-white/10 flex flex-col items-center justify-center shrink-0">
                        <span className="text-[13px] font-bold text-slate-900 dark:text-white leading-none tabular-nums">
                          {day}
                        </span>
                        <span className="text-[8px] font-semibold uppercase tracking-[0.12em] text-[#006c55] dark:text-emerald-400 mt-0.5">
                          {month}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <h3 className="text-[12.5px] font-semibold text-slate-900 dark:text-white tracking-[-0.015em] leading-snug line-clamp-1 group-hover/card:text-[#006c55] dark:group-hover/card:text-emerald-400 transition-colors">
                            {lesson.title}
                          </h3>

                          <div className="flex items-center gap-1 shrink-0">
                            <span className="px-1.5 py-0.5 rounded-full bg-slate-100/90 dark:bg-white/[0.06] text-[9.5px] font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                              Aula {String(idx + 1).padStart(2, '0')}
                            </span>
                            {isAck && (
                              <CheckCircle2 size={12.5} className="text-[#006c55] dark:text-emerald-400" />
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSwipedLessonId(isSwiped ? null : lesson.id);
                              }}
                              aria-label="Abrir ações da aula"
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

                        <div className="flex items-center justify-between gap-2 mt-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                          <div className="flex items-center gap-2 min-w-0">
                            <span>{lesson.watched ? 'Concluída' : 'Roteiro'}</span>
                            {linkedFiles.length > 0 && (
                              <span className="text-[#006c55] dark:text-emerald-400 font-semibold">
                                · {linkedFiles.length} arquivo{linkedFiles.length > 1 ? 's' : ''}
                              </span>
                            )}
                            {commentsTotal > 0 && (
                              <span className="tabular-nums">· {commentsTotal} coment.</span>
                            )}
                          </div>
                          {(personal?.studyStatus || personal?.hasNote) && (
                            <PersonalStudyBadge
                              studyStatus={personal?.studyStatus}
                              hasNote={Boolean(personal?.hasNote)}
                              onClick={() => onOpenNote(lesson, idx)}
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </SwipeableCard>

                {/* Gaveta expansível da aula: descrição + materiais linkados + comentários com foto à esquerda e votação à direita */}
                <AnimatePresence initial={false}>
                  {isExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden border-t border-slate-200/50 dark:border-white/[0.06] bg-slate-50/60 dark:bg-slate-950/30"
                    >
                      <div className="px-4 py-3 sm:pl-[76px] space-y-3">
                        {/* Detalhes expandidos da aula: descrição e materiais vinculados */}
                        {((lesson as any).description || linkedFiles.length > 0) && (
                          <div className="p-3 rounded-2xl bg-white/85 dark:bg-slate-900/75 border border-slate-200/70 dark:border-white/10 space-y-2">
                            {(lesson as any).description && (
                              <p className="text-[12px] text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                                {(lesson as any).description}
                              </p>
                            )}
                            {linkedFiles.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {linkedFiles.map((file) => (
                                  <button
                                    key={`exp_${file.id}`}
                                    type="button"
                                    onClick={() =>
                                      onOpenFilePreview
                                        ? onOpenFilePreview(file)
                                        : window.open(file.url, '_blank', 'noopener,noreferrer')
                                    }
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-500/12 border border-emerald-200/80 dark:border-emerald-500/25 text-[11px] font-semibold text-[#006c55] dark:text-emerald-300 hover:bg-[#006c55] hover:text-white transition-colors"
                                  >
                                    <FileText size={12} className="shrink-0" />
                                    <span className="truncate max-w-[220px]">{file.name}</span>
                                    <span className="text-[9.5px] uppercase opacity-75">Estudar</span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {loadingLessonId === lesson.id ? (
                          <div className="py-3 flex items-center gap-2 text-xs text-slate-400">
                            <Loader2 size={14} className="animate-spin text-[#006c55]" />
                            <span>Carregando comentários da turma...</span>
                          </div>
                        ) : sortedComments.length === 0 ? (
                          <p className="text-[11.5px] text-slate-500 dark:text-slate-400 py-1">
                            Nenhum comentário nesta aula ainda. Compartilhe uma dúvida ou resumo!
                          </p>
                        ) : (
                          <div className="divide-y divide-slate-200/55 dark:divide-white/[0.06]">
                            {sortedComments.map((comment) => {
                              const upList = comment.upvotes || [];
                              const downList = comment.downvotes || [];
                              const score = upList.length - downList.length;
                              const upActive = Boolean(currentUser?.uid && upList.includes(currentUser.uid));
                              const downActive = Boolean(currentUser?.uid && downList.includes(currentUser.uid));
                              const memberInfo = members.find((m) => m.id === comment.authorId);
                              const avatarSrc = resolveUserAvatar(
                                memberInfo?.avatar,
                                comment.authorName || 'Estudante'
                              );

                              return (
                                <div key={comment.id} className="py-2.5 flex items-start justify-between gap-3">
                                  {/* Esquerda: Foto do aluno + Nome + Texto estilo rede social */}
                                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                    <img
                                      src={avatarSrc}
                                      alt={comment.authorName}
                                      className="w-7 h-7 rounded-full object-cover border border-white dark:border-slate-700 shadow-xs shrink-0 mt-0.5"
                                    />

                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-1.5 min-w-0">
                                          <span className="text-[12px] font-semibold text-slate-900 dark:text-white truncate">
                                            {comment.authorName}
                                          </span>
                                          {comment.authorRole === 'Professor' && (
                                            <span className="text-[9px] font-bold uppercase tracking-wider text-[#006c55] dark:text-emerald-400">
                                              Prof
                                            </span>
                                          )}
                                          <span className="text-[10px] text-slate-400 tabular-nums shrink-0">
                                            {comment.createdAt
                                              ? new Date(comment.createdAt).toLocaleDateString('pt-BR', {
                                                  day: '2-digit',
                                                  month: 'short',
                                                })
                                              : ''}
                                            {comment.editedAt ? ' · editado' : ''}
                                          </span>
                                        </div>

                                        {currentUser?.uid === comment.authorId && editingCommentId !== comment.id && (
                                          <div className="flex items-center gap-1 shrink-0">
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setEditingCommentId(comment.id);
                                                setEditingCommentText(comment.text);
                                              }}
                                              aria-label="Editar comentário"
                                              title="Editar comentário"
                                              className="w-6 h-6 rounded-md text-slate-400 hover:text-[#006c55] hover:bg-slate-200/60 dark:hover:bg-white/10 flex items-center justify-center transition-colors"
                                            >
                                              <Pencil size={11.5} />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => handleDeleteComment(lesson.id, comment.id)}
                                              aria-label="Excluir comentário"
                                              title="Excluir comentário"
                                              className="w-6 h-6 rounded-md text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center transition-colors"
                                            >
                                              <Trash2 size={11.5} />
                                            </button>
                                          </div>
                                        )}
                                      </div>

                                      {editingCommentId === comment.id ? (
                                        <div className="mt-1.5 space-y-1.5">
                                          <input
                                            type="text"
                                            value={editingCommentText}
                                            onChange={(e) => setEditingCommentText(e.target.value)}
                                            onKeyDown={(e) => {
                                              if (e.key === 'Enter') handleSaveCommentEdit(lesson.id, comment.id);
                                              if (e.key === 'Escape') setEditingCommentId(null);
                                            }}
                                            className="w-full h-9 px-3 rounded-xl bg-white dark:bg-slate-800 border border-[#006c55]/50 text-[16px] text-slate-900 dark:text-white outline-none"
                                            autoFocus
                                          />
                                          <div className="flex items-center justify-end gap-1.5">
                                            <button
                                              type="button"
                                              onClick={() => setEditingCommentId(null)}
                                              className="h-7 px-2.5 rounded-lg text-[11px] font-semibold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1"
                                            >
                                              <X size={11} />
                                              <span>Cancelar</span>
                                            </button>
                                            <button
                                              type="button"
                                              disabled={!editingCommentText.trim() || savingEdit}
                                              onClick={() => handleSaveCommentEdit(lesson.id, comment.id)}
                                              className="h-7 px-3 rounded-lg bg-[#006c55] text-white text-[11px] font-semibold disabled:opacity-45"
                                            >
                                              {savingEdit ? 'Salvando...' : 'Salvar'}
                                            </button>
                                          </div>
                                        </div>
                                      ) : (
                                        <p className="text-[12.5px] text-slate-700 dark:text-slate-200 leading-relaxed mt-0.5 break-words">
                                          {comment.text}
                                        </p>
                                      )}
                                    </div>
                                  </div>

                                  {/* Direita: Votação de relevância ↑ / score / ↓ */}
                                  <div className="flex flex-col items-center shrink-0 bg-white/85 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 rounded-xl px-1 py-0.5">
                                    <button
                                      type="button"
                                      onClick={() => handleVoteComment(lesson.id, comment.id, 'up')}
                                      aria-label="Votar comentário como relevante"
                                      aria-pressed={upActive}
                                      className={`w-6 h-5 rounded-md flex items-center justify-center transition-colors ${
                                        upActive
                                          ? 'text-[#006c55] dark:text-emerald-400 bg-[#006c55]/10'
                                          : 'text-slate-400 hover:text-[#006c55] dark:hover:text-emerald-400'
                                      }`}
                                    >
                                      <ChevronUp size={14} strokeWidth={2.4} />
                                    </button>
                                    <span
                                      className={`text-[10.5px] font-bold tabular-nums leading-none my-0.5 ${
                                        score > 0
                                          ? 'text-[#006c55] dark:text-emerald-400'
                                          : score < 0
                                          ? 'text-rose-500'
                                          : 'text-slate-500 dark:text-slate-400'
                                      }`}
                                    >
                                      {score}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleVoteComment(lesson.id, comment.id, 'down')}
                                      aria-label="Diminuir relevância do comentário"
                                      aria-pressed={downActive}
                                      className={`w-6 h-5 rounded-md flex items-center justify-center transition-colors ${
                                        downActive
                                          ? 'text-rose-500 bg-rose-500/10'
                                          : 'text-slate-400 hover:text-rose-500'
                                      }`}
                                    >
                                      <ChevronDown size={14} strokeWidth={2.4} />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Composer rápido inline (16px para zero auto-zoom no iOS) */}
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            handlePostComment(lesson.id);
                          }}
                          className="flex items-center gap-2 pt-1"
                        >
                          <input
                            type="text"
                            value={draftByLesson[lesson.id] || ''}
                            onChange={(e) =>
                              setDraftByLesson((prev) => ({ ...prev, [lesson.id]: e.target.value }))
                            }
                            placeholder="Comentar nesta aula..."
                            className="flex-1 h-9 px-3.5 rounded-full bg-white dark:bg-slate-800/90 border border-slate-200/80 dark:border-white/10 text-[16px] text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-[#006c55] dark:focus:border-emerald-400"
                          />
                          <button
                            type="submit"
                            disabled={
                              !(draftByLesson[lesson.id] || '').trim() ||
                              submittingLessonId === lesson.id
                            }
                            aria-label="Enviar comentário na aula"
                            className="w-9 h-9 rounded-full bg-[#006c55] hover:bg-[#005a46] text-white flex items-center justify-center shrink-0 disabled:opacity-40 transition-all active:scale-95"
                          >
                            {submittingLessonId === lesson.id ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <Send size={13.5} />
                            )}
                          </button>
                        </form>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

export default LessonRoadmapBox;
