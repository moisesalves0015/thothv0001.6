import React from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  CloudOff,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import ThothModalShell from '../shared/ThothModalShell';

/**
 * Fundação visual compartilhada pelo Trio Acadêmico Toffee:
 * Touch Preview · Central Minhas Notas · Assistente de Estudos
 * Princípios: clareza Apple/Gemini, verde institucional #006c55,
 * contraste alto, áreas de toque confortáveis e suporte completo a dark mode.
 */

export type StudySyncBadgeState = 'saved' | 'saving' | 'pending' | 'offline';

export interface StudySurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'elevated' | 'subtle' | 'interactive';
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

export const StudySurface: React.FC<StudySurfaceProps> = ({
  variant = 'default',
  padding = 'md',
  className = '',
  children,
  ...rest
}) => {
  const variantClass = {
    default:
      'bg-white dark:bg-[#141821] border border-black/[0.07] dark:border-white/[0.09] shadow-[0_1px_3px_rgba(0,0,0,0.04)]',
    elevated:
      'bg-white dark:bg-[#171C27] border border-black/[0.08] dark:border-white/[0.11] shadow-[0_10px_30px_rgba(15,23,42,0.07)] dark:shadow-[0_10px_30px_rgba(0,0,0,0.35)]',
    subtle:
      'bg-[#F5F5F7] dark:bg-[#0F131A] border border-black/[0.05] dark:border-white/[0.07]',
    interactive:
      'bg-white dark:bg-[#141821] border border-black/[0.07] dark:border-white/[0.09] shadow-[0_1px_3px_rgba(0,0,0,0.04)] hover:border-[#006c55]/35 dark:hover:border-emerald-400/35 hover:shadow-[0_6px_18px_rgba(15,23,42,0.07)] transition-all motion-reduce:transition-none',
  }[variant];

  const paddingClass = {
    none: '',
    sm: 'p-3',
    md: 'p-4 sm:p-5',
    lg: 'p-5 sm:p-6',
  }[padding];

  return (
    <div
      className={`rounded-2xl ${variantClass} ${paddingClass} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
};

export interface StudyIconButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  active?: boolean;
  size?: 'sm' | 'md';
  tone?: 'neutral' | 'primary' | 'danger';
}

export const StudyIconButton: React.FC<StudyIconButtonProps> = ({
  label,
  active = false,
  size = 'md',
  tone = 'neutral',
  className = '',
  children,
  ...rest
}) => {
  const sizeClass =
    size === 'sm' ? 'h-8 min-w-[32px] px-2 rounded-xl' : 'h-10 min-w-[40px] px-2.5 rounded-xl';

  const toneClass = active
    ? 'bg-[#006c55] text-white border-[#006c55] shadow-xs'
    : tone === 'primary'
    ? 'bg-[#006c55] hover:bg-[#005845] text-white border-transparent'
    : tone === 'danger'
    ? 'bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-300 border-rose-200/70 dark:border-rose-500/25 hover:bg-rose-100 dark:hover:bg-rose-500/20'
    : 'bg-white dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 border-black/[0.08] dark:border-white/[0.1] hover:bg-[#F5F5F7] dark:hover:bg-white/[0.1]';

  return (
    <button
      type="button"
      aria-label={label}
      title={rest.title || label}
      className={`inline-flex items-center justify-center gap-1.5 border text-xs font-medium transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#006c55] focus-visible:ring-offset-1 disabled:opacity-40 disabled:pointer-events-none ${sizeClass} ${toneClass} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};

export interface StudySegmentedOption<T extends string> {
  value: T;
  label: string;
  count?: number;
  icon?: React.ReactNode;
}

export interface StudySegmentedControlProps<T extends string> {
  options: Array<StudySegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
}

export function StudySegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className = '',
}: StudySegmentedControlProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex items-center gap-0.5 p-1 rounded-2xl bg-[#EBEBEF] dark:bg-white/[0.06] border border-black/[0.05] dark:border-white/[0.08] overflow-x-auto no-scrollbar max-w-full ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`min-h-[34px] px-3 rounded-xl text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-all motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#006c55] ${
              active
                ? 'bg-white dark:bg-[#1E2431] text-slate-900 dark:text-white shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {opt.icon}
            <span>{opt.label}</span>
            {typeof opt.count === 'number' && (
              <span
                className={`text-[10.5px] font-mono tabular-nums px-1.5 py-0.5 rounded-full ${
                  active
                    ? 'bg-[#006c55]/12 text-[#006c55] dark:bg-emerald-400/15 dark:text-emerald-300'
                    : 'bg-black/[0.06] dark:bg-white/[0.08] text-slate-500 dark:text-slate-400'
                }`}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export type StudyStatusTone = 'neutral' | 'emerald' | 'amber' | 'sky' | 'rose' | 'violet';

export const StudyStatusPill: React.FC<{
  label: string;
  tone?: StudyStatusTone;
  icon?: React.ReactNode;
  className?: string;
}> = ({ label, tone = 'neutral', icon, className = '' }) => {
  const toneClass = {
    neutral:
      'bg-[#F5F5F7] dark:bg-white/[0.07] text-slate-700 dark:text-slate-200 border-black/[0.06] dark:border-white/[0.09]',
    emerald:
      'bg-emerald-50 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30',
    amber:
      'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30',
    sky: 'bg-sky-50 dark:bg-sky-500/15 text-sky-800 dark:text-sky-300 border-sky-200/80 dark:border-sky-500/30',
    rose: 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-500/30',
    violet:
      'bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-200/80 dark:border-violet-500/30',
  }[tone];

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-medium leading-none ${toneClass} ${className}`}
    >
      {icon}
      <span>{label}</span>
    </span>
  );
};

export const StudySyncPill: React.FC<{ state: StudySyncBadgeState; className?: string }> = ({
  state,
  className = '',
}) => {
  const meta = {
    saved: {
      label: 'Salvo',
      tone: 'emerald' as StudyStatusTone,
      icon: <Check size={11.5} strokeWidth={2} />,
    },
    saving: {
      label: 'Salvando...',
      tone: 'neutral' as StudyStatusTone,
      icon: <Loader2 size={11.5} className="animate-spin" />,
    },
    pending: {
      label: 'Sincronização pendente',
      tone: 'amber' as StudyStatusTone,
      icon: <CloudOff size={11.5} />,
    },
    offline: {
      label: 'Offline',
      tone: 'rose' as StudyStatusTone,
      icon: <CloudOff size={11.5} />,
    },
  }[state];

  return (
    <StudyStatusPill
      label={meta.label}
      tone={meta.tone}
      icon={meta.icon}
      className={className}
    />
  );
};

export const StudyProgressBar: React.FC<{
  percent: number;
  label?: string;
  showPercent?: boolean;
  className?: string;
}> = ({ percent, label, showPercent = true, className = '' }) => {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div className={`space-y-1.5 ${className}`}>
      {(label || showPercent) && (
        <div className="flex items-center justify-between gap-2 text-[11.5px]">
          {label ? (
            <span className="font-medium text-slate-600 dark:text-slate-300 truncate">{label}</span>
          ) : (
            <span />
          )}
          {showPercent && (
            <span className="font-mono font-semibold text-[#006c55] dark:text-emerald-400 tabular-nums shrink-0">
              {clamped}%
            </span>
          )}
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label || 'Progresso de estudo'}
        className="h-1.5 w-full rounded-full bg-black/[0.07] dark:bg-white/10 overflow-hidden"
      >
        <div
          className="h-full rounded-full bg-[#006c55] dark:bg-emerald-400 transition-all duration-300 motion-reduce:transition-none"
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
};

export const StudyEmptyState: React.FC<{
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}> = ({ icon, title, description, action, className = '' }) => (
  <StudySurface
    variant="subtle"
    padding="lg"
    className={`text-center flex flex-col items-center justify-center gap-2.5 ${className}`}
  >
    <div className="w-11 h-11 rounded-2xl bg-white dark:bg-[#1C212C] border border-black/[0.07] dark:border-white/10 text-[#006c55] dark:text-emerald-400 flex items-center justify-center shadow-xs">
      {icon || <BookOpen size={20} strokeWidth={1.7} />}
    </div>
    <h3 className="text-[14px] font-semibold text-slate-900 dark:text-white tracking-[-0.01em]">
      {title}
    </h3>
    <p className="text-[12.5px] text-slate-500 dark:text-slate-400 max-w-md leading-relaxed">
      {description}
    </p>
    {action && <div className="mt-1.5">{action}</div>}
  </StudySurface>
);

export const StudyLoadingState: React.FC<{
  label?: string;
  className?: string;
}> = ({ label = 'Carregando dados de estudo...', className = '' }) => (
  <div
    role="status"
    aria-live="polite"
    className={`flex flex-col items-center justify-center gap-3 py-14 text-slate-500 dark:text-slate-400 ${className}`}
  >
    <Loader2 size={24} className="animate-spin text-[#006c55] dark:text-emerald-400" />
    <p className="text-xs font-medium">{label}</p>
  </div>
);

export const StudyErrorState: React.FC<{
  title?: string;
  description: string;
  onRetry?: () => void;
  className?: string;
}> = ({
  title = 'Não foi possível carregar agora',
  description,
  onRetry,
  className = '',
}) => (
  <StudySurface
    variant="default"
    padding="lg"
    className={`text-center flex flex-col items-center justify-center gap-2.5 border-rose-200/80 dark:border-rose-500/25 ${className}`}
  >
    <div className="w-11 h-11 rounded-2xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center">
      <AlertCircle size={20} strokeWidth={1.75} />
    </div>
    <h3 className="text-[14px] font-semibold text-slate-900 dark:text-white">{title}</h3>
    <p className="text-[12.5px] text-slate-500 dark:text-slate-400 max-w-md leading-relaxed">
      {description}
    </p>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="mt-1 h-9 px-4 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
      >
        <RefreshCw size={13.5} />
        <span>Tentar novamente</span>
      </button>
    )}
  </StudySurface>
);

export interface StudyDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  isDirty?: boolean;
  footer?: React.ReactNode;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export const StudyDrawer: React.FC<StudyDrawerProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  isDirty = false,
  footer,
  maxWidthClass = 'max-w-2xl',
  children,
}) => (
  <ThothModalShell
    isOpen={isOpen}
    onClose={onClose}
    title={title}
    subtitle={subtitle}
    icon={icon}
    isDirty={isDirty}
    footer={footer}
    maxWidthClass={maxWidthClass}
  >
    {children}
  </ThothModalShell>
);
