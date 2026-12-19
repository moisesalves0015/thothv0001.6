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
  showLabel?: boolean;
  ariaLabel?: string;
  onClick: () => void;
}

/**
 * Botão compacto e acessível de reação/ação da disciplina:
 * - Nunca ultrapassa a margem do card em nenhum breakpoint
 * - Acessibilidade completa: aria-label, title, aria-pressed e foco visível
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
  showLabel = false,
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
      className={`h-7 min-w-[28px] ${DISCIPLINE_UI.FOCUS_RING} inline-flex items-center justify-center gap-1 px-2 rounded-full text-[10.5px] whitespace-nowrap transition-all active:scale-95 disabled:opacity-50 disabled:pointer-events-none ${
        active
          ? `${activeClassName} bg-[#006c55]/[0.08] dark:bg-emerald-500/15`
          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-white/[0.06] font-medium'
      }`}
    >
      <span className="inline-flex items-center justify-center shrink-0" aria-hidden="true">
        {loading ? <Loader2 size={DISCIPLINE_UI.ICON_SIZE} className="animate-spin" /> : icon}
      </span>
      {showLabel && <span className="leading-none">{label}</span>}
      {typeof count === 'number' && count > 0 && (
        <span className="text-[11px] font-semibold tabular-nums leading-none">{count}</span>
      )}
    </button>
  );
};

export default ReactionButton;
