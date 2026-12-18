import React from 'react';
import { Loader2 } from 'lucide-react';
import { DISCIPLINE_UI } from './discipline-ui.tokens';

export interface ReactionButtonProps {
  icon: React.ReactNode;
  label: string;
  count?: number;
  active?: boolean;
  loading?: boolean;
  disabled?: boolean;
  activeClassName?: string;
  hideLabelOnMobile?: boolean;
  ariaLabel?: string;
  onClick: () => void;
}

/**
 * Botão padronizado de reação/ação social da disciplina:
 * - Área clicável mínima de 36x36px
 * - Estados completos: padrão, hover, focus-visible, pressed, ativo, loading e desabilitado
 * - Acessibilidade: aria-label, title e aria-pressed
 * - Bloqueia propagação para não acionar clique/arraste do card pai
 */
const ReactionButton: React.FC<ReactionButtonProps> = ({
  icon,
  label,
  count,
  active = false,
  loading = false,
  disabled = false,
  activeClassName = 'text-[#006c55] dark:text-emerald-400 font-semibold',
  hideLabelOnMobile = false,
  ariaLabel,
  onClick,
}) => {
  const isDisabled = disabled || loading;

  return (
    <button
      type="button"
      disabled={isDisabled}
      aria-pressed={active}
      aria-label={ariaLabel || `${label}${typeof count === 'number' && count > 0 ? ` (${count})` : ''}`}
      title={label}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        if (!isDisabled) onClick();
      }}
      className={`${DISCIPLINE_UI.TOUCH_TARGET} ${DISCIPLINE_UI.FOCUS_RING} inline-flex items-center justify-center gap-1.5 px-2 rounded-full text-[11px] transition-all active:scale-95 disabled:opacity-50 disabled:pointer-events-none ${
        active
          ? activeClassName
          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-medium'
      }`}
    >
      <span className="inline-flex items-center justify-center shrink-0" aria-hidden="true">
        {loading ? <Loader2 size={DISCIPLINE_UI.ICON_SIZE} className="animate-spin" /> : icon}
      </span>
      <span className={hideLabelOnMobile ? 'hidden sm:inline leading-none' : 'leading-none'}>
        {label}
      </span>
      {typeof count === 'number' && count > 0 && (
        <span className="text-[11px] font-semibold tabular-nums leading-none">{count}</span>
      )}
    </button>
  );
};

export default ReactionButton;
