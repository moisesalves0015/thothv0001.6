import React from 'react';
import { CheckCircle2, Lightbulb, MessageCircle, NotebookPen, Share2 } from 'lucide-react';
import { DISCIPLINE_UI } from './discipline-ui.tokens';
import ReactionButton from './ReactionButton';

export interface DisciplineCardActionsConfig {
  /** Padrão universal em todos os conteúdos: Ciente (CheckCircle2) */
  acknowledge?: {
    label?: string;
    count: number;
    active: boolean;
    loading?: boolean;
    onClick: () => void;
  };
  /** Reação específica para Dúvidas: Útil (Lightbulb) */
  useful?: {
    count: number;
    active: boolean;
    loading?: boolean;
    onClick: () => void;
  };
  /** Discussão contextual da turma (apenas nos tipos pertinentes) */
  comment?: {
    count: number;
    onClick: () => void;
  };
  /** Compartilhamento rápido (ex: Avisos oficiais) */
  share?: {
    onClick: () => void;
  };
  /** Organização pessoal privada (NotebookPen em vez de ícone de salvar) */
  note?: {
    hasSavedState?: boolean;
    label?: string;
    onClick: () => void;
  };
}

interface DisciplineCardActionsProps {
  actions: DisciplineCardActionsConfig;
  compact?: boolean;
}

/**
 * Barra de ações contextual por tipo de conteúdo (sem overflow no desktop ou mobile):
 * - Compartilha "Ciente" (CheckCircle2) como base universal
 * - Cada tipo recebe apenas as ações pertinentes (Comentar, Útil, Compartilhar, Nota)
 * - Ícone de Nota atualizado para NotebookPen (caderno de anotações/fichamento)
 */
const DisciplineCardActions: React.FC<DisciplineCardActionsProps> = ({
  actions,
  compact = false,
}) => {
  const { acknowledge, useful, comment, share, note } = actions;

  const leftButtons: React.ReactNode[] = [];

  if (acknowledge) {
    leftButtons.push(
      <ReactionButton
        key="ack"
        icon={
          <CheckCircle2
            size={DISCIPLINE_UI.ICON_SIZE}
            strokeWidth={DISCIPLINE_UI.ICON_STROKE}
          />
        }
        label={acknowledge.label || 'Ciente'}
        count={acknowledge.count}
        active={acknowledge.active}
        loading={acknowledge.loading}
        showLabel={!compact || acknowledge.count === 0}
        activeClassName="text-[#006c55] dark:text-emerald-400 font-semibold"
        onClick={acknowledge.onClick}
      />
    );
  }

  if (useful) {
    leftButtons.push(
      <ReactionButton
        key="useful"
        icon={
          <Lightbulb
            size={DISCIPLINE_UI.ICON_SIZE}
            strokeWidth={DISCIPLINE_UI.ICON_STROKE}
            fill={useful.active ? 'currentColor' : 'none'}
          />
        }
        label="Útil"
        count={useful.count}
        active={useful.active}
        loading={useful.loading}
        showLabel={!compact && useful.count === 0}
        activeClassName="text-amber-600 dark:text-amber-400 font-semibold"
        onClick={useful.onClick}
      />
    );
  }

  if (comment) {
    leftButtons.push(
      <ReactionButton
        key="comment"
        icon={
          <MessageCircle
            size={DISCIPLINE_UI.ICON_SIZE}
            strokeWidth={DISCIPLINE_UI.ICON_STROKE}
          />
        }
        label="Comentar"
        count={comment.count}
        showLabel={false}
        onClick={comment.onClick}
      />
    );
  }

  if (share) {
    leftButtons.push(
      <ReactionButton
        key="share"
        icon={
          <Share2
            size={DISCIPLINE_UI.ICON_SIZE}
            strokeWidth={DISCIPLINE_UI.ICON_STROKE}
          />
        }
        label="Compartilhar"
        showLabel={false}
        onClick={share.onClick}
      />
    );
  }

  return (
    <div
      className={`w-full max-w-full overflow-hidden flex items-center justify-between gap-2 ${
        compact ? 'pt-0.5' : 'pt-2.5 mt-3 border-t border-slate-100/90 dark:border-white/[0.07]'
      }`}
    >
      {/* Dock em pílula no modo Cards (espelho do PostCard da Home); inline limpo e sem corte no modo Lista */}
      <div
        role="group"
        aria-label="Ações do conteúdo"
        className={
          compact
            ? 'inline-flex items-center gap-1 min-w-0 max-w-full overflow-hidden'
            : 'inline-flex items-center gap-0.5 px-1 py-0.5 rounded-full bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/60 dark:border-white/10 min-w-0 max-w-full overflow-hidden'
        }
      >
        {leftButtons.map((btn, idx) => (
          <React.Fragment key={idx}>
            {!compact && idx > 0 && (
              <span
                className="w-px h-3 bg-slate-200/90 dark:bg-white/10 shrink-0"
                aria-hidden="true"
              />
            )}
            {btn}
          </React.Fragment>
        ))}
      </div>

      {/* Ação de Nota / Organização Privada com ícone NotebookPen */}
      {note && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            note.onClick();
          }}
          aria-pressed={Boolean(note.hasSavedState)}
          aria-label={note.label || 'Minhas anotações privadas'}
          title={note.label || 'Minhas anotações privadas'}
          className={`h-7 min-w-[28px] ${DISCIPLINE_UI.FOCUS_RING} inline-flex items-center justify-center gap-1 px-2.5 rounded-full border text-[10.5px] font-semibold transition-all active:scale-95 shrink-0 ${
            note.hasSavedState
              ? 'bg-[#006c55]/10 dark:bg-emerald-500/15 border-[#006c55]/30 dark:border-emerald-400/35 text-[#006c55] dark:text-emerald-300'
              : compact
              ? 'bg-transparent border-transparent text-slate-500 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] hover:text-[#006c55] dark:hover:text-emerald-400'
              : 'bg-slate-100/80 dark:bg-slate-900/70 border-slate-200/60 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 hover:border-[#006c55]/35'
          }`}
        >
          <NotebookPen
            size={DISCIPLINE_UI.ICON_SIZE}
            strokeWidth={DISCIPLINE_UI.ICON_STROKE}
            aria-hidden="true"
          />
          {!compact && <span className="leading-none">Nota</span>}
        </button>
      )}
    </div>
  );
};

export default DisciplineCardActions;
