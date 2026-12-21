import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Highlighter,
  History,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  NotebookPen,
  Pencil,
  Quote,
  RefreshCw,
  RotateCw,
  SlidersHorizontal,
  SquareDashed,
  Strikethrough,
  Tag,
  Underline,
  Undo2,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  DisciplineMaterial,
  StudyAnnotationColor,
  StudyDocumentAnnotation,
  StudyFreehandStroke,
  StudyHighlightStyle,
  StudyReadingPreferences,
} from '../../../types';
import {
  buildDocumentEmbedUrl,
  detectFileTypeLabel,
  fetchPdfBytesWithFallback,
  getPdfJs,
  isDirectImageUrl,
} from '../../../modules/discipline/pdf-cover.utils';
import {
  clampZoom,
  computeDistance,
  computeFocalZoomTransform,
  computeMidpoint,
} from '../../../modules/study-preview/focal-zoom.utils';
import { HIGHLIGHT_SEMANTICS } from './study-preview.tokens';

export interface PdfOutlineEntry {
  title: string;
  pageNumber: number;
}

export interface PdfSearchHit {
  pageNumber: number;
  snippet: string;
  matchIndex: number;
}

export interface TextSelectionPayload {
  pageNumber: number;
  selectedText: string;
  rect?: { x: number; y: number; width: number; height: number };
}

interface StudyPdfStageProps {
  material: DisciplineMaterial;
  currentPage: number;
  totalPages: number;
  fitMode: 'width' | 'page' | 'height';
  zoom: number;
  rotation: number;
  preferences: StudyReadingPreferences;
  annotations: StudyDocumentAnnotation[];
  searchQuery: string;
  areaHighlightMode: boolean;
  areaHighlightColor: StudyAnnotationColor;
  onToggleAreaHighlightMode: () => void;
  onChangePage: (page: number) => void;
  onChangeTotalPages: (total: number) => void;
  onChangeFitMode: (mode: 'width' | 'page' | 'height') => void;
  onChangeZoom: (zoom: number) => void;
  onChangeRotation: (rot: number) => void;
  onScrollRatioChange: (ratio: number) => void;
  onOutlineLoaded: (outline: PdfOutlineEntry[]) => void;
  onSearchResults: (hits: PdfSearchHit[]) => void;
  onCreateHighlightFromSelection: (
    payload: TextSelectionPayload,
    color: StudyAnnotationColor,
    style?: StudyHighlightStyle
  ) => void;
  onCreateNoteFromSelection: (payload: TextSelectionPayload) => void;
  onCreateConceptFromSelection: (payload: TextSelectionPayload) => void;
  onCreateTaskFromSelection?: (payload: TextSelectionPayload) => void;
  onSaveFreehandDrawing?: (pageNumber: number, strokes: StudyFreehandStroke[]) => void;
  onQuickBookmarkPage: (page: number) => void;
  onSavePositionNow?: () => void;
  canGoBackPage?: boolean;
  onGoBackPage?: () => void;
  onExportAnnotatedPdf?: () => void;
  onExportMarkdown?: () => void;
  onExportJson?: () => void;
  focusMode?: boolean;
  onExitFocusMode?: () => void;
}

interface TextSpanItem {
  str: string;
  leftPct: number;
  topPct: number;
  fontSizePx: number;
  widthPct: number;
}

type StageStatus =
  | 'loading'
  | 'ready_pdf'
  | 'ready_image'
  | 'ready_fallback'
  | 'protected_pdf'
  | 'invalid_url'
  | 'network_error';

/**
 * Área central de leitura do Toffee Study Preview:
 * - Motor pdfjs-dist real com alta nitidez, camada textual selecionável e detecção de PDF escaneado
 * - Suporte a modo página a página e rolagem contínua progressiva (janela segura para documentos grandes)
 * - Busca textual real em todas as páginas com destaque no texto
 * - Fallback coerente para PDF protegido, escaneado, Word/Slides/Links ou falha de rede
 */
const StudyPdfStage: React.FC<StudyPdfStageProps> = ({
  material,
  currentPage,
  totalPages,
  fitMode,
  zoom,
  rotation,
  preferences,
  annotations,
  searchQuery,
  areaHighlightMode,
  areaHighlightColor,
  onToggleAreaHighlightMode,
  onChangePage,
  onChangeTotalPages,
  onChangeFitMode,
  onChangeZoom,
  onChangeRotation,
  onScrollRatioChange,
  onOutlineLoaded,
  onSearchResults,
  onCreateHighlightFromSelection,
  onCreateNoteFromSelection,
  onCreateConceptFromSelection,
  onCreateTaskFromSelection,
  onSaveFreehandDrawing,
  onQuickBookmarkPage,
  onSavePositionNow,
  canGoBackPage = false,
  onGoBackPage,
  onExportAnnotatedPdf,
  onExportMarkdown,
  onExportJson,
  focusMode = false,
  onExitFocusMode,
}) => {
  const fileTypeLabel = useMemo(
    () => detectFileTypeLabel(material.name, material.type, material.url),
    [material.name, material.type, material.url]
  );
  const isImage = useMemo(() => isDirectImageUrl(material.url), [material.url]);
  const embedUrl = useMemo(
    () => buildDocumentEmbedUrl(material.url, fileTypeLabel, 'reader'),
    [material.url, fileTypeLabel]
  );

  const [status, setStatus] = useState<StageStatus>('loading');
  const [renderingPage, setRenderingPage] = useState(false);
  const [isScannedPdf, setIsScannedPdf] = useState(false);
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const [textSpans, setTextSpans] = useState<TextSpanItem[]>([]);
  const [selectionPopover, setSelectionPopover] = useState<
    (TextSelectionPayload & { x: number; y: number }) | null
  >(null);
  const [draftRect, setDraftRect] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [toolsExpanded, setToolsExpanded] = useState(false);
  const [pinchPreviewScale, setPinchPreviewScale] = useState(1);
  const [pinchOrigin, setPinchOrigin] = useState<string>('top center');
  const [pinchZoomBadge, setPinchZoomBadge] = useState<number | null>(null);

  // Desenho livre não-destrutivo (caneta + cor + espessura + desfazer)
  const [drawMode, setDrawMode] = useState(false);
  const [penColor, setPenColor] = useState('#006c55');
  const [penWidth, setPenWidth] = useState(2.5);
  const [draftStrokes, setDraftStrokes] = useState<StudyFreehandStroke[]>([]);
  const activeStrokeRef = useRef<StudyFreehandStroke | null>(null);

  // Leitura em voz alta (TTS nativo via Web Speech API)
  const [ttsSpeaking, setTtsSpeaking] = useState(false);
  const [ttsRate, setTtsRate] = useState<number>(1.0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const pageContainerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfDocRef = useRef<any>(null);
  const textIndexRef = useRef<Map<number, string>>(new Map());
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const zoomRef = useRef(zoom);
  const onChangeZoomRef = useRef(onChangeZoom);
  const pinchPreviewScaleRef = useRef(1);
  const pinchBadgeTimerRef = useRef<number | null>(null);
  const pinchRef = useRef<{
    active: boolean;
    startDist: number;
    startZoom: number;
    focalX: number;
    focalY: number;
    startScrollLeft: number;
    startScrollTop: number;
  }>({
    active: false,
    startDist: 0,
    startZoom: 1,
    focalX: 0,
    focalY: 0,
    startScrollLeft: 0,
    startScrollTop: 0,
  });

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  useEffect(() => {
    onChangeZoomRef.current = onChangeZoom;
  }, [onChangeZoom]);

  // Zoom nativo com 2 dedos (pinch-to-zoom em telas touch) + pinça no trackpad (Ctrl/Cmd + wheel)
  useEffect(() => {
    const el = stageRef.current;
    if (!el || (status !== 'ready_pdf' && status !== 'ready_image')) return;

    const showBadgeTemporarily = (pct: number) => {
      setPinchZoomBadge(pct);
      if (pinchBadgeTimerRef.current) window.clearTimeout(pinchBadgeTimerRef.current);
      pinchBadgeTimerRef.current = window.setTimeout(() => {
        setPinchZoomBadge(null);
      }, 850);
    };

    const getTouchDistance = (t1: Touch, t2: Touch) =>
      Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        dragStartRef.current = null;
        setDraftRect(null);
        const p1 = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        const p2 = { x: e.touches[1].clientX, y: e.touches[1].clientY };
        const dist = computeDistance(p1, p2);
        const rect = el.getBoundingClientRect();
        const mid = computeMidpoint(
          { x: p1.x - rect.left, y: p1.y - rect.top },
          { x: p2.x - rect.left, y: p2.y - rect.top }
        );
        pinchRef.current = {
          active: true,
          startDist: dist,
          startZoom: zoomRef.current,
          focalX: mid.x,
          focalY: mid.y,
          startScrollLeft: el.scrollLeft,
          startScrollTop: el.scrollTop,
        };
        setPinchOrigin(`${Math.round(el.scrollLeft + mid.x)}px ${Math.round(el.scrollTop + mid.y)}px`);
        pinchPreviewScaleRef.current = 1;
        setPinchPreviewScale(1);
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!pinchRef.current.active || e.touches.length !== 2) return;
      e.preventDefault();
      const dist = computeDistance(
        { x: e.touches[0].clientX, y: e.touches[0].clientY },
        { x: e.touches[1].clientX, y: e.touches[1].clientY }
      );
      const clampedZoom = clampZoom(
        pinchRef.current.startZoom * (dist / Math.max(1, pinchRef.current.startDist))
      );
      const previewRatio = clampedZoom / Math.max(0.01, zoomRef.current);
      pinchPreviewScaleRef.current = previewRatio;
      setPinchPreviewScale(previewRatio);
      setPinchZoomBadge(Math.round(clampedZoom * 100));
    };

    const finishPinch = (e: TouchEvent) => {
      if (!pinchRef.current.active || e.touches.length >= 2) return;
      const ratio = pinchPreviewScaleRef.current;
      const targetZoom = clampZoom(zoomRef.current * ratio);
      const { focalX, focalY, startScrollLeft, startScrollTop } = pinchRef.current;
      const baseW = (el.scrollWidth || el.clientWidth) / Math.max(0.01, zoomRef.current);
      const baseH = (el.scrollHeight || el.clientHeight) / Math.max(0.01, zoomRef.current);
      const focalResult = computeFocalZoomTransform({
        startZoom: zoomRef.current,
        targetZoom,
        focalViewport: { x: focalX, y: focalY },
        scrollLeft: startScrollLeft,
        scrollTop: startScrollTop,
        contentBaseWidth: baseW,
        contentBaseHeight: baseH,
        viewportWidth: el.clientWidth,
        viewportHeight: el.clientHeight,
      });

      pinchRef.current.active = false;
      pinchPreviewScaleRef.current = 1;
      setPinchPreviewScale(1);
      setPinchOrigin('top center');
      onChangeZoomRef.current(focalResult.zoom);
      window.requestAnimationFrame(() => {
        if (!stageRef.current) return;
        stageRef.current.scrollLeft = focalResult.scrollLeft;
        stageRef.current.scrollTop = focalResult.scrollTop;
      });
      showBadgeTemporarily(Math.round(focalResult.zoom * 100));
    };

    const handleWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * 0.004);
      const nextZoom = Math.max(0.6, Math.min(3.0, +(zoomRef.current * factor).toFixed(2)));
      if (nextZoom !== zoomRef.current) {
        onChangeZoomRef.current(nextZoom);
        showBadgeTemporarily(Math.round(nextZoom * 100));
      }
    };

    el.addEventListener('touchstart', handleTouchStart, { passive: true });
    el.addEventListener('touchmove', handleTouchMove, { passive: false });
    el.addEventListener('touchend', finishPinch, { passive: true });
    el.addEventListener('touchcancel', finishPinch, { passive: true });
    el.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchmove', handleTouchMove);
      el.removeEventListener('touchend', finishPinch);
      el.removeEventListener('touchcancel', finishPinch);
      el.removeEventListener('wheel', handleWheel);
      if (pinchBadgeTimerRef.current) window.clearTimeout(pinchBadgeTimerRef.current);
    };
  }, [status]);

  // Observa dimensões reais do palco para encaixar perfeitamente em desktop, tablet e mobile
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const sync = () => setStageSize({ width: el.clientWidth, height: el.clientHeight });
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    window.addEventListener('resize', sync);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', sync);
    };
  }, [status]);

  // Carrega o documento com pdfjs-dist + extração de outline
  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    setIsScannedPdf(false);
    textIndexRef.current.clear();

    if (!material.url) {
      setStatus('invalid_url');
      return;
    }

    if (isImage) {
      onChangeTotalPages(1);
      setStatus('ready_image');
      return;
    }

    if (
      fileTypeLabel === 'WORD' ||
      fileTypeLabel === 'SLIDES' ||
      fileTypeLabel === 'EXCEL' ||
      material.type === 'Link' ||
      material.type === 'Video'
    ) {
      onChangeTotalPages(material.pageCount || 1);
      setStatus('ready_fallback');
      return;
    }

    const loadPdf = async () => {
      try {
        const pdfjsLib = await getPdfJs();
        const bytes = await fetchPdfBytesWithFallback(material.url, 10000);
        let pdf: any = null;

        if (bytes) {
          pdf = await pdfjsLib.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
        } else {
          pdf = await pdfjsLib.getDocument({
            url: material.url,
            withCredentials: false,
            disableRange: true,
            disableStream: true,
            disableAutoFetch: true,
            isEvalSupported: false,
          }).promise;
        }

        if (cancelled) {
          await pdf.destroy().catch(() => {});
          return;
        }

        pdfDocRef.current = pdf;
        onChangeTotalPages(pdf.numPages || 1);
        setStatus('ready_pdf');

        // Extrai outline/índice se disponível no PDF
        try {
          const outline = await pdf.getOutline();
          if (Array.isArray(outline) && outline.length > 0) {
            const entries: PdfOutlineEntry[] = [];
            for (const item of outline.slice(0, 40)) {
              let pageNumber = 1;
              try {
                let dest = item.dest;
                if (typeof dest === 'string') dest = await pdf.getDestination(dest);
                if (Array.isArray(dest) && dest[0]) {
                  const idx = await pdf.getPageIndex(dest[0]);
                  pageNumber = idx + 1;
                }
              } catch {
                // fallback página 1
              }
              if (item.title) entries.push({ title: String(item.title), pageNumber });
            }
            if (!cancelled) onOutlineLoaded(entries);
          } else if (!cancelled) {
            onOutlineLoaded([]);
          }
        } catch {
          if (!cancelled) onOutlineLoaded([]);
        }
      } catch (err: any) {
        if (cancelled) return;
        const name = String(err?.name || '');
        const msg = String(err?.message || '').toLowerCase();
        if (name === 'PasswordException' || msg.includes('password')) {
          setStatus('protected_pdf');
        } else if (!navigator.onLine) {
          setStatus('network_error');
        } else {
          setStatus('ready_fallback');
        }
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
  }, [material.url, material.type, fileTypeLabel, isImage, reloadNonce]);

  // Renderiza a página atual + camada textual selecionável
  useEffect(() => {
    if (status !== 'ready_pdf' || !pdfDocRef.current || !canvasRef.current) return;
    let cancelled = false;
    let renderTask: any = null;

    const renderCurrent = async () => {
      setRenderingPage(true);
      setSelectionPopover(null);
      try {
        const safePage = Math.max(1, Math.min(totalPages, currentPage));
        const page = await pdfDocRef.current.getPage(safePage);
        if (cancelled || !canvasRef.current) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const baseViewport = page.getViewport({ scale: 1, rotation });

        const rawW = stageRef.current?.clientWidth || stageSize.width || window.innerWidth;
        const rawH = stageRef.current?.clientHeight || stageSize.height || window.innerHeight - 120;
        const isMobile = rawW < 640;
        const availW = Math.max(240, rawW - (isMobile ? 12 : 40));
        const availH = Math.max(300, rawH - 36);

        let scale = 1;
        if (fitMode === 'width') {
          const targetW = isMobile ? availW : Math.min(availW, 920);
          scale = (targetW / Math.max(baseViewport.width, 1)) * zoom;
        } else if (fitMode === 'height') {
          scale = (availH / Math.max(baseViewport.height, 1)) * zoom;
        } else {
          const sW = availW / Math.max(baseViewport.width, 1);
          const sH = availH / Math.max(baseViewport.height, 1);
          scale = Math.min(sW, sH) * zoom;
        }

        const displayViewport = page.getViewport({ scale, rotation });
        const hiResViewport = page.getViewport({ scale: scale * dpr, rotation });

        const canvas = canvasRef.current;
        canvas.width = Math.round(hiResViewport.width);
        canvas.height = Math.round(hiResViewport.height);
        canvas.style.width = `${Math.round(displayViewport.width)}px`;
        canvas.style.height = `${Math.round(displayViewport.height)}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        renderTask = page.render({ canvasContext: ctx, viewport: hiResViewport, canvas } as any);
        await renderTask.promise;
        if (cancelled) return;

        // Extrai camada textual para seleção real + detecção de PDF escaneado
        try {
          const textContent = await page.getTextContent();
          if (cancelled) return;
          const items = (textContent.items || []) as any[];
          const plainParts: string[] = [];
          const spans: TextSpanItem[] = [];

          for (const item of items) {
            const str = String(item?.str || '');
            if (!str.trim()) continue;
            plainParts.push(str);
            const tx = item.transform || [1, 0, 0, 1, 0, 0];
            const [vx, vy] = displayViewport.convertToViewportPoint(tx[4], tx[5]);
            const fontSize = Math.max(8, Math.hypot(tx[2], tx[3]) * scale);
            const leftPct = (vx / Math.max(displayViewport.width, 1)) * 100;
            const topPct = ((vy - fontSize * 0.85) / Math.max(displayViewport.height, 1)) * 100;
            const widthPct = ((item.width || str.length * 5) * scale / Math.max(displayViewport.width, 1)) * 100;
            spans.push({
              str,
              leftPct: Math.max(0, Math.min(99, leftPct)),
              topPct: Math.max(0, Math.min(99, topPct)),
              fontSizePx: fontSize,
              widthPct: Math.max(1, Math.min(100, widthPct)),
            });
          }

          textIndexRef.current.set(safePage, plainParts.join(' '));
          setTextSpans(spans);
          setIsScannedPdf(spans.length === 0);
        } catch {
          setTextSpans([]);
          setIsScannedPdf(true);
        }
      } catch {
        // cancelamento ao trocar rápido de página/zoom
      } finally {
        if (!cancelled) setRenderingPage(false);
      }
    };

    renderCurrent();

    return () => {
      cancelled = true;
      try {
        renderTask?.cancel?.();
      } catch {
        // ignore
      }
    };
  }, [status, currentPage, totalPages, fitMode, zoom, rotation, stageSize.width, stageSize.height]);

  // Busca textual em todas as páginas (com limite progressivo para documentos muito grandes)
  useEffect(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || status !== 'ready_pdf' || !pdfDocRef.current) {
      onSearchResults([]);
      return;
    }

    let cancelled = false;
    const runSearch = async () => {
      const pdf = pdfDocRef.current;
      const maxPagesToScan = Math.min(pdf.numPages || 1, 150);
      const hits: PdfSearchHit[] = [];

      for (let p = 1; p <= maxPagesToScan; p++) {
        if (cancelled) return;
        let text = textIndexRef.current.get(p);
        if (typeof text !== 'string') {
          try {
            const page = await pdf.getPage(p);
            const tc = await page.getTextContent();
            text = (tc.items || []).map((i: any) => i.str || '').join(' ');
            textIndexRef.current.set(p, text);
          } catch {
            text = '';
          }
        }
        const lower = text.toLowerCase();
        const idx = lower.indexOf(q);
        if (idx !== -1) {
          const start = Math.max(0, idx - 36);
          const end = Math.min(text.length, idx + q.length + 52);
          const snippet = `${start > 0 ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`;
          hits.push({ pageNumber: p, snippet, matchIndex: idx });
        }
        if (hits.length >= 60) break;
      }

      if (!cancelled) onSearchResults(hits);
    };

    const timer = window.setTimeout(runSearch, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery, status]);

  // Captura seleção de texto real do usuário sobre a página
  const handleTextSelectionEnd = () => {
    if (areaHighlightMode) return;
    const sel = window.getSelection();
    const selectedText = sel?.toString().trim() || '';
    if (!selectedText || selectedText.length < 2 || !pageContainerRef.current) {
      setSelectionPopover(null);
      return;
    }

    try {
      const range = sel!.getRangeAt(0);
      const selRect = range.getBoundingClientRect();
      const pageRect = pageContainerRef.current.getBoundingClientRect();
      if (selRect.width === 0 && selRect.height === 0) return;

      const relRect = {
        x: Math.max(0, Math.min(98, ((selRect.left - pageRect.left) / Math.max(pageRect.width, 1)) * 100)),
        y: Math.max(0, Math.min(98, ((selRect.top - pageRect.top) / Math.max(pageRect.height, 1)) * 100)),
        width: Math.max(2, Math.min(100, (selRect.width / Math.max(pageRect.width, 1)) * 100)),
        height: Math.max(1.8, Math.min(40, (selRect.height / Math.max(pageRect.height, 1)) * 100)),
      };

      setSelectionPopover({
        pageNumber: currentPage,
        selectedText,
        rect: relRect,
        x: Math.max(12, Math.min(pageRect.width - 220, selRect.left - pageRect.left)),
        y: Math.max(8, selRect.top - pageRect.top - 52),
      });
    } catch {
      setSelectionPopover(null);
    }
  };

  // Marcação por área (fallback indispensável para PDFs escaneados sem texto selecionável!)
  const getRelativePos = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = pageContainerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: Math.max(0, Math.min(100, ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 100)),
      y: Math.max(0, Math.min(100, ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 100)),
    };
  };

  const handleAreaPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (status !== 'ready_pdf') return;
    if (drawMode) {
      e.currentTarget.setPointerCapture(e.pointerId);
      const pos = getRelativePos(e);
      const stroke: StudyFreehandStroke = { color: penColor, width: penWidth, points: [pos] };
      activeStrokeRef.current = stroke;
      setDraftStrokes((prev) => [...prev, stroke]);
      return;
    }
    if (!areaHighlightMode) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pos = getRelativePos(e);
    dragStartRef.current = pos;
    setDraftRect({ x: pos.x, y: pos.y, width: 0, height: 0 });
  };

  const handleAreaPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (drawMode && activeStrokeRef.current) {
      const pos = getRelativePos(e);
      activeStrokeRef.current.points.push(pos);
      setDraftStrokes((prev) => [...prev.slice(0, -1), { ...activeStrokeRef.current! }]);
      return;
    }
    if (!areaHighlightMode || !dragStartRef.current) return;
    const pos = getRelativePos(e);
    const start = dragStartRef.current;
    setDraftRect({
      x: Math.min(start.x, pos.x),
      y: Math.min(start.y, pos.y),
      width: Math.abs(pos.x - start.x),
      height: Math.abs(pos.y - start.y),
    });
  };

  const handleAreaPointerUp = () => {
    if (drawMode && activeStrokeRef.current) {
      activeStrokeRef.current = null;
      return;
    }
    if (!areaHighlightMode || !draftRect) return;
    if (draftRect.width > 1 && draftRect.height > 0.8) {
      onCreateHighlightFromSelection(
        {
          pageNumber: currentPage,
          selectedText: `Área destacada na página ${currentPage}`,
          rect: draftRect,
        },
        areaHighlightColor,
        'highlight'
      );
    }
    setDraftRect(null);
    dragStartRef.current = null;
  };

  // Limpa TTS ao desmontar ou trocar de página
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [currentPage, material.id]);

  const toggleReadAloud = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      toast.error('Leitura em voz alta não suportada neste navegador.');
      return;
    }
    if (ttsSpeaking) {
      window.speechSynthesis.cancel();
      setTtsSpeaking(false);
      return;
    }
    const pageText = textIndexRef.current.get(currentPage) || '';
    if (!pageText.trim()) {
      toast.error('Esta página não possui texto extraível para leitura em voz alta.');
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(pageText.slice(0, 3500));
    utter.lang = 'pt-BR';
    utter.rate = ttsRate;
    utter.onend = () => setTtsSpeaking(false);
    utter.onerror = () => setTtsSpeaking(false);
    setTtsSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const pageDrawings = useMemo(
    () => annotations.filter((a) => a.kind === 'drawing' && a.pageNumber === currentPage),
    [annotations, currentPage]
  );

  const pageHighlights = useMemo(
    () => annotations.filter((a) => a.kind === 'highlight' && a.pageNumber === currentPage),
    [annotations, currentPage]
  );

  const pageBookmarks = useMemo(
    () => annotations.filter((a) => a.kind === 'bookmark' && a.pageNumber === currentPage),
    [annotations, currentPage]
  );

  const pageFilterStyle =
    preferences.contrastMode === 'sepia'
      ? 'sepia(0.28) contrast(0.97)'
      : preferences.contrastMode === 'high'
      ? 'contrast(1.18)'
      : 'none';

  const normalizedQuery = searchQuery.trim().toLowerCase();

  return (
    <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#F5F5F7] dark:bg-[#0B0E14] relative">
      {/* Controles flutuantes discretos no Modo Foco (documento ocupa 100% da tela) */}
      {focusMode && (
        <>
          <div
            style={{ top: 'calc(env(safe-area-inset-top) + 10px)' }}
            className="fixed right-3 z-50 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-slate-900/85 dark:bg-white/95 text-white dark:text-slate-900 shadow-lg backdrop-blur-md"
          >
            <span className="text-[11px] font-mono font-semibold tabular-nums px-1">
              {currentPage} / {Math.max(1, totalPages)}
            </span>
            <span className="w-px h-3.5 bg-white/25 dark:bg-slate-900/20" />
            <button
              type="button"
              onClick={onExitFocusMode}
              aria-label="Sair do modo foco"
              className="inline-flex items-center gap-1 text-[11.5px] font-semibold px-1.5 py-0.5 rounded-full hover:bg-white/15 dark:hover:bg-black/10 transition-colors"
            >
              <Minimize2 size={12.5} />
              <span>Sair do foco</span>
            </button>
          </div>

          {totalPages > 1 && (
            <div
              style={{ bottom: 'calc(env(safe-area-inset-bottom) + 14px)' }}
              className="fixed left-1/2 -translate-x-1/2 z-50 flex items-center gap-1 px-2 py-1 rounded-full bg-slate-900/80 dark:bg-white/95 text-white dark:text-slate-900 shadow-lg backdrop-blur-md"
            >
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => onChangePage(Math.max(1, currentPage - 1))}
                aria-label="Página anterior"
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/15 dark:hover:bg-black/10 disabled:opacity-35"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="text-[11px] font-mono tabular-nums px-1.5">
                Pág. {currentPage}/{totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => onChangePage(Math.min(totalPages, currentPage + 1))}
                aria-label="Próxima página"
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/15 dark:hover:bg-black/10 disabled:opacity-35"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </>
      )}

      {/* Barra singela e recolhível de leitura (oculta no Modo Foco) */}
      {!focusMode && (
        <div className="bg-white dark:bg-[#141821] border-b border-black/[0.06] dark:border-white/[0.08] shrink-0">
          <div className="h-10 px-2.5 sm:px-4 flex items-center justify-between gap-2">
            {/* Esquerda: navegação minimalista de página */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => onChangePage(Math.max(1, currentPage - 1))}
                aria-label="Página anterior"
                className="w-8 h-8 rounded-xl hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-slate-700 dark:text-slate-200 flex items-center justify-center disabled:opacity-35 transition-colors"
              >
                <ChevronLeft size={15} strokeWidth={1.7} />
              </button>
              <span className="text-[11.5px] font-medium text-slate-700 dark:text-slate-200 tabular-nums px-1">
                {currentPage} / {Math.max(1, totalPages)}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => onChangePage(Math.min(totalPages, currentPage + 1))}
                aria-label="Próxima página"
                className="w-8 h-8 rounded-xl hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-slate-700 dark:text-slate-200 flex items-center justify-center disabled:opacity-35 transition-colors"
              >
                <ChevronRight size={15} strokeWidth={1.7} />
              </button>
              {canGoBackPage && onGoBackPage && (
                <button
                  type="button"
                  onClick={onGoBackPage}
                  title="Voltar à página anterior do histórico"
                  aria-label="Voltar ponto anterior"
                  className="w-8 h-8 rounded-xl hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-slate-500 dark:text-slate-400 flex items-center justify-center transition-colors"
                >
                  <History size={14} strokeWidth={1.7} />
                </button>
              )}
            </div>

            {/* Direita: zoom resumido + botão expansível de Ferramentas */}
            <div className="flex items-center gap-1.5 shrink-0">
              {(status === 'ready_pdf' || status === 'ready_image') && (
                <button
                  type="button"
                  onClick={() => onChangeZoom(1)}
                  title="Redefinir zoom para 100% (ou use pinça com 2 dedos)"
                  className="h-7 px-2 rounded-lg bg-[#F5F5F7] dark:bg-white/[0.06] text-[11px] font-mono font-medium text-slate-600 dark:text-slate-300 tabular-nums"
                >
                  {Math.round(zoom * pinchPreviewScale * 100)}%
                </button>
              )}

              <button
                type="button"
                onClick={() => setToolsExpanded((v) => !v)}
                aria-expanded={toolsExpanded}
                aria-label="Expandir ou recolher ferramentas de leitura"
                className={`h-8 px-2.5 rounded-xl border text-[11.5px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                  toolsExpanded || areaHighlightMode
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                    : 'bg-[#F5F5F7] dark:bg-white/[0.06] border-black/[0.06] dark:border-white/[0.09] text-slate-700 dark:text-slate-200 hover:bg-[#EBEBEF]'
                }`}
              >
                <SlidersHorizontal size={13} strokeWidth={1.7} />
                <span>Ferramentas</span>
              </button>
            </div>
          </div>

          {/* Bandeja expansível sob demanda: aparece quando o aluno clica e some quando recolhe */}
          {toolsExpanded && (
            <div className="px-2.5 sm:px-4 py-2 border-t border-black/[0.05] dark:border-white/[0.07] bg-[#F9F9FB] dark:bg-[#0F131A] flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onQuickBookmarkPage(currentPage)}
                  aria-label="Marcar esta página"
                  title="Marcar página (B)"
                  className={`h-8 px-2.5 rounded-xl text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                    pageBookmarks.length > 0
                      ? 'bg-amber-50 text-amber-900 border border-amber-200/80 dark:bg-amber-500/20 dark:text-amber-200'
                      : 'bg-white dark:bg-[#1C212C] border border-black/[0.07] dark:border-white/10 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Bookmark size={13} strokeWidth={1.7} />
                  <span>Marcar pág.</span>
                </button>

                {onSavePositionNow && (
                  <button
                    type="button"
                    onClick={onSavePositionNow}
                    aria-label="Salvar posição atual de leitura"
                    className="h-8 px-2.5 rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.07] dark:border-white/10 text-[11px] font-medium text-[#006c55] dark:text-emerald-400 inline-flex items-center gap-1.5"
                  >
                    <BookmarkCheck size={13.5} strokeWidth={1.75} />
                    <span>Salvar posição</span>
                  </button>
                )}

                {status === 'ready_pdf' && (
                  <button
                    type="button"
                    onClick={onToggleAreaHighlightMode}
                    aria-pressed={areaHighlightMode}
                    className={`h-8 px-2.5 rounded-xl text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                      areaHighlightMode
                        ? 'bg-[#006c55] text-white'
                        : 'bg-white dark:bg-[#1C212C] border border-black/[0.07] dark:border-white/10 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <SquareDashed size={13} strokeWidth={1.7} />
                    <span>Grifar área</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {status === 'ready_pdf' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setDrawMode((v) => !v);
                        if (areaHighlightMode) onToggleAreaHighlightMode();
                      }}
                      aria-pressed={drawMode}
                      className={`h-8 px-2.5 rounded-xl text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                        drawMode
                          ? 'bg-[#006c55] text-white'
                          : 'bg-white dark:bg-[#1C212C] border border-black/[0.07] dark:border-white/10 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Pencil size={12.5} />
                      <span>Desenhar</span>
                    </button>

                    <button
                      type="button"
                      onClick={toggleReadAloud}
                      aria-pressed={ttsSpeaking}
                      title="Leitura em voz alta da página atual"
                      className={`h-8 px-2.5 rounded-xl text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                        ttsSpeaking
                          ? 'bg-[#006c55] text-white'
                          : 'bg-white dark:bg-[#1C212C] border border-black/[0.07] dark:border-white/10 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {ttsSpeaking ? <VolumeX size={13} /> : <Volume2 size={13} />}
                      <span>{ttsSpeaking ? 'Parar' : 'Ouvir'}</span>
                    </button>

                    {ttsSpeaking && (
                      <button
                        type="button"
                        onClick={() => {
                          const rates = [0.8, 1.0, 1.25, 1.5];
                          const next = rates[(rates.indexOf(ttsRate) + 1) % rates.length];
                          setTtsRate(next);
                        }}
                        className="h-8 px-2 rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.07] dark:border-white/10 text-[10.5px] font-mono text-slate-600 dark:text-slate-300"
                      >
                        {ttsRate}x
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        const order: Array<'width' | 'page' | 'height'> = ['width', 'page', 'height'];
                        const next = order[(order.indexOf(fitMode) + 1) % order.length];
                        onChangeFitMode(next);
                        onChangeZoom(1);
                      }}
                      className="h-8 px-2.5 rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.07] dark:border-white/10 text-[11px] font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5"
                    >
                      {fitMode === 'width' ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                      <span>{fitMode === 'width' ? 'Largura' : fitMode === 'page' ? 'Página' : 'Altura'}</span>
                    </button>
                  </>
                )}

                {(status === 'ready_pdf' || status === 'ready_image') && (
                  <div className="inline-flex items-center rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.07] dark:border-white/10 p-0.5">
                    <button
                      type="button"
                      onClick={() => onChangeZoom(Math.max(0.6, +(zoom - 0.15).toFixed(2)))}
                      aria-label="Diminuir zoom"
                      className="w-7 h-7 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 flex items-center justify-center"
                    >
                      <ZoomOut size={13.5} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeZoom(Math.min(3.0, +(zoom + 0.15).toFixed(2)))}
                      aria-label="Aumentar zoom"
                      className="w-7 h-7 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 flex items-center justify-center"
                    >
                      <ZoomIn size={13.5} />
                    </button>
                  </div>
                )}

                {status === 'ready_pdf' && (
                  <button
                    type="button"
                    onClick={() => onChangeRotation((rotation + 90) % 360)}
                    aria-label="Girar página"
                    className="w-8 h-8 rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.07] dark:border-white/10 text-slate-600 dark:text-slate-300 flex items-center justify-center"
                  >
                    <RotateCw size={13.5} />
                  </button>
                )}

                {onExportAnnotatedPdf && (
                  <button
                    type="button"
                    onClick={onExportAnnotatedPdf}
                    title="Exportar PDF anotado (sem alterar o original)"
                    className="h-8 px-2.5 rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.07] dark:border-white/10 text-[11px] font-medium text-[#006c55] dark:text-emerald-400 inline-flex items-center gap-1"
                  >
                    <Download size={12.5} />
                    <span>PDF Anotado</span>
                  </button>
                )}
                {onExportMarkdown && (
                  <button
                    type="button"
                    onClick={onExportMarkdown}
                    title="Exportar anotações em Markdown"
                    className="h-8 px-2 rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.07] dark:border-white/10 text-[11px] font-medium text-slate-600 dark:text-slate-300"
                  >
                    .md
                  </button>
                )}
                {onExportJson && (
                  <button
                    type="button"
                    onClick={onExportJson}
                    title="Exportar backup JSON estruturado"
                    className="h-8 px-2 rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.07] dark:border-white/10 text-[11px] font-medium text-slate-600 dark:text-slate-300"
                  >
                    .json
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Mini barra de desenho livre (aparece apenas quando drawMode está ativo) */}
          {drawMode && (
            <div className="px-3 py-1.5 border-t border-black/[0.05] dark:border-white/[0.07] bg-emerald-50/70 dark:bg-emerald-950/35 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
              <div className="flex items-center gap-1.5">
                {['#006c55', '#E5484D', '#2563EB', '#D97706', '#111827'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Cor da caneta ${c}`}
                    onClick={() => setPenColor(c)}
                    style={{ backgroundColor: c }}
                    className={`w-5 h-5 rounded-full border-2 ${penColor === c ? 'border-white ring-2 ring-[#006c55]' : 'border-transparent'}`}
                  />
                ))}
                <button
                  type="button"
                  onClick={() => setPenWidth((w) => (w === 2.5 ? 5 : 2.5))}
                  className="h-7 px-2 rounded-lg bg-white dark:bg-slate-800 text-[10.5px] font-semibold text-slate-700 dark:text-slate-200 border border-black/[0.08]"
                >
                  {penWidth === 2.5 ? 'Fino' : 'Grosso'}
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={draftStrokes.length === 0}
                  onClick={() => setDraftStrokes((prev) => prev.slice(0, -1))}
                  className="h-7 px-2 rounded-lg bg-white dark:bg-slate-800 text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 disabled:opacity-40"
                >
                  <Undo2 size={12} />
                  <span>Desfazer</span>
                </button>
                <button
                  type="button"
                  disabled={draftStrokes.length === 0}
                  onClick={() => {
                    if (onSaveFreehandDrawing && draftStrokes.length > 0) {
                      onSaveFreehandDrawing(currentPage, draftStrokes);
                      setDraftStrokes([]);
                      setDrawMode(false);
                    }
                  }}
                  className="h-7 px-2.5 rounded-lg bg-[#006c55] text-white text-[10.5px] font-semibold disabled:opacity-40"
                >
                  Salvar desenho
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Pílula flutuante de zoom ao fazer pinça com 2 dedos ou trackpad */}
      {pinchZoomBadge !== null && (
        <div
          aria-live="polite"
          className="pointer-events-none absolute top-13 left-1/2 -translate-x-1/2 z-40 px-3 py-1 rounded-full bg-slate-900/90 dark:bg-white/95 text-white dark:text-slate-900 text-[11.5px] font-mono font-semibold tabular-nums shadow-lg"
        >
          {pinchZoomBadge}%
        </div>
      )}

      {/* Aviso honesto para PDF sem camada textual (leitura visual continua disponível) */}
      {status === 'ready_pdf' && isScannedPdf && !focusMode && (
        <div className="px-3 py-1.5 bg-amber-50 dark:bg-amber-500/10 border-b border-amber-200/80 dark:border-amber-500/20 text-[11px] text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2 flex-wrap shrink-0">
          <span>
            Este arquivo não possui texto selecionável. A leitura visual continua disponível.
          </span>
          {!areaHighlightMode && (
            <button
              type="button"
              onClick={onToggleAreaHighlightMode}
              className="px-2 py-0.5 rounded-md bg-amber-200/80 dark:bg-amber-500/25 font-semibold shrink-0"
            >
              Ativar Grifar área
            </button>
          )}
        </div>
      )}

      {/* Aviso transparente quando filtro de contraste estiver ativo */}
      {status === 'ready_pdf' && preferences.contrastMode !== 'normal' && (
        <div className="px-3 py-1 bg-slate-200/70 dark:bg-slate-800/80 text-[10.5px] text-slate-600 dark:text-slate-300 text-center shrink-0">
          Filtro visual ativo ({preferences.contrastMode === 'sepia' ? 'Sépia' : 'Alto contraste'}) — ajuste em Configurações de leitura.
        </div>
      )}

      {/* Área de Rolagem do Documento */}
      <div
        ref={stageRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
          onScrollRatioChange(Math.max(0, Math.min(1, el.scrollTop / maxScroll)));
        }}
        className={`flex-1 w-full min-h-0 relative ${
          status === 'ready_fallback'
            ? 'flex flex-col overflow-hidden'
            : 'overflow-auto flex flex-col items-center p-1.5 sm:p-4'
        }`}
      >
        {status === 'loading' && (
          <div className="m-auto flex flex-col items-center gap-3 text-slate-500 dark:text-slate-400">
            <Loader2 size={28} className="animate-spin text-[#006c55] dark:text-emerald-400" />
            <p className="text-xs font-medium">Preparando documento no Toffee Study Preview...</p>
          </div>
        )}

        {status === 'invalid_url' && (
          <div className="m-auto max-w-md text-center p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 shadow-sm space-y-2">
            <AlertTriangle size={28} className="mx-auto text-amber-500" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">URL de material indisponível</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Este material não possui um endereço válido para visualização, mas você ainda pode registrar suas notas e fichamento no painel lateral.
            </p>
          </div>
        )}

        {status === 'protected_pdf' && (
          <div className="m-auto max-w-md text-center p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 shadow-sm space-y-3">
            <Lock size={28} className="mx-auto text-rose-500" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">PDF protegido por senha</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Este arquivo exige desbloqueio externo. Você pode abri-lo em nova aba e continuar registrando seu fichamento e revisão aqui.
            </p>
            <a
              href={material.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#006c55] text-white text-xs font-semibold"
            >
              <ExternalLink size={14} />
              <span>Abrir em nova aba</span>
            </a>
          </div>
        )}

        {status === 'network_error' && (
          <div className="m-auto max-w-md text-center p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 shadow-sm space-y-3">
            <AlertTriangle size={28} className="mx-auto text-amber-500" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Falha de conexão ao carregar o PDF</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Suas notas e progresso locais estão preservados. Tente recarregar o documento assim que a conexão estabilizar.
            </p>
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#006c55] text-white text-xs font-semibold"
            >
              <RefreshCw size={14} />
              <span>Tentar novamente</span>
            </button>
          </div>
        )}

        {status === 'ready_pdf' && (
          <div
            ref={pageContainerRef}
            onMouseUp={handleTextSelectionEnd}
            onTouchEnd={handleTextSelectionEnd}
            onPointerDown={handleAreaPointerDown}
            onPointerMove={handleAreaPointerMove}
            onPointerUp={handleAreaPointerUp}
            style={{
              touchAction: areaHighlightMode || drawMode ? 'none' : 'pan-x pan-y',
              transform: pinchPreviewScale !== 1 ? `scale(${pinchPreviewScale})` : undefined,
              transformOrigin: pinchOrigin,
              willChange: pinchPreviewScale !== 1 ? 'transform' : undefined,
            }}
            className={`relative bg-white shadow-[0_8px_30px_rgba(0,0,0,0.08)] border border-black/[0.06] rounded-[10px] overflow-hidden my-auto ${
              areaHighlightMode || drawMode ? 'cursor-crosshair ring-2 ring-[#006c55]' : ''
            }`}
          >
            <canvas ref={canvasRef} className="block" style={{ filter: pageFilterStyle }} />

            {/* Camada não-destrutiva de highlights, sublinhados, tachados e desenhos livres */}
            <div className="absolute inset-0 pointer-events-none z-10">
              {pageHighlights.map((h) =>
                (h.anchor?.rects || []).map((rect, idx) => {
                  const styleKind = h.style || 'highlight';
                  if (styleKind === 'underline') {
                    return (
                      <div
                        key={`${h.id}_${idx}`}
                        title={h.selectedText || 'Sublinhado'}
                        style={{
                          left: `${rect.x}%`,
                          top: `${rect.y}%`,
                          width: `${rect.width}%`,
                          height: `${rect.height}%`,
                          borderBottom: `2.5px solid ${HIGHLIGHT_SEMANTICS[h.color || 'blue'].overlayBg}`,
                        }}
                        className="absolute"
                      />
                    );
                  }
                  if (styleKind === 'strikethrough') {
                    return (
                      <div
                        key={`${h.id}_${idx}`}
                        title={h.selectedText || 'Tachado'}
                        style={{
                          left: `${rect.x}%`,
                          top: `${rect.y + rect.height / 2}%`,
                          width: `${rect.width}%`,
                          height: '2px',
                          backgroundColor: HIGHLIGHT_SEMANTICS[h.color || 'rose'].overlayBg,
                        }}
                        className="absolute"
                      />
                    );
                  }
                  return (
                    <div
                      key={`${h.id}_${idx}`}
                      title={h.selectedText || h.content || 'Marcação'}
                      style={{
                        left: `${rect.x}%`,
                        top: `${rect.y}%`,
                        width: `${rect.width}%`,
                        height: `${rect.height}%`,
                        backgroundColor: HIGHLIGHT_SEMANTICS[h.color || 'yellow'].overlayBg,
                      }}
                      className="absolute rounded-[2px] mix-blend-multiply"
                    />
                  );
                })
              )}

              {/* Desenhos livres salvos + rascunho atual (SVG escalável em 0..100) */}
              {(pageDrawings.length > 0 || draftStrokes.length > 0) && (
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  {[
                    ...pageDrawings.flatMap((d) => d.strokes || []),
                    ...draftStrokes,
                  ].map((stroke, idx) => (
                    <polyline
                      key={idx}
                      fill="none"
                      stroke={stroke.color || '#006c55'}
                      strokeWidth={Math.max(0.25, (stroke.width || 2.5) * 0.14)}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={(stroke.points || []).map((p) => `${p.x},${p.y}`).join(' ')}
                    />
                  ))}
                </svg>
              )}
              {draftRect && (
                <div
                  style={{
                    left: `${draftRect.x}%`,
                    top: `${draftRect.y}%`,
                    width: `${draftRect.width}%`,
                    height: `${draftRect.height}%`,
                    backgroundColor: HIGHLIGHT_SEMANTICS[areaHighlightColor].overlayBg,
                  }}
                  className="absolute rounded-[2px] border border-dashed border-[#006c55]"
                />
              )}
            </div>

            {/* Camada textual transparente para seleção real e destaque de busca */}
            {!areaHighlightMode && textSpans.length > 0 && (
              <div
                aria-label="Texto selecionável da página"
                className="absolute inset-0 z-20 overflow-hidden select-text"
              >
                {textSpans.map((span, idx) => {
                  const isMatch =
                    normalizedQuery.length >= 2 && span.str.toLowerCase().includes(normalizedQuery);
                  return (
                    <span
                      key={idx}
                      style={{
                        left: `${span.leftPct}%`,
                        top: `${span.topPct}%`,
                        fontSize: `${span.fontSizePx}px`,
                        minWidth: `${span.widthPct}%`,
                      }}
                      className={`absolute whitespace-pre leading-none ${
                        isMatch
                          ? 'bg-amber-300/60 text-transparent rounded-[2px]'
                          : 'text-transparent'
                      }`}
                    >
                      {span.str}
                    </span>
                  );
                })}
              </div>
            )}

            {/* Popover contextual ancorado na parte inferior para NUNCA ficar atrás do menu nativo do iPhone */}
            {selectionPopover && (
              <div
                role="toolbar"
                aria-label="Ações para texto selecionado"
                onMouseDown={(e) => e.preventDefault()}
                style={{
                  bottom: focusMode
                    ? 'calc(env(safe-area-inset-bottom) + 64px)'
                    : 'calc(env(safe-area-inset-bottom) + 74px)',
                }}
                className="fixed left-1/2 -translate-x-1/2 z-[150] flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-slate-900/95 dark:bg-slate-800/95 text-white shadow-2xl border border-white/15 backdrop-blur-md max-w-[94vw]"
              >
                {(['yellow', 'green', 'blue', 'rose'] as StudyAnnotationColor[]).map((col) => (
                  <button
                    key={col}
                    type="button"
                    title={`${HIGHLIGHT_SEMANTICS[col].label}: ${HIGHLIGHT_SEMANTICS[col].meaning}`}
                    aria-label={`Marcar como ${HIGHLIGHT_SEMANTICS[col].label}`}
                    onClick={() => {
                      onCreateHighlightFromSelection(selectionPopover, col, 'highlight');
                      setSelectionPopover(null);
                      window.getSelection()?.removeAllRanges();
                    }}
                    className={`w-6 h-6 rounded-full ${HIGHLIGHT_SEMANTICS[col].dotClass} ring-2 ring-white/30 hover:scale-110 transition-transform shrink-0`}
                  />
                ))}
                <button
                  type="button"
                  title="Sublinhar trecho"
                  aria-label="Sublinhar trecho"
                  onClick={() => {
                    onCreateHighlightFromSelection(selectionPopover, 'blue', 'underline');
                    setSelectionPopover(null);
                    window.getSelection()?.removeAllRanges();
                  }}
                  className="w-7 h-7 rounded-lg hover:bg-white/15 flex items-center justify-center shrink-0"
                >
                  <Underline size={13.5} />
                </button>
                <button
                  type="button"
                  title="Tachar trecho"
                  aria-label="Tachar trecho"
                  onClick={() => {
                    onCreateHighlightFromSelection(selectionPopover, 'rose', 'strikethrough');
                    setSelectionPopover(null);
                    window.getSelection()?.removeAllRanges();
                  }}
                  className="w-7 h-7 rounded-lg hover:bg-white/15 flex items-center justify-center shrink-0"
                >
                  <Strikethrough size={13.5} />
                </button>
                <span className="w-px h-5 bg-white/20 mx-0.5 shrink-0" />
                <button
                  type="button"
                  title="Copiar trecho"
                  aria-label="Copiar trecho"
                  onClick={() => {
                    navigator.clipboard?.writeText(selectionPopover.selectedText).catch(() => {});
                    toast.success('Trecho copiado!');
                    setSelectionPopover(null);
                  }}
                  className="w-7 h-7 rounded-lg hover:bg-white/15 flex items-center justify-center shrink-0"
                >
                  <Copy size={13} />
                </button>
                <button
                  type="button"
                  title="Copiar citação acadêmica com página"
                  aria-label="Citar trecho"
                  onClick={() => {
                    const citation = `"${selectionPopover.selectedText}" (${material.name}, p. ${selectionPopover.pageNumber})`;
                    navigator.clipboard?.writeText(citation).catch(() => {});
                    toast.success('Citação copiada com página!');
                    setSelectionPopover(null);
                  }}
                  className="w-7 h-7 rounded-lg hover:bg-white/15 flex items-center justify-center shrink-0"
                >
                  <Quote size={13} />
                </button>
                {onCreateTaskFromSelection && (
                  <button
                    type="button"
                    title="Criar tarefa ancorada a esta página"
                    onClick={() => {
                      onCreateTaskFromSelection(selectionPopover);
                      setSelectionPopover(null);
                      window.getSelection()?.removeAllRanges();
                    }}
                    className="h-8 px-2 rounded-xl hover:bg-white/15 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                  >
                    <CheckSquare size={12.5} />
                    <span className="hidden sm:inline">Tarefa</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onCreateNoteFromSelection(selectionPopover);
                    setSelectionPopover(null);
                    window.getSelection()?.removeAllRanges();
                  }}
                  title="Criar nota rápida com este trecho"
                  className="h-8 px-2.5 rounded-xl hover:bg-white/15 text-[11.5px] font-semibold inline-flex items-center gap-1 shrink-0"
                >
                  <NotebookPen size={13} />
                  <span>Nota</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onCreateConceptFromSelection(selectionPopover);
                    setSelectionPopover(null);
                    window.getSelection()?.removeAllRanges();
                  }}
                  title="Salvar termo no glossário"
                  className="h-8 px-2.5 rounded-xl hover:bg-white/15 text-[11.5px] font-semibold inline-flex items-center gap-1 shrink-0"
                >
                  <Tag size={13} />
                  <span>Conceito</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectionPopover(null);
                    window.getSelection()?.removeAllRanges();
                  }}
                  aria-label="Fechar menu de seleção"
                  className="w-7 h-7 rounded-full hover:bg-white/15 flex items-center justify-center text-white/70 hover:text-white shrink-0"
                >
                  <X size={13} />
                </button>
              </div>
            )}

            {renderingPage && (
              <div className="absolute inset-0 bg-white/55 flex items-center justify-center z-30">
                <Loader2 size={22} className="animate-spin text-[#006c55]" />
              </div>
            )}
          </div>
        )}

        {status === 'ready_image' && (
          <div
            className="my-auto p-2 flex justify-center w-full"
            style={{ touchAction: 'pan-x pan-y' }}
          >
            <img
              src={material.url}
              alt={material.name}
              style={{
                transform: `scale(${zoom * pinchPreviewScale})`,
                transformOrigin: 'top center',
                willChange: pinchPreviewScale !== 1 ? 'transform' : undefined,
              }}
              className="max-w-full rounded-2xl shadow-[0_8px_30px_rgba(0,0,0,0.08)] border border-black/[0.06] transition-transform duration-75"
            />
          </div>
        )}

        {status === 'ready_fallback' && (
          <div className="flex-1 w-full h-full flex flex-col">
            {embedUrl ? (
              <iframe
                src={embedUrl}
                title={`Visualização de ${material.name}`}
                className="w-full h-full flex-1 border-0 bg-white"
              />
            ) : (
              <div className="m-auto max-w-md text-center p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 space-y-3">
                <FileText size={28} className="mx-auto text-[#006c55]" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {material.name}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Este formato ({fileTypeLabel}) não permite renderização interna direta. Utilize o painel lateral para criar notas, fichamento, marcadores e cartões de revisão.
                </p>
                {material.url && (
                  <a
                    href={material.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#006c55] text-white text-xs font-semibold"
                  >
                    <ExternalLink size={14} />
                    <span>Abrir em nova aba</span>
                  </a>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Navegação rápida inferior oculta no Modo Foco para tela 100% limpa */}
      {!focusMode && status === 'ready_pdf' && totalPages > 1 && (
        <div className="h-8 px-3 bg-white/85 dark:bg-slate-900/85 border-t border-black/[0.06] dark:border-white/10 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
          <span className="truncate">
            {areaHighlightMode
              ? 'Arraste sobre a página para criar uma marcação de área.'
              : 'Selecione qualquer trecho do texto para marcar, anotar ou salvar no glossário.'}
          </span>
          <span className="inline-flex items-center gap-1.5 shrink-0 font-semibold text-[#006c55] dark:text-emerald-400">
            <Highlighter size={12} />
            <span>{pageHighlights.length} nesta pág.</span>
          </span>
        </div>
      )}
    </div>
  );
};

export default StudyPdfStage;
