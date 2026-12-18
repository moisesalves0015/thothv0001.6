import React from 'react';
import { ChevronRight } from 'lucide-react';
import {
  DISCIPLINE_UI,
  PersonalStudyStatus,
} from './discipline-ui.tokens';
import PersonalStudyBadge from './PersonalStudyBadge';
import DisciplineCardActions, { DisciplineCardActionsConfig } from './DisciplineCardActions';

export interface DisciplineSocialCardProps {
  /** Contexto do carrossel: feed principal (320px) ou lateral estreita (276px no desktop) */
  variant?: 'main' | 'sidebar';
  /** Destaque sutil para comunicados oficiais do professor sem quebrar o sistema de cards */
  officialAccent?: 'none' | 'emerald' | 'amber';
  /** Cabeçalho superior esquerdo: avatar ou ícone de tipo */
  leading?: React.ReactNode;
  /** Autor ou categoria */
  metaTop: string;
  /** Data, prazo ou contexto secundário */
  metaSub?: string;
  /** Selo único discreto no canto superior direito */
  statusLabel?: string;
  statusTone?: 'neutral' | 'emerald' | 'amber' | 'rose';
  /** Ação contextual no canto superior direito (ex: baixar arquivo) */
  topRightAction?: React.ReactNode;
  /** Título principal (máximo 2 linhas) */
  title: string;
  /** Descrição opcional (máximo 3 linhas) */
  description?: string;
  /** Linha secundária de destaque (ex: prazo, data de prova ou pontuação) */
  highlightMeta?: string;
  /** Conteúdo extra contextual opcional (ex: botão responder do professor na FAQ) */
  extraContent?: React.ReactNode;
  /** Resumo de participação coletiva (ex: "Você e mais 4 · 2 comentários") */
  participationSummary?: string;
  /** Estado pessoal PRIVADO do estudante neste item */
  personalStatus?: PersonalStudyStatus;
  hasPersonalNote?: boolean;
  /** Ações padronizadas na ordem: Curtir, Ciente/Útil, Comentar, Nota */
  actions: DisciplineCardActionsConfig;
  /** Affordance clara para abrir detalhes completos quando houver descrição longa */
  onOpenDetails?: () => void;
  detailsLabel?: string;
}

const STATUS_TONE_CLASS: Record<NonNullable<DisciplineSocialCardProps['statusTone']>, string> = {
  neutral:
    'bg-slate-100/90 dark:bg-white/[0.07] text-slate-600 dark:text-slate-300 border-slate-200/70 dark:border-white/10',
  emerald:
    'bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 border-[#006c55]/20 dark:border-emerald-400/25',
  amber:
    'bg-amber-500/10 dark:bg-amber-400/15 text-amber-700 dark:text-amber-300 border-amber-500/20 dark:border-amber-400/25',
  rose:
    'bg-rose-500/10 dark:bg-rose-400/15 text-rose-600 dark:text-rose-300 border-rose-500/20 dark:border-rose-400/25',
};

/**
 * Componente base único para todos os conteúdos da página de Disciplina:
 * Aulas, Materiais, Trabalhos, Avaliações, Avisos, Dúvidas e Lembretes.
 *
 * Estrutura fixa em 5 zonas:
 * 1. Cabeçalho editorial do item
 * 2. Corpo (título, descrição, metadados e "Ver detalhes")
 * 3. Resumo de participação coletiva
 * 4. Área pessoal privada (status de estudo + nota salva)
 * 5. Barra de ações social padronizada no rodapé
 */
const DisciplineSocialCard: React.FC<DisciplineSocialCardProps> = ({
  variant = 'main',
  officialAccent = 'none',
  leading,
  metaTop,
  metaSub,
  statusLabel,
  statusTone = 'neutral',
  topRightAction,
  title,
  description,
  highlightMeta,
  extraContent,
  participationSummary,
  personalStatus,
  hasPersonalNote = false,
  actions,
  onOpenDetails,
  detailsLabel = 'Ver detalhes',
}) => {
  const widthClass =
    variant === 'sidebar' ? DISCIPLINE_UI.CARD_WIDTH_SIDEBAR : DISCIPLINE_UI.CARD_WIDTH_MAIN;

  const accentBorderClass =
    officialAccent === 'amber'
      ? 'border-l-[3px] border-l-amber-500 dark:border-l-amber-400'
      : officialAccent === 'emerald'
      ? 'border-l-[3px] border-l-[#006c55] dark:border-l-emerald-400'
      : '';

  return (
    <article
      className={`${DISCIPLINE_UI.CARD_SURFACE} ${widthClass} ${DISCIPLINE_UI.CARD_MIN_HEIGHT} ${accentBorderClass}`}
    >
      {/* 1. CABEÇALHO DO ITEM */}
      <div className="space-y-3 flex-1 flex flex-col">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {leading && <div className="shrink-0">{leading}</div>}
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-semibold text-slate-800 dark:text-slate-100 truncate leading-tight">
                {metaTop}
              </p>
              {metaSub && (
                <p className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate mt-0.5 tabular-nums">
                  {metaSub}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {statusLabel && (
              <span
                className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold tracking-tight ${STATUS_TONE_CLASS[statusTone]}`}
              >
                {statusLabel}
              </span>
            )}
            {topRightAction}
          </div>
        </div>

        {/* 2. CORPO */}
        <div className="space-y-1.5 flex-1">
          <h3 className="text-[14px] font-semibold text-slate-900 dark:text-white tracking-[-0.01em] leading-snug line-clamp-2">
            {title}
          </h3>

          {highlightMeta && (
            <p className="text-[11px] font-semibold text-[#006c55] dark:text-emerald-400 tabular-nums">
              {highlightMeta}
            </p>
          )}

          {description && (
            <p className="text-[12px] text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
              {description}
            </p>
          )}

          <div className="flex items-center flex-wrap gap-2 pt-0.5">
            {onOpenDetails && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenDetails();
                }}
                className={`inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#006c55] dark:text-emerald-400 hover:underline rounded ${DISCIPLINE_UI.FOCUS_RING}`}
              >
                <span>{detailsLabel}</span>
                <ChevronRight size={12} strokeWidth={2.2} aria-hidden="true" />
              </button>
            )}
            {extraContent}
          </div>
        </div>

        {/* 3. RESUMO DE PARTICIPAÇÃO & 4. ÁREA PESSOAL PRIVADA */}
        {(participationSummary || personalStatus || hasPersonalNote) && (
          <div className="space-y-1.5 pt-1">
            {participationSummary && (
              <p className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
                {participationSummary}
              </p>
            )}
            {(personalStatus || hasPersonalNote) && (
              <PersonalStudyBadge
                studyStatus={personalStatus}
                hasNote={hasPersonalNote}
                onClick={() => actions.note?.onClick()}
              />
            )}
          </div>
        )}
      </div>

      {/* 5. BARRA DE AÇÕES SOCIAL PADRONIZADA */}
      <DisciplineCardActions actions={actions} />
    </article>
  );
};

export default DisciplineSocialCard;
