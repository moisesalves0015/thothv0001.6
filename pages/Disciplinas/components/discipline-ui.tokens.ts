/**
 * Tokens visuais e taxonomia oficial da página de Disciplina do Thoth.
 * Garante largura previsível, área clicável acessível (>= 36px),
 * padronização de ícones e coerência entre modo claro e escuro.
 */

export type PersonalStudyStatus = 'to_study' | 'reviewing' | 'mastered';
export type DisciplineViewMode = 'cards' | 'list';

export type DisciplineItemType =
  | 'material'
  | 'lesson'
  | 'announcement'
  | 'assignment'
  | 'evaluation'
  | 'faq'
  | 'reminder'
  | 'custom';

export interface PersonalNoteSummary {
  itemId?: string;
  itemType?: DisciplineItemType;
  title?: string;
  content: string;
  hasNote: boolean;
  studyStatus?: PersonalStudyStatus;
  priority?: 'normal' | 'high';
  pinned?: boolean;
  order?: number;
  parentNoteId?: string;
  updatedAt?: number;
}

export const DISCIPLINE_UI = {
  /** Largura padronizada para caber 2 cards confortavelmente na coluna principal de 660px */
  CARD_WIDTH_MAIN: 'w-[min(calc(100vw-32px),304px)] sm:w-[304px]',
  /** Largura adaptada para a coluna lateral estreita no desktop (315px) */
  CARD_WIDTH_SIDEBAR: 'w-[min(calc(100vw-32px),280px)] sm:w-[280px] lg:w-[282px]',
  /** Altura mínima enxuta e proporcional (sem espaço morto vertical) */
  CARD_MIN_HEIGHT: 'min-h-[168px]',
  /** Superfície editorial padrão herdada do PostCard da Home */
  CARD_SURFACE:
    'thoth-card-surface select-none flex-shrink-0 snap-start flex flex-col justify-between bg-white/95 dark:bg-slate-800/95 backdrop-blur-xl rounded-[22px] p-4 border border-slate-200/75 dark:border-white/[0.09] shadow-[0_2px_10px_-4px_rgba(15,23,42,0.07)] hover:shadow-[0_12px_28px_-14px_rgba(0,108,85,0.2)] hover:border-slate-300/90 dark:hover:border-white/20 transition-all duration-200',
  /** Container de seção padrão (espelho exato das caixas da Home) */
  SECTION_SHELL:
    'liquid-glass rounded-[24px] overflow-hidden border border-white/40 dark:border-white/10 shadow-xl flex flex-col',
  /** Espaçamento padrão do viewport horizontal com margem esquerda preservada no 1º card */
  CAROUSEL_TRACK:
    'pl-4 pr-4 scroll-pl-4 scroll-pr-4 pb-4 pt-1 flex items-stretch gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar touch-pan-x touch-pan-y',
  /** Padrão de ícones de interação */
  ICON_SIZE: 13.5,
  ICON_STROKE: 1.9,
  /** Área clicável acessível e compacta */
  TOUCH_TARGET: 'min-w-[36px] min-h-[36px]',
  /** Foco visível acessível */
  FOCUS_RING:
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#006c55] dark:focus-visible:ring-emerald-400 focus-visible:ring-offset-1 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-900',
} as const;

export const PERSONAL_STATUS_META: Record<
  PersonalStudyStatus,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    dotClass: string;
  }
> = {
  to_study: {
    label: 'A estudar',
    shortLabel: 'A estudar',
    badgeClass:
      'bg-sky-500/10 dark:bg-sky-400/15 text-sky-700 dark:text-sky-300 border-sky-500/25 dark:border-sky-400/30',
    dotClass: 'bg-sky-500',
  },
  reviewing: {
    label: 'Revisando',
    shortLabel: 'Revisando',
    badgeClass:
      'bg-amber-500/10 dark:bg-amber-400/15 text-amber-700 dark:text-amber-300 border-amber-500/25 dark:border-amber-400/30',
    dotClass: 'bg-amber-500',
  },
  mastered: {
    label: 'Dominado',
    shortLabel: 'Dominado',
    badgeClass:
      'bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 border-[#006c55]/25 dark:border-emerald-400/30',
    dotClass: 'bg-[#006c55] dark:bg-emerald-400',
  },
};

/**
 * Formata resumo social conciso para comunicar participação coletiva real sem poluir o card.
 */
export function buildParticipationSummary(params: {
  currentUid?: string;
  likes?: string[];
  acks?: string[];
  useful?: string[];
  commentCount?: number;
}): string {
  const { currentUid, likes = [], acks = [], useful = [], commentCount = 0 } = params;
  const uniquePeople = new Set<string>([...likes, ...acks, ...useful]);
  const parts: string[] = [];

  if (uniquePeople.size > 0) {
    const includesMe = Boolean(currentUid && uniquePeople.has(currentUid));
    if (includesMe && uniquePeople.size === 1) {
      parts.push('Você interagiu');
    } else if (includesMe && uniquePeople.size > 1) {
      parts.push(`Você e mais ${uniquePeople.size - 1}`);
    } else if (uniquePeople.size === 1) {
      parts.push('1 pessoa interagiu');
    } else {
      parts.push(`${uniquePeople.size} pessoas interagiram`);
    }
  }

  if (commentCount > 0) {
    parts.push(`${commentCount} ${commentCount === 1 ? 'comentário' : 'comentários'}`);
  }

  return parts.join(' · ');
}
