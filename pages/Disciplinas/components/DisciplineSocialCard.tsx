import React from 'react';
import {
  DISCIPLINE_UI,
  DisciplineViewMode,
  PersonalStudyStatus,
} from './discipline-ui.tokens';
import PersonalStudyBadge from './PersonalStudyBadge';
import DisciplineCardActions, { DisciplineCardActionsConfig } from './DisciplineCardActions';

export interface DisciplineSocialCardProps {
  /** Contexto do carrossel: feed principal (304px) ou lateral estreita (282px no desktop) */
  variant?: 'main' | 'sidebar';
  /** Formato de exibição escolhido pelo usuário ('cards' ou 'list') */
  viewMode?: DisciplineViewMode;
  /** Destaque sutil para comunicados oficiais do professor */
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
  /** Título principal */
  title: string;
  /** Descrição opcional */
  description?: string;
  /** Linha secundária de destaque (ex: prazo, data de prova ou pontuação) */
  highlightMeta?: string;
  /** Conteúdo extra contextual opcional (ex: botão responder do professor na FAQ) */
  extraContent?: React.ReactNode;
  /** Resumo de participação coletiva */
  participationSummary?: string;
  /** Estado pessoal PRIVADO do estudante neste item */
  personalStatus?: PersonalStudyStatus;
  hasPersonalNote?: boolean;
  /** Ações contextuais pertinentes ao tipo deste item */
  actions: DisciplineCardActionsConfig;
  /** Clique direto no corpo do item para abrir a conversa/conteúdo completo sem pop-ups encadeados */
  onOpenDetails?: () => void;
}

const STATUS_TONE_STYLE: Record<
  NonNullable<DisciplineSocialCardProps['statusTone']>,
  { pill: string; dot: string }
> = {
  neutral: {
    pill: 'bg-slate-100/90 dark:bg-white/[0.07] text-slate-600 dark:text-slate-300 border-slate-200/70 dark:border-white/10',
    dot: 'bg-slate-400 dark:bg-slate-500',
  },
  emerald: {
    pill: 'bg-[#006c55]/[0.09] dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 border-[#006c55]/20 dark:border-emerald-400/25',
    dot: 'bg-[#006c55] dark:bg-emerald-400',
  },
  amber: {
    pill: 'bg-amber-500/10 dark:bg-amber-400/15 text-amber-700 dark:text-amber-300 border-amber-500/20 dark:border-amber-400/25',
    dot: 'bg-amber-500 dark:bg-amber-400',
  },
  rose: {
    pill: 'bg-rose-500/10 dark:bg-rose-400/15 text-rose-600 dark:text-rose-300 border-rose-500/20 dark:border-rose-400/25',
    dot: 'bg-rose-500 dark:bg-rose-400',
  },
};

/**
 * Item social unificado da página de Disciplina (reconstruído do zero no padrão editorial da Home):
 * - Modo 'list': linhas limpas e leves de ponta a ponta (estilo RemindersBox da Home), alta legibilidade e baixa altura vertical
 * - Modo 'cards': cards editoriais elegantes com hierarquia clara, selo com ponto indicador, destaque de prazo e barra de ações limpa
 */
const DisciplineSocialCard: React.FC<DisciplineSocialCardProps> = ({
  variant = 'main',
  viewMode = 'cards',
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
  personalStatus,
  hasPersonalNote = false,
  actions,
  onOpenDetails,
}) => {
  const toneStyle = STATUS_TONE_STYLE[statusTone];

  const listAccentClass =
    officialAccent === 'amber'
      ? 'border-l-[2.5px] border-l-amber-500 dark:border-l-amber-400'
      : officialAccent === 'emerald'
      ? 'border-l-[2.5px] border-l-[#006c55] dark:border-l-emerald-400'
      : '';

  // =========================================================================
  // MODO LISTA: Editorial limpo, escaneável e enxuto (inspirado na Home)
  // =========================================================================
  if (viewMode === 'list') {
    return (
      <article
        onClick={onOpenDetails}
        className={`group/row px-4 py-3 bg-transparent hover:bg-white/65 dark:hover:bg-white/[0.04] transition-colors select-none ${listAccentClass} ${
          onOpenDetails ? 'cursor-pointer' : ''
        }`}
      >
        <div className="flex items-start gap-3">
          {leading && (
            <div className="shrink-0 mt-0.5 transition-transform duration-200 group-hover/row:scale-[1.03]">
              {leading}
            </div>
          )}

          <div className="min-w-0 flex-1">
            {/* Linha 1: Título + Selo / Ação rápida à direita */}
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-[13px] font-semibold text-slate-900 dark:text-white tracking-[-0.01em] leading-snug line-clamp-1 group-hover/row:text-[#006c55] dark:group-hover/row:text-emerald-300 transition-colors">
                {title}
              </h3>

              <div className="flex items-center gap-1.5 shrink-0">
                {statusLabel && (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[9px] font-semibold tracking-tight ${toneStyle.pill}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${toneStyle.dot}`} aria-hidden="true" />
                    {statusLabel}
                  </span>
                )}
                {topRightAction}
              </div>
            </div>

            {/* Linha 2: Metadados sutis + Prazo/Destaque em esmeralda */}
            <div className="mt-0.5 flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-[10.5px] text-slate-500 dark:text-slate-400 leading-tight">
              <span className="font-medium text-slate-600 dark:text-slate-300 truncate max-w-[160px]">
                {metaTop}
              </span>
              {metaSub && (
                <>
                  <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                  <span className="tabular-nums truncate">{metaSub}</span>
                </>
              )}
              {highlightMeta && (
                <>
                  <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                  <span className="font-semibold text-[#006c55] dark:text-emerald-400 tabular-nums">
                    {highlightMeta}
                  </span>
                </>
              )}
            </div>

            {/* Linha 3 (opcional): Descrição limpa em até 2 linhas */}
            {description && (
              <p className="mt-1 text-[11.5px] text-slate-600 dark:text-slate-300/90 leading-snug line-clamp-2">
                {description}
              </p>
            )}

            {extraContent && <div className="mt-1.5">{extraContent}</div>}

            {/* Rodapé enxuto: Ações inline leves + Status privado */}
            <div className="mt-1.5 flex items-center justify-between gap-2 flex-wrap">
              <div className="min-w-0 flex-1">
                <DisciplineCardActions actions={actions} compact />
              </div>
              {(personalStatus || hasPersonalNote) && (
                <PersonalStudyBadge
                  studyStatus={personalStatus}
                  hasNote={hasPersonalNote}
                  onClick={() => actions.note?.onClick()}
                />
              )}
            </div>
          </div>
        </div>
      </article>
    );
  }

  // =========================================================================
  // MODO CARDS: Editorial premium, arejado e elegante (padrão Home)
  // =========================================================================
  const widthClass =
    variant === 'sidebar' ? DISCIPLINE_UI.CARD_WIDTH_SIDEBAR : DISCIPLINE_UI.CARD_WIDTH_MAIN;

  const topAccentStrip =
    officialAccent === 'amber'
      ? 'before:content-[""] before:absolute before:inset-x-5 before:top-0 before:h-[2.5px] before:rounded-b-full before:bg-amber-500/80'
      : officialAccent === 'emerald'
      ? 'before:content-[""] before:absolute before:inset-x-5 before:top-0 before:h-[2.5px] before:rounded-b-full before:bg-[#006c55]/80 dark:before:bg-emerald-400/80'
      : '';

  return (
    <article
      onClick={onOpenDetails}
      className={`group/card relative ${DISCIPLINE_UI.CARD_SURFACE} ${widthClass} ${DISCIPLINE_UI.CARD_MIN_HEIGHT} overflow-hidden ${topAccentStrip} ${
        onOpenDetails ? 'cursor-pointer' : ''
      }`}
    >
      <div className="flex flex-col flex-1 min-w-0">
        {/* Cabeçalho do card: Identidade enxuta + Selo elegante */}
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {leading && <div className="shrink-0">{leading}</div>}
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate leading-tight">
                {metaTop}
              </p>
              {metaSub && (
                <p className="text-[10px] font-medium text-slate-400 dark:text-slate-500 truncate mt-0.5 tabular-nums">
                  {metaSub}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {statusLabel && (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[9.5px] font-semibold tracking-tight ${toneStyle.pill}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${toneStyle.dot}`} aria-hidden="true" />
                {statusLabel}
              </span>
            )}
            {topRightAction}
          </div>
        </div>

        {/* Corpo editorial: Título forte + Pill de prazo/valor + Descrição arejada */}
        <div className="flex-1 flex flex-col gap-1.5 min-w-0">
          <h3 className="text-[14px] font-semibold text-slate-900 dark:text-white tracking-[-0.015em] leading-[1.32] line-clamp-2 group-hover/card:text-[#006c55] dark:group-hover/card:text-emerald-300 transition-colors">
            {title}
          </h3>

          {highlightMeta && (
            <span className="inline-flex items-center w-fit px-2 py-0.5 rounded-md bg-[#006c55]/[0.07] dark:bg-emerald-500/12 text-[10.5px] font-semibold text-[#006c55] dark:text-emerald-300 tabular-nums">
              {highlightMeta}
            </span>
          )}

          {description && (
            <p className="text-[11.5px] text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
              {description}
            </p>
          )}

          {extraContent && <div className="pt-0.5">{extraContent}</div>}
        </div>

        {(personalStatus || hasPersonalNote) && (
          <div className="pt-2">
            <PersonalStudyBadge
              studyStatus={personalStatus}
              hasNote={hasPersonalNote}
              onClick={() => actions.note?.onClick()}
            />
          </div>
        )}
      </div>

      <DisciplineCardActions actions={actions} />
    </article>
  );
};

export default DisciplineSocialCard;
