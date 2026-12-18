import React, { useEffect, useState } from 'react';
import {
  X,
  MessageCircle,
  StickyNote,
  Send,
  Lock,
  Globe,
  Save,
  Loader2,
  CheckCircle2,
  BookOpen,
  Tag,
} from 'lucide-react';
import { toast } from 'sonner';
import { DisciplineService } from '../../../modules/discipline/discipline.service';
import { useAuth } from '../../../contexts/AuthContext';

export type PersonalStudyStatus = 'to_study' | 'reviewing' | 'mastered';

interface ItemInteractionDrawerProps {
  disciplineId: string;
  itemId: string;
  itemType: 'material' | 'lesson' | 'announcement' | 'assignment' | 'evaluation' | 'faq' | 'reminder';
  itemTitle: string;
  initialTab?: 'comments' | 'note';
  isTeacher?: boolean;
  onCommentAdded?: (itemId: string) => void;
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
    activeClass: 'bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 border-emerald-400/50',
  },
];

const QUICK_TAGS = ['#Fichamento', '#Resumo', '#CaiNaProva', '#Dúvida'];

/**
 * Espaço rico de Estudo & Discussão do aluno dentro da disciplina:
 * - Comentários da Turma com opção de publicar para todos ou guardar só na nota privada
 * - Minha Organização Privada (fichamento, tags rápidas e status pessoal de estudo)
 */
const ItemInteractionDrawer: React.FC<ItemInteractionDrawerProps> = ({
  disciplineId,
  itemId,
  itemType,
  itemTitle,
  initialTab = 'comments',
  isTeacher = false,
  onCommentAdded,
  onClose,
}) => {
  const { user, userProfile } = useAuth();
  const [tab, setTab] = useState<'comments' | 'note'>(initialTab);
  const [comments, setComments] = useState<
    Array<{
      id: string;
      authorId: string;
      authorName: string;
      authorRole?: string;
      text: string;
      createdAt: number;
    }>
  >([]);
  const [commentText, setCommentText] = useState('');
  const [composerVisibility, setComposerVisibility] = useState<'public' | 'private'>('public');
  const [loadingComments, setLoadingComments] = useState(true);
  const [sendingComment, setSendingComment] = useState(false);

  const [personalNote, setPersonalNote] = useState('');
  const [studyStatus, setStudyStatus] = useState<PersonalStudyStatus>('to_study');
  const [loadingNote, setLoadingNote] = useState(true);
  const [savingNote, setSavingNote] = useState(false);

  const statusStorageKey = user?.uid
    ? `thoth_study_status_${disciplineId}_${user.uid}_${itemId}`
    : '';

  useEffect(() => {
    let mounted = true;
    setLoadingComments(true);
    DisciplineService.getItemComments(disciplineId, itemId)
      .then((data) => {
        if (mounted) setComments(data);
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoadingComments(false);
      });

    if (user?.uid) {
      setLoadingNote(true);
      if (statusStorageKey) {
        const savedStatus = localStorage.getItem(statusStorageKey) as PersonalStudyStatus | null;
        if (savedStatus) setStudyStatus(savedStatus);
      }
      DisciplineService.getPersonalNote(disciplineId, user.uid, itemId)
        .then((content) => {
          if (mounted) setPersonalNote(content);
        })
        .catch(() => {})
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
        await DisciplineService.savePersonalNote(
          disciplineId,
          user.uid,
          itemId,
          itemType,
          mergedNote
        );
        setPersonalNote(mergedNote);
        setCommentText('');
        setTab('note');
        toast.success('Adicionado à sua Nota Privada!');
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
        if (onCommentAdded) onCommentAdded(itemId);
        toast.success('Comentário publicado para a turma!');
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
      await DisciplineService.savePersonalNote(
        disciplineId,
        user.uid,
        itemId,
        itemType,
        personalNote
      );
      if (statusStorageKey) {
        localStorage.setItem(statusStorageKey, studyStatus);
      }
      toast.success('Sua organização pessoal foi salva!');
    } catch {
      toast.error('Erro ao salvar sua nota pessoal.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleInsertTag = (tag: string) => {
    setPersonalNote((prev) => (prev.includes(tag) ? prev : prev ? `${prev}\n${tag} ` : `${tag} `));
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-slate-950/50 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl max-h-[88dvh] bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-t-[28px] sm:rounded-[28px] border border-white/60 dark:border-white/10 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.35)] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header rico com destaque visual */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#006c55]/12 via-emerald-500/8 to-transparent border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#006c55] text-white flex items-center justify-center shadow-md shadow-[#006c55]/25 shrink-0">
              {tab === 'comments' ? <MessageCircle size={18} /> : <StickyNote size={18} />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <BookOpen size={11} className="text-[#006c55] dark:text-emerald-400 shrink-0" />
                <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#006c55] dark:text-emerald-400">
                  {itemType === 'material'
                    ? 'Material · Estudo & Discussão'
                    : itemType === 'lesson'
                    ? 'Aula · Estudo & Discussão'
                    : itemType === 'assignment'
                    ? 'Trabalho · Discussão & Nota'
                    : itemType === 'evaluation'
                    ? 'Avaliação · Discussão & Estudo'
                    : itemType === 'faq'
                    ? 'Dúvida · Discussão da Turma'
                    : itemType === 'reminder'
                    ? 'Lembrete · Interação'
                    : 'Aviso · Respostas & Nota'}
                </span>
              </div>
              <h3 className="text-[15px] font-bold text-slate-900 dark:text-white truncate leading-snug">
                {itemTitle}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar painel"
            className="w-8 h-8 rounded-full bg-white/80 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white border border-slate-200/70 dark:border-slate-700 flex items-center justify-center shrink-0 transition-colors"
          >
            <X size={15} />
          </button>
        </div>

        {/* Tabs convidativas */}
        <div className="px-5 pt-3 pb-2.5 flex items-center gap-2 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/60">
          <button
            type="button"
            onClick={() => setTab('comments')}
            className={`flex-1 h-10 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-all ${
              tab === 'comments'
                ? 'bg-[#006c55] text-white shadow-md shadow-[#006c55]/20'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700 hover:border-[#006c55]/40'
            }`}
          >
            <MessageCircle size={14} />
            <span>Discussão da Turma ({comments.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('note')}
            className={`flex-1 h-10 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-all ${
              tab === 'note'
                ? 'bg-amber-500 text-white shadow-md shadow-amber-500/20'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700 hover:border-amber-400/50'
            }`}
          >
            <StickyNote size={14} />
            <span>Minha Nota & Fichamento</span>
          </button>
        </div>

        {/* Body */}
        {tab === 'comments' ? (
          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {loadingComments ? (
                <div className="py-12 flex justify-center text-slate-400">
                  <Loader2 size={22} className="animate-spin" />
                </div>
              ) : comments.length === 0 ? (
                <div className="py-10 px-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700 text-center">
                  <MessageCircle
                    size={28}
                    className="mx-auto text-[#006c55]/60 dark:text-emerald-400/60 mb-2"
                  />
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Comece a conversa sobre este conteúdo
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 max-w-xs mx-auto">
                    Compartilhe uma dúvida, ponto de vista com a turma ou escolha salvar apenas para você.
                  </p>
                </div>
              ) : (
                comments.map((c) => (
                  <div
                    key={c.id}
                    className="p-3.5 rounded-2xl bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-full bg-[#006c55]/15 text-[#006c55] dark:text-emerald-300 text-[10px] font-bold flex items-center justify-center">
                          {(c.authorName || 'A').slice(0, 1).toUpperCase()}
                        </div>
                        <span className="text-xs font-semibold text-slate-900 dark:text-white">
                          {c.authorName}
                        </span>
                        {c.authorRole === 'Professor' && (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#006c55]/15 text-[#006c55] dark:text-emerald-300 text-[9px] font-bold uppercase">
                            Professor
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400 tabular-nums">
                        {new Date(c.createdAt).toLocaleDateString('pt-BR', {
                          day: '2-digit',
                          month: 'short',
                        })}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap pl-8">
                      {c.text}
                    </p>
                  </div>
                ))
              )}
            </div>

            {/* Composer com seletor Público (Turma) vs Privado (Só para mim) */}
            <form
              onSubmit={handleSendComment}
              className="p-4 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                  Visibilidade:
                </span>
                <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-0.5">
                  <button
                    type="button"
                    onClick={() => setComposerVisibility('public')}
                    className={`px-2.5 py-1 rounded-lg text-[10.5px] font-semibold inline-flex items-center gap-1 transition-all ${
                      composerVisibility === 'public'
                        ? 'bg-[#006c55] text-white'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <Globe size={11} />
                    Para a Turma
                  </button>
                  <button
                    type="button"
                    onClick={() => setComposerVisibility('private')}
                    className={`px-2.5 py-1 rounded-lg text-[10.5px] font-semibold inline-flex items-center gap-1 transition-all ${
                      composerVisibility === 'private'
                        ? 'bg-amber-500 text-white'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <Lock size={11} />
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
                      ? 'Escreva um comentário para a turma...'
                      : 'Escreva uma anotação rápida privada...'
                  }
                  className="flex-1 h-11 px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[16px] text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#006c55]/30"
                />
                <button
                  type="submit"
                  disabled={!commentText.trim() || sendingComment}
                  className={`h-10 px-4 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 transition-colors ${
                    composerVisibility === 'private'
                      ? 'bg-amber-500 hover:bg-amber-600'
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
            {/* Banner privacidade */}
            <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/20 text-[11.5px] text-amber-800 dark:text-amber-300">
              <Lock size={14} className="shrink-0" />
              <span>
                <strong>Sua edição pessoal:</strong> fichamento, status de estudo e anotações visíveis apenas para você.
              </span>
            </div>

            {/* Status pessoal de estudo */}
            <div className="space-y-1.5">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <BookOpen size={12} /> Meu status neste conteúdo
              </span>
              <div className="grid grid-cols-3 gap-2">
                {STUDY_STATUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStudyStatus(opt.id)}
                    className={`h-9 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                      studyStatus === opt.id
                        ? opt.activeClass
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {studyStatus === opt.id && <CheckCircle2 size={12} />}
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Tags rápidas */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10.5px] font-semibold text-slate-400 inline-flex items-center gap-1 mr-1">
                <Tag size={11} /> Inserir tag:
              </span>
              {QUICK_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => handleInsertTag(tag)}
                  className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-[#006c55]/15 hover:text-[#006c55] dark:hover:text-emerald-300 text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 transition-colors"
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
                className="w-full flex-1 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-[16px] text-slate-900 dark:text-white leading-relaxed outline-none focus:ring-2 focus:ring-amber-400/40 resize-none"
              />
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSaveNote}
                disabled={savingNote || loadingNote}
                className="h-10 px-5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold inline-flex items-center gap-2 shadow-sm disabled:opacity-50 transition-colors"
              >
                {savingNote ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                <span>Salvar Minha Organização</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ItemInteractionDrawer;
