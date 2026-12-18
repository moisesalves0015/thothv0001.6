import React from 'react';
import { Heart, CheckCircle2, Lightbulb, MessageCircle, Bookmark } from 'lucide-react';
import { DISCIPLINE_UI } from './discipline-ui.tokens';
import ReactionButton from './ReactionButton';

export interface DisciplineCardActionsConfig {
  /** Slot 1: Curtir (Heart) */
  like?: {
    count: number;
    active: boolean;
    loading?: boolean;
    onClick: () => void;
  };
  /** Slot 2: Ciente/Entendi (CheckCircle2) — ou Útil (Lightbulb) quando mode='useful' */
  acknowledge?: {
    mode?: 'ack' | 'useful';
    label?: string;
    count: number;
    active: boolean;
    loading?: boolean;
    onClick: () => void;
  };
  /** Slot 3: Comentar (MessageCircle) */
  comment?: {
    count: number;
    onClick: () => void;
  };
  /** Slot 4: Minha nota / organização privada (Bookmark) */
  note?: {
    hasSavedState?: boolean;
    label?: string;
    onClick: () => void;
  };
}

interface DisciplineCardActionsProps {
  actions: DisciplineCardActionsConfig;
}

/**
 * Barra de ações social padronizada (inspirada no dock em pílula do PostCard da Home).
 * Mantém a ordem fixa:
 * 1. Curtir (Heart)
 * 2. Ciente (CheckCircle2) ou Útil (Lightbulb)
 * 3. Comentar (MessageCircle)
 * 4. Nota / Organização privada (Bookmark, separado à direita)
 */
const DisciplineCardActions: React.FC<DisciplineCardActionsProps> = ({ actions }) => {
  const { like, acknowledge, comment, note } = actions;

  const isUsefulMode = acknowledge?.mode === 'useful';
  const secondSlotLabel = acknowledge?.label || (isUsefulMode ? 'Útil' : 'Ciente');

  const socialButtons: React.ReactNode[] = [];

  if (like) {
    socialButtons.push(
      <ReactionButton
        key="like"
        icon={
          <Heart
            size={DISCIPLINE_UI.ICON_SIZE}
            strokeWidth={DISCIPLINE_UI.ICON_STROKE}
            fill={like.active ? 'currentColor' : 'none'}
          />
        }
        label="Curtir"
        count={like.count}
        active={like.active}
        loading={like.loading}
        activeClassName="text-rose-600 dark:text-rose-400 font-semibold"
        hideLabelOnMobile
        onClick={like.onClick}
      />
    );
  }

  if (acknowledge) {
    socialButtons.push(
      <ReactionButton
        key="ack"
        icon={
          isUsefulMode ? (
            <Lightbulb
              size={DISCIPLINE_UI.ICON_SIZE}
              strokeWidth={DISCIPLINE_UI.ICON_STROKE}
              fill={acknowledge.active ? 'currentColor' : 'none'}
            />
          ) : (
            <CheckCircle2
              size={DISCIPLINE_UI.ICON_SIZE}
              strokeWidth={DISCIPLINE_UI.ICON_STROKE}
            />
          )
        }
        label={secondSlotLabel}
        count={acknowledge.count}
        active={acknowledge.active}
        loading={acknowledge.loading}
        activeClassName="text-[#006c55] dark:text-emerald-400 font-semibold"
        hideLabelOnMobile
        onClick={acknowledge.onClick}
      />
    );
  }

  if (comment) {
    socialButtons.push(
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
        hideLabelOnMobile
        onClick={comment.onClick}
      />
    );
  }

  return (
    <div className="flex items-center justify-between gap-2 pt-2.5 mt-3 border-t border-slate-100 dark:border-white/10">
      {/* Dock em pílula unificado (espelho do PostCard da Home) */}
      <div
        role="group"
        aria-label="Ações sociais do conteúdo"
        className="inline-flex items-center gap-0.5 px-1.5 rounded-full bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/60 dark:border-white/10"
      >
        {socialButtons.map((btn, idx) => (
          <React.Fragment key={idx}>
            {idx > 0 && (
              <span className="w-px h-3.5 bg-slate-200/90 dark:bg-white/10 shrink-0" aria-hidden="true" />
            )}
            {btn}
          </React.Fragment>
        ))}
      </div>

      {/* Área pessoal claramente separada à direita */}
      {note && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            note.onClick();
          }}
          aria-pressed={Boolean(note.hasSavedState)}
          aria-label={note.label || 'Minha nota privada'}
          title={note.label || 'Minha nota privada'}
          className={`${DISCIPLINE_UI.TOUCH_TARGET} ${DISCIPLINE_UI.FOCUS_RING} inline-flex items-center justify-center gap-1.5 px-2.5 rounded-full border text-[11px] font-semibold transition-all active:scale-95 shrink-0 ${
            note.hasSavedState
              ? 'bg-[#006c55]/10 dark:bg-emerald-500/15 border-[#006c55]/30 dark:border-emerald-400/35 text-[#006c55] dark:text-emerald-300'
              : 'bg-slate-100/80 dark:bg-slate-900/70 border-slate-200/60 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 hover:border-[#006c55]/35'
          }`}
        >
          <Bookmark
            size={DISCIPLINE_UI.ICON_SIZE}
            strokeWidth={DISCIPLINE_UI.ICON_STROKE}
            fill={note.hasSavedState ? 'currentColor' : 'none'}
            aria-hidden="true"
          />
          <span className="hidden sm:inline leading-none">Nota</span>
        </button>
      )}
    </div>
  );
};

export default DisciplineCardActions;
