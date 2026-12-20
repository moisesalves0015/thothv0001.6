import {
  StudyAnnotationColor,
  StudyBookmarkTag,
  StudyProgressStatus,
  StudyReviewState,
} from '../../../types';

export type StudyRailTab =
  | 'navigation'
  | 'highlights'
  | 'notes'
  | 'review'
  | 'progress'
  | 'settings';

export const HIGHLIGHT_SEMANTICS: Record<
  StudyAnnotationColor,
  {
    label: string;
    meaning: string;
    dotClass: string;
    badgeClass: string;
    overlayBg: string;
    borderClass: string;
  }
> = {
  yellow: {
    label: 'Ideia principal',
    meaning: 'Ponto central ou tese do autor',
    dotClass: 'bg-amber-400',
    badgeClass: 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200',
    overlayBg: 'rgba(251, 191, 36, 0.34)',
    borderClass: 'border-amber-300/80 dark:border-amber-500/40',
  },
  green: {
    label: 'Compreendido',
    meaning: 'Conceito entendido com clareza',
    dotClass: 'bg-[#006c55]',
    badgeClass: 'bg-emerald-100 text-[#006c55] dark:bg-emerald-500/20 dark:text-emerald-200',
    overlayBg: 'rgba(0, 108, 85, 0.25)',
    borderClass: 'border-emerald-300/80 dark:border-emerald-500/40',
  },
  blue: {
    label: 'Referência / Definição',
    meaning: 'Termo técnico, citação ou definição',
    dotClass: 'bg-sky-500',
    badgeClass: 'bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-200',
    overlayBg: 'rgba(14, 165, 233, 0.26)',
    borderClass: 'border-sky-300/80 dark:border-sky-500/40',
  },
  rose: {
    label: 'Dúvida / Revisar',
    meaning: 'Ponto que precisa de revisão ou pergunta',
    dotClass: 'bg-rose-500',
    badgeClass: 'bg-rose-100 text-rose-900 dark:bg-rose-500/20 dark:text-rose-200',
    overlayBg: 'rgba(244, 63, 94, 0.26)',
    borderClass: 'border-rose-300/80 dark:border-rose-500/40',
  },
};

export const BOOKMARK_TAG_META: Record<
  StudyBookmarkTag,
  { label: string; toneClass: string }
> = {
  important: {
    label: 'Página importante',
    toneClass: 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200',
  },
  review_later: {
    label: 'Revisar depois',
    toneClass: 'bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-200',
  },
  doubt: {
    label: 'Dúvida',
    toneClass: 'bg-rose-100 text-rose-900 dark:bg-rose-500/20 dark:text-rose-200',
  },
  mastered: {
    label: 'Conceito dominado',
    toneClass: 'bg-emerald-100 text-[#006c55] dark:bg-emerald-500/20 dark:text-emerald-200',
  },
  exam: {
    label: 'Possível conteúdo de prova',
    toneClass: 'bg-purple-100 text-purple-900 dark:bg-purple-500/20 dark:text-purple-200',
  },
};

export const STUDY_STATUS_META: Record<
  StudyProgressStatus,
  { label: string; dotClass: string }
> = {
  not_started: { label: 'Não iniciado', dotClass: 'bg-slate-400' },
  in_progress: { label: 'Em estudo', dotClass: 'bg-sky-500' },
  review: { label: 'Revisar', dotClass: 'bg-amber-500' },
  completed: { label: 'Concluído', dotClass: 'bg-[#006c55]' },
};

export const REVIEW_STATE_META: Record<
  StudyReviewState,
  { label: string; badgeClass: string }
> = {
  new: {
    label: 'Novo',
    badgeClass: 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300',
  },
  review: {
    label: 'Preciso revisar',
    badgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200',
  },
  remembered: {
    label: 'Lembrei',
    badgeClass: 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200',
  },
  mastered: {
    label: 'Dominei',
    badgeClass: 'bg-emerald-100 text-[#006c55] dark:bg-emerald-500/20 dark:text-emerald-200',
  },
};

export const STUDY_KEYBOARD_SHORTCUTS = [
  { keys: 'Esc', description: 'Fechar painel aberto ou sair do modo foco' },
  { keys: '← / →', description: 'Página anterior / próxima (modo página)' },
  { keys: 'PageUp / PageDown', description: 'Navegar entre páginas' },
  { keys: 'Home / End', description: 'Ir para primeira / última página' },
  { keys: 'Ctrl / Cmd + F', description: 'Abrir busca textual no documento' },
  { keys: 'Ctrl / Cmd + S', description: 'Salvar nota ou fichamento ativo' },
  { keys: 'B', description: 'Criar marcador nesta página' },
  { keys: 'N', description: 'Abrir nota rápida da página' },
  { keys: 'H', description: 'Abrir opções de marcação na seleção' },
  { keys: 'R', description: 'Abrir painel de Revisão ativa' },
];
