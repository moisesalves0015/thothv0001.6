import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  MessageCircle,
  NotebookPen,
  Paperclip,
  Send,
  Lock,
  Globe,
  Save,
  Loader2,
  CheckCircle2,
  BookOpen,
  Tag,
  AlertCircle,
  Clock,
  Pencil,
  Trash2,
  ExternalLink,
} from 'lucide-react';
import { toast } from 'sonner';
import { DisciplineService } from '../../../modules/discipline/discipline.service';
import { useAuth } from '../../../contexts/AuthContext';
import {
  DISCIPLINE_UI,
  DisciplineItemType,
  PersonalNoteSummary,
  PersonalStudyStatus,
} from './discipline-ui.tokens';

export type { PersonalStudyStatus };

interface ItemInteractionDrawerProps {
  disciplineId: string;
  itemId: string;
  itemType: DisciplineItemType;
  itemTitle: string;
  itemSubtitle?: string;
  itemDescription?: string;
  itemAttachments?: Array<{ name: string; url: string }>;
  initialTab?: 'comments' | 'note';
  isTeacher?: boolean;
  onCommentAdded?: (itemId: string) => void;
  onNoteSaved?: (itemId: string, summary: PersonalNoteSummary) => void;
  onClose: () => void;
}

const STUDY_STATUS_OPTIONS: Array<{
  id: PersonalStudyStatus;
  label: string;
  activeClass: string;
}> = [
  {
    id: 'to_study',
    label: 'A estudar',
    activeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-400/50',
  },
  {
    id: 'reviewing',
    label: 'Revisando',
    activeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-400/50',
  },
  {
    id: 'mastered',
    label: 'Dominado',
    activeClass: 'bg-[#006c55]/15 text-[#006c55] dark:text-emerald-300 border-[#006c55]/40',
  },
];

const QUICK_TAGS = ['#Fichamento', '#Resumo', '#CaiNaProva', '#Dúvida'];

const ITEM_TYPE_LABEL: Record<DisciplineItemType, string> = {
  material: 'Material · Discussão e Organização',
  lesson: 'Aula · Discussão e Organização',
  assignment: 'Trabalho · Discussão e Organização',
  evaluation: 'Avaliação · Discussão e Estudo',
  faq: 'Dúvida · Discussão da Turma',
  reminder: 'Lembrete · Organização',
  announcement: 'Aviso Oficial · Respostas e Organização',
  custom: 'Nota livre · Organização Pessoal',
};

const formatDateTime = (ts?: number): string => {
  if (!ts) return '';
  return new Date(ts).toLocaleString('pt-BR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
};

/**
 * Drawer contextual de Discussão da Turma e Minha Organização Privada:
 * - Bottom sheet no mobile (com handle visual) e modal no desktop
 * - Acessibilidade completa: foco inicial, retorno do foco ao fechar, Escape e bloqueio de scroll do fundo
 * - Persistência remota (Firestore) de nota + status de estudo com espelho local e aviso de alterações não salvas
 */
const ItemInteractionDrawer: React.FC<ItemInteractionDrawerProps> = ({
  disciplineId,
  itemId,
  itemType,
  itemTitle,
  itemSubtitle,
  itemDescription,
  itemAttachments,
  initialTab = 'comments',
  isTeacher = false,
  onCommentAdded,
  onNoteSaved,
  onClose,
}) => {
  const { user, userProfile } = useAuth();
  const navigate = useNavigate();
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const [tab, setTab] = useState<'comments' | 'note'>(initialTab);
  const [comments, setComments] = useState<
    Array<{
      id: string;
      authorId: string;
      authorName: string;
      authorRole?: string;
      text: string;
      createdAt: number;
      editedAt?: number;
    }>
  >([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const handleSaveEdit = async (commentId: string) => {
    const trimmed = editingText.trim();
    if (!trimmed || savingEdit) return;
    setSavingEdit(true);
    try {
      const updated = await DisciplineService.updateItemComment(disciplineId, commentId, trimmed);
      setComments((prev) =>
        prev.map((c) => (c.id === commentId ? { ...c, text: updated.text, editedAt: updated.editedAt } : c))
      );
      setEditingId(null);
      setEditingText('');
      toast.success('Comentário editado.');
    } catch {
      toast.error('Erro ao editar comentário.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteOwnComment = async (commentId: string) => {
    try {
      await DisciplineService.deleteItemComment(disciplineId, commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      toast.success('Comentário removido.');
    } catch {
      toast.error('Erro ao excluir comentário.');
    }
  };
  const [commentText, setCommentText] = useState('');
  const [composerVisibility, setComposerVisibility] = useState<'public' | 'private'>('public');
  const [loadingComments, setLoadingComments] = useState(true);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [sendingComment, setSendingComment] = useState(false);

  const [personalNote, setPersonalNote] = useState('');
  const [savedNoteSnapshot, setSavedNoteSnapshot] = useState('');
  const [studyStatus, setStudyStatus] = useState<PersonalStudyStatus>('to_study');
  const [savedStatusSnapshot, setSavedStatusSnapshot] = useState<PersonalStudyStatus>('to_study');
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | undefined>(undefined);
  const [loadingNote, setLoadingNote] = useState(true);
  const [savingNote, setSavingNote] = useState(false);

  const statusStorageKey = user?.uid
    ? `thoth_study_status_${disciplineId}_${user.uid}_${itemId}`
    : '';

  const isNoteDirty =
    !loadingNote &&
    (personalNote.trim() !== savedNoteSnapshot.trim() || studyStatus !== savedStatusSnapshot);

  const requestClose = () => {
    if (isNoteDirty) {
      const confirmed = window.confirm(
        'Você tem alterações não salvas em Minha organização. Deseja sair sem salvar?'
      );
      if (!confirmed) return;
    }
    onClose();
  };

  const handleSwitchTab = (nextTab: 'comments' | 'note') => {
    if (tab === 'note' && nextTab === 'comments' && isNoteDirty) {
      const confirmed = window.confirm(
        'Você tem alterações não salvas na sua organização. Deseja alternar para a discussão sem salvar agora?'
      );
      if (!confirmed) return;
    }
    setTab(nextTab);
  };

  // Gerenciamento de foco, bloqueio de scroll do fundo e fechamento por Escape
  useEffect(() => {
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      dialogRef.current?.focus();
    }, 20);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        requestClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus?.();
    };
  }, [isNoteDirty]);

  useEffect(() => {
    let mounted = true;
    setLoadingComments(true);
    setCommentsError(null);

    DisciplineService.getItemComments(disciplineId, itemId)
      .then((data) => {
        if (mounted) setComments(data);
      })
      .catch(() => {
        if (mounted) setCommentsError('Não foi possível carregar os comentários agora.');
      })
      .finally(() => {
        if (mounted) setLoadingComments(false);
      });

    if (user?.uid) {
      setLoadingNote(true);
      const localFallbackStatus = statusStorageKey
        ? (localStorage.getItem(statusStorageKey) as PersonalStudyStatus | null)
        : null;

      DisciplineService.getPersonalNoteRecord(disciplineId, user.uid, itemId)
        .then((record) => {
          if (!mounted) return;
          const resolvedStatus = record.studyStatus || localFallbackStatus || 'to_study';
          setPersonalNote(record.content);
          setSavedNoteSnapshot(record.content);
          setStudyStatus(resolvedStatus);
          setSavedStatusSnapshot(resolvedStatus);
          setLastUpdatedAt(record.updatedAt);
        })
        .catch(() => {
          if (!mounted) return;
          if (localFallbackStatus) {
            setStudyStatus(localFallbackStatus);
            setSavedStatusSnapshot(localFallbackStatus);
          }
        })
        .finally(() => {
          if (mounted) setLoadingNote(false);
        });
    } else {
      setLoadingNote(false);
    }

    return () => {
      mounted = false;
    };
  }, [disciplineId, itemId, user?.uid, statusStorageKey]);

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !commentText.trim() || sendingComment) return;
    setSendingComment(true);
    try {
      if (composerVisibility === 'private') {
        const mergedNote = personalNote
          ? `${personalNote}\n\n• ${commentText.trim()}`
          : commentText.trim();
        const updatedAt = await DisciplineService.savePersonalNote(
          disciplineId,
          user.uid,
          itemId,
          itemType,
          mergedNote,
          studyStatus
        );
        if (statusStorageKey) localStorage.setItem(statusStorageKey, studyStatus);
        setPersonalNote(mergedNote);
        setSavedNoteSnapshot(mergedNote);
        setSavedStatusSnapshot(studyStatus);
        setLastUpdatedAt(updatedAt);
        setCommentText('');
        onNoteSaved?.(itemId, {
          content: mergedNote,
          hasNote: mergedNote.trim().length > 0,
          studyStatus,
          updatedAt,
        });
        setTab('note');
        toast.success('Anotação guardada na sua organização privada.');
      } else {
        const authorName =
          userProfile?.fullName || userProfile?.name || user.displayName || 'Estudante';
        const created = await DisciplineService.addItemComment(disciplineId, {
          itemId,
          itemType,
          authorId: user.uid,
          authorName,
          authorRole: isTeacher ? 'Professor' : 'Aluno',
          text: commentText.trim(),
        });
        setComments((prev) => [...prev, created]);
        setCommentText('');
        onCommentAdded?.(itemId);
      }
    } catch {
      toast.error('Não foi possível salvar sua mensagem.');
    } finally {
      setSendingComment(false);
    }
  };

  const handleSaveNote = async () => {
    if (!user || savingNote) return;
    setSavingNote(true);
    try {
      const updatedAt = await DisciplineService.savePersonalNote(
        disciplineId,
        user.uid,
        itemId,
        itemType,
        personalNote,
        studyStatus
      );
      if (statusStorageKey) {
        localStorage.setItem(statusStorageKey, studyStatus);
      }
      setSavedNoteSnapshot(personalNote);
      setSavedStatusSnapshot(studyStatus);
      setLastUpdatedAt(updatedAt);
      onNoteSaved?.(itemId, {
        content: personalNote.trim(),
        hasNote: personalNote.trim().length > 0,
        studyStatus,
        updatedAt,
      });
      toast.success('Sua organização pessoal foi salva.');
    } catch {
      toast.error('Erro ao salvar sua organização pessoal.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleInsertTag = (tag: string) => {
    setPersonalNote((prev) => (prev.includes(tag) ? prev : prev ? `${prev}\n${tag} ` : `${tag} `));
  };

  return (
    <div
      className="fixed inset-0 z-[120] lg:pl-[var(--sidebar-width,0px)] bg-slate-950/35 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200"
      onClick={requestClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-item-title"
        tabIndex={-1}
        className="w-full sm:max-w-xl max-h-[90dvh] bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-t-[28px] sm:rounded-[28px] border border-white/60 dark:border-white/10 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.3)] flex flex-col overflow-hidden outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Handle visual de bottom-sheet no mobile */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Header editorial limpo */}
        <div className="px-5 py-3.5 border-b border-slate-200/65 dark:border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-[#006c55]/10 dark:bg-emerald-500/15 border border-[#006c55]/20 dark:border-emerald-400/25 text-[#006c55] dark:text-emerald-300 flex items-center justify-center shrink-0">
              {tab === 'comments' ? <MessageCircle size={17} strokeWidth={1.9} /> : <NotebookPen size={17} strokeWidth={1.9} />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <BookOpen size={11} className="text-[#006c55] dark:text-emerald-400 shrink-0" aria-hidden="true" />
                <span className="text-[9.5px] font-semibold uppercase tracking-[0.2em] text-[#006c55] dark:text-emerald-400 truncate">
                  {ITEM_TYPE_LABEL[itemType]}
                </span>
              </div>
              <h3
                id="drawer-item-title"
                className="text-[15px] font-semibold text-slate-900 dark:text-white tracking-[-0.015em] truncate leading-snug"
              >
                {itemTitle}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Fechar painel"
            className={`w-8 h-8 rounded-full bg-slate-100/80 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white border border-slate-200/70 dark:border-white/10 flex items-center justify-center shrink-0 transition-colors ${DISCIPLINE_UI.FOCUS_RING}`}
          >
            <X size={15} />
          </button>
        </div>

        {/* Abas segmentadas limpas: Discussão da turma | Minha organização */}
        <div
          role="tablist"
          aria-label="Seções do conteúdo"
          className="px-5 py-2.5 border-b border-slate-100 dark:border-white/[0.06] shrink-0"
        >
          <div className="p-1 rounded-2xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/60 dark:border-white/[0.08] flex items-center gap-1">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'comments'}
              onClick={() => handleSwitchTab('comments')}
              className={`flex-1 min-h-[36px] rounded-xl text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${DISCIPLINE_UI.FOCUS_RING} ${
                tab === 'comments'
                  ? 'bg-white dark:bg-slate-700 text-[#006c55] dark:text-emerald-300 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
              }`}
            >
              <MessageCircle size={13.5} aria-hidden="true" />
              <span>Discussão da turma ({comments.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'note'}
              onClick={() => handleSwitchTab('note')}
              className={`flex-1 min-h-[36px] rounded-xl text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${DISCIPLINE_UI.FOCUS_RING} ${
                tab === 'note'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
              }`}
            >
              <Lock size={12.5} aria-hidden="true" />
              <span>Minha organização</span>
            </button>
          </div>
        </div>

        {/* Contexto completo do conteúdo (elimina pop-up encadeado antes da discussão) */}
        {(itemDescription || itemSubtitle || (itemAttachments && itemAttachments.length > 0)) && (
          <div className="px-5 py-3 bg-slate-50/75 dark:bg-slate-950/35 border-b border-slate-100 dark:border-white/[0.06] space-y-1.5 shrink-0 max-h-[26vh] overflow-y-auto">
            {itemSubtitle && (
              <p className="text-[11px] font-semibold text-[#006c55] dark:text-emerald-400">
                {itemSubtitle}
              </p>
            )}
            {itemDescription && (
              <p className="text-[12.5px] text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                {itemDescription}
              </p>
            )}
            {itemAttachments && itemAttachments.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {itemAttachments.map((att, idx) => (
                  <a
                    key={idx}
                    href={att.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-white/10 text-[11px] font-semibold text-[#006c55] dark:text-emerald-300 hover:underline"
                  >
                    <Paperclip size={11} />
                    <span>{att.name}</span>
                  </a>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Corpo */}
        {tab === 'comments' ? (
          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto">
              {loadingComments ? (
                <div className="py-12 flex justify-center text-slate-400" aria-busy="true">
                  <Loader2 size={22} className="animate-spin" />
                </div>
              ) : commentsError ? (
                <div className="m-5 py-8 px-4 rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200/70 dark:border-rose-500/20 text-center space-y-1.5">
                  <AlertCircle size={22} className="mx-auto text-rose-500" />
                  <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                    {commentsError}
                  </p>
                </div>
              ) : comments.length === 0 ? (
                <div className="py-12 px-6 text-center">
                  <MessageCircle
                    size={26}
                    className="mx-auto text-[#006c55]/50 dark:text-emerald-400/50 mb-2"
                  />
                  <p className="text-[13px] font-semibold text-slate-700 dark:text-slate-200">
                    Nenhum comentário ainda
                  </p>
                  <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-1 max-w-xs mx-auto">
                    Seja o primeiro a comentar com a turma ou guarde uma anotação só para você.
                  </p>
                </div>
              ) : (
                /* Fluxo contínuo estilo Instagram/Facebook: comentário a comentário de ponta a ponta */
                <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                  {comments.map((c) => {
                    const isMine = c.authorId === user?.uid;
                    return (
                      <div
                        key={c.id}
                        className={`px-5 py-3 flex items-start gap-3 transition-colors ${
                          isMine
                            ? 'bg-[#006c55]/[0.03] dark:bg-emerald-500/[0.04]'
                            : 'hover:bg-slate-50/70 dark:hover:bg-white/[0.02]'
                        }`}
                      >
                        <div className="w-8 h-8 rounded-full bg-[#006c55]/15 text-[#006c55] dark:text-emerald-300 text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                          {(c.authorName || 'A').slice(0, 1).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[12.5px] font-semibold text-slate-900 dark:text-white">
                                {c.authorName}
                              </span>
                              {c.authorRole === 'Professor' && (
                                <span className="text-[9px] font-bold uppercase tracking-wider text-[#006c55] dark:text-emerald-400">
                                  · Prof
                                </span>
                              )}
                              <span className="text-[10.5px] text-slate-400 tabular-nums">
                                · {formatDateTime(c.createdAt)}
                                {c.editedAt ? ' · editado' : ''}
                              </span>
                            </div>

                            {isMine && editingId !== c.id && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingId(c.id);
                                    setEditingText(c.text);
                                  }}
                                  aria-label="Editar comentário"
                                  title="Editar comentário"
                                  className="w-6 h-6 rounded-md text-slate-400 hover:text-[#006c55] hover:bg-slate-200/60 dark:hover:bg-white/10 flex items-center justify-center transition-colors"
                                >
                                  <Pencil size={11.5} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteOwnComment(c.id)}
                                  aria-label="Excluir comentário"
                                  title="Excluir comentário"
                                  className="w-6 h-6 rounded-md text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center transition-colors"
                                >
                                  <Trash2 size={11.5} />
                                </button>
                              </div>
                            )}
                          </div>

                          {editingId === c.id ? (
                            <div className="mt-1.5 space-y-1.5">
                              <input
                                type="text"
                                value={editingText}
                                onChange={(e) => setEditingText(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSaveEdit(c.id);
                                  if (e.key === 'Escape') setEditingId(null);
                                }}
                                className="w-full h-9 px-3 rounded-xl bg-white dark:bg-slate-800 border border-[#006c55]/50 text-[16px] text-slate-900 dark:text-white outline-none"
                                autoFocus
                              />
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setEditingId(null)}
                                  className="h-7 px-2.5 rounded-lg text-[11px] font-semibold text-slate-500"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  disabled={!editingText.trim() || savingEdit}
                                  onClick={() => handleSaveEdit(c.id)}
                                  className="h-7 px-3 rounded-lg bg-[#006c55] text-white text-[11px] font-semibold disabled:opacity-45"
                                >
                                  {savingEdit ? 'Salvando...' : 'Salvar'}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <p className="text-[13px] text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap mt-0.5 break-words">
                              {c.text}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Composer fixado no rodapé */}
            <form
              onSubmit={handleSendComment}
              className="p-4 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 space-y-2.5 shrink-0"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                  Destino da mensagem:
                </span>
                <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-0.5">
                  <button
                    type="button"
                    aria-pressed={composerVisibility === 'public'}
                    onClick={() => setComposerVisibility('public')}
                    className={`min-h-[30px] px-2.5 rounded-lg text-[10.5px] font-semibold inline-flex items-center gap-1 transition-all ${
                      composerVisibility === 'public'
                        ? 'bg-[#006c55] text-white'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <Globe size={11} aria-hidden="true" />
                    Para a Turma
                  </button>
                  <button
                    type="button"
                    aria-pressed={composerVisibility === 'private'}
                    onClick={() => setComposerVisibility('private')}
                    className={`min-h-[30px] px-2.5 rounded-lg text-[10.5px] font-semibold inline-flex items-center gap-1 transition-all ${
                      composerVisibility === 'private'
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <Lock size={11} aria-hidden="true" />
                    Só para mim
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder={
                    composerVisibility === 'public'
                      ? `Comentar sobre "${itemTitle.slice(0, 32)}"...`
                      : 'Adicionar anotação rápida só para você...'
                  }
                  className="flex-1 h-11 px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[16px] text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#006c55]/30"
                />
                <button
                  type="submit"
                  disabled={!commentText.trim() || sendingComment}
                  className={`h-11 px-4 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 transition-colors shrink-0 ${DISCIPLINE_UI.FOCUS_RING} ${
                    composerVisibility === 'private'
                      ? 'bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-900'
                      : 'bg-[#006c55] hover:bg-[#005845]'
                  }`}
                >
                  {sendingComment ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Send size={14} />
                  )}
                  <span>{composerVisibility === 'private' ? 'Guardar' : 'Enviar'}</span>
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4">
            {/* Aviso visual de privacidade + Atalho direto para Minhas notas completo */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 text-[11.5px] text-slate-700 dark:text-slate-200">
              <div className="flex items-center gap-2 min-w-0">
                <Lock size={14} className="text-[#006c55] dark:text-emerald-400 shrink-0" aria-hidden="true" />
                <span>
                  <strong>Espaço privado:</strong> visível apenas para você.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  const params = new URLSearchParams({
                    itemId,
                    itemType,
                    itemTitle,
                  });
                  navigate(`/disciplinas/${disciplineId}/notas?${params.toString()}`);
                }}
                className="h-7 px-2.5 rounded-lg bg-[#006c55] hover:bg-[#005845] text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
              >
                <span>Abrir em Minhas notas</span>
                <ExternalLink size={11} />
              </button>
            </div>

            {/* Status pessoal de estudo */}
            <div className="space-y-1.5">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <BookOpen size={12} aria-hidden="true" /> Meu status neste conteúdo
              </span>
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Status pessoal de estudo">
                {STUDY_STATUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={studyStatus === opt.id}
                    onClick={() => setStudyStatus(opt.id)}
                    className={`min-h-[38px] rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${DISCIPLINE_UI.FOCUS_RING} ${
                      studyStatus === opt.id
                        ? opt.activeClass
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-slate-300'
                    }`}
                  >
                    {studyStatus === opt.id && <CheckCircle2 size={12} aria-hidden="true" />}
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Tags rápidas */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10.5px] font-semibold text-slate-400 inline-flex items-center gap-1 mr-1">
                <Tag size={11} aria-hidden="true" /> Tags:
              </span>
              {QUICK_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => handleInsertTag(tag)}
                  className={`min-h-[30px] px-2.5 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-[#006c55]/15 hover:text-[#006c55] dark:hover:text-emerald-300 text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 transition-colors ${DISCIPLINE_UI.FOCUS_RING}`}
                >
                  {tag}
                </button>
              ))}
            </div>

            {loadingNote ? (
              <div className="py-10 flex justify-center text-slate-400">
                <Loader2 size={20} className="animate-spin" />
              </div>
            ) : (
              <textarea
                rows={7}
                value={personalNote}
                onChange={(e) => setPersonalNote(e.target.value)}
                placeholder="Monte seu fichamento, citações-chave, perguntas para a prova ou resumo próprio..."
                className="w-full flex-1 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-[16px] text-slate-900 dark:text-white leading-relaxed outline-none focus:ring-2 focus:ring-[#006c55]/30 resize-none"
              />
            )}

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                {itemType === 'material' && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      navigate(`/disciplinas/${disciplineId}/estudar/${itemId}`);
                    }}
                    className={`h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-[#006c55]/15 text-slate-700 dark:text-slate-200 hover:text-[#006c55] text-[11.5px] font-semibold inline-flex items-center gap-1.5 transition-colors ${DISCIPLINE_UI.FOCUS_RING}`}
                  >
                    <BookOpen size={13} />
                    <span>Abrir no Touch Preview</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    const params = new URLSearchParams({
                      itemId,
                      itemType,
                      itemTitle,
                    });
                    navigate(`/disciplinas/${disciplineId}/notas?${params.toString()}`);
                  }}
                  className={`h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-[#006c55]/15 text-slate-700 dark:text-slate-200 hover:text-[#006c55] text-[11.5px] font-semibold inline-flex items-center gap-1.5 transition-colors ${DISCIPLINE_UI.FOCUS_RING}`}
                >
                  <ExternalLink size={13} />
                  <span>Abrir em Minhas Notas</span>
                </button>
              </div>
              <button
                type="button"
                onClick={handleSaveNote}
                disabled={savingNote || loadingNote}
                className={`h-10 px-5 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center gap-2 shadow-sm disabled:opacity-50 transition-colors ${DISCIPLINE_UI.FOCUS_RING}`}
              >
                {savingNote ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                <span>Salvar Minha Organização</span>
              </button>
            </div>
            <span className="text-[10.5px] text-slate-400 inline-flex items-center gap-1 tabular-nums">
              {lastUpdatedAt ? (
                <>
                  <Clock size={11} aria-hidden="true" />
                  Atualizado em {formatDateTime(lastUpdatedAt)}
                </>
              ) : (
                'Ainda não salvo'
              )}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

export default ItemInteractionDrawer;
