import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, BookOpen, CopyPlus, Library, Loader2, Play, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../../contexts/AuthContext';
import {
  Discipline,
  DisciplineMaterial,
  PersonalLibraryItem,
  StudyAnnotationColor,
  StudyDocumentAnnotation,
  StudyDocumentProgress,
  StudyProgressStatus,
  StudyReadingPreferences,
} from '../../../types';
import { DisciplineService } from '../../../modules/discipline/discipline.service';
import {
  computeStudyProgressPercent,
  DEFAULT_READING_PREFERENCES,
  StudyPreviewService,
} from '../../../modules/study-preview/study-preview.service';
import { PersonalLibraryService } from '../../../modules/study-preview/personal-library.service';
import { requiresLibraryDuplicationToAnnotate } from '../../../modules/study-preview/personal-library.utils';
import {
  exportAnnotatedPdfBytes,
  exportStudyAnnotationsJson,
  exportStudyAnnotationsMarkdown,
  triggerFileDownload,
} from '../../../modules/study-preview/study-export.utils';
import { fetchPdfBytesWithFallback } from '../../../modules/discipline/pdf-cover.utils';
import { StudyTasksService } from '../../../modules/study-preview/study-tasks.service';
import StudyTopBar, { SaveIndicatorState } from './StudyTopBar';
import StudyTabsBar from './StudyTabsBar';
import StudyPdfStage, {
  PdfOutlineEntry,
  PdfSearchHit,
  TextSelectionPayload,
} from './StudyPdfStage';
import StudyRailAndPanels from './StudyRailAndPanels';
import { StudyRailTab } from './study-preview.tokens';

const OPEN_TABS_KEY_PREFIX = 'thoth_study_open_tabs_v1_';

function readStoredOpenTabs(userId: string, disciplineId: string): DisciplineMaterial[] {
  try {
    const raw = localStorage.getItem(`${OPEN_TABS_KEY_PREFIX}${userId}_${disciplineId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((m) => m && m.id && m.name) : [];
  } catch {
    return [];
  }
}

function writeStoredOpenTabs(userId: string, disciplineId: string, tabs: DisciplineMaterial[]): void {
  try {
    localStorage.setItem(
      `${OPEN_TABS_KEY_PREFIX}${userId}_${disciplineId}`,
      JSON.stringify(tabs.slice(0, 12))
    );
  } catch {
    // ignore quota
  }
}

interface LocationState {
  material?: DisciplineMaterial;
  disciplineId?: string;
  disciplineName?: string;
}

/**
 * Toffee Study Preview (Touch Preview) — Workspace dedicado de leitura e estudo acadêmico.
 * Rota canônica: /disciplinas/:disciplineId/estudar/:materialId
 * Aliases: /disciplinas/:disciplineId/touch-preview/:materialId, /touch-preview/:materialId, /toti-preview/:materialId
 */
const StudyPreviewPage: React.FC = () => {
  const params = useParams<{
    disciplineId?: string;
    materialId?: string;
  }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state || {}) as LocationState;
  const isLibraryRoute = location.pathname.startsWith('/biblioteca');
  const routeDisciplineId = params.disciplineId || searchParams.get('disciplineId') || state.disciplineId || '';
  const materialId = params.materialId || '';
  const { user, userProfile } = useAuth();

  const [loadingPage, setLoadingPage] = useState(true);
  const [material, setMaterial] = useState<DisciplineMaterial | null>(
    state.material?.id === materialId ? state.material : null
  );
  const [isPersonalCopy, setIsPersonalCopy] = useState<boolean>(
    isLibraryRoute || materialId.startsWith('lib__') || Boolean((state.material as any)?.isPersonalCopy)
  );
  const [existingLibraryCopy, setExistingLibraryCopy] = useState<PersonalLibraryItem | null>(null);
  const [duplicatingToLibrary, setDuplicatingToLibrary] = useState(false);
  const [resolvedDisciplineId, setResolvedDisciplineId] = useState<string>(routeDisciplineId);
  const disciplineId = resolvedDisciplineId || routeDisciplineId || 'biblioteca';
  const [discipline, setDiscipline] = useState<Discipline | null>(null);
  const [disciplineMaterials, setDisciplineMaterials] = useState<DisciplineMaterial[]>([]);
  const [disciplineProgressMap, setDisciplineProgressMap] = useState<
    Record<string, StudyDocumentProgress>
  >({});
  const [openTabs, setOpenTabs] = useState<DisciplineMaterial[]>([]);
  const [notFound, setNotFound] = useState(false);

  // Estado de leitura e progresso
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [resumeBanner, setResumeBanner] = useState<{
    page: number;
    lastOpenedAt: number;
    section?: string;
  } | null>(null);
  const [resumePage, setResumePage] = useState(1);
  const [progressPercent, setProgressPercent] = useState(0);
  const [studyStatus, setStudyStatus] = useState<StudyProgressStatus>('not_started');
  const [totalFocusedSeconds, setTotalFocusedSeconds] = useState(0);
  const [visitedPages, setVisitedPages] = useState<number[]>([1]);
  const [saveState, setSaveState] = useState<SaveIndicatorState>(
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'saved'
  );

  // Controles do leitor
  const [fitMode, setFitMode] = useState<'width' | 'page' | 'height'>('width');
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [focusMode, setFocusMode] = useState(false);
  const [pageHistory, setPageHistory] = useState<number[]>([]);
  const [activeTab, setActiveTab] = useState<StudyRailTab | null>(null);
  const [preferences, setPreferences] = useState<StudyReadingPreferences>(
    DEFAULT_READING_PREFERENCES
  );

  // Outline e busca
  const [outline, setOutline] = useState<PdfOutlineEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchHits, setSearchHits] = useState<PdfSearchHit[]>([]);

  // Marcações, notas, glossário, revisão e fichamento
  const [annotations, setAnnotations] = useState<StudyDocumentAnnotation[]>([]);
  const [areaHighlightMode, setAreaHighlightMode] = useState(false);
  const [areaHighlightColor, setAreaHighlightColor] = useState<StudyAnnotationColor>('yellow');
  const [pendingNoteDraft, setPendingNoteDraft] = useState<{
    pageNumber: number;
    selectedText?: string;
  } | null>(null);
  const [pendingConceptDraft, setPendingConceptDraft] = useState<{
    pageNumber: number;
    selectedText?: string;
  } | null>(null);
  const [fichamentoText, setFichamentoText] = useState('');
  const [savingFichamento, setSavingFichamento] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const scrollRatioRef = useRef(0);
  const sessionIdRef = useRef<string | null>(null);
  const sessionFocusedRef = useRef(0);
  const fichamentoDirtyRef = useRef(false);
  const tabViewStateRef = useRef<
    Record<string, { zoom: number; rotation: number; fitMode: 'width' | 'page' | 'height' }>
  >({});
  const latestProgressRef = useRef<{
    lastPage: number;
    totalPages: number;
    progressPercent: number;
    status: StudyProgressStatus;
    totalFocusedSeconds: number;
  }>({
    lastPage: 1,
    totalPages: 1,
    progressPercent: 0,
    status: 'in_progress',
    totalFocusedSeconds: 0,
  });

  // Mantém ref sincronizada para flush em saída/visibilitychange
  useEffect(() => {
    latestProgressRef.current = {
      lastPage: currentPage,
      totalPages,
      progressPercent,
      status: studyStatus === 'not_started' ? 'in_progress' : studyStatus,
      totalFocusedSeconds,
    };
  }, [currentPage, totalPages, progressPercent, studyStatus, totalFocusedSeconds]);

  // 0. Carrega lista de materiais da disciplina (ou da Minha Biblioteca) e restaura abas abertas salvas
  useEffect(() => {
    if (!user?.uid) return;
    if (!isLibraryRoute && !routeDisciplineId) return;
    let mounted = true;
    const scopeKey = isLibraryRoute ? 'biblioteca' : routeDisciplineId;

    const stored = readStoredOpenTabs(user.uid, scopeKey);
    if (stored.length > 0) {
      setOpenTabs((prev) => (prev.length > 0 ? prev : stored));
    }

    if (isLibraryRoute) {
      Promise.all([
        PersonalLibraryService.listItems(user.uid).catch(() => [] as PersonalLibraryItem[]),
        StudyPreviewService.listAllUserProgress(user.uid).catch(() => [] as StudyDocumentProgress[]),
      ]).then(([libItems, allProg]) => {
        if (!mounted) return;
        setDisciplineMaterials(libItems);
        const map: Record<string, StudyDocumentProgress> = {};
        allProg.forEach((p) => {
          map[p.materialId] = p;
        });
        setDisciplineProgressMap(map);
      });
    } else {
      Promise.all([
        StudyPreviewService.listStudyMaterials(routeDisciplineId).catch(() => [] as DisciplineMaterial[]),
        StudyPreviewService.listDisciplineProgress(user.uid, routeDisciplineId).catch(
          () => ({} as Record<string, StudyDocumentProgress>)
        ),
      ]).then(([mats, progMap]) => {
        if (!mounted) return;
        setDisciplineMaterials(mats);
        setDisciplineProgressMap(progMap);
      });
    }

    return () => {
      mounted = false;
    };
  }, [isLibraryRoute, routeDisciplineId, user?.uid]);

  // 1. Carrega material (disciplina ou Minha Biblioteca), progresso, anotações, fichamento e preferências
  useEffect(() => {
    if (!materialId || !user?.uid) return;
    let mounted = true;

    const hydrate = async () => {
      setLoadingPage(true);
      setNotFound(false);
      setResumeBanner(null);
      setOutline([]);
      setSearchHits([]);
      setExistingLibraryCopy(null);
      fichamentoDirtyRef.current = false;

      // Restaura zoom/rotação da aba caso já tenha sido aberta nesta sessão
      const cachedView = tabViewStateRef.current[materialId];
      if (cachedView) {
        setZoom(cachedView.zoom);
        setRotation(cachedView.rotation);
        setFitMode(cachedView.fitMode);
      } else {
        setZoom(1);
        setRotation(0);
      }

      try {
        const tabScope = isLibraryRoute ? 'biblioteca' : routeDisciplineId || 'biblioteca';
        const storedTabs = readStoredOpenTabs(user.uid, tabScope);
        const cachedTabMat = storedTabs.find((t) => t.id === materialId) || null;
        const matchedStateMaterial =
          (state.material && state.material.id === materialId ? state.material : null) ||
          cachedTabMat;

        let mat: DisciplineMaterial | null = null;
        let personalCopyItem: PersonalLibraryItem | null = null;

        if (isLibraryRoute || materialId.startsWith('lib__')) {
          personalCopyItem = await PersonalLibraryService.getItem(user.uid, materialId);
          mat = personalCopyItem || matchedStateMaterial;
        } else {
          mat = matchedStateMaterial
            ? matchedStateMaterial
            : routeDisciplineId
            ? await StudyPreviewService.getStudyMaterial(routeDisciplineId, materialId)
            : null;
          if (!mat) {
            personalCopyItem = await PersonalLibraryService.getItem(user.uid, materialId);
            if (personalCopyItem) mat = personalCopyItem;
          }
        }

        if (!mounted) return;

        if (!mat) {
          setNotFound(true);
          setLoadingPage(false);
          return;
        }

        const effectiveIsPersonal = Boolean(
          personalCopyItem || (mat as any).isPersonalCopy || isLibraryRoute || materialId.startsWith('lib__')
        );
        const effectiveDisciplineId =
          personalCopyItem?.sourceDisciplineId ||
          (mat as any)?.sourceDisciplineId ||
          routeDisciplineId ||
          'biblioteca';

        setIsPersonalCopy(effectiveIsPersonal);
        setResolvedDisciplineId(effectiveDisciplineId);

        const [disc, prog, anns, prefs, allNotes, existingCopy] = await Promise.all([
          effectiveDisciplineId && effectiveDisciplineId !== 'biblioteca'
            ? DisciplineService.getDiscipline(effectiveDisciplineId).catch(() => null)
            : Promise.resolve(null),
          StudyPreviewService.getDocumentProgress(user.uid, effectiveDisciplineId, materialId),
          StudyPreviewService.listAnnotations(user.uid, materialId),
          StudyPreviewService.getReadingPreferences(user.uid),
          effectiveDisciplineId && effectiveDisciplineId !== 'biblioteca'
            ? DisciplineService.getAllPersonalNotesForUser(effectiveDisciplineId, user.uid).catch(
                () => ({} as Record<string, any>)
              )
            : Promise.resolve({} as Record<string, any>),
          !effectiveIsPersonal
            ? PersonalLibraryService.findBySource(user.uid, effectiveDisciplineId, mat.id).catch(() => null)
            : Promise.resolve(null),
        ]);

        if (!mounted) return;

        setMaterial(mat);
        setDiscipline(disc);
        setAnnotations(anns);
        setPreferences(prefs);
        setExistingLibraryCopy(existingCopy);
        if (!cachedView) {
          setFitMode(prefs.defaultFitMode || 'width');
        }
        if (prefs.lastOpenRailTab && window.innerWidth >= 1024) {
          setActiveTab(prefs.lastOpenRailTab as StudyRailTab);
        }

        // Garante que o material atual esteja nas abas abertas e persiste localmente
        setOpenTabs((prev) => {
          const base = prev.length > 0 ? prev : readStoredOpenTabs(user.uid, tabScope);
          const exists = base.some((t) => t.id === mat!.id);
          const next = exists
            ? base.map((t) => (t.id === mat!.id ? mat! : t))
            : [...base, mat!];
          writeStoredOpenTabs(user.uid, tabScope, next);
          return next;
        });

        const existingFichamento = allNotes?.[materialId]?.content || '';
        setFichamentoText(existingFichamento);

        if (prog) {
          setResumePage(prog.lastPage || 1);
          setProgressPercent(prog.progressPercent || 0);
          setStudyStatus(prog.status || 'in_progress');
          setTotalFocusedSeconds(prog.totalFocusedSeconds || 0);
          setTotalPages(prog.totalPages || 1);
          setCurrentPage(prog.lastPage || 1);
          if (prog.lastPage > 1) {
            setResumeBanner({
              page: prog.lastPage,
              lastOpenedAt: prog.lastOpenedAt || prog.updatedAt || Date.now(),
              section: mat.section,
            });
          }
        } else {
          setCurrentPage(1);
          setTotalPages(mat.pageCount || 1);
          setResumePage(1);
          setProgressPercent(0);
          setTotalFocusedSeconds(0);
          setStudyStatus('in_progress');
        }

        // Inicia sessão de estudo real vinculada ao material e disciplina
        const session = await StudyPreviewService.createStudySession({
          userId: user.uid,
          disciplineId: effectiveDisciplineId,
          disciplineName:
            disc?.name ||
            personalCopyItem?.sourceDisciplineName ||
            state.disciplineName ||
            'Minha Biblioteca',
          materialId,
          materialName: mat.name,
          startedAt: Date.now(),
          focusedSeconds: 0,
          startPage: prog?.lastPage || 1,
          pagesVisited: [prog?.lastPage || 1],
          outcome: 'partial',
        });
        if (mounted) sessionIdRef.current = session.id;
        // Migração gradual não-destrutiva de status legados em localStorage
        StudyPreviewService.migrateLegacyStudyStatusFromLocalStorage(user.uid).catch(() => {});
      } finally {
        if (mounted) setLoadingPage(false);
      }
    };

    hydrate();
    return () => {
      mounted = false;
    };
  }, [isLibraryRoute, routeDisciplineId, materialId, user?.uid]);

  // 2. Relógio de tempo efetivo focado (NUNCA conta tempo com aba em segundo plano!)
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        sessionFocusedRef.current += 1;
        setTotalFocusedSeconds((prev) => prev + 1);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // 3. Persistência idempotente de progresso (com debounce e flush na saída)
  const persistProgressNow = useCallback(async () => {
    if (!user?.uid || !disciplineId || !materialId) return;
    const snap = latestProgressRef.current;
    setSaveState(navigator.onLine ? 'saving' : 'offline');
    const res = await StudyPreviewService.saveDocumentProgress({
      userId: user.uid,
      disciplineId,
      disciplineName: discipline?.name || state.disciplineName,
      materialId,
      materialName: material?.name,
      lastPage: snap.lastPage,
      lastScrollRatio: scrollRatioRef.current,
      currentAnchor: `page:${snap.lastPage}`,
      totalPages: snap.totalPages,
      progressPercent: snap.progressPercent,
      status: snap.status,
      totalFocusedSeconds: snap.totalFocusedSeconds,
      completedAt: snap.status === 'completed' ? Date.now() : undefined,
      lastOpenedAt: Date.now(),
      updatedAt: Date.now(),
    });
    setResumePage(snap.lastPage);
    setDisciplineProgressMap((prev) => ({ ...prev, [materialId]: res.progress }));
    setSaveState(res.synced ? 'saved' : navigator.onLine ? 'pending' : 'offline');
  }, [user?.uid, disciplineId, materialId]);

  useEffect(() => {
    if (loadingPage || !material) return;
    const timer = window.setTimeout(() => {
      persistProgressNow();
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [currentPage, totalPages, progressPercent, studyStatus, loadingPage, material, persistProgressNow]);

  // Flush ao esconder aba, fechar página ou sair da rota + reconexão offline
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        persistProgressNow();
      }
    };
    const handleOnline = async () => {
      if (!user?.uid) return;
      const synced = await StudyPreviewService.flushOfflineQueue(user.uid);
      if (synced > 0) {
        toast.success(`${synced} alteração(ões) sincronizada(s)!`);
      }
      setSaveState('saved');
    };
    const handleOffline = () => setSaveState('offline');

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', persistProgressNow);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', persistProgressNow);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      persistProgressNow();
      if (user?.uid && sessionIdRef.current) {
        StudyPreviewService.finishStudySession(user.uid, sessionIdRef.current, {
          focusedSeconds: sessionFocusedRef.current,
          endPage: latestProgressRef.current.lastPage,
          pagesVisited: visitedPages,
        });
      }
    };
  }, [persistProgressNow, user?.uid]);

  const handleChangePage = useCallback(
    (nextPage: number, recordHistory = true) => {
      const clamped = Math.max(1, Math.min(Math.max(1, totalPages), nextPage));
      if (recordHistory && clamped !== currentPage) {
        setPageHistory((prev) => [...prev.slice(-19), currentPage]);
      }
      setCurrentPage(clamped);
      setVisitedPages((prev) => (prev.includes(clamped) ? prev : [...prev, clamped]));
      setProgressPercent((prev) => computeStudyProgressPercent(clamped, totalPages, prev));
      if (clamped >= totalPages && totalPages > 1) {
        setStudyStatus((st) => (st === 'review' ? 'review' : 'completed'));
      }
    },
    [totalPages, currentPage]
  );

  const handleGoBackPage = useCallback(() => {
    setPageHistory((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setCurrentPage(last);
      return prev.slice(0, -1);
    });
  }, []);

  const handleExportAnnotatedPdf = useCallback(async () => {
    if (!material) return;
    toast.info('Gerando PDF anotado...');
    try {
      const originalBytes = material.url
        ? await fetchPdfBytesWithFallback(material.url, 12000).catch(() => null)
        : null;
      const bytes = await exportAnnotatedPdfBytes(originalBytes, material, annotations);
      triggerFileDownload(
        new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }),
        `${material.name.replace(/\.pdf$/i, '')}_anotado.pdf`
      );
      toast.success('PDF anotado exportado sem alterar o original!');
    } catch {
      toast.error('Não foi possível gerar o PDF anotado agora.');
    }
  }, [material, annotations]);

  const handleExportMarkdown = useCallback(() => {
    if (!material) return;
    const md = exportStudyAnnotationsMarkdown(
      material,
      discipline?.name || state.disciplineName || 'Disciplina',
      annotations
    );
    triggerFileDownload(
      new Blob([md], { type: 'text/markdown;charset=utf-8' }),
      `${material.name.replace(/[^a-z0-9\-_]+/gi, '_')}_notas.md`
    );
    toast.success('Markdown exportado com links de página!');
  }, [material, discipline?.name, state.disciplineName, annotations]);

  const handleExportJson = useCallback(() => {
    if (!material) return;
    const json = exportStudyAnnotationsJson(material, disciplineId, annotations);
    triggerFileDownload(
      new Blob([json], { type: 'application/json;charset=utf-8' }),
      `${material.name.replace(/[^a-z0-9\-_]+/gi, '_')}_backup.json`
    );
    toast.success('JSON estruturado exportado!');
  }, [material, disciplineId, annotations]);

  const handleSelectTab = useCallback(
    (tab: StudyRailTab | null) => {
      setActiveTab(tab);
      if (user?.uid) {
        StudyPreviewService.saveReadingPreference(user.uid, { lastOpenRailTab: tab });
      }
    },
    [user?.uid]
  );

  const handleUpdatePreferences = useCallback(
    (patch: Partial<StudyReadingPreferences>) => {
      setPreferences((prev) => {
        const next = { ...prev, ...patch };
        if (user?.uid) StudyPreviewService.saveReadingPreference(user.uid, next);
        return next;
      });
    },
    [user?.uid]
  );

  // Duplica o arquivo da disciplina para a Minha Biblioteca e abre a cópia pessoal
  const handleDuplicateToLibrary = useCallback(async () => {
    if (!user?.uid || !material || duplicatingToLibrary) return;

    if (existingLibraryCopy) {
      navigate(`/biblioteca/estudar/${existingLibraryCopy.id}`, {
        replace: false,
        state: {
          material: existingLibraryCopy,
          disciplineId: existingLibraryCopy.sourceDisciplineId,
          disciplineName: existingLibraryCopy.sourceDisciplineName,
        },
      });
      return;
    }

    setDuplicatingToLibrary(true);
    try {
      const res = await PersonalLibraryService.duplicateFromDiscipline(user.uid, {
        disciplineId,
        disciplineName: discipline?.name || state.disciplineName || 'Disciplina',
        material,
      });
      setExistingLibraryCopy(res.item);
      toast.success(
        res.alreadyExisted
          ? 'Abrindo sua cópia na Minha Biblioteca!'
          : 'Arquivo duplicado para a sua Minha Biblioteca!'
      );
      navigate(`/biblioteca/estudar/${res.item.id}`, {
        replace: false,
        state: {
          material: res.item,
          disciplineId: res.item.sourceDisciplineId,
          disciplineName: res.item.sourceDisciplineName,
        },
      });
    } catch {
      toast.error('Não foi possível duplicar o arquivo para a sua biblioteca agora.');
    } finally {
      setDuplicatingToLibrary(false);
    }
  }, [
    user?.uid,
    material,
    duplicatingToLibrary,
    existingLibraryCopy,
    disciplineId,
    discipline?.name,
    state.disciplineName,
    navigate,
  ]);

  // Exige duplicação para a Minha Biblioteca antes de gravar grifos, notas ou marcações pessoais
  const ensurePersonalCopyBeforeWrite = useCallback((): boolean => {
    if (!requiresLibraryDuplicationToAnnotate({ isPersonalCopy })) {
      return true;
    }
    toast.info('Duplique este arquivo para a sua biblioteca para salvar grifos, notas e marcações.', {
      action: {
        label: existingLibraryCopy ? 'Abrir minha cópia' : 'Duplicar agora',
        onClick: () => {
          handleDuplicateToLibrary();
        },
      },
    });
    return false;
  }, [isPersonalCopy, existingLibraryCopy, handleDuplicateToLibrary]);

  // CRUD de anotações privadas
  const handleCreateAnnotation = useCallback(
    async (
      payload: Omit<
        StudyDocumentAnnotation,
        'id' | 'userId' | 'disciplineId' | 'materialId' | 'createdAt' | 'updatedAt'
      >
    ) => {
      if (!user?.uid) return;
      if (!ensurePersonalCopyBeforeWrite()) return;
      setSaveState(navigator.onLine ? 'saving' : 'offline');
      const res = await StudyPreviewService.createAnnotation({
        ...payload,
        userId: user.uid,
        disciplineId,
        materialId,
      });
      setAnnotations((prev) => [res.annotation, ...prev]);
      setSaveState(res.synced ? 'saved' : 'pending');
    },
    [user?.uid, disciplineId, materialId, ensurePersonalCopyBeforeWrite]
  );

  const handleUpdateAnnotation = useCallback(
    async (annotationId: string, updates: Partial<StudyDocumentAnnotation>) => {
      if (!user?.uid) return;
      setAnnotations((prev) =>
        prev.map((a) => (a.id === annotationId ? { ...a, ...updates, updatedAt: Date.now() } : a))
      );
      const res = await StudyPreviewService.updateAnnotation(
        user.uid,
        materialId,
        annotationId,
        updates
      );
      setSaveState(res.synced ? 'saved' : 'pending');
    },
    [user?.uid, materialId]
  );

  const handleDeleteAnnotation = useCallback(
    async (annotationId: string) => {
      if (!user?.uid) return;
      setAnnotations((prev) => prev.filter((a) => a.id !== annotationId));
      const ok = await StudyPreviewService.deleteAnnotation(user.uid, materialId, annotationId);
      setSaveState(ok ? 'saved' : 'pending');
    },
    [user?.uid, materialId]
  );

  const handleSaveFichamento = useCallback(async () => {
    if (!user?.uid || !material) return;
    if (!ensurePersonalCopyBeforeWrite()) return;
    setSavingFichamento(true);
    setSaveState(navigator.onLine ? 'saving' : 'offline');
    try {
      const mappedStatus =
        studyStatus === 'completed'
          ? 'mastered'
          : studyStatus === 'review'
          ? 'reviewing'
          : 'to_study';
      await DisciplineService.savePersonalNote(
        disciplineId,
        user.uid,
        material.id,
        'material',
        fichamentoText,
        mappedStatus,
        { title: material.name }
      );
      fichamentoDirtyRef.current = false;
      setSaveState('saved');
      toast.success('Fichamento salvo em Minhas notas!');
    } catch {
      setSaveState('pending');
      toast.error('Sem conexão — seu texto permanece preservado aqui.');
    } finally {
      setSavingFichamento(false);
    }
  }, [user?.uid, material, disciplineId, fichamentoText, studyStatus]);

  const handleShareAnnotationToClass = useCallback(
    async (annotation: StudyDocumentAnnotation) => {
      if (!user?.uid || !material) return;
      const authorName =
        userProfile?.fullName || userProfile?.name || user.displayName || 'Estudante';
      const body = annotation.selectedText
        ? `[Pág. ${annotation.pageNumber}] "${annotation.selectedText}"${
            annotation.content ? ` — ${annotation.content}` : ''
          }`
        : `[Pág. ${annotation.pageNumber}] ${annotation.content || annotation.title || ''}`;
      try {
        await DisciplineService.addItemComment(disciplineId, {
          itemId: material.id,
          itemType: 'material',
          authorId: user.uid,
          authorName,
          text: body.trim(),
        });
        toast.success('Compartilhado como comentário público na turma!');
      } catch {
        toast.error('Não foi possível compartilhar na turma.');
      }
    },
    [user?.uid, userProfile, material, disciplineId]
  );

  // 4. Atalhos de teclado completos (ignora quando foco está em input/textarea, exceto Esc e Ctrl+S)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        handleSelectTab('navigation');
        window.setTimeout(() => searchInputRef.current?.focus(), 60);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveFichamento();
        return;
      }

      if (e.key === 'Escape') {
        if (focusMode) {
          setFocusMode(false);
        } else if (activeTab) {
          handleSelectTab(null);
        }
        return;
      }

      if (isEditable) return;

      if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        handleChangePage(currentPage - 1);
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        handleChangePage(currentPage + 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        handleChangePage(1);
      } else if (e.key === 'End') {
        e.preventDefault();
        handleChangePage(totalPages);
      } else if (e.key.toLowerCase() === 'b') {
        e.preventDefault();
        handleCreateAnnotation({
          pageNumber: currentPage,
          kind: 'bookmark',
          bookmarkTag: 'important',
          title: 'Página importante',
        });
        toast.success(`Página ${currentPage} marcada!`);
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setPendingNoteDraft({ pageNumber: currentPage });
        handleSelectTab('notes');
      } else if (e.key.toLowerCase() === 'h') {
        e.preventDefault();
        handleSelectTab('highlights');
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        handleSelectTab('review');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTab,
    focusMode,
    currentPage,
    totalPages,
    handleChangePage,
    handleSelectTab,
    handleCreateAnnotation,
    handleSaveFichamento,
  ]);

  // Salva progresso, fichamento pendente e estado visual da aba antes de alternar ou fechar
  const flushCurrentTabState = useCallback(async () => {
    if (materialId) {
      tabViewStateRef.current[materialId] = { zoom, rotation, fitMode };
    }
    await persistProgressNow();
    if (fichamentoDirtyRef.current && user?.uid && material) {
      try {
        const mappedStatus =
          studyStatus === 'completed'
            ? 'mastered'
            : studyStatus === 'review'
            ? 'reviewing'
            : 'to_study';
        await DisciplineService.savePersonalNote(
          disciplineId,
          user.uid,
          material.id,
          'material',
          fichamentoText,
          mappedStatus,
          { title: material.name }
        );
        fichamentoDirtyRef.current = false;
      } catch {
        // mantém dirty se offline
      }
    }
  }, [
    materialId,
    zoom,
    rotation,
    fitMode,
    persistProgressNow,
    user?.uid,
    material,
    studyStatus,
    disciplineId,
    fichamentoText,
  ]);

  const handleSelectDocumentTab = useCallback(
    async (nextMat: DisciplineMaterial) => {
      if (!nextMat || typeof nextMat !== 'object' || !nextMat.id) return;
      if (nextMat.id === materialId) return;
      await flushCurrentTabState();
      const targetRoute =
        isLibraryRoute || (nextMat as any).isPersonalCopy || nextMat.id.startsWith('lib__')
          ? `/biblioteca/estudar/${nextMat.id}`
          : `/disciplinas/${disciplineId}/estudar/${nextMat.id}`;
      navigate(targetRoute, {
        replace: false,
        state: {
          material: nextMat,
          disciplineId: (nextMat as any).sourceDisciplineId || disciplineId,
          disciplineName:
            (nextMat as any).sourceDisciplineName || discipline?.name || state.disciplineName,
        },
      });
    },
    [
      flushCurrentTabState,
      materialId,
      isLibraryRoute,
      navigate,
      disciplineId,
      discipline?.name,
      state.disciplineName,
    ]
  );

  const handleOpenNewTab = useCallback(
    async (nextMat: DisciplineMaterial) => {
      if (!nextMat || !nextMat.id) return;
      const tabScope = isLibraryRoute ? 'biblioteca' : disciplineId;
      if (user?.uid) {
        setOpenTabs((prev) => {
          const exists = prev.some((t) => t.id === nextMat.id);
          const next = exists ? prev : [...prev, nextMat];
          writeStoredOpenTabs(user.uid, tabScope, next);
          return next;
        });
      }
      if (nextMat.id !== materialId) {
        await handleSelectDocumentTab(nextMat);
      }
    },
    [user?.uid, isLibraryRoute, disciplineId, materialId, handleSelectDocumentTab]
  );

  const handleCloseTab = useCallback(
    async (closingId: string) => {
      const tabScope = isLibraryRoute ? 'biblioteca' : disciplineId;
      const idx = openTabs.findIndex((t) => t.id === closingId);
      const remaining = openTabs.filter((t) => t.id !== closingId);
      if (user?.uid) {
        writeStoredOpenTabs(user.uid, tabScope, remaining);
      }
      setOpenTabs(remaining);

      if (closingId === materialId) {
        await flushCurrentTabState();
        if (remaining.length > 0) {
          const nextTab = remaining[Math.min(Math.max(0, idx), remaining.length - 1)];
          const targetRoute =
            isLibraryRoute || (nextTab as any).isPersonalCopy || nextTab.id.startsWith('lib__')
              ? `/biblioteca/estudar/${nextTab.id}`
              : `/disciplinas/${disciplineId}/estudar/${nextTab.id}`;
          navigate(targetRoute, {
            replace: true,
            state: {
              material: nextTab,
              disciplineId: (nextTab as any).sourceDisciplineId || disciplineId,
              disciplineName:
                (nextTab as any).sourceDisciplineName || discipline?.name || state.disciplineName,
            },
          });
        } else {
          navigate(isLibraryRoute ? '/biblioteca' : `/disciplinas/${disciplineId}`, { replace: true });
        }
      }
    },
    [
      openTabs,
      user?.uid,
      isLibraryRoute,
      disciplineId,
      materialId,
      flushCurrentTabState,
      navigate,
      discipline?.name,
      state.disciplineName,
    ]
  );

  const handleBackToDiscipline = async () => {
    await flushCurrentTabState();
    if (isLibraryRoute) {
      navigate('/biblioteca', { replace: false });
      return;
    }
    navigate(`/disciplinas/${disciplineId}`, { replace: false });
  };

  if (loadingPage) {
    return (
      <div
        className="w-screen h-[100dvh] bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center gap-3 text-slate-500"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <Loader2 size={28} className="animate-spin text-[#006c55] dark:text-emerald-400" />
        <p className="text-xs font-medium">Abrindo Toffee Study Preview...</p>
      </div>
    );
  }

  if (notFound || !material) {
    return (
      <div
        className="w-screen h-[100dvh] bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="max-w-md w-full p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-center space-y-3 shadow-sm">
          <AlertCircle size={32} className="mx-auto text-rose-500" />
          <h1 className="text-base font-bold text-slate-900 dark:text-white">
            Material não encontrado
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Este arquivo pode ter sido removido pelo professor ou você não tem acesso a ele.
          </p>
          <button
            type="button"
            onClick={() => navigate(isLibraryRoute ? '/biblioteca' : `/disciplinas/${disciplineId}`)}
            className="h-10 px-4 rounded-xl bg-[#006c55] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <ArrowLeft size={14} />
            <span>{isLibraryRoute ? 'Voltar para Minha Biblioteca' : 'Voltar para a disciplina'}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-screen h-[100dvh] bg-[#F5F5F7] dark:bg-[#0B0E14] flex flex-col overflow-hidden">
      {/* Barra superior fina de foco (oculta totalmente no Modo Foco para expandir 100% o documento) */}
      {!focusMode && (
        <StudyTopBar
          materialName={material.name}
          disciplineName={
            discipline?.name ||
            (material as any)?.sourceDisciplineName ||
            state.disciplineName ||
            'Minha Biblioteca'
          }
          sectionLabel={isPersonalCopy ? 'Minha Biblioteca' : material.section}
          currentPage={currentPage}
          totalPages={totalPages}
          progressPercent={progressPercent}
          saveState={saveState}
          focusMode={focusMode}
          materialUrl={material.url}
          backLabel={isLibraryRoute ? 'Biblioteca' : 'Disciplina'}
          isPersonalCopy={isPersonalCopy}
          hasPersonalCopy={Boolean(existingLibraryCopy)}
          duplicatingToLibrary={duplicatingToLibrary}
          onDuplicateToLibrary={handleDuplicateToLibrary}
          onOpenMyLibrary={async () => {
            await flushCurrentTabState();
            navigate('/biblioteca');
          }}
          onBack={handleBackToDiscipline}
          onToggleFocusMode={() => setFocusMode((v) => !v)}
          onOpenShortcuts={() => handleSelectTab('settings')}
          onOpenInMyNotes={async () => {
            await flushCurrentTabState();
            const params = new URLSearchParams({
              materialId: material.id,
              itemType: 'material',
              itemTitle: material.name,
              page: String(currentPage),
            });
            const notesRoute =
              disciplineId && disciplineId !== 'biblioteca'
                ? `/disciplinas/${disciplineId}/notas?${params.toString()}`
                : `/notas?${params.toString()}`;
            navigate(notesRoute);
          }}
        />
      )}

      {/* Barra de abas multi-arquivo estilo Apple */}
      {!focusMode && (
        <StudyTabsBar
          openTabs={openTabs.length > 0 ? openTabs : [material]}
          activeMaterialId={material.id}
          allMaterials={disciplineMaterials}
          progressMap={disciplineProgressMap}
          onSelectTab={handleSelectDocumentTab}
          onCloseTab={handleCloseTab}
          onOpenNewTab={handleOpenNewTab}
        />
      )}

      {/* Aviso de cópia pessoal obrigatória para editar/grifar arquivos originais da disciplina */}
      {!isPersonalCopy && !focusMode && (
        <div className="px-3 sm:px-4 py-2 bg-amber-50/95 dark:bg-amber-950/40 border-b border-amber-200/80 dark:border-amber-500/25 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 text-xs text-amber-950 dark:text-amber-100 min-w-0">
            <Library size={14} className="text-amber-700 dark:text-amber-300 shrink-0" />
            <span className="truncate sm:whitespace-normal">
              {existingLibraryCopy
                ? 'Você está vendo o arquivo original da disciplina. Abra sua cópia na Minha Biblioteca para grifar e anotar.'
                : 'Arquivo original da disciplina (somente leitura). Duplique para a sua Minha Biblioteca para grifar, anotar e manter sua cópia.'}
            </span>
          </div>
          <button
            type="button"
            disabled={duplicatingToLibrary}
            onClick={handleDuplicateToLibrary}
            className="h-7 px-3 rounded-lg bg-[#006c55] hover:bg-[#005845] disabled:opacity-60 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 shrink-0"
          >
            {duplicatingToLibrary ? (
              <Loader2 size={11} className="animate-spin" />
            ) : (
              <CopyPlus size={12} />
            )}
            <span>
              {existingLibraryCopy ? 'Abrir minha cópia' : 'Duplicar para Minha Biblioteca'}
            </span>
          </button>
        </div>
      )}

      {/* Cartão "Continuar de onde você parou" ao reabrir o material */}
      {resumeBanner && !focusMode && (
        <div className="px-3 sm:px-4 py-2 bg-emerald-50/95 dark:bg-emerald-950/60 border-b border-emerald-200/80 dark:border-emerald-500/25 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 text-xs text-emerald-950 dark:text-emerald-100">
            <BookOpen size={14} className="text-[#006c55] dark:text-emerald-400 shrink-0" />
            <span>
              <strong>Continuar de onde você parou:</strong> página {resumeBanner.page}
              {resumeBanner.section ? ` · ${resumeBanner.section}` : ''} (última abertura em{' '}
              {new Date(resumeBanner.lastOpenedAt).toLocaleDateString('pt-BR')})
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                handleChangePage(resumeBanner.page);
                setResumeBanner(null);
              }}
              className="h-7 px-3 rounded-lg bg-[#006c55] text-white text-[11px] font-semibold inline-flex items-center gap-1"
            >
              <Play size={11} />
              <span>Continuar</span>
            </button>
            <button
              type="button"
              onClick={() => {
                handleChangePage(1);
                setResumeBanner(null);
              }}
              className="h-7 px-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
            >
              <RotateCcw size={11} />
              <span>Começar do início</span>
            </button>
          </div>
        </div>
      )}

      {/* Corpo principal: Área central de leitura + Rail lateral de estudo */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
        <StudyPdfStage
          material={material}
          currentPage={currentPage}
          totalPages={totalPages}
          fitMode={fitMode}
          zoom={zoom}
          rotation={rotation}
          preferences={preferences}
          annotations={annotations}
          searchQuery={searchQuery}
          areaHighlightMode={areaHighlightMode}
          areaHighlightColor={areaHighlightColor}
          onToggleAreaHighlightMode={() => {
            if (!areaHighlightMode && !ensurePersonalCopyBeforeWrite()) return;
            setAreaHighlightMode((v) => !v);
          }}
          onChangePage={handleChangePage}
          onChangeTotalPages={(t) => setTotalPages(Math.max(1, t))}
          onChangeFitMode={(m) => {
            setFitMode(m);
            handleUpdatePreferences({ defaultFitMode: m });
          }}
          onChangeZoom={setZoom}
          onChangeRotation={setRotation}
          onScrollRatioChange={(r) => {
            scrollRatioRef.current = r;
          }}
          onOutlineLoaded={setOutline}
          onSearchResults={setSearchHits}
          onCreateHighlightFromSelection={(payload: TextSelectionPayload, color, style = 'highlight') => {
            if (!ensurePersonalCopyBeforeWrite()) return;
            handleCreateAnnotation({
              pageNumber: payload.pageNumber,
              kind: 'highlight',
              style,
              color,
              selectedText: payload.selectedText,
              anchor: payload.rect
                ? { rects: [payload.rect], quote: payload.selectedText }
                : { quote: payload.selectedText },
            });
            toast.success(
              style === 'underline'
                ? 'Trecho sublinhado!'
                : style === 'strikethrough'
                ? 'Trecho tachado!'
                : 'Marcação salva!'
            );
          }}
          onCreateNoteFromSelection={(payload) => {
            if (!ensurePersonalCopyBeforeWrite()) return;
            setPendingNoteDraft({
              pageNumber: payload.pageNumber,
              selectedText: payload.selectedText,
            });
            handleSelectTab('notes');
          }}
          onCreateConceptFromSelection={(payload) => {
            if (!ensurePersonalCopyBeforeWrite()) return;
            setPendingConceptDraft({
              pageNumber: payload.pageNumber,
              selectedText: payload.selectedText,
            });
            handleSelectTab('notes');
          }}
          onCreateTaskFromSelection={(payload) => {
            if (!user?.uid || !material) return;
            if (!ensurePersonalCopyBeforeWrite()) return;
            StudyTasksService.create({
              userId: user.uid,
              disciplineId,
              materialId: material.id,
              materialName: material.name,
              pageNumber: payload.pageNumber,
              title: `Revisar trecho (pág. ${payload.pageNumber}): ${payload.selectedText.slice(0, 60)}`,
              selectedText: payload.selectedText,
              status: 'todo',
              priority: 'medium',
              energyLevel: 'medium',
            });
            toast.success(`Tarefa criada e ancorada à página ${payload.pageNumber}!`);
          }}
          onSaveFreehandDrawing={(pageNum, strokes) => {
            if (!ensurePersonalCopyBeforeWrite()) return;
            handleCreateAnnotation({
              pageNumber: pageNum,
              kind: 'drawing',
              strokes,
              title: `Desenho livre na página ${pageNum}`,
            });
            toast.success('Desenho salvo na página!');
          }}
          canGoBackPage={pageHistory.length > 0}
          onGoBackPage={handleGoBackPage}
          onExportAnnotatedPdf={handleExportAnnotatedPdf}
          onExportMarkdown={handleExportMarkdown}
          onExportJson={handleExportJson}
          onQuickBookmarkPage={(p) => {
            if (!ensurePersonalCopyBeforeWrite()) return;
            handleCreateAnnotation({
              pageNumber: p,
              kind: 'bookmark',
              bookmarkTag: 'important',
              title: 'Página importante',
            });
            toast.success(`Página ${p} marcada!`);
          }}
          onSavePositionNow={async () => {
            await persistProgressNow();
            toast.success(`Posição salva na página ${currentPage}!`);
          }}
          focusMode={focusMode}
          onExitFocusMode={() => setFocusMode(false)}
        />

        {!focusMode && (
          <StudyRailAndPanels
            activeTab={activeTab}
            onSelectTab={handleSelectTab}
            currentPage={currentPage}
            totalPages={totalPages}
            resumePage={resumePage}
            visitedPages={visitedPages}
            outline={outline}
            searchQuery={searchQuery}
            searchHits={searchHits}
            searchInputRef={searchInputRef}
            onSearchQueryChange={setSearchQuery}
            onJumpToPage={handleChangePage}
            annotations={annotations}
            onCreateAnnotation={handleCreateAnnotation}
            onUpdateAnnotation={handleUpdateAnnotation}
            onDeleteAnnotation={handleDeleteAnnotation}
            onShareAnnotationToClass={handleShareAnnotationToClass}
            pendingNoteDraft={pendingNoteDraft}
            onClearPendingNoteDraft={() => setPendingNoteDraft(null)}
            pendingConceptDraft={pendingConceptDraft}
            onClearPendingConceptDraft={() => setPendingConceptDraft(null)}
            fichamentoText={fichamentoText}
            onFichamentoChange={(nextText) => {
              fichamentoDirtyRef.current = true;
              setFichamentoText(nextText);
            }}
            onSaveFichamento={handleSaveFichamento}
            savingFichamento={savingFichamento}
            studyStatus={studyStatus}
            onChangeStudyStatus={setStudyStatus}
            progressPercent={progressPercent}
            totalFocusedSeconds={totalFocusedSeconds}
            preferences={preferences}
            onUpdatePreferences={handleUpdatePreferences}
            areaHighlightMode={areaHighlightMode}
            onToggleAreaHighlightMode={() => {
              if (!areaHighlightMode && !ensurePersonalCopyBeforeWrite()) return;
              setAreaHighlightMode((v) => !v);
            }}
            areaHighlightColor={areaHighlightColor}
            onChangeAreaHighlightColor={setAreaHighlightColor}
          />
        )}
      </div>
    </div>
  );
};

export default StudyPreviewPage;
