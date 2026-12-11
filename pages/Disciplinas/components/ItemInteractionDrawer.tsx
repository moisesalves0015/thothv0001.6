import React, { useEffect, useState } from 'react';
import { X, MessageCircle, StickyNote, Send, Lock, Save, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { DisciplineService } from '../../../modules/discipline/discipline.service';
import { useAuth } from '../../../contexts/AuthContext';

interface ItemInteractionDrawerProps {
  disciplineId: string;
  itemId: string;
  itemType: 'material' | 'lesson' | 'announcement';
  itemTitle: string;
  isTeacher?: boolean;
  onClose: () => void;
}

/**
 * Painel de comunicação e organização pessoal do aluno em materiais, aulas e avisos:
 * - Aba 1: Comentários da Turma (comunicação aberta com professor e colegas)
 * - Aba 2: Minha Nota Pessoal (fichamento/resumo privado do aluno, sem upload extra)
 */
const ItemInteractionDrawer: React.FC<ItemInteractionDrawerProps> = ({
  disciplineId,
  itemId,
  itemType,
  itemTitle,
  isTeacher = false,
  onClose,
}) => {
  const { user, userProfile } = useAuth();
  const [tab, setTab] = useState<'comments' | 'note'>('comments');
  const [comments, setComments] = useState<
    Array<{ id: string; authorId: string; authorName: string; authorRole?: string; text: string; createdAt: number }>
  >([]);
  const [commentText, setCommentText] = useState('');
  const [loadingComments, setLoadingComments] = useState(true);
  const [sendingComment, setSendingComment] = useState(false);

  const [personalNote, setPersonalNote] = useState('');
  const [loadingNote, setLoadingNote] = useState(true);
  const [savingNote, setSavingNote] = useState(false);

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
  }, [disciplineId, itemId, user?.uid]);

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !commentText.trim() || sendingComment) return;
    setSendingComment(true);
    try {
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
      toast.success('Comentário publicado!');
    } catch {
      toast.error('Não foi possível enviar o comentário.');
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
      toast.success('Nota pessoal salva com privacidade!');
    } catch {
      toast.error('Erro ao salvar sua nota pessoal.');
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-slate-950/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[85dvh] bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#006c55] dark:text-emerald-400">
              {itemType === 'material'
                ? 'Material / Texto'
                : itemType === 'lesson'
                ? 'Aula'
                : 'Aviso da Disciplina'}
            </span>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {itemTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar painel"
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center justify-center shrink-0"
          >
            <X size={15} />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-4 pt-3 pb-2 flex items-center gap-2 border-b border-slate-100 dark:border-slate-800/80">
          <button
            type="button"
            onClick={() => setTab('comments')}
            className={`flex-1 h-9 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
              tab === 'comments'
                ? 'bg-[#006c55] text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            <MessageCircle size={13} />
            Comentários ({comments.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('note')}
            className={`flex-1 h-9 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
              tab === 'note'
                ? 'bg-[#006c55] text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            <StickyNote size={13} />
            Minha Nota Privada
          </button>
        </div>

        {/* Body */}
        {tab === 'comments' ? (
          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {loadingComments ? (
                <div className="py-10 flex justify-center text-slate-400">
                  <Loader2 size={20} className="animate-spin" />
                </div>
              ) : comments.length === 0 ? (
                <div className="py-10 text-center">
                  <MessageCircle size={26} className="mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Nenhum comentário ainda
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Inicie uma discussão ou tire uma dúvida sobre este conteúdo.
                  </p>
                </div>
              ) : (
                comments.map((c) => (
                  <div
                    key={c.id}
                    className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/60 dark:border-slate-700/60 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white">
                          {c.authorName}
                        </span>
                        {c.authorRole === 'Professor' && (
                          <span className="px-1.5 py-0.5 rounded bg-[#006c55]/15 text-[#006c55] dark:text-emerald-300 text-[9px] font-bold uppercase">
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
                    <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                      {c.text}
                    </p>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={handleSendComment}
              className="p-3 border-t border-slate-200/80 dark:border-slate-800 flex items-center gap-2"
            >
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Escreva um comentário ou resposta..."
                className="flex-1 h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#006c55]/30"
              />
              <button
                type="submit"
                disabled={!commentText.trim() || sendingComment}
                className="h-9 px-3.5 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45"
              >
                {sendingComment ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                Enviar
              </button>
            </form>
          </div>
        ) : (
          <div className="flex-1 p-4 flex flex-col gap-3">
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200/70 dark:border-amber-500/20 text-[11px] text-amber-800 dark:text-amber-300">
              <Lock size={13} className="shrink-0" />
              <span>
                Anotação 100% privada (fichamento, resumo ou lembrete pessoal). Apenas você visualiza.
              </span>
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
                placeholder="Escreva seu fichamento, citações importantes ou resumo pessoal sobre este conteúdo..."
                className="w-full flex-1 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white leading-relaxed outline-none focus:ring-2 focus:ring-[#006c55]/30 resize-none"
              />
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSaveNote}
                disabled={savingNote || loadingNote}
                className="h-9 px-4 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {savingNote ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                Salvar Nota Privada
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ItemInteractionDrawer;
