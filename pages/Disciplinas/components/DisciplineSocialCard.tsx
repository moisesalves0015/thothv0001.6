import React, { useState } from 'react';
import { motion, AnimatePresence, PanInfo } from 'framer-motion';
import {
  CheckCircle2,
  ExternalLink,
  Lightbulb,
  MessageCircle,
  MoreHorizontal,
  NotebookPen,
  Share2,
  X,
} from 'lucide-react';
import {
  DISCIPLINE_UI,
  DisciplineViewMode,
  PersonalStudyStatus,
} from './discipline-ui.tokens';
import PersonalStudyBadge from './PersonalStudyBadge';
import { DisciplineCardActionsConfig } from './DisciplineCardActions';
import SwipeableCard from '../../../components/shared/SwipeableCard';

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
  /** Sinal de status editorial discreto no canto superior direito */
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
  /** Ações contextuais pertinentes ao tipo deste item (concentradas no menu deslizante) */
  actions: DisciplineCardActionsConfig;
  /** Clique direto no corpo do item para abrir a conversa/conteúdo completo sem pop-ups encadeados */
  onOpenDetails?: () => void;
}

/**
 * Sinal editorial fino estilo Apple (sem cantos arredondados genéricos):
 * Barra vertical de 2px + tipografia limpa em caixa alta.
 */
const STATUS_SIGNAL_STYLE: Record<
  NonNullable<DisciplineSocialCardProps['statusTone']>,
  { bar: string; text: string }
> = {
  neutral: {
    bar: 'bg-slate-400 dark:bg-slate-500',
    text: 'text-slate-500 dark:text-slate-400',
  },
  emerald: {
    bar: 'bg-[#006c55] dark:bg-emerald-400',
    text: 'text-[#006c55] dark:text-emerald-400',
  },
  amber: {
    bar: 'bg-amber-600 dark:bg-amber-400',
    text: 'text-amber-700 dark:text-amber-400',
  },
  rose: {
    bar: 'bg-rose-600 dark:bg-rose-400',
    text: 'text-rose-600 dark:text-rose-400',
  },
};

const StatusSignal: React.FC<{
  label: string;
  tone: NonNullable<DisciplineSocialCardProps['statusTone']>;
}> = ({ label, tone }) => {
  const s = STATUS_SIGNAL_STYLE[tone];
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-[9.5px] font-semibold uppercase tracking-[0.11em] whitespace-nowrap shrink-0 ${s.text}`}
    >
      <span className={`w-[2px] h-2.5 ${s.bar}`} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
};

/**
 * Item editorial estilo Apple da página de Disciplina:
 * - Foco total no texto (título, legenda, prazo e mensagem) sem botões de reação poluindo a frente
 * - Linha divisória limpa delimitando o corpo (body) e o rodapé discreto (bottom)
 * - Todas as ações (Ciente, Útil, Comentar, Nota, Enviar, Abrir) ficam no menu deslizante 100% opaco
 *   (acessível arrastando para a esquerda ou tocando no botão de menu)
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
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const handlePanEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (Math.abs(info.offset.x) > Math.abs(info.offset.y) * 1.25) {
      if (info.offset.x < -40) {
        setIsDrawerOpen(true);
      } else if (info.offset.x > 30 && isDrawerOpen) {
        setIsDrawerOpen(false);
      }
    }
  };

  // Resumo discreto de interações no rodapé (sem botões poluindo o card)
  const summaryParts: string[] = [];
  if (actions.acknowledge?.active) {
    summaryParts.push(
      actions.acknowledge.count > 1 ? `Ciente (${actions.acknowledge.count})` : 'Ciente ✓'
    );
  } else if (actions.acknowledge && actions.acknowledge.count > 0) {
    summaryParts.push(`${actions.acknowledge.count} ${actions.acknowledge.count === 1 ? 'ciente' : 'cientes'}`);
  }
  if (actions.useful && actions.useful.count > 0) {
    summaryParts.push(`${actions.useful.count} útil`);
  }
  if (actions.comment && actions.comment.count > 0) {
    summaryParts.push(
      `${actions.comment.count} ${actions.comment.count === 1 ? 'comentário' : 'comentários'}`
    );
  }

  // Menu deslizante 100% opaco (zero vazamento do conteúdo atrás) e bem estruturado
  const quickMenuOverlay = (
    <AnimatePresence>
      {isDrawerOpen && (
        <motion.div
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', stiffness: 400, damping: 36 }}
          onClick={(e) => e.stopPropagation()}
          className={`absolute inset-0 z-30 bg-white dark:bg-slate-900 flex flex-col justify-between ${
            viewMode === 'list' ? 'px-3.5 py-2' : 'p-4'
          }`}
        >
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200/80 dark:border-white/10">
            <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400 truncate">
              Ações · {title}
            </span>
            <button
              type="button"
              onClick={() => setIsDrawerOpen(false)}
              aria-label="Fechar menu de ações"
              className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 transition-colors"
            >
              <X size={12} />
            </button>
          </div>

          <div
            className={
              viewMode === 'list'
                ? 'flex flex-wrap items-center gap-1.5 py-1'
                : 'grid grid-cols-2 gap-1.5 my-auto py-1.5'
            }
          >
            {actions.acknowledge && (
              <button
                type="button"
                disabled={actions.acknowledge.loading}
                onClick={() => {
                  actions.acknowledge?.onClick();
                  setIsDrawerOpen(false);
                }}
                className={`h-8 px-2.5 rounded-xl border text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-all active:scale-95 ${
                  actions.acknowledge.active
                    ? 'bg-[#006c55] border-[#006c55] text-white'
                    : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-[#006c55]/50'
                }`}
              >
                <CheckCircle2 size={13} strokeWidth={1.9} />
                <span>{actions.acknowledge.label || 'Ciente'}</span>
                {actions.acknowledge.count > 0 && (
                  <span className="tabular-nums opacity-80">({actions.acknowledge.count})</span>
                )}
              </button>
            )}

            {actions.useful && (
              <button
                type="button"
                disabled={actions.useful.loading}
                onClick={() => {
                  actions.useful?.onClick();
                  setIsDrawerOpen(false);
                }}
                className={`h-8 px-2.5 rounded-xl border text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-all active:scale-95 ${
                  actions.useful.active
                    ? 'bg-slate-900 dark:bg-white border-slate-900 dark:border-white text-white dark:text-slate-900'
                    : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-slate-400'
                }`}
              >
                <Lightbulb size={13} strokeWidth={1.9} />
                <span>Útil</span>
                {actions.useful.count > 0 && (
                  <span className="tabular-nums opacity-80">({actions.useful.count})</span>
                )}
              </button>
            )}

            {actions.comment && (
              <button
                type="button"
                onClick={() => {
                  setIsDrawerOpen(false);
                  actions.comment?.onClick();
                }}
                className="h-8 px-2.5 rounded-xl border bg-slate-50 dark:bg-slate-800/80 border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-[#006c55]/50 text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-all active:scale-95"
              >
                <MessageCircle size={13} strokeWidth={1.9} />
                <span>Comentar</span>
                {actions.comment.count > 0 && (
                  <span className="tabular-nums opacity-75">({actions.comment.count})</span>
                )}
              </button>
            )}

            {actions.note && (
              <button
                type="button"
                onClick={() => {
                  setIsDrawerOpen(false);
                  actions.note?.onClick();
                }}
                className={`h-8 px-2.5 rounded-xl border text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-all active:scale-95 ${
                  actions.note.hasSavedState
                    ? 'bg-[#006c55]/10 dark:bg-emerald-500/15 border-[#006c55]/30 text-[#006c55] dark:text-emerald-300'
                    : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-[#006c55]/50'
                }`}
              >
                <NotebookPen size={13} strokeWidth={1.9} />
                <span>Nota</span>
              </button>
            )}

            {actions.share && (
              <button
                type="button"
                onClick={() => {
                  setIsDrawerOpen(false);
                  actions.share?.onClick();
                }}
                className="h-8 px-2.5 rounded-xl border bg-slate-50 dark:bg-slate-800/80 border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-[#006c55]/50 text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-all active:scale-95"
              >
                <Share2 size={13} strokeWidth={1.9} />
                <span>Enviar</span>
              </button>
            )}

            {onOpenDetails && (
              <button
                type="button"
                onClick={() => {
                  setIsDrawerOpen(false);
                  onOpenDetails();
                }}
                className="h-8 px-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-all active:scale-95"
              >
                <ExternalLink size={12.5} strokeWidth={2} />
                <span>Abrir</span>
              </button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  const listAccentClass =
    officialAccent === 'amber'
      ? 'border-l-[2.5px] border-l-amber-500 dark:border-l-amber-400'
      : officialAccent === 'emerald'
      ? 'border-l-[2.5px] border-l-[#006c55] dark:border-l-emerald-400'
      : '';

  // =========================================================================
  // MODO LISTA: Cópia exata do card deslizável (SwipeableCard) de Lembretes/Impressões do Home
  // =========================================================================
  if (viewMode === 'list') {
    const inlineMeta = [metaTop, metaSub].filter(Boolean).join(' · ');
    const trayCount =
      (actions.acknowledge ? 1 : 0) +
      (actions.useful ? 1 : 0) +
      (actions.comment ? 1 : 0) +
      (actions.note ? 1 : 0);
    const computedTrayWidth = Math.max(128, trayCount * 54 + 14);

    const listTray = (
      <>
        {actions.acknowledge && (
          <button
            type="button"
            disabled={actions.acknowledge.loading}
            onClick={(e) => {
              e.stopPropagation();
              actions.acknowledge?.onClick();
              setIsDrawerOpen(false);
            }}
            className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl transition-colors ${
              actions.acknowledge.active
                ? 'text-emerald-400 bg-emerald-500/15'
                : 'text-white hover:bg-white/10'
            }`}
          >
            <CheckCircle2 size={14} />
            <span className="text-[9px] font-semibold">
              {actions.acknowledge.label || 'Ciente'}
            </span>
          </button>
        )}
        {actions.useful && (
          <button
            type="button"
            disabled={actions.useful.loading}
            onClick={(e) => {
              e.stopPropagation();
              actions.useful?.onClick();
              setIsDrawerOpen(false);
            }}
            className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl transition-colors ${
              actions.useful.active
                ? 'text-amber-300 bg-amber-500/15'
                : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            <Lightbulb size={14} />
            <span className="text-[9px] font-semibold">Útil</span>
          </button>
        )}
        {actions.comment && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsDrawerOpen(false);
              actions.comment?.onClick();
            }}
            className="flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl text-sky-300 hover:bg-white/10 transition-colors"
          >
            <MessageCircle size={14} />
            <span className="text-[9px] font-semibold">Comentar</span>
          </button>
        )}
        {actions.note && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsDrawerOpen(false);
              actions.note?.onClick();
            }}
            className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl transition-colors ${
              actions.note.hasSavedState
                ? 'text-emerald-400 bg-emerald-500/15'
                : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            <NotebookPen size={14} />
            <span className="text-[9px] font-semibold">Nota</span>
          </button>
        )}
      </>
    );

    return (
      <SwipeableCard
        isOpen={isDrawerOpen}
        onOpenChange={setIsDrawerOpen}
        trayWidth={computedTrayWidth}
        tray={listTray}
      >
        <div
          onClick={() => {
            if (isDrawerOpen) {
              setIsDrawerOpen(false);
              return;
            }
            onOpenDetails?.();
          }}
          className={`group/card rounded-2xl p-2.5 border transition-all select-none bg-white dark:bg-slate-900 border-slate-200/85 dark:border-white/[0.1] hover:border-slate-300 dark:hover:border-white/20 ${listAccentClass} ${
            onOpenDetails ? 'cursor-pointer' : ''
          }`}
        >
          <div className="flex items-start gap-2">
            {leading && (
              <div className="shrink-0 mt-0.5 scale-[0.82] origin-top-left">{leading}</div>
            )}

            <div className="min-w-0 flex-1">
              {/* Linha 1: Título + Selo + Botão Menu (...) */}
              <div className="flex items-center justify-between gap-1.5">
                <h4 className="text-[12.5px] font-semibold text-slate-900 dark:text-white tracking-[-0.015em] leading-snug line-clamp-1 group-hover/card:text-[#006c55] dark:group-hover/card:text-emerald-400 transition-colors">
                  {title}
                </h4>

                <div className="flex items-center gap-1 shrink-0">
                  {statusLabel && <StatusSignal label={statusLabel} tone={statusTone} />}
                  {topRightAction}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsDrawerOpen((v) => !v);
                    }}
                    aria-label="Abrir menu de opções"
                    className={`w-5 h-5 flex items-center justify-center rounded-full transition-colors ${
                      isDrawerOpen
                        ? 'bg-[#006c55] text-white'
                        : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                    }`}
                  >
                    <MoreHorizontal size={12} />
                  </button>
                </div>
              </div>

              {/* Descrição enxuta */}
              {description && (
                <p className="mt-0.5 text-[11px] font-normal text-slate-500 dark:text-slate-400 leading-snug line-clamp-1">
                  {description}
                </p>
              )}

              {extraContent && <div className="mt-1">{extraContent}</div>}

              {/* Meta strip sutil idêntica aos Lembretes do Home */}
              {(inlineMeta || highlightMeta || summaryParts.length > 0 || personalStatus || hasPersonalNote) && (
                <div className="flex items-center justify-between gap-1.5 mt-1.5 pt-1 border-t border-slate-100 dark:border-white/[0.08] text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  <span className="truncate">
                    {highlightMeta || inlineMeta}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {summaryParts.length > 0 && (
                      <span className="text-[9.5px] tabular-nums">{summaryParts.join(' · ')}</span>
                    )}
                    {(personalStatus || hasPersonalNote) && (
                      <PersonalStudyBadge
                        studyStatus={personalStatus}
                        hasNote={hasPersonalNote}
                        onClick={() => actions.note?.onClick()}
                      />
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </SwipeableCard>
    );
  }

  // =========================================================================
  // MODO CARDS: Foco editorial no texto + linha delimitando corpo e rodapé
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
    <motion.article
      onPanEnd={handlePanEnd}
      onClick={() => !isDrawerOpen && onOpenDetails?.()}
      className={`group/card relative ${DISCIPLINE_UI.CARD_SURFACE} ${widthClass} min-h-[156px] overflow-hidden ${topAccentStrip} ${
        onOpenDetails ? 'cursor-pointer' : ''
      }`}
    >
      {/* Topo editorial */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-white/[0.06]">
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
          {statusLabel && <StatusSignal label={statusLabel} tone={statusTone} />}
          {topRightAction}
        </div>
      </div>

      {/* Corpo com foco total no título, legenda e mensagem */}
      <div className="py-2.5 flex-1 flex flex-col gap-1.5 min-w-0">
        <h3 className="text-[14px] font-semibold text-slate-900 dark:text-white tracking-[-0.015em] leading-[1.32] line-clamp-2 group-hover/card:text-[#006c55] dark:group-hover/card:text-emerald-300 transition-colors">
          {title}
        </h3>

        {highlightMeta && (
          <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-[#006c55] dark:text-emerald-400 tabular-nums">
            <span className="w-[2px] h-2.5 bg-[#006c55] dark:bg-emerald-400" aria-hidden="true" />
            {highlightMeta}
          </span>
        )}

        {description && (
          <p className="text-[12px] text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
            {description}
          </p>
        )}

        {extraContent && <div className="pt-0.5">{extraContent}</div>}
      </div>

      {/* Linha delimitando o rodapé (bottom): resumo discreto + botão de menu */}
      <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {summaryParts.length > 0 && (
            <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate tabular-nums">
              {summaryParts.join(' · ')}
            </span>
          )}
          {(personalStatus || hasPersonalNote) && (
            <PersonalStudyBadge
              studyStatus={personalStatus}
              hasNote={hasPersonalNote}
              onClick={() => actions.note?.onClick()}
            />
          )}
        </div>

        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            setIsDrawerOpen((v) => !v);
          }}
          aria-label="Abrir menu de opções"
          className="h-7 px-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 inline-flex items-center gap-1 text-[10.5px] font-semibold shrink-0 transition-colors"
        >
          <span>Ações</span>
          <MoreHorizontal size={13.5} />
        </button>
      </div>

      {quickMenuOverlay}
    </motion.article>
  );
};

export default DisciplineSocialCard;
