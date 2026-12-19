import React, { useEffect, useMemo, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  FileDown,
  Highlighter,
  Loader2,
  Lock,
  Maximize2,
  MessageSquarePlus,
  Minimize2,
  Moon,
  MousePointer2,
  NotebookPen,
  PanelRight,
  PanelRightClose,
  PenTool,
  Plus,
  RotateCw,
  Save,
  Sun,
  Trash2,
  Type,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { toast } from 'sonner';
import { DisciplineMaterial } from '../../../types';
import {
  buildDocumentEmbedUrl,
  detectFileTypeLabel,
  fetchPdfBytesWithFallback,
  getPdfJs,
  isDirectImageUrl,
} from '../../../modules/discipline/pdf-cover.utils';
import {
  AnnotationColor,
  exportAnnotatedPdfBlob,
  FreehandStroke,
  HighlightRect,
  TextOverlayNote,
} from '../../../modules/discipline/pdf-annotate.utils';
import { DisciplineService } from '../../../modules/discipline/discipline.service';
import {
  PersonalNoteSummary,
  PersonalStudyStatus,
} from './discipline-ui.tokens';

export interface PageAnnotation {
  id: string;
  page: number;
  text: string;
  color: AnnotationColor;
  xPct?: number;
  yPct?: number;
  createdAt: number;
}

type ActiveTool = 'select' | 'highlight' | 'pen' | 'text' | 'pin';
type FitMode = 'width' | 'page' | 'custom';
type ReadingTheme = 'light' | 'sepia' | 'dark';

type UndoEntry =
  | { kind: 'highlight'; id: string }
  | { kind: 'stroke'; id: string }
  | { kind: 'text'; id: string }
  | { kind: 'pin'; id: string };

interface ThothPreviewModalProps {
  disciplineId: string;
  userId?: string;
  file: DisciplineMaterial & { coverUrl?: string };
  initialNote?: PersonalNoteSummary;
  onNoteSaved?: (itemId: string, summary: PersonalNoteSummary) => void;
  onClose: () => void;
}

const STATUS_OPTIONS: Array<{ id: PersonalStudyStatus; label: string }> = [
  { id: 'to_study', label: 'A estudar' },
  { id: 'reviewing', label: 'Revisando' },
  { id: 'mastered', label: 'Dominado' },
];

const COLOR_STYLES: Record<
  AnnotationColor,
  { dot: string; bg: string; hex: string; fill: string }
> = {
  amber: {
    dot: 'bg-amber-400',
    bg: 'bg-amber-400/20 border-amber-400/50 text-amber-950 dark:text-amber-200',
    hex: '#f59e0b',
    fill: 'rgba(251, 191, 36, 0.36)',
  },
  emerald: {
    dot: 'bg-[#006c55]',
    bg: 'bg-[#006c55]/15 border-[#006c55]/40 text-[#006c55] dark:text-emerald-300',
    hex: '#006c55',
    fill: 'rgba(0, 108, 85, 0.28)',
  },
  sky: {
    dot: 'bg-sky-500',
    bg: 'bg-sky-500/15 border-sky-400/40 text-sky-900 dark:text-sky-200',
    hex: '#0ea5e9',
    fill: 'rgba(14, 165, 233, 0.30)',
  },
  rose: {
    dot: 'bg-rose-500',
    bg: 'bg-rose-500/15 border-rose-400/40 text-rose-900 dark:text-rose-200',
    hex: '#f43f5e',
    fill: 'rgba(244, 63, 94, 0.28)',
  },
};

/**
 * THOTH PREVIEW — Leitor e Estúdio de Edição/Fichamento em TELA CHEIA (acima da Topbar):
 * - Ocupa 100% da tela (`fixed inset-0 z-[9999] w-screen h-[100dvh]`) sem bordas desperdiçadas
 * - Ajusta automaticamente o PDF à largura da tela (ResizeObserver + modo Ajustar à Largura/Página)
 * - Motor duplo: pdfjs-dist + camada interativa (Marca-texto, Caneta, Texto livre, Pinos, Desfazer)
 *   + exportação de PDF editado real com `pdf-lib`
 * - Fallback full-bleed in-app para Word, Slides, Excel ou arquivos sem leitura binária
 * - Fichamento e marcações sincronizados com Minhas notas no Firestore
 */
const ThothPreviewModal: React.FC<ThothPreviewModalProps> = ({
  disciplineId,
  userId,
  file,
  initialNote,
  onNoteSaved,
  onClose,
}) => {
  const fileTypeLabel = useMemo(
    () => detectFileTypeLabel(file.name, file.type, file.url),
    [file.name, file.type, file.url]
  );
  const isImage = useMemo(() => isDirectImageUrl(file.url), [file.url]);
  const embedUrl = useMemo(
    () => buildDocumentEmbedUrl(file.url, fileTypeLabel, 'reader'),
    [file.url, fileTypeLabel]
  );

  // Estado do leitor
  const [engine, setEngine] = useState<'loading' | 'pdfjs' | 'image' | 'embed'>('loading');
  const [numPages, setNumPages] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [fitMode, setFitMode] = useState<FitMode>('width');
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [readingTheme, setReadingTheme] = useState<ReadingTheme>('light');
  const [renderingPage, setRenderingPage] = useState(false);
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });

  // Estado das ferramentas de edição/marcação
  const [activeTool, setActiveTool] = useState<ActiveTool>('select');
  const [activeColor, setActiveColor] = useState<AnnotationColor>('amber');
  const [exportingPdf, setExportingPdf] = useState(false);

  // Estado das marcações (persistidas por documento)
  const storagePrefix = `thoth_preview_v2_${disciplineId}_${file.id}`;
  const [highlights, setHighlights] = useState<HighlightRect[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(`${storagePrefix}_hl`) || '[]');
    } catch {
      return [];
    }
  });
  const [strokes, setStrokes] = useState<FreehandStroke[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(`${storagePrefix}_st`) || '[]');
    } catch {
      return [];
    }
  });
  const [textNotes, setTextNotes] = useState<TextOverlayNote[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(`${storagePrefix}_tx`) || '[]');
    } catch {
      return [];
    }
  });
  const [annotations, setAnnotations] = useState<PageAnnotation[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(`${storagePrefix}_pins`) || '[]');
    } catch {
      return [];
    }
  });
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);

  // Rascunhos em tempo real enquanto desenha / grifa / digita texto livre
  const [draftHighlight, setDraftHighlight] = useState<HighlightRect | null>(null);
  const [draftStroke, setDraftStroke] = useState<FreehandStroke | null>(null);
  const [pendingTextPos, setPendingTextPos] = useState<{ xPct: number; yPct: number } | null>(null);
  const [pendingTextValue, setPendingTextValue] = useState('');
  const [pendingPinCoords, setPendingPinCoords] = useState<{ xPct: number; yPct: number } | null>(null);
  const [newMarkText, setNewMarkText] = useState('');

  // Painel lateral de Fichamento & Marcações
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sideTab, setSideTab] = useState<'fichamento' | 'annotations'>('fichamento');
  const [noteContent, setNoteContent] = useState(initialNote?.content || '');
  const [studyStatus, setStudyStatus] = useState<PersonalStudyStatus | undefined>(
    initialNote?.studyStatus
  );
  const [savingNote, setSavingNote] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const pageLayerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfDocRef = useRef<any>(null);
  const pdfBytesRef = useRef<Uint8Array | null>(null);
  const dragOriginRef = useRef<{ xPct: number; yPct: number } | null>(null);

  // Persistência local das camadas visuais
  useEffect(() => {
    try {
      localStorage.setItem(`${storagePrefix}_hl`, JSON.stringify(highlights));
      localStorage.setItem(`${storagePrefix}_st`, JSON.stringify(strokes));
      localStorage.setItem(`${storagePrefix}_tx`, JSON.stringify(textNotes));
      localStorage.setItem(`${storagePrefix}_pins`, JSON.stringify(annotations));
    } catch {
      // ignore quota errors
    }
  }, [highlights, strokes, textNotes, annotations, storagePrefix]);

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  // Trava scroll do body e fecha com Escape
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingTextPos) {
          setPendingTextPos(null);
          return;
        }
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose, pendingTextPos]);

  // Observa tamanho real do palco para ajustar o PDF perfeitamente no celular e no PC
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const updateSize = () => {
      setStageSize({ width: el.clientWidth, height: el.clientHeight });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    window.addEventListener('resize', updateSize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [sidebarOpen, engine]);

  // Carrega o documento PDF via proxy seguro / CORS direto
  useEffect(() => {
    let cancelled = false;
    setEngine('loading');
    pdfBytesRef.current = null;

    if (!file.url) {
      setEngine('embed');
      return;
    }

    if (isImage) {
      setEngine('image');
      return;
    }

    if (fileTypeLabel === 'WORD' || fileTypeLabel === 'SLIDES' || fileTypeLabel === 'EXCEL') {
      setEngine('embed');
      return;
    }

    const loadPdf = async () => {
      try {
        const pdfjsLib = await getPdfJs();
        let pdf: any = null;

        const bytes = await fetchPdfBytesWithFallback(file.url, 9000);
        if (bytes) {
          pdfBytesRef.current = bytes;
          pdf = await pdfjsLib.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
        } else {
          pdf = await new Promise((resolve, reject) => {
            const t = window.setTimeout(() => reject(new Error('TIMEOUT')), 6000);
            pdfjsLib
              .getDocument({
                url: file.url,
                withCredentials: false,
                disableRange: true,
                disableStream: true,
                disableAutoFetch: true,
                isEvalSupported: false,
              })
              .promise.then(
                (doc) => {
                  window.clearTimeout(t);
                  resolve(doc);
                },
                (err) => {
                  window.clearTimeout(t);
                  reject(err);
                }
              );
          });
        }

        if (cancelled) {
          await pdf.destroy().catch(() => {});
          return;
        }

        pdfDocRef.current = pdf;
        setNumPages(pdf.numPages || 1);
        setCurrentPage(1);
        setEngine('pdfjs');
      } catch {
        if (!cancelled) setEngine('embed');
      }
    };

    loadPdf();

    return () => {
      cancelled = true;
      if (pdfDocRef.current) {
        pdfDocRef.current.destroy().catch(() => {});
        pdfDocRef.current = null;
      }
    };
  }, [file.url, fileTypeLabel, isImage]);

  // Renderiza a página atual ajustada à largura ou altura real da tela
  useEffect(() => {
    if (engine !== 'pdfjs' || !pdfDocRef.current || !canvasRef.current) return;
    let cancelled = false;
    let renderTask: any = null;

    const renderPage = async () => {
      setRenderingPage(true);
      try {
        const page = await pdfDocRef.current.getPage(currentPage);
        if (cancelled || !canvasRef.current) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const baseViewport = page.getViewport({ scale: 1, rotation });

        const rawWidth = stageRef.current?.clientWidth || stageSize.width || window.innerWidth;
        const rawHeight = stageRef.current?.clientHeight || stageSize.height || window.innerHeight - 104;
        const isMobileViewport = rawWidth < 640;
        const availW = Math.max(240, rawWidth - (isMobileViewport ? 8 : 28));
        const availH = Math.max(280, rawHeight - (isMobileViewport ? 8 : 24));

        let scale = 1;
        if (fitMode === 'width') {
          const targetW = isMobileViewport ? availW : Math.min(availW, 980);
          scale = (targetW / Math.max(baseViewport.width, 1)) * zoom;
        } else if (fitMode === 'page') {
          const scaleW = availW / Math.max(baseViewport.width, 1);
          const scaleH = availH / Math.max(baseViewport.height, 1);
          scale = Math.min(scaleW, scaleH) * zoom;
        } else {
          scale = (Math.min(availW, 920) / Math.max(baseViewport.width, 1)) * zoom;
        }

        const viewport = page.getViewport({ scale: scale * dpr, rotation });
        const canvas = canvasRef.current;
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        canvas.style.width = `${Math.round(viewport.width / dpr)}px`;
        canvas.style.height = `${Math.round(viewport.height / dpr)}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        renderTask = page.render({ canvasContext: ctx, viewport, canvas } as any);
        await renderTask.promise;
      } catch {
        // cancelamento normal ao alterar zoom/página rapidamente
      } finally {
        if (!cancelled) setRenderingPage(false);
      }
    };

    renderPage();

    return () => {
      cancelled = true;
      try {
        renderTask?.cancel?.();
      } catch {
        // ignore
      }
    };
  }, [engine, currentPage, zoom, rotation, fitMode, stageSize.width, stageSize.height]);

  const getRelativePct = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = pageLayerRef.current;
    if (!el) return { xPct: 50, yPct: 50 };
    const rect = el.getBoundingClientRect();
    const xPct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 100));
    const yPct = Math.max(0, Math.min(100, ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 100));
    return { xPct, yPct };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (engine !== 'pdfjs' || activeTool === 'select') return;
    const pos = getRelativePct(e);

    if (activeTool === 'pin') {
      setPendingPinCoords(pos);
      setSidebarOpen(true);
      setSideTab('annotations');
      return;
    }

    if (activeTool === 'text') {
      setPendingTextPos(pos);
      setPendingTextValue('');
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    dragOriginRef.current = pos;

    if (activeTool === 'highlight') {
      setDraftHighlight({
        id: `hl_${Date.now()}`,
        page: currentPage,
        xPct: pos.xPct,
        yPct: pos.yPct,
        wPct: 0,
        hPct: 0,
        color: activeColor,
      });
    } else if (activeTool === 'pen') {
      setDraftStroke({
        id: `st_${Date.now()}`,
        page: currentPage,
        color: activeColor,
        width: 2.5,
        points: [pos],
      });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragOriginRef.current) return;
    const pos = getRelativePct(e);

    if (activeTool === 'highlight' && draftHighlight) {
      const origin = dragOriginRef.current;
      setDraftHighlight({
        ...draftHighlight,
        xPct: Math.min(origin.xPct, pos.xPct),
        yPct: Math.min(origin.yPct, pos.yPct),
        wPct: Math.abs(pos.xPct - origin.xPct),
        hPct: Math.abs(pos.yPct - origin.yPct),
      });
    } else if (activeTool === 'pen' && draftStroke) {
      setDraftStroke({
        ...draftStroke,
        points: [...draftStroke.points, pos],
      });
    }
  };

  const handlePointerUp = () => {
    if (draftHighlight && draftHighlight.wPct > 0.6 && draftHighlight.hPct > 0.4) {
      setHighlights((prev) => [...prev, draftHighlight]);
      setUndoStack((prev) => [...prev, { kind: 'highlight', id: draftHighlight.id }]);
    }
    if (draftStroke && draftStroke.points.length >= 2) {
      setStrokes((prev) => [...prev, draftStroke]);
      setUndoStack((prev) => [...prev, { kind: 'stroke', id: draftStroke.id }]);
    }
    setDraftHighlight(null);
    setDraftStroke(null);
    dragOriginRef.current = null;
  };

  const handleConfirmFreeText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingTextPos || !pendingTextValue.trim()) {
      setPendingTextPos(null);
      return;
    }
    const item: TextOverlayNote = {
      id: `tx_${Date.now()}`,
      page: currentPage,
      xPct: pendingTextPos.xPct,
      yPct: pendingTextPos.yPct,
      text: pendingTextValue.trim(),
      color: activeColor,
    };
    setTextNotes((prev) => [...prev, item]);
    setUndoStack((prev) => [...prev, { kind: 'text', id: item.id }]);
    setPendingTextPos(null);
    setPendingTextValue('');
  };

  const handleUndo = () => {
    const last = undoStack[undoStack.length - 1];
    if (!last) return;
    setUndoStack((prev) => prev.slice(0, -1));
    if (last.kind === 'highlight') setHighlights((prev) => prev.filter((x) => x.id !== last.id));
    if (last.kind === 'stroke') setStrokes((prev) => prev.filter((x) => x.id !== last.id));
    if (last.kind === 'text') setTextNotes((prev) => prev.filter((x) => x.id !== last.id));
    if (last.kind === 'pin') setAnnotations((prev) => prev.filter((x) => x.id !== last.id));
  };

  const handleClearCurrentPage = () => {
    setHighlights((prev) => prev.filter((x) => x.page !== currentPage));
    setStrokes((prev) => prev.filter((x) => x.page !== currentPage));
    setTextNotes((prev) => prev.filter((x) => x.page !== currentPage));
    toast.success(`Marcações da página ${currentPage} limpas.`);
  };

  const handleExportAnnotatedPdf = async () => {
    if (!pdfBytesRef.current) {
      if (file.url) window.open(file.url, '_blank', 'noopener,noreferrer');
      return;
    }
    setExportingPdf(true);
    try {
      const blob = await exportAnnotatedPdfBlob(pdfBytesRef.current, {
        highlights,
        strokes,
        texts: textNotes,
      });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      const baseName = (file.name || 'documento').replace(/\.pdf$/i, '');
      a.download = `${baseName}_thoth_anotado.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);
      toast.success('PDF editado com suas marcações baixado!');
    } catch {
      toast.error('Não foi possível exportar o PDF anotado.');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleSaveFichamento = async (customContent?: string, customStatus?: PersonalStudyStatus) => {
    if (!userId) return;
    const finalContent = customContent ?? noteContent;
    const finalStatus = customStatus ?? studyStatus;
    setSavingNote(true);
    try {
      const updatedAt = await DisciplineService.savePersonalNote(
        disciplineId,
        userId,
        file.id,
        'material',
        finalContent,
        finalStatus,
        { title: file.name }
      );
      onNoteSaved?.(file.id, {
        itemId: file.id,
        itemType: 'material',
        title: file.name,
        content: finalContent,
        hasNote: finalContent.trim().length > 0,
        studyStatus: finalStatus,
        updatedAt,
      });
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 1800);
      toast.success('Fichamento salvo em Minhas notas!');
    } catch {
      toast.error('Não foi possível salvar o fichamento.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleAddAnnotation = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newMarkText.trim();
    if (!trimmed) return;
    const mark: PageAnnotation = {
      id: `pin_${Date.now()}`,
      page: currentPage,
      text: trimmed,
      color: activeColor,
      xPct: pendingPinCoords?.xPct,
      yPct: pendingPinCoords?.yPct,
      createdAt: Date.now(),
    };
    setAnnotations((prev) => [mark, ...prev]);
    setUndoStack((prev) => [...prev, { kind: 'pin', id: mark.id }]);

    const appendedLine = `[Pág. ${currentPage}] ${trimmed}`;
    const mergedContent = noteContent.trim()
      ? `${noteContent.trim()}\n${appendedLine}`
      : appendedLine;
    setNoteContent(mergedContent);
    setNewMarkText('');
    setPendingPinCoords(null);
    await handleSaveFichamento(mergedContent, studyStatus);
  };

  const pageHighlights = highlights.filter((h) => h.page === currentPage);
  const pageStrokes = strokes.filter((s) => s.page === currentPage);
  const pageTexts = textNotes.filter((t) => t.page === currentPage);
  const pagePins = annotations.filter((a) => a.page === currentPage);
  const hasAnyEdits = highlights.length > 0 || strokes.length > 0 || textNotes.length > 0;

  const canvasFilterStyle =
    readingTheme === 'sepia'
      ? 'sepia(0.32) contrast(0.96)'
      : readingTheme === 'dark'
      ? 'invert(0.9) hue-rotate(180deg)'
      : 'none';

  return ReactDOM.createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Thoth Preview — ${file.name}`}
      className="fixed inset-0 z-[9999] w-screen h-[100dvh] bg-slate-100 dark:bg-slate-950 flex flex-col overflow-hidden animate-in fade-in duration-150"
    >
      {/* FAIXA 1: CABEÇALHO COMPACTO FULLSCREEN (ACIMA DA TOPBAR) */}
      <header className="h-12 px-2.5 sm:px-4 bg-white dark:bg-slate-900 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 shrink-0">
            <BookOpen size={13.5} strokeWidth={2.1} />
            <span className="text-[11px] font-bold tracking-tight">Thoth Preview</span>
          </div>
          <h2
            title={file.name}
            className="text-[12.5px] sm:text-[13.5px] font-semibold text-slate-900 dark:text-white truncate"
          >
            {file.name}
          </h2>
          <span className="hidden md:inline-flex px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 shrink-0">
            {fileTypeLabel}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {engine === 'pdfjs' && pdfBytesRef.current && (
            <button
              type="button"
              disabled={exportingPdf}
              onClick={handleExportAnnotatedPdf}
              title="Exportar PDF com suas marcações e textos (pdf-lib)"
              className={`h-8 px-2.5 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                hasAnyEdits
                  ? 'bg-[#006c55] border-[#006c55] text-white hover:bg-[#005845]'
                  : 'bg-slate-100 dark:bg-slate-800 border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200'
              }`}
            >
              {exportingPdf ? <Loader2 size={13} className="animate-spin" /> : <FileDown size={13.5} />}
              <span className="hidden sm:inline">{hasAnyEdits ? 'Salvar PDF editado' : 'Baixar PDF'}</span>
            </button>
          )}

          {engine !== 'pdfjs' && (
            <a
              href={file.url}
              target="_blank"
              rel="noopener noreferrer"
              download={file.name}
              title="Baixar arquivo original"
              aria-label="Baixar arquivo original"
              className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] flex items-center justify-center"
            >
              <Download size={14} />
            </a>
          )}

          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            title={sidebarOpen ? 'Ocultar notas e fichamento' : 'Abrir notas e fichamento'}
            className={`h-8 px-2.5 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
              sidebarOpen
                ? 'bg-slate-900 dark:bg-white border-slate-900 dark:border-white text-white dark:text-slate-900'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200'
            }`}
          >
            {sidebarOpen ? <PanelRightClose size={13.5} /> : <PanelRight size={13.5} />}
            <span className="hidden sm:inline">Notas</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar Thoth Preview"
            className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-500 hover:text-white text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors"
          >
            <X size={15} />
          </button>
        </div>
      </header>

      {/* FAIXA 2: BARRA DE FERRAMENTAS PROFISSIONAL (SEMPRE VISÍVEL, COM SCROLL HORIZONTAL NO MOBILE) */}
      <div className="h-11 px-2.5 sm:px-4 bg-slate-50/95 dark:bg-slate-900/90 border-b border-slate-200/80 dark:border-white/10 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
        {/* Navegação de Páginas */}
        {engine === 'pdfjs' && (
          <div className="flex items-center gap-1 bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-white/10 rounded-xl px-1.5 py-0.5 shrink-0">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              aria-label="Página anterior"
              className="w-6 h-6 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center disabled:opacity-35"
            >
              <ChevronLeft size={14} />
            </button>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = parseInt(pageInput, 10);
                if (!Number.isNaN(parsed)) {
                  setCurrentPage(Math.max(1, Math.min(numPages, parsed)));
                } else {
                  setPageInput(String(currentPage));
                }
              }}
              className="flex items-center gap-1"
            >
              <input
                type="text"
                inputMode="numeric"
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                aria-label="Número da página"
                className="w-8 h-6 text-center text-[11px] font-semibold bg-slate-100 dark:bg-slate-900 rounded-md text-slate-800 dark:text-slate-100 outline-none tabular-nums"
              />
              <span className="text-[11px] font-medium text-slate-400 tabular-nums">/ {numPages}</span>
            </form>
            <button
              type="button"
              disabled={currentPage >= numPages}
              onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
              aria-label="Próxima página"
              className="w-6 h-6 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center disabled:opacity-35"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        )}

        {/* Ferramentas de Edição e Marcação de PDF */}
        {engine === 'pdfjs' && (
          <div className="flex items-center gap-1 bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-white/10 rounded-xl p-0.5 shrink-0">
            {(
              [
                { id: 'select', label: 'Ler', icon: MousePointer2 },
                { id: 'highlight', label: 'Grifar', icon: Highlighter },
                { id: 'pen', label: 'Caneta', icon: PenTool },
                { id: 'text', label: 'Texto', icon: Type },
                { id: 'pin', label: 'Nota', icon: MessageSquarePlus },
              ] as const
            ).map((tool) => {
              const Icon = tool.icon;
              const active = activeTool === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => setActiveTool(tool.id)}
                  aria-pressed={active}
                  title={tool.label}
                  className={`h-7 px-2 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition-all ${
                    active
                      ? 'bg-[#006c55] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  <Icon size={13} strokeWidth={2} />
                  <span>{tool.label}</span>
                </button>
              );
            })}

            <span className="w-px h-4 bg-slate-200 dark:bg-white/10 mx-1" />

            {/* 4 Cores de Marcação */}
            <div className="flex items-center gap-1 px-1">
              {(['amber', 'emerald', 'sky', 'rose'] as const).map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setActiveColor(col)}
                  aria-label={`Cor ${col}`}
                  className={`w-4 h-4 rounded-full ${COLOR_STYLES[col].dot} transition-transform ${
                    activeColor === col ? 'ring-2 ring-offset-1 ring-slate-900 dark:ring-white scale-110' : 'opacity-60 hover:opacity-100'
                  }`}
                />
              ))}
            </div>

            <span className="w-px h-4 bg-slate-200 dark:bg-white/10 mx-0.5" />

            <button
              type="button"
              disabled={undoStack.length === 0}
              onClick={handleUndo}
              title="Desfazer última marcação"
              aria-label="Desfazer"
              className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center disabled:opacity-35"
            >
              <Undo2 size={13.5} />
            </button>
            <button
              type="button"
              onClick={handleClearCurrentPage}
              title="Limpar marcações desta página"
              aria-label="Limpar página"
              className="w-7 h-7 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-500/15 text-slate-600 dark:text-slate-300 hover:text-rose-600 flex items-center justify-center"
            >
              <Eraser size={13.5} />
            </button>
          </div>
        )}

        {/* Ajuste à Tela, Zoom, Rotação e Tema de Leitura */}
        <div className="flex items-center gap-1 bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-white/10 rounded-xl p-0.5 shrink-0 ml-auto">
          {engine === 'pdfjs' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setFitMode(fitMode === 'width' ? 'page' : 'width');
                  setZoom(1);
                }}
                title={fitMode === 'width' ? 'Ajustar página inteira' : 'Ajustar à largura da tela'}
                className="h-7 px-2 rounded-lg text-[10.5px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center gap-1"
              >
                {fitMode === 'width' ? <Minimize2 size={12.5} /> : <Maximize2 size={12.5} />}
                <span>{fitMode === 'width' ? 'Página' : 'Largura'}</span>
              </button>
              <span className="w-px h-4 bg-slate-200 dark:bg-white/10" />
            </>
          )}

          {(engine === 'pdfjs' || engine === 'image') && (
            <>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.15).toFixed(2)))}
                aria-label="Diminuir zoom"
                className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center"
              >
                <ZoomOut size={13.5} />
              </button>
              <span className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums w-9 text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.8, +(z + 0.15).toFixed(2)))}
                aria-label="Aumentar zoom"
                className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center"
              >
                <ZoomIn size={13.5} />
              </button>
            </>
          )}

          {engine === 'pdfjs' && (
            <>
              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                aria-label="Girar página"
                title="Girar 90°"
                className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center"
              >
                <RotateCw size={13} />
              </button>
              <button
                type="button"
                onClick={() =>
                  setReadingTheme((t) => (t === 'light' ? 'sepia' : t === 'sepia' ? 'dark' : 'light'))
                }
                title={`Tema de leitura: ${readingTheme}`}
                aria-label="Alternar tema de leitura"
                className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center"
              >
                {readingTheme === 'dark' ? <Moon size={13.5} /> : <Sun size={13.5} />}
              </button>
            </>
          )}
        </div>
      </div>

      {/* CORPO PRINCIPAL FULLSCREEN: PALCO DO DOCUMENTO + PAINEL DE NOTAS/FICHAMENTO */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Palco do Documento */}
        <div
          ref={stageRef}
          className={`flex-1 w-full min-w-0 min-h-0 relative ${
            engine === 'embed'
              ? 'flex flex-col overflow-hidden bg-white dark:bg-slate-950'
              : 'overflow-auto bg-slate-200/80 dark:bg-slate-950 flex justify-center items-start p-1 sm:p-3'
          }`}
        >
          {engine === 'loading' && (
            <div className="m-auto flex flex-col items-center gap-2.5 text-slate-500">
              <Loader2 size={26} className="animate-spin text-[#006c55]" />
              <span className="text-xs font-medium">Carregando documento no Thoth Preview...</span>
            </div>
          )}

          {engine === 'pdfjs' && (
            <div
              ref={pageLayerRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              style={{ touchAction: activeTool === 'select' ? 'auto' : 'none' }}
              className={`relative bg-white shadow-2xl rounded-[4px] overflow-hidden select-none ${
                activeTool === 'highlight' || activeTool === 'pen'
                  ? 'cursor-crosshair'
                  : activeTool === 'text'
                  ? 'cursor-text'
                  : activeTool === 'pin'
                  ? 'cursor-copy'
                  : ''
              }`}
            >
              <canvas
                ref={canvasRef}
                className="block"
                style={{ filter: canvasFilterStyle }}
              />

              {/* Camada de Marca-textos (mix-blend-multiply realista) */}
              <div className="absolute inset-0 pointer-events-none">
                {[...pageHighlights, ...(draftHighlight ? [draftHighlight] : [])].map((h) => (
                  <div
                    key={h.id}
                    style={{
                      left: `${h.xPct}%`,
                      top: `${h.yPct}%`,
                      width: `${h.wPct}%`,
                      height: `${h.hPct}%`,
                      backgroundColor: COLOR_STYLES[h.color].fill,
                    }}
                    className="absolute rounded-[2px] mix-blend-multiply"
                  />
                ))}
              </div>

              {/* Camada SVG de Desenhos à Mão Livre (Caneta) */}
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                {[...pageStrokes, ...(draftStroke ? [draftStroke] : [])].map((s) => (
                  <polyline
                    key={s.id}
                    fill="none"
                    stroke={COLOR_STYLES[s.color].hex}
                    strokeWidth={s.width * 0.2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={s.points.map((p) => `${p.xPct},${p.yPct}`).join(' ')}
                  />
                ))}
              </svg>

              {/* Camada de Textos Livres */}
              {pageTexts.map((t) => (
                <div
                  key={t.id}
                  style={{
                    left: `${t.xPct}%`,
                    top: `${t.yPct}%`,
                    color: COLOR_STYLES[t.color].hex,
                  }}
                  className="absolute -translate-y-1/2 px-1.5 py-0.5 rounded bg-white/85 shadow-xs text-[12px] font-semibold max-w-[60%] break-words pointer-events-none"
                >
                  {t.text}
                </div>
              ))}

              {/* Caixa de digitação ao clicar com ferramenta Texto */}
              {pendingTextPos && (
                <form
                  onSubmit={handleConfirmFreeText}
                  onPointerDown={(e) => e.stopPropagation()}
                  style={{ left: `${Math.min(72, pendingTextPos.xPct)}%`, top: `${pendingTextPos.yPct}%` }}
                  className="absolute z-30 bg-white dark:bg-slate-900 border border-[#006c55] rounded-xl p-1.5 shadow-xl flex items-center gap-1"
                >
                  <input
                    autoFocus
                    type="text"
                    value={pendingTextValue}
                    onChange={(e) => setPendingTextValue(e.target.value)}
                    placeholder="Escrever na página..."
                    className="w-40 px-2 py-1 text-[16px] sm:text-[12px] bg-transparent text-slate-900 dark:text-white outline-none"
                  />
                  <button
                    type="submit"
                    className="h-7 px-2 rounded-lg bg-[#006c55] text-white text-[11px] font-semibold"
                  >
                    OK
                  </button>
                </form>
              )}

              {/* Pins de notas salvos nesta página */}
              {pagePins.map((mark, idx) =>
                typeof mark.xPct === 'number' && typeof mark.yPct === 'number' ? (
                  <button
                    key={mark.id}
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSidebarOpen(true);
                      setSideTab('annotations');
                    }}
                    title={`Pág. ${mark.page}: ${mark.text}`}
                    style={{ left: `${mark.xPct}%`, top: `${mark.yPct}%` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full ${COLOR_STYLES[mark.color].dot} ring-2 ring-white shadow-md flex items-center justify-center text-white text-[9px] font-bold z-20`}
                  >
                    {idx + 1}
                  </button>
                ) : null
              )}

              {renderingPage && (
                <div className="absolute inset-0 bg-white/55 flex items-center justify-center z-20">
                  <Loader2 size={22} className="animate-spin text-[#006c55]" />
                </div>
              )}
            </div>
          )}

          {engine === 'image' && (
            <div className="my-auto p-2 flex justify-center w-full">
              <img
                src={file.url}
                alt={file.name}
                style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}
                className="max-w-full rounded-lg shadow-xl transition-transform"
              />
            </div>
          )}

          {engine === 'embed' && embedUrl && (
            <iframe
              src={embedUrl}
              title={`Leitor ${file.name}`}
              className="w-full h-full flex-1 block border-0 bg-white"
            />
          )}
        </div>

        {/* PAINEL RETRÁTIL: FICHAMENTO + MARCAÇÕES */}
        {sidebarOpen && (
          <aside className="w-full lg:w-[340px] h-[50%] lg:h-full shrink-0 bg-white dark:bg-slate-900 border-t lg:border-t-0 lg:border-l border-slate-200/80 dark:border-white/10 flex flex-col overflow-hidden">
            <div className="px-3 py-2 border-b border-slate-200/70 dark:border-white/[0.08] flex items-center gap-2 shrink-0">
              <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/60 dark:border-white/10 flex-1">
                <button
                  type="button"
                  onClick={() => setSideTab('fichamento')}
                  className={`flex-1 h-7 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-all ${
                    sideTab === 'fichamento'
                      ? 'bg-white dark:bg-slate-700 text-[#006c55] dark:text-emerald-300 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <NotebookPen size={12} />
                  <span>Fichamento</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSideTab('annotations')}
                  className={`flex-1 h-7 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-all ${
                    sideTab === 'annotations'
                      ? 'bg-white dark:bg-slate-700 text-[#006c55] dark:text-emerald-300 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Highlighter size={12} />
                  <span>Marcações ({annotations.length})</span>
                </button>
              </div>
            </div>

            {sideTab === 'fichamento' ? (
              <div className="flex-1 min-h-0 flex flex-col p-3.5 gap-3 overflow-y-auto">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#006c55] dark:text-emerald-400">
                    <Lock size={10.5} />
                    <span>Privado · Minhas notas</span>
                  </span>
                  {savedNotice && (
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#006c55] dark:text-emerald-400">
                      <Check size={11} />
                      Salvo
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-1">
                  {STATUS_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStudyStatus(opt.id)}
                      className={`h-7 rounded-lg text-[10.5px] font-semibold border transition-all ${
                        studyStatus === opt.id
                          ? 'bg-[#006c55] border-[#006c55] text-white'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <textarea
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Escreva seu fichamento, citações, ideias centrais e pontos de revisão deste material..."
                  className="flex-1 min-h-[160px] w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-white/10 text-[16px] sm:text-[13px] text-slate-800 dark:text-slate-100 leading-relaxed outline-none focus:border-[#006c55] resize-none"
                />

                <button
                  type="button"
                  disabled={savingNote}
                  onClick={() => handleSaveFichamento()}
                  className="h-9 w-full rounded-xl bg-[#006c55] hover:bg-[#005a46] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-50 transition-all active:scale-95"
                >
                  {savingNote ? <Loader2 size={13.5} className="animate-spin" /> : <Save size={13.5} />}
                  <span>Salvar fichamento</span>
                </button>
              </div>
            ) : (
              <div className="flex-1 min-h-0 flex flex-col p-3.5 gap-3 overflow-y-auto">
                <form
                  onSubmit={handleAddAnnotation}
                  className="space-y-2 pb-3 border-b border-slate-200/70 dark:border-white/[0.08]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300">
                      Nova nota · Pág. {currentPage}
                    </span>
                    <div className="flex items-center gap-1">
                      {(['amber', 'emerald', 'sky', 'rose'] as const).map((col) => (
                        <button
                          key={col}
                          type="button"
                          onClick={() => setActiveColor(col)}
                          aria-label={`Cor ${col}`}
                          className={`w-4 h-4 rounded-full ${COLOR_STYLES[col].dot} ${
                            activeColor === col ? 'ring-2 ring-offset-1 ring-slate-900 dark:ring-white' : 'opacity-60'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <textarea
                    rows={2}
                    value={newMarkText}
                    onChange={(e) => setNewMarkText(e.target.value)}
                    placeholder="Destaque ou observação sobre esta página..."
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[16px] sm:text-[12.5px] text-slate-900 dark:text-white outline-none focus:border-[#006c55] resize-none"
                  />

                  <button
                    type="submit"
                    disabled={!newMarkText.trim() || savingNote}
                    className="h-8 w-full rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-45"
                  >
                    <Plus size={13} />
                    <span>Salvar nota na pág. {currentPage}</span>
                  </button>
                </form>

                <div className="space-y-2 flex-1 overflow-y-auto">
                  {annotations.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-6">
                      Use <strong>Grifar</strong>, <strong>Caneta</strong>, <strong>Texto</strong> ou{' '}
                      <strong>Nota</strong> na barra superior para marcar o documento.
                    </p>
                  ) : (
                    annotations.map((mark) => (
                      <div
                        key={mark.id}
                        onClick={() => engine === 'pdfjs' && setCurrentPage(mark.page)}
                        className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${COLOR_STYLES[mark.color].bg}`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider">
                            Página {mark.page}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setAnnotations((prev) => prev.filter((a) => a.id !== mark.id));
                            }}
                            aria-label="Remover nota"
                            className="opacity-70 hover:opacity-100"
                          >
                            <Trash2 size={11.5} />
                          </button>
                        </div>
                        <p className="text-[12px] leading-snug break-words">{mark.text}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </aside>
        )}
      </div>
    </div>,
    document.body
  );
};

export default ThothPreviewModal;
