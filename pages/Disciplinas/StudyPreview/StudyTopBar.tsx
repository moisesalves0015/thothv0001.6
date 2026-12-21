import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CloudOff,
  CopyPlus,
  Download,
  ExternalLink,
  Focus,
  Keyboard,
  Library,
  Loader2,
  MoreVertical,
  Minimize2,
} from 'lucide-react';

export type SaveIndicatorState = 'saved' | 'saving' | 'pending' | 'offline';

interface StudyTopBarProps {
  materialName: string;
  disciplineName: string;
  sectionLabel?: string;
  currentPage: number;
  totalPages: number;
  progressPercent: number;
  saveState: SaveIndicatorState;
  focusMode: boolean;
  materialUrl?: string;
  backLabel?: string;
  isPersonalCopy?: boolean;
  hasPersonalCopy?: boolean;
  duplicatingToLibrary?: boolean;
  onDuplicateToLibrary?: () => void;
  onOpenMyLibrary?: () => void;
  onBack: () => void;
  onToggleFocusMode: () => void;
  onOpenShortcuts: () => void;
  onOpenInMyNotes?: () => void;
}

/**
 * Barra superior fina e estável de foco do Toffee Study Preview:
 * - Orientação limpa: voltar à disciplina, título truncado (com nome completo no tooltip),
 *   disciplina/seção, progresso, página X / Y, indicador de salvamento, modo foco e menu secundário.
 */
const StudyTopBar: React.FC<StudyTopBarProps> = ({
  materialName,
  disciplineName,
  sectionLabel,
  currentPage,
  totalPages,
  progressPercent,
  saveState,
  focusMode,
  materialUrl,
  backLabel = 'Disciplina',
  isPersonalCopy = false,
  hasPersonalCopy = false,
  duplicatingToLibrary = false,
  onDuplicateToLibrary,
  onOpenMyLibrary,
  onBack,
  onToggleFocusMode,
  onOpenShortcuts,
  onOpenInMyNotes,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

  const saveMeta = {
    saved: { label: 'Salvo agora', icon: <Check size={12} className="text-[#006c55] dark:text-emerald-400" /> },
    saving: { label: 'Salvando...', icon: <Loader2 size={12} className="animate-spin text-slate-500" /> },
    pending: { label: 'Sincronização pendente', icon: <CloudOff size={12} className="text-amber-600 dark:text-amber-400" /> },
    offline: { label: 'Offline', icon: <CloudOff size={12} className="text-rose-500" /> },
  }[saveState];

  return (
    <header
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
      className={`bg-white dark:bg-[#141821] border-b border-black/[0.07] dark:border-white/[0.08] shrink-0 select-none z-30 transition-all ${
        focusMode ? 'bg-white dark:bg-[#0F131A]' : ''
      }`}
    >
      <div className={`${focusMode ? 'h-11' : 'h-12'} px-2.5 sm:px-4 flex items-center justify-between gap-2`}>
      {/* Esquerda: Voltar + Identidade do documento */}
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <button
          type="button"
          onClick={onBack}
          aria-label={`Voltar para ${backLabel}`}
          className="h-8 min-w-[34px] px-2 sm:px-2.5 rounded-xl bg-[#F5F5F7] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08] hover:bg-[#ECECEE] dark:hover:bg-white/[0.1] text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#006c55]"
        >
          <ArrowLeft size={15} strokeWidth={1.75} />
          <span className="hidden md:inline">{backLabel}</span>
        </button>

        <span className="h-4 w-px bg-black/[0.08] dark:bg-white/10 shrink-0 hidden sm:block" />

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <h1
              title={materialName}
              className="text-[13px] sm:text-[14px] font-semibold tracking-[-0.015em] text-slate-900 dark:text-white truncate leading-tight"
            >
              {materialName}
            </h1>
          </div>
          {!focusMode && (
            <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate leading-tight">
              {disciplineName}
              {sectionLabel ? ` · ${sectionLabel}` : ' · Materiais'}
            </p>
          )}
        </div>
      </div>

      {/* Centro: Progresso + Página X / Y */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="hidden sm:flex items-center gap-2" title={`${progressPercent}% estudado`}>
          <div className="w-20 h-1.5 rounded-full bg-black/[0.07] dark:bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#006c55] dark:bg-emerald-400 transition-all duration-300"
              style={{ width: `${Math.max(0, Math.min(100, progressPercent))}%` }}
            />
          </div>
          <span className="text-[11px] font-mono font-semibold text-[#006c55] dark:text-emerald-400 tabular-nums">
            {progressPercent}%
          </span>
        </div>

        <span
          aria-live="polite"
          className="px-2.5 py-1 rounded-xl bg-[#F5F5F7] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.09] text-[11px] font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums"
        >
          {currentPage} / {Math.max(1, totalPages)}
        </span>
      </div>

      {/* Direita: Biblioteca + Salvamento + Modo Foco + Mais ações */}
      <div className="flex items-center gap-1.5 shrink-0">
        {!focusMode && isPersonalCopy && (
          <button
            type="button"
            onClick={onOpenMyLibrary}
            title="Cópia salva na sua Minha Biblioteca"
            className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/30 text-[11px] font-semibold text-[#006c55] dark:text-emerald-300 hover:bg-emerald-100/80 dark:hover:bg-emerald-500/20 transition-colors"
          >
            <Library size={13} strokeWidth={1.85} />
            <span>Minha Biblioteca</span>
          </button>
        )}

        {!focusMode && !isPersonalCopy && onDuplicateToLibrary && (
          <button
            type="button"
            disabled={duplicatingToLibrary}
            onClick={onDuplicateToLibrary}
            title={
              hasPersonalCopy
                ? 'Abrir sua cópia salva na Minha Biblioteca'
                : 'Duplicar este arquivo para a sua Minha Biblioteca'
            }
            className="h-8 px-2.5 rounded-xl bg-[#006c55] hover:bg-[#005845] disabled:opacity-60 text-white text-[11.5px] font-semibold inline-flex items-center gap-1.5 transition-colors shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
          >
            {duplicatingToLibrary ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <CopyPlus size={13.5} strokeWidth={1.85} />
            )}
            <span className="hidden sm:inline">
              {hasPersonalCopy ? 'Abrir minha cópia' : 'Duplicar p/ Biblioteca'}
            </span>
          </button>
        )}

        {!focusMode && (
          <span
            role="status"
            aria-live="polite"
            className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#F5F5F7] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08] text-[11px] font-medium text-slate-600 dark:text-slate-300"
          >
            {saveMeta.icon}
            <span>{saveMeta.label}</span>
          </span>
        )}

        <button
          type="button"
          onClick={onToggleFocusMode}
          aria-pressed={focusMode}
          aria-label={focusMode ? 'Sair do modo foco' : 'Ativar modo foco'}
          title={focusMode ? 'Sair do modo foco (Esc)' : 'Modo foco'}
          className={`h-8 px-2.5 rounded-xl border text-[11.5px] font-medium inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#006c55] ${
            focusMode
              ? 'bg-[#006c55] border-[#006c55] text-white'
              : 'bg-white dark:bg-white/[0.06] border-black/[0.08] dark:border-white/[0.1] text-slate-700 dark:text-slate-200 hover:bg-[#F5F5F7] dark:hover:bg-white/[0.1] shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
          }`}
        >
          {focusMode ? <Minimize2 size={13.5} strokeWidth={1.75} /> : <Focus size={13.5} strokeWidth={1.75} />}
          <span className="hidden sm:inline">{focusMode ? 'Sair do foco' : 'Foco'}</span>
        </button>

        {!focusMode && (
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              aria-label="Mais ações do material"
              className="w-8 h-8 rounded-xl bg-white dark:bg-white/[0.06] border border-black/[0.08] dark:border-white/[0.1] text-slate-600 dark:text-slate-300 hover:bg-[#F5F5F7] dark:hover:bg-white/[0.1] flex items-center justify-center shadow-[0_1px_2px_rgba(0,0,0,0.03)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#006c55]"
            >
              <MoreVertical size={14.5} strokeWidth={1.75} />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-1.5 w-56 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 shadow-xl p-1.5 z-50"
              >
                <div className="px-2.5 py-1.5 text-[10.5px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 border-b border-slate-100 dark:border-white/10 mb-1 lg:hidden">
                  {saveMeta.icon}
                  <span>{saveMeta.label}</span>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenShortcuts();
                  }}
                  className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-2"
                >
                  <Keyboard size={14} />
                  <span>Atalhos de teclado</span>
                </button>
                {onOpenMyLibrary && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenMyLibrary();
                    }}
                    className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-2"
                  >
                    <Library size={14} />
                    <span>Ir para Minha Biblioteca</span>
                  </button>
                )}
                {!isPersonalCopy && onDuplicateToLibrary && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onDuplicateToLibrary();
                    }}
                    className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-semibold text-[#006c55] dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 inline-flex items-center gap-2"
                  >
                    <CopyPlus size={14} />
                    <span>
                      {hasPersonalCopy
                        ? 'Abrir minha cópia na Biblioteca'
                        : 'Duplicar para Minha Biblioteca'}
                    </span>
                  </button>
                )}
                {onOpenInMyNotes && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenInMyNotes();
                    }}
                    className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium text-[#006c55] dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 inline-flex items-center gap-2"
                  >
                    <ExternalLink size={14} />
                    <span>Abrir em Minhas notas</span>
                  </button>
                )}
                {materialUrl && (
                  <>
                    <a
                      href={materialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-2"
                    >
                      <ExternalLink size={14} />
                      <span>Abrir em nova aba</span>
                    </a>
                    <a
                      href={materialUrl}
                      download={materialName}
                      target="_blank"
                      rel="noopener noreferrer"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-2"
                    >
                      <Download size={14} />
                      <span>Baixar arquivo original</span>
                    </a>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      </div>
    </header>
  );
};

export default StudyTopBar;
