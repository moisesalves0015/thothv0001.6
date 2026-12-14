import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

export interface ThothModalTabItem {
  id: string;
  label: string;
  shortLabel?: string;
  icon?: React.ReactNode;
  badgeCount?: number;
  hasWarning?: boolean;
}

export interface ThothModalShellProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  headerBadge?: React.ReactNode;
  tabs?: ThothModalTabItem[];
  activeTab?: string;
  onTabChange?: (tabId: string) => void;
  isDirty?: boolean;
  discardConfirmTitle?: string;
  discardConfirmDescription?: string;
  maxWidthClass?: string;
  zIndexClass?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Casca unificada de modais do THOTH:
 * - Respeita centralização global com Sidebar via `.fixed.inset-0.flex.justify-center`
 * - Cabeçalho fixo, barra de abas horizontal acessível (sem scroll vertical no desktop),
 *   corpo com rolagem independente e rodapé fixo
 * - Proteção contra descarte acidental quando há alterações não salvas (`isDirty`)
 * - Navegação por teclado nas abas (ArrowLeft/ArrowRight/Home/End) e Escape seguro
 */
const ThothModalShell: React.FC<ThothModalShellProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  headerBadge,
  tabs = [],
  activeTab,
  onTabChange,
  isDirty = false,
  discardConfirmTitle = 'Descartar alterações não salvas?',
  discardConfirmDescription = 'Você fez modificações neste formulário. Se fechar agora, elas serão perdidas.',
  maxWidthClass = 'max-w-5xl',
  zIndexClass = 'z-[210]',
  footer,
  children,
}) => {
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setShowDiscardConfirm(false);
    }
  }, [isOpen]);

  // Rola o corpo do modal para o topo ao trocar de aba
  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
  }, [activeTab]);

  const requestClose = () => {
    if (isDirty) {
      setShowDiscardConfirm(true);
      return;
    }
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (showDiscardConfirm) {
          setShowDiscardConfirm(false);
        } else {
          requestClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isDirty, showDiscardConfirm]);

  if (!isOpen) return null;

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (!tabs.length || !onTabChange) return;
    let nextIndex: number | null = null;
    if (e.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = tabs.length - 1;

    if (nextIndex !== null) {
      e.preventDefault();
      const target = tabs[nextIndex];
      onTabChange(target.id);
      tabRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <div
      className={`fixed inset-0 ${zIndexClass} flex items-center justify-center p-2 sm:p-4 bg-slate-950/65 backdrop-blur-md animate-in fade-in duration-150`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="thoth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div
        className={`relative w-full ${maxWidthClass} max-h-[94dvh] sm:max-h-[90dvh] bg-white dark:bg-slate-900 rounded-2xl sm:rounded-[24px] shadow-2xl border border-slate-200/80 dark:border-white/10 flex flex-col overflow-hidden`}
      >
        {/* Cabeçalho fixo */}
        <div className="shrink-0 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-3 min-w-0">
            {icon && (
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#006c55]/10 text-[#006c55] dark:bg-emerald-500/15 dark:text-emerald-400 flex items-center justify-center shrink-0">
                {icon}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="thoth-modal-title"
                  className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight truncate"
                >
                  {title}
                </h2>
                {headerBadge}
                {isDirty && (
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 border border-amber-200 dark:border-amber-700/50"
                    role="status"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                    Alterações não salvas
                  </span>
                )}
              </div>
              {subtitle && (
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={requestClose}
            aria-label="Fechar janela"
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#006c55]"
          >
            <X size={18} />
          </button>
        </div>

        {/* Barra de abas horizontal acessível (sem scroll vertical no desktop) */}
        {tabs.length > 0 && onTabChange && (
          <div className="shrink-0 px-3 sm:px-6 py-2 bg-slate-50/90 dark:bg-slate-950/60 border-b border-slate-200/80 dark:border-white/10">
            <div
              role="tablist"
              aria-label="Seções de configuração"
              className="flex items-center gap-1.5 overflow-x-auto overflow-y-hidden no-scrollbar sm:flex-wrap sm:overflow-visible"
            >
              {tabs.map((tab, idx) => {
                const isSelected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    ref={(el) => {
                      tabRefs.current[idx] = el;
                    }}
                    type="button"
                    role="tab"
                    id={`thoth-tab-${tab.id}`}
                    aria-selected={isSelected}
                    aria-controls={`thoth-tabpanel-${tab.id}`}
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => onTabChange(tab.id)}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                    className={`relative shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#006c55] ${
                      isSelected
                        ? 'bg-[#006c55] text-white shadow-sm'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200/90 dark:border-slate-700 hover:border-[#006c55]/40 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.icon && <span className="shrink-0">{tab.icon}</span>}
                    <span className="hidden sm:inline">{tab.label}</span>
                    <span className="sm:hidden">{tab.shortLabel || tab.label}</span>
                    {typeof tab.badgeCount === 'number' && (
                      <span
                        className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                          isSelected
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {tab.badgeCount}
                      </span>
                    )}
                    {tab.hasWarning && (
                      <span
                        className="w-2 h-2 rounded-full bg-amber-400 ring-2 ring-white dark:ring-slate-900"
                        title="Atenção nesta seção"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Área de conteúdo com rolagem independente */}
        <div
          ref={bodyRef}
          role={tabs.length > 0 ? 'tabpanel' : undefined}
          id={activeTab ? `thoth-tabpanel-${activeTab}` : undefined}
          aria-labelledby={activeTab ? `thoth-tab-${activeTab}` : undefined}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          {children}
        </div>

        {/* Rodapé fixo */}
        {footer && (
          <div className="shrink-0 px-4 sm:px-6 py-3 sm:py-3.5 border-t border-slate-200/80 dark:border-white/10 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-sm">
            {footer}
          </div>
        )}

        {/* Diálogo de confirmação para descartar alterações não salvas */}
        {showDiscardConfirm && (
          <div
            className="absolute inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="discard-confirm-title"
          >
            <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl p-5 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h3
                    id="discard-confirm-title"
                    className="text-sm font-bold text-slate-900 dark:text-white"
                  >
                    {discardConfirmTitle}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                    {discardConfirmDescription}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowDiscardConfirm(false)}
                  className="h-9 px-4 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Continuar editando
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowDiscardConfirm(false);
                    onClose();
                  }}
                  className="h-9 px-4 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition-colors"
                >
                  Descartar alterações
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ThothModalShell;
