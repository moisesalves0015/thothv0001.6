import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  BarChart3,
  Bookmark,
  Brain,
  Check,
  ChevronRight,
  Clock,
  Compass,
  Eye,
  EyeOff,
  Highlighter,
  History,
  MessageSquareShare,
  NotebookPen,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Search,
  Settings2,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  StudyAnnotationColor,
  StudyBookmarkTag,
  StudyDocumentAnnotation,
  StudyProgressStatus,
  StudyReadingPreferences,
  StudyReviewState,
} from '../../../types';
import { PdfOutlineEntry, PdfSearchHit } from './StudyPdfStage';
import {
  BOOKMARK_TAG_META,
  HIGHLIGHT_SEMANTICS,
  REVIEW_STATE_META,
  STUDY_KEYBOARD_SHORTCUTS,
  STUDY_STATUS_META,
  StudyRailTab,
} from './study-preview.tokens';

interface StudyRailAndPanelsProps {
  activeTab: StudyRailTab | null;
  onSelectTab: (tab: StudyRailTab | null) => void;
  currentPage: number;
  totalPages: number;
  resumePage: number;
  visitedPages: number[];
  outline: PdfOutlineEntry[];
  searchQuery: string;
  searchHits: PdfSearchHit[];
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onSearchQueryChange: (q: string) => void;
  onJumpToPage: (page: number) => void;

  annotations: StudyDocumentAnnotation[];
  onCreateAnnotation: (
    payload: Omit<StudyDocumentAnnotation, 'id' | 'userId' | 'disciplineId' | 'materialId' | 'createdAt' | 'updatedAt'>
  ) => void;
  onUpdateAnnotation: (id: string, updates: Partial<StudyDocumentAnnotation>) => void;
  onDeleteAnnotation: (id: string) => void;
  onShareAnnotationToClass: (annotation: StudyDocumentAnnotation) => void;

  // Rascunhos pré-preenchidos a partir de seleção de texto
  pendingNoteDraft: { pageNumber: number; selectedText?: string } | null;
  onClearPendingNoteDraft: () => void;
  pendingConceptDraft: { pageNumber: number; selectedText?: string } | null;
  onClearPendingConceptDraft: () => void;

  // Fichamento estruturado (sincronizado com Minhas notas)
  fichamentoText: string;
  onFichamentoChange: (text: string) => void;
  onSaveFichamento: () => void;
  savingFichamento: boolean;

  // Progresso e sessão focada
  studyStatus: StudyProgressStatus;
  onChangeStudyStatus: (status: StudyProgressStatus) => void;
  progressPercent: number;
  totalFocusedSeconds: number;

  // Preferências
  preferences: StudyReadingPreferences;
  onUpdatePreferences: (patch: Partial<StudyReadingPreferences>) => void;

  // Controle de modo marcação por área
  areaHighlightMode?: boolean;
  onToggleAreaHighlightMode?: () => void;
  areaHighlightColor: StudyAnnotationColor;
  onChangeAreaHighlightColor: (color: StudyAnnotationColor) => void;
}

const RAIL_ITEMS: Array<{
  id: StudyRailTab;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
}> = [
  { id: 'navigation', label: 'Navegação', mobileLabel: 'Navegar', icon: Compass },
  { id: 'highlights', label: 'Marcações', mobileLabel: 'Grifos', icon: Highlighter },
  { id: 'notes', label: 'Notas', mobileLabel: 'Notas', icon: NotebookPen },
  { id: 'review', label: 'Revisão', mobileLabel: 'Revisão', icon: Brain },
  { id: 'progress', label: 'Progresso', mobileLabel: 'Progresso', icon: BarChart3 },
  { id: 'settings', label: 'Configurações de leitura', mobileLabel: 'Ajustes', icon: Settings2 },
];

function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const ACTIVE_RECALL_PROMPTS = [
  'Quais são as três ideias principais?',
  'Explique este trecho com suas palavras.',
  'Que dúvida permanece?',
  'Qual exemplo aplica este conceito?',
];

const ACADEMIC_SEMANTIC_TAGS = [
  'Ideia principal',
  'Evidência',
  'Definição',
  'Exemplo',
  'Conexão',
  'Contraponto',
  'Dúvida',
];

/**
 * Rail lateral direito fino e recolhível (6 instrumentos de estudo) + Bottom Bar / Bottom Sheet no mobile.
 */
const StudyRailAndPanels: React.FC<StudyRailAndPanelsProps> = ({
  activeTab,
  onSelectTab,
  currentPage,
  totalPages,
  resumePage,
  visitedPages,
  outline,
  searchQuery,
  searchHits,
  searchInputRef,
  onSearchQueryChange,
  onJumpToPage,
  annotations,
  onCreateAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onShareAnnotationToClass,
  pendingNoteDraft,
  onClearPendingNoteDraft,
  pendingConceptDraft,
  onClearPendingConceptDraft,
  fichamentoText,
  onFichamentoChange,
  onSaveFichamento,
  savingFichamento,
  studyStatus,
  onChangeStudyStatus,
  progressPercent,
  totalFocusedSeconds,
  preferences,
  onUpdatePreferences,
  areaHighlightMode = false,
  onToggleAreaHighlightMode,
  areaHighlightColor,
  onChangeAreaHighlightColor,
}) => {
  const [jumpInput, setJumpInput] = useState(String(currentPage));
  const [highlightFilter, setHighlightFilter] = useState<'all' | StudyAnnotationColor>('all');
  const [notesSubTab, setNotesSubTab] = useState<'quick' | 'fichamento' | 'glossary'>('quick');

  // Nota rápida da página
  const [quickNoteText, setQuickNoteText] = useState('');
  const [quickNoteTag, setQuickNoteTag] = useState('');

  // Glossário
  const [conceptTerm, setConceptTerm] = useState('');
  const [conceptDef, setConceptDef] = useState('');
  const [conceptTags, setConceptTags] = useState('');

  // Revisão ativa
  const [newQuestion, setNewQuestion] = useState('');
  const [newAnswer, setNewAnswer] = useState('');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [pageSelfCheckAnswer, setPageSelfCheckAnswer] = useState('');
  const [showOriginalPageNotes, setShowOriginalPageNotes] = useState(false);
  const [quickReviewSeconds, setQuickReviewSeconds] = useState(0);
  const [quickReviewRunning, setQuickReviewRunning] = useState(false);

  // Temporizador opcional de sessão de foco (Progresso)
  const [focusTimerSeconds, setFocusTimerSeconds] = useState(25 * 60);
  const [focusTimerRunning, setFocusTimerRunning] = useState(false);

  const quickNoteInputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setJumpInput(String(currentPage));
    setShowOriginalPageNotes(false);
  }, [currentPage]);

  useEffect(() => {
    if (pendingNoteDraft) {
      setNotesSubTab('quick');
      window.setTimeout(() => quickNoteInputRef.current?.focus(), 60);
    }
  }, [pendingNoteDraft]);

  useEffect(() => {
    if (pendingConceptDraft) {
      setNotesSubTab('glossary');
      if (pendingConceptDraft.selectedText) {
        setConceptTerm(pendingConceptDraft.selectedText.slice(0, 80));
      }
    }
  }, [pendingConceptDraft]);

  // Cronômetro suave de revisão rápida de 5 minutos (não intrusivo)
  useEffect(() => {
    if (!quickReviewRunning) return;
    const t = window.setInterval(() => {
      setQuickReviewSeconds((prev) => {
        if (prev <= 1) {
          setQuickReviewRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [quickReviewRunning]);

  // Temporizador opcional de estudo (não redireciona nem interrompe)
  useEffect(() => {
    if (!focusTimerRunning) return;
    const t = window.setInterval(() => {
      setFocusTimerSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [focusTimerRunning]);

  const highlights = useMemo(
    () => annotations.filter((a) => a.kind === 'highlight'),
    [annotations]
  );
  const quickNotes = useMemo(
    () => annotations.filter((a) => a.kind === 'note'),
    [annotations]
  );
  const bookmarks = useMemo(
    () => annotations.filter((a) => a.kind === 'bookmark'),
    [annotations]
  );
  const concepts = useMemo(
    () => annotations.filter((a) => a.kind === 'concept'),
    [annotations]
  );
  const reviewCards = useMemo(
    () => annotations.filter((a) => a.kind === 'review' || a.kind === 'question'),
    [annotations]
  );
  const doubtsAndReviewItems = useMemo(
    () =>
      annotations.filter(
        (a) =>
          (a.kind === 'highlight' && a.color === 'rose') ||
          (a.kind === 'bookmark' && (a.bookmarkTag === 'doubt' || a.bookmarkTag === 'review_later'))
      ),
    [annotations]
  );

  const filteredHighlights = useMemo(
    () =>
      highlightFilter === 'all'
        ? highlights
        : highlights.filter((h) => h.color === highlightFilter),
    [highlights, highlightFilter]
  );

  const currentPageNotes = useMemo(
    () => quickNotes.filter((n) => n.pageNumber === currentPage),
    [quickNotes, currentPage]
  );

  const uiTextClass =
    preferences.uiFontScale === 'lg'
      ? 'text-[14px]'
      : preferences.uiFontScale === 'sm'
      ? 'text-[11.5px]'
      : 'text-[12.5px]';

  const jumpAndCloseOnMobile = (page: number) => {
    onJumpToPage(page);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      onSelectTab(null);
    }
  };

  const handleSaveQuickNote = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickNoteText.trim();
    if (!trimmed) return;
    onCreateAnnotation({
      pageNumber: pendingNoteDraft?.pageNumber || currentPage,
      kind: 'note',
      selectedText: pendingNoteDraft?.selectedText,
      content: trimmed,
      tags: quickNoteTag.trim() ? [quickNoteTag.trim()] : [],
    });
    setQuickNoteText('');
    setQuickNoteTag('');
    onClearPendingNoteDraft();
    toast.success(`Nota salva na página ${pendingNoteDraft?.pageNumber || currentPage}!`);
  };

  const handleSaveConcept = (e: React.FormEvent) => {
    e.preventDefault();
    if (!conceptTerm.trim() || !conceptDef.trim()) return;
    onCreateAnnotation({
      pageNumber: pendingConceptDraft?.pageNumber || currentPage,
      kind: 'concept',
      color: 'blue',
      title: conceptTerm.trim(),
      content: conceptDef.trim(),
      selectedText: pendingConceptDraft?.selectedText,
      tags: conceptTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    });
    setConceptTerm('');
    setConceptDef('');
    setConceptTags('');
    onClearPendingConceptDraft();
    toast.success('Conceito salvo no glossário!');
  };

  const handleCreateReviewCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuestion.trim()) return;
    onCreateAnnotation({
      pageNumber: currentPage,
      kind: 'review',
      title: newQuestion.trim(),
      answer: newAnswer.trim() || 'Revise o trecho original na página.',
      reviewState: 'new',
    });
    setNewQuestion('');
    setNewAnswer('');
    toast.success('Cartão de revisão adicionado!');
  };

  const renderPanelBody = () => {
    if (activeTab === 'navigation') {
      return (
        <div className={`space-y-4 ${uiTextClass}`}>
          {/* Ir para página */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const num = parseInt(jumpInput, 10);
              if (!Number.isNaN(num)) jumpAndCloseOnMobile(Math.max(1, Math.min(totalPages, num)));
            }}
            className="flex items-center gap-2"
          >
            <label htmlFor="study-jump-page" className="text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0">
              Ir à página
            </label>
            <input
              id="study-jump-page"
              type="number"
              min={1}
              max={Math.max(1, totalPages)}
              value={jumpInput}
              onChange={(e) => setJumpInput(e.target.value)}
              className="w-20 h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[16px] sm:text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
            />
            <button
              type="submit"
              className="h-9 px-3 rounded-xl bg-[#006c55] text-white text-xs font-semibold"
            >
              Ir
            </button>
          </form>

          {/* Busca textual no documento */}
          <div className="space-y-2">
            <label htmlFor="study-doc-search" className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Buscar no documento (Ctrl+F)
            </label>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchInputRef}
                id="study-doc-search"
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                placeholder="Digite termo ou conceito..."
                className="w-full h-10 pl-8 pr-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[16px] sm:text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
              />
            </div>

            {searchQuery.trim().length > 0 && (
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {searchHits.length === 0 ? (
                  <p className="text-[11.5px] text-slate-400 py-1">Nenhum resultado encontrado nas páginas escaneadas.</p>
                ) : (
                  searchHits.map((hit, idx) => (
                    <button
                      key={`${hit.pageNumber}_${idx}`}
                      type="button"
                      onClick={() => jumpAndCloseOnMobile(hit.pageNumber)}
                      className="w-full p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 border border-slate-200/70 dark:border-white/10 text-left transition-colors"
                    >
                      <span className="text-[10px] font-bold uppercase text-[#006c55] dark:text-emerald-400">
                        Página {hit.pageNumber}
                      </span>
                      <p className="text-[11.5px] text-slate-700 dark:text-slate-200 line-clamp-2 mt-0.5">
                        {hit.snippet}
                      </p>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Posição de Retomada vs Páginas Marcadas */}
          <div className="space-y-1.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Retomada & Marcadores
            </h3>
            <button
              type="button"
              onClick={() => onJumpToPage(resumePage)}
              className="w-full px-2.5 py-2 rounded-xl bg-emerald-50/80 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/25 flex items-center justify-between text-left"
            >
              <span className="text-xs font-semibold text-[#006c55] dark:text-emerald-300">
                Onde parei (automático)
              </span>
              <span className="text-[11px] font-bold text-[#006c55] dark:text-emerald-400 tabular-nums">
                Pág. {resumePage}
              </span>
            </button>

            {bookmarks.length > 0 && (
              <div className="space-y-1">
                {bookmarks.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-white/10"
                  >
                    <button
                      type="button"
                      onClick={() => onJumpToPage(b.pageNumber)}
                      className="flex-1 text-left flex items-center gap-2 min-w-0"
                    >
                      <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold shrink-0 ${BOOKMARK_TAG_META[b.bookmarkTag || 'important'].toneClass}`}>
                        Pág. {b.pageNumber}
                      </span>
                      <span className="text-xs text-slate-700 dark:text-slate-200 truncate">
                        {b.title || BOOKMARK_TAG_META[b.bookmarkTag || 'important'].label}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteAnnotation(b.id)}
                      aria-label="Remover marcador"
                      className="text-slate-400 hover:text-rose-500 p-1"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Índice / Outline do PDF */}
          {outline.length > 0 && (
            <div className="space-y-1.5">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Índice do documento
              </h3>
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {outline.map((entry, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onJumpToPage(entry.pageNumber)}
                    className="w-full px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2 text-left text-xs text-slate-700 dark:text-slate-200"
                  >
                    <span className="truncate">{entry.title}</span>
                    <span className="text-[10.5px] text-slate-400 tabular-nums shrink-0">{entry.pageNumber}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Histórico da sessão */}
          {visitedPages.length > 0 && (
            <div className="space-y-1.5">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                <History size={12} />
                <span>Visitadas nesta sessão</span>
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {visitedPages.slice(-12).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => onJumpToPage(p)}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold tabular-nums border ${
                      p === currentPage
                        ? 'bg-[#006c55] border-[#006c55] text-white'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      );
    }

    if (activeTab === 'highlights') {
      return (
        <div className={`space-y-3.5 ${uiTextClass}`}>
          {/* Legenda e cor ativa para marcação */}
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-white/10 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Significado das cores
              </span>
              {onToggleAreaHighlightMode && (
                <button
                  type="button"
                  onClick={() => {
                    onToggleAreaHighlightMode();
                    if (!areaHighlightMode && typeof window !== 'undefined' && window.innerWidth < 768) {
                      onSelectTab(null);
                    }
                  }}
                  className={`h-7 px-2.5 rounded-lg text-[10.5px] font-semibold transition-colors ${
                    areaHighlightMode
                      ? 'bg-[#006c55] text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {areaHighlightMode ? 'Grifar área: ON' : 'Ativar grifar área'}
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(['yellow', 'green', 'blue', 'rose'] as StudyAnnotationColor[]).map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => onChangeAreaHighlightColor(col)}
                  className={`p-1.5 rounded-lg border text-left flex items-center gap-1.5 transition-all ${
                    areaHighlightColor === col
                      ? 'border-[#006c55] bg-white dark:bg-slate-900 shadow-xs'
                      : 'border-transparent hover:bg-white/60 dark:hover:bg-slate-900/50'
                  }`}
                >
                  <span className={`w-3 h-3 rounded-full shrink-0 ${HIGHLIGHT_SEMANTICS[col].dotClass}`} />
                  <span className="text-[10.5px] font-semibold text-slate-700 dark:text-slate-200 truncate">
                    {HIGHLIGHT_SEMANTICS[col].label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Filtro */}
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {(['all', 'yellow', 'green', 'blue', 'rose'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setHighlightFilter(f)}
                className={`h-7 px-2.5 rounded-lg text-[10.5px] font-semibold shrink-0 border ${
                  highlightFilter === f
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200/70 dark:border-white/10'
                }`}
              >
                {f === 'all' ? `Todas (${highlights.length})` : HIGHLIGHT_SEMANTICS[f].label.split(' ')[0]}
              </button>
            ))}
          </div>

          {/* Lista de marcações */}
          {filteredHighlights.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">
              Nenhuma marcação ainda. Selecione um trecho no documento ou use <strong>Grifar área</strong>.
            </p>
          ) : (
            <div className="space-y-2">
              {filteredHighlights.map((h) => {
                const meta = HIGHLIGHT_SEMANTICS[h.color || 'yellow'];
                return (
                  <div
                    key={h.id}
                    className={`p-2.5 rounded-xl bg-white dark:bg-slate-800/80 border ${meta.borderClass} space-y-2`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onJumpToPage(h.pageNumber)}
                        className="inline-flex items-center gap-1.5 text-[10.5px] font-bold text-slate-700 dark:text-slate-200 hover:text-[#006c55]"
                      >
                        <span className={`w-2.5 h-2.5 rounded-full ${meta.dotClass}`} />
                        <span>Pág. {h.pageNumber} · {meta.label}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAnnotation(h.id)}
                        aria-label="Excluir marcação"
                        className="text-slate-400 hover:text-rose-500 p-1"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>

                    {h.selectedText && (
                      <p
                        onClick={() => onJumpToPage(h.pageNumber)}
                        className="text-xs text-slate-800 dark:text-slate-100 leading-relaxed cursor-pointer line-clamp-4"
                      >
                        “{h.selectedText}”
                      </p>
                    )}

                    <div className="flex items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-white/10">
                      <button
                        type="button"
                        onClick={() => {
                          onCreateAnnotation({
                            pageNumber: h.pageNumber,
                            kind: 'review',
                            title: `O que significa: "${(h.selectedText || '').slice(0, 70)}"?`,
                            answer: h.content || h.selectedText || 'Revisar página original.',
                            reviewState: 'new',
                          });
                          onSelectTab('review');
                        }}
                        className="h-7 px-2 rounded-lg bg-slate-100 dark:bg-slate-700/70 text-[10.5px] font-semibold text-slate-700 dark:text-slate-200 hover:text-[#006c55] inline-flex items-center gap-1"
                      >
                        <Brain size={11.5} />
                        <span>Virar revisão</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onShareAnnotationToClass(h)}
                        title="Compartilhar explicitamente como comentário público na turma"
                        className="h-7 px-2 rounded-lg bg-slate-100 dark:bg-slate-700/70 text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 hover:text-[#006c55] inline-flex items-center gap-1"
                      >
                        <MessageSquareShare size={11.5} />
                        <span>Turma</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    if (activeTab === 'notes') {
      return (
        <div className={`space-y-3 ${uiTextClass}`}>
          <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800">
            {[
              { id: 'quick' as const, label: `Página (${quickNotes.length})` },
              { id: 'fichamento' as const, label: 'Fichamento' },
              { id: 'glossary' as const, label: `Glossário (${concepts.length})` },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setNotesSubTab(st.id)}
                className={`h-8 rounded-lg text-[11px] font-semibold transition-all ${
                  notesSubTab === st.id
                    ? 'bg-white dark:bg-slate-700 text-[#006c55] dark:text-emerald-300 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          {notesSubTab === 'quick' && (
            <div className="space-y-3">
              <form onSubmit={handleSaveQuickNote} className="space-y-2">
                {pendingNoteDraft?.selectedText && (
                  <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/20 text-[11px] text-amber-900 dark:text-amber-200 flex items-start justify-between gap-2">
                    <span className="line-clamp-2">Trecho: “{pendingNoteDraft.selectedText}”</span>
                    <button type="button" onClick={onClearPendingNoteDraft} aria-label="Remover trecho">
                      <X size={12} />
                    </button>
                  </div>
                )}
                <textarea
                  ref={quickNoteInputRef}
                  rows={3}
                  value={quickNoteText}
                  onChange={(e) => setQuickNoteText(e.target.value)}
                  placeholder={`Nota rápida ancorada à página ${pendingNoteDraft?.pageNumber || currentPage}...`}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[16px] sm:text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55] resize-none"
                />
                {/* Templates de recuperação ativa (sem gerar respostas automáticas) */}
                <div className="space-y-1">
                  <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500">
                    Recuperação ativa (clique para responder com suas palavras):
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {ACTIVE_RECALL_PROMPTS.map((promptText) => (
                      <button
                        key={promptText}
                        type="button"
                        onClick={() =>
                          setQuickNoteText((prev) =>
                            prev.trim() ? `${prev.trim()}\n\n${promptText}\n` : `${promptText}\n`
                          )
                        }
                        className="px-2 py-1 rounded-lg bg-[#F5F5F7] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08] text-[10.5px] text-slate-600 dark:text-slate-300 hover:border-[#006c55]/40 hover:text-[#006c55] dark:hover:text-emerald-300 text-left transition-colors"
                      >
                        {promptText}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {ACADEMIC_SEMANTIC_TAGS.map((tagLabel) => (
                    <button
                      key={tagLabel}
                      type="button"
                      onClick={() => setQuickNoteTag(tagLabel)}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-medium border transition-colors ${
                        quickNoteTag === tagLabel
                          ? 'bg-[#006c55] text-white border-[#006c55]'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-[#006c55]/40'
                      }`}
                    >
                      #{tagLabel}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={quickNoteTag}
                    onChange={(e) => setQuickNoteTag(e.target.value)}
                    placeholder="Tag (opcional, ex: prova)"
                    className="flex-1 h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[16px] sm:text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
                  />
                  <button
                    type="submit"
                    disabled={!quickNoteText.trim()}
                    className="h-9 px-3 rounded-xl bg-[#006c55] text-white text-xs font-semibold disabled:opacity-45 shrink-0"
                  >
                    Salvar
                  </button>
                </div>
              </form>

              {quickNotes.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-5">
                  Nenhuma nota rápida criada ainda. Pressione <strong>N</strong> a qualquer momento para anotar.
                </p>
              ) : (
                <div className="space-y-2">
                  {quickNotes.map((n) => (
                    <div
                      key={n.id}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onJumpToPage(n.pageNumber)}
                          className="text-[10.5px] font-bold text-[#006c55] dark:text-emerald-400 hover:underline"
                        >
                          Página {n.pageNumber}
                        </button>
                        <div className="flex items-center gap-1">
                          {n.kind === 'question' && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateAnnotation(n.id, { isResolved: !n.isResolved })
                              }
                              className={`h-6 px-2 rounded-md text-[10px] font-semibold border transition-colors ${
                                n.isResolved
                                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                                  : 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
                              }`}
                            >
                              {n.isResolved ? 'Resolvida' : 'Resolver dúvida'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm('Excluir esta anotação permanentemente?')) {
                                onDeleteAnnotation(n.id);
                              }
                            }}
                            aria-label="Excluir nota"
                            className="text-slate-400 hover:text-rose-500 p-0.5"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                      {n.selectedText && (
                        <p className="text-[11px] italic text-slate-500 dark:text-slate-400 line-clamp-2 border-l-2 border-amber-400 pl-2">
                          “{n.selectedText}”
                        </p>
                      )}
                      <p className="text-xs text-slate-800 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
                        {n.content}
                      </p>
                      <div className="flex items-center justify-between pt-1">
                        <div className="flex flex-wrap gap-1">
                          {(n.tags || []).map((t) => (
                            <span
                              key={t}
                              className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-white/10 text-[9.5px] font-semibold text-slate-600 dark:text-slate-300"
                            >
                              #{t}
                            </span>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => onShareAnnotationToClass(n)}
                          className="text-[10.5px] font-semibold text-slate-500 hover:text-[#006c55] inline-flex items-center gap-1"
                        >
                          <MessageSquareShare size={11} />
                          <span>Compartilhar</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {notesSubTab === 'fichamento' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap gap-1">
                {[
                  { label: '+ O que diz / O que faz', snippet: '\n## O que diz (conteúdo)\n- \n\n## O que faz (função no texto)\n- \n' },
                  { label: '+ Explique para alguém', snippet: '\n## Explique para outra pessoa\n' },
                  { label: '+ Resumo', snippet: '\n## Resumo próprio\n' },
                  { label: '+ Conceitos', snippet: '\n## Conceitos-chave\n- ' },
                  { label: '+ Dúvidas', snippet: '\n## Dúvidas\n- ' },
                ].map((btn) => (
                  <button
                    key={btn.label}
                    type="button"
                    onClick={() => onFichamentoChange(`${fichamentoText}${btn.snippet}`)}
                    className="h-7 px-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10.5px] font-semibold text-slate-700 dark:text-slate-200 hover:text-[#006c55]"
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
              <textarea
                rows={12}
                value={fichamentoText}
                onChange={(e) => onFichamentoChange(e.target.value)}
                placeholder="Estruture seu fichamento completo: resumo próprio, conceitos-chave, conexões com outras aulas, exemplos, perguntas para a prova e referências..."
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[16px] sm:text-xs text-slate-900 dark:text-white leading-relaxed outline-none focus:border-[#006c55] resize-none"
              />
              <button
                type="button"
                disabled={savingFichamento}
                onClick={onSaveFichamento}
                className="w-full h-10 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Save size={14} />
                <span>{savingFichamento ? 'Salvando...' : 'Salvar fichamento em Minhas notas'}</span>
              </button>
            </div>
          )}

          {notesSubTab === 'glossary' && (
            <div className="space-y-3">
              <form onSubmit={handleSaveConcept} className="space-y-2">
                <input
                  type="text"
                  value={conceptTerm}
                  onChange={(e) => setConceptTerm(e.target.value)}
                  placeholder="Termo ou conceito (ex: Homeostase)"
                  className="w-full h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[16px] sm:text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
                />
                <textarea
                  rows={2}
                  value={conceptDef}
                  onChange={(e) => setConceptDef(e.target.value)}
                  placeholder="Sua definição com suas próprias palavras..."
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[16px] sm:text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55] resize-none"
                />
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={conceptTags}
                    onChange={(e) => setConceptTags(e.target.value)}
                    placeholder="Tags separadas por vírgula"
                    className="flex-1 h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[16px] sm:text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
                  />
                  <button
                    type="submit"
                    disabled={!conceptTerm.trim() || !conceptDef.trim()}
                    className="h-9 px-3 rounded-xl bg-sky-600 text-white text-xs font-semibold disabled:opacity-45"
                  >
                    Salvar
                  </button>
                </div>
              </form>

              {concepts.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-5">
                  Selecione um termo no PDF e clique em <strong>Conceito</strong> para montar seu glossário pessoal.
                </p>
              ) : (
                <div className="space-y-2">
                  {concepts.map((c) => (
                    <div
                      key={c.id}
                      className="p-2.5 rounded-xl bg-sky-50/70 dark:bg-sky-500/10 border border-sky-200/80 dark:border-sky-500/25 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-sky-900 dark:text-sky-200 inline-flex items-center gap-1">
                          <Tag size={11.5} />
                          {c.title}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onJumpToPage(c.pageNumber)}
                            className="text-[10px] font-bold text-sky-700 dark:text-sky-300"
                          >
                            Pág. {c.pageNumber}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteAnnotation(c.id)}
                            aria-label="Remover conceito"
                            className="text-slate-400 hover:text-rose-500"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-200 leading-snug">{c.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      );
    }

    if (activeTab === 'review') {
      return (
        <div className={`space-y-4 ${uiTextClass}`}>
          {/* Revisão rápida de 5 minutos */}
          <div className="p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/25 flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[#006c55] dark:text-emerald-300">
                Revisão rápida (5 min)
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                {quickReviewRunning
                  ? `Restam ${formatDuration(quickReviewSeconds)}`
                  : 'Teste sua memória sem olhar o texto'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (quickReviewRunning) {
                  setQuickReviewRunning(false);
                } else {
                  if (quickReviewSeconds === 0) setQuickReviewSeconds(300);
                  setQuickReviewRunning(true);
                }
              }}
              className="h-8 px-3 rounded-xl bg-[#006c55] text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0"
            >
              {quickReviewRunning ? <Pause size={12} /> : <Play size={12} />}
              <span>{quickReviewRunning ? 'Pausar' : 'Iniciar'}</span>
            </button>
          </div>

          {/* Exercício ativo: O que eu entendi desta página? */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-white/10 space-y-2">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              O que eu entendi da página {currentPage}?
            </p>
            <textarea
              rows={2}
              value={pageSelfCheckAnswer}
              onChange={(e) => setPageSelfCheckAnswer(e.target.value)}
              placeholder="Escreva com suas palavras antes de revelar suas notas..."
              className="w-full p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-[16px] sm:text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55] resize-none"
            />
            <button
              type="button"
              onClick={() => setShowOriginalPageNotes((v) => !v)}
              className="h-8 px-3 rounded-lg bg-slate-200/80 dark:bg-white/10 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
            >
              {showOriginalPageNotes ? <EyeOff size={12} /> : <Eye size={12} />}
              <span>{showOriginalPageNotes ? 'Ocultar notas originais' : 'Revelar notas desta página'}</span>
            </button>
            {showOriginalPageNotes && (
              <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-white/10 text-[11.5px] text-slate-600 dark:text-slate-300 space-y-1">
                {currentPageNotes.length === 0 ? (
                  <p>Você ainda não tem notas salvas para a página {currentPage}.</p>
                ) : (
                  currentPageNotes.map((n) => <p key={n.id}>• {n.content}</p>)
                )}
              </div>
            )}
          </div>

          {/* Criar cartão de revisão */}
          <form onSubmit={handleCreateReviewCard} className="space-y-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Novo cartão de revisão
            </h3>
            <input
              type="text"
              value={newQuestion}
              onChange={(e) => setNewQuestion(e.target.value)}
              placeholder="Pergunta (ex: Qual a diferença entre X e Y?)"
              className="w-full h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[16px] sm:text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
            />
            <textarea
              rows={2}
              value={newAnswer}
              onChange={(e) => setNewAnswer(e.target.value)}
              placeholder="Resposta esperada (para conferir depois)"
              className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[16px] sm:text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55] resize-none"
            />
            <button
              type="submit"
              disabled={!newQuestion.trim()}
              className="w-full h-9 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-45"
            >
              <Plus size={13} />
              <span>Adicionar cartão</span>
            </button>
          </form>

          {/* Lista de Cartões */}
          <div className="space-y-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Cartões ({reviewCards.length})
            </h3>
            {reviewCards.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-3">
                Nenhum cartão de revisão ainda. Crie acima ou transforme qualquer marcação em pergunta.
              </p>
            ) : (
              reviewCards.map((card) => {
                const isRevealed = Boolean(revealedIds[card.id]);
                const stateMeta = REVIEW_STATE_META[card.reviewState || 'new'];
                return (
                  <div
                    key={card.id}
                    className="p-3 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${stateMeta.badgeClass}`}>
                        {stateMeta.label}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onJumpToPage(card.pageNumber)}
                          className="text-[10.5px] font-semibold text-slate-500 hover:text-[#006c55]"
                        >
                          Pág. {card.pageNumber}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteAnnotation(card.id)}
                          aria-label="Excluir cartão"
                          className="text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>

                    <p className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                      {card.title || card.content}
                    </p>

                    {/* Modo "Tentar lembrar antes de abrir" (sem correção semântica falsa) */}
                    <div className="space-y-1.5">
                      <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        Tentar lembrar antes de abrir:
                      </span>
                      <textarea
                        rows={2}
                        defaultValue=""
                        placeholder="Escreva sua tentativa com suas palavras ou clique em Não sei..."
                        className="w-full p-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-[16px] sm:text-[11.5px] text-slate-800 dark:text-slate-100 outline-none focus:border-[#006c55] resize-none"
                      />
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setRevealedIds((prev) => ({ ...prev, [card.id]: !prev[card.id] }))}
                        className="text-[11px] font-semibold text-[#006c55] dark:text-emerald-400 inline-flex items-center gap-1"
                      >
                        {isRevealed ? <EyeOff size={12} /> : <Eye size={12} />}
                        <span>{isRevealed ? 'Ocultar original' : 'Revelar nota original'}</span>
                      </button>
                      {!isRevealed && (
                        <button
                          type="button"
                          onClick={() => {
                            setRevealedIds((prev) => ({ ...prev, [card.id]: true }));
                            onUpdateAnnotation(card.id, { reviewState: 'review' });
                          }}
                          className="text-[11px] font-medium text-slate-500 hover:text-rose-500"
                        >
                          Não sei
                        </button>
                      )}
                    </div>

                    {isRevealed && (
                      <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-200 border border-slate-200/70 dark:border-white/10">
                        <p className="text-[10px] font-semibold text-slate-400 mb-0.5">
                          Nota original (compare manualmente):
                        </p>
                        {card.answer || card.content}
                      </div>
                    )}

                    <div className="grid grid-cols-4 gap-1 pt-1">
                      {(
                        [
                          { id: 'new', label: 'Errei' },
                          { id: 'review', label: 'Difícil' },
                          { id: 'remembered', label: 'Lembrei' },
                          { id: 'mastered', label: 'Fácil' },
                        ] as Array<{ id: StudyReviewState; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => onUpdateAnnotation(card.id, { reviewState: opt.id })}
                          className={`h-7 rounded-lg text-[10px] font-semibold border transition-colors ${
                            card.reviewState === opt.id
                              ? 'bg-[#006c55] border-[#006c55] text-white'
                              : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Dúvidas & Pontos para revisar */}
          {doubtsAndReviewItems.length > 0 && (
            <div className="space-y-1.5">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                Dúvidas e pontos para revisar ({doubtsAndReviewItems.length})
              </h3>
              {doubtsAndReviewItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onJumpToPage(item.pageNumber)}
                  className="w-full p-2 rounded-xl bg-rose-50/70 dark:bg-rose-500/10 border border-rose-200/70 dark:border-rose-500/20 text-left flex items-center justify-between gap-2"
                >
                  <span className="text-xs text-rose-950 dark:text-rose-200 truncate">
                    {item.selectedText || item.title || 'Ponto marcado'}
                  </span>
                  <span className="text-[10px] font-bold text-rose-600 dark:text-rose-300 shrink-0">
                    Pág. {item.pageNumber}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (activeTab === 'progress') {
      return (
        <div className={`space-y-4 ${uiTextClass}`}>
          {/* Resumo de Progresso */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Progresso geral</span>
              <span className="text-sm font-bold text-[#006c55] dark:text-emerald-400 tabular-nums">
                {progressPercent}%
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#006c55] dark:bg-emerald-400 transition-all"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Clock size={12} />
                Tempo focado: <strong className="text-slate-700 dark:text-slate-200">{formatDuration(totalFocusedSeconds)}</strong>
              </span>
              <span>Pág. {currentPage}/{totalPages}</span>
            </div>
          </div>

          {/* Estado do material */}
          <div className="space-y-1.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Estado do material
            </h3>
            <div className="grid grid-cols-2 gap-1.5">
              {(['not_started', 'in_progress', 'review', 'completed'] as StudyProgressStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => onChangeStudyStatus(st)}
                  className={`h-9 px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
                    studyStatus === st
                      ? 'bg-[#006c55] border-[#006c55] text-white'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${studyStatus === st ? 'bg-white' : STUDY_STATUS_META[st].dotClass}`} />
                  <span className="truncate">{STUDY_STATUS_META[st].label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Marcadores desta página */}
          <div className="space-y-1.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Marcar página {currentPage} como
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {(['important', 'review_later', 'doubt', 'mastered', 'exam'] as StudyBookmarkTag[]).map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() =>
                    onCreateAnnotation({
                      pageNumber: currentPage,
                      kind: 'bookmark',
                      bookmarkTag: tag,
                      title: BOOKMARK_TAG_META[tag].label,
                    })
                  }
                  className={`h-8 px-2.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 ${BOOKMARK_TAG_META[tag].toneClass}`}
                >
                  <Bookmark size={11.5} />
                  <span>{BOOKMARK_TAG_META[tag].label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Temporizador opcional de sessão de foco */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-white/10 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Temporizador opcional
              </span>
              <span className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                {formatDuration(focusTimerSeconds)}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFocusTimerRunning((v) => !v)}
                className="flex-1 h-8 rounded-lg bg-[#006c55] text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
              >
                {focusTimerRunning ? <Pause size={12} /> : <Play size={12} />}
                <span>{focusTimerRunning ? 'Pausar' : 'Iniciar'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setFocusTimerRunning(false);
                  setFocusTimerSeconds(25 * 60);
                }}
                aria-label="Reiniciar temporizador"
                className="h-8 px-2.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
              >
                <RotateCcw size={13} />
              </button>
            </div>
          </div>
        </div>
      );
    }

    // settings
    return (
      <div className={`space-y-4 ${uiTextClass}`}>
        <div className="space-y-1.5">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Tamanho do texto da interface
          </h3>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'sm', label: 'Compacto' },
                { id: 'md', label: 'Padrão' },
                { id: 'lg', label: 'Ampliado' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdatePreferences({ uiFontScale: opt.id })}
                className={`h-9 rounded-xl border text-xs font-semibold ${
                  preferences.uiFontScale === opt.id
                    ? 'bg-[#006c55] border-[#006c55] text-white'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Contraste da folha
          </h3>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'normal', label: 'Original' },
                { id: 'sepia', label: 'Sépia' },
                { id: 'high', label: 'Alto' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdatePreferences({ contrastMode: opt.id })}
                className={`h-9 rounded-xl border text-xs font-semibold ${
                  preferences.contrastMode === opt.id
                    ? 'bg-[#006c55] border-[#006c55] text-white'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
            Os filtros Sépia e Alto contraste ajustam apenas sua visualização sem modificar o arquivo PDF.
          </p>
        </div>

        <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200/70 dark:border-white/10 cursor-pointer">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            Reduzir animações
          </span>
          <input
            type="checkbox"
            checked={preferences.reducedMotion}
            onChange={(e) => onUpdatePreferences({ reducedMotion: e.target.checked })}
            className="w-4 h-4 accent-[#006c55]"
          />
        </label>

        {/* Atalhos documentados */}
        <div className="space-y-1.5">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Atalhos de teclado
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-white/10 rounded-xl border border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-slate-800/50">
            {STUDY_KEYBOARD_SHORTCUTS.map((sc) => (
              <div key={sc.keys} className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-600 dark:text-slate-300">{sc.description}</span>
                <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 text-[10px] font-bold text-slate-700 dark:text-slate-200 shrink-0">
                  {sc.keys}
                </kbd>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  const activeItemMeta = RAIL_ITEMS.find((i) => i.id === activeTab);

  return (
    <>
      {/* DESKTOP / TABLET: Painel contextual + Rail lateral direito fino fixo */}
      <div className="hidden md:flex h-full shrink-0">
        {activeTab && (
          <aside
            aria-label={`Painel ${activeItemMeta?.label || ''}`}
            className="w-[300px] lg:w-[340px] h-full bg-white dark:bg-[#141821] border-l border-black/[0.07] dark:border-white/[0.08] flex flex-col overflow-hidden"
          >
            <div className="h-11 px-3.5 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between shrink-0">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-300">
                {activeItemMeta?.label}
              </h2>
              <button
                type="button"
                onClick={() => onSelectTab(null)}
                aria-label="Recolher painel de estudo"
                title="Recolher (Esc)"
                className="w-7 h-7 rounded-xl hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-slate-500 flex items-center justify-center transition-colors"
              >
                <ChevronRight size={15} strokeWidth={1.7} />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-3.5">{renderPanelBody()}</div>
          </aside>
        )}

        {/* Rail fino fixo (52px) estilo Apple */}
        <nav
          aria-label="Instrumentos de estudo"
          className="w-[52px] h-full bg-white dark:bg-[#141821] border-l border-black/[0.07] dark:border-white/[0.08] flex flex-col items-center py-2.5 gap-1.5 shrink-0"
        >
          {RAIL_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-label={item.label}
                aria-pressed={active}
                title={item.label}
                onClick={() => onSelectTab(active ? null : item.id)}
                className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#006c55] ${
                  active
                    ? 'bg-[#006c55] text-white shadow-[0_2px_8px_rgba(0,108,85,0.28)]'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon size={17} strokeWidth={1.7} />
              </button>
            );
          })}
        </nav>
      </div>

      {/* MOBILE: Backdrop + Bottom Sheet contextual + Bottom Bar (>= 44px de toque + safe-area-inset-bottom) */}
      <div className="md:hidden shrink-0 relative z-[70]">
        {activeTab && (
          <>
            <div
              aria-hidden="true"
              onClick={() => onSelectTab(null)}
              className="fixed inset-0 z-[55] bg-black/25 backdrop-blur-[1px]"
            />
            <div
              role="dialog"
              aria-label={`Painel ${activeItemMeta?.label || ''}`}
              style={{ bottom: 'calc(58px + env(safe-area-inset-bottom))' }}
              className="fixed inset-x-0 z-[60] max-h-[68dvh] bg-white dark:bg-[#141821] border-t border-black/[0.08] dark:border-white/15 rounded-t-2xl shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="pt-2 pb-1 flex justify-center shrink-0">
                <span className="w-9 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
              </div>
              <div className="h-10 px-4 border-b border-black/[0.06] dark:border-white/10 flex items-center justify-between shrink-0">
                <h2 className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-slate-700 dark:text-slate-200">
                  {activeItemMeta?.label}
                </h2>
                <button
                  type="button"
                  onClick={() => onSelectTab(null)}
                  aria-label="Fechar painel"
                  className="w-8 h-8 rounded-xl bg-[#F5F5F7] dark:bg-white/10 text-slate-600 dark:text-slate-300 flex items-center justify-center"
                >
                  <X size={15} />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto p-3.5 overscroll-contain">
                {renderPanelBody()}
              </div>
            </div>
          </>
        )}

        <nav
          aria-label="Barra de instrumentos de estudo"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
          className="relative z-[70] min-h-[58px] px-1.5 pt-1 bg-white dark:bg-[#141821] border-t border-black/[0.08] dark:border-white/10 grid grid-cols-6 items-center gap-0.5"
        >
          {RAIL_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const badgeCount =
              item.id === 'highlights'
                ? highlights.length
                : item.id === 'notes'
                ? quickNotes.length + concepts.length
                : item.id === 'review'
                ? reviewCards.length
                : 0;
            return (
              <button
                key={item.id}
                type="button"
                aria-label={item.label}
                aria-pressed={active}
                onClick={() => onSelectTab(active ? null : item.id)}
                className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
                  active
                    ? 'bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-400 font-semibold'
                    : 'text-slate-500 dark:text-slate-400 active:bg-black/[0.04]'
                }`}
              >
                <Icon size={17} strokeWidth={active ? 2.1 : 1.7} />
                <span className="text-[9.5px] leading-none truncate max-w-full px-0.5">
                  {item.mobileLabel}
                </span>
                {badgeCount > 0 && (
                  <span className="absolute top-1 right-1.5 min-w-[14px] h-[14px] px-1 rounded-full bg-[#006c55] text-white text-[8.5px] font-bold flex items-center justify-center tabular-nums">
                    {badgeCount > 9 ? '9+' : badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </>
  );
};

export default StudyRailAndPanels;
