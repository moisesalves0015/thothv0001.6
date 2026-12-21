import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Archive,
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Clock3,
  Columns3,
  Compass,
  Download,
  Filter,
  FolderPlus,
  GitBranch,
  GripVertical,
  LayoutGrid,
  List,
  Loader2,
  Lock,
  Network,
  Pin,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Square,
  StickyNote,
  Tag,
  Trash2,
  Undo2,
  Users,
  X,
} from 'lucide-react';
import { StudySegmentedControl } from '../../../components/study/StudyDesignSystem';
import SpatialNotesCanvas from './SpatialNotesCanvas';
import SharedWorkspaceBar from './SharedWorkspaceBar';
import { toast } from 'sonner';
import { useAuth } from '../../../contexts/AuthContext';
import {
  Discipline,
  DisciplineAssignment,
  DisciplineEvaluation,
  DisciplineLesson,
  DisciplineMaterial,
  StudyNote,
  StudyNoteGroup,
  StudyNoteSourceType,
  StudyNoteStatus,
} from '../../../types';
import { DisciplineService } from '../../../modules/discipline/discipline.service';
import { StudyPreviewService } from '../../../modules/study-preview/study-preview.service';
import {
  exportDisciplineNotesAsMarkdown,
  filterStudyNotes,
  StudyNotesService,
} from '../../../modules/study-notes/study-notes.service';
import StudyNoteEditor, { EditorSaveState } from './StudyNoteEditor';
import {
  NOTE_COLOR_META,
  NOTE_STATUS_META,
  SOURCE_TYPE_LABELS,
  STUDY_NOTE_TEMPLATES,
  SUGGESTED_GROUPS,
} from './study-notes.tokens';

type ViewMode = 'canvas' | 'spatial' | 'list' | 'kanban' | 'calendar' | 'syllabus';
type ListGrouping = 'recent' | 'status' | 'source' | 'group';

const VIEW_PREF_KEY = 'thoth_minhas_notas_view_mode';

/**
 * Toffee Minhas notas — Caderno vivo + Canvas acadêmico privado conectado à ementa da disciplina.
 * Rotas: /disciplinas/:disciplineId/notas (prioridade) e /notas (visão geral multi-disciplinas).
 */
const StudyNotesWorkspacePage: React.FC = () => {
  const { disciplineId } = useParams<{ disciplineId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const isGlobalMode = !disciplineId;

  const [loading, setLoading] = useState(true);
  const [discipline, setDiscipline] = useState<Discipline | null>(null);
  const [lessons, setLessons] = useState<DisciplineLesson[]>([]);
  const [materials, setMaterials] = useState<DisciplineMaterial[]>([]);
  const [assignments, setAssignments] = useState<DisciplineAssignment[]>([]);
  const [evaluations, setEvaluations] = useState<DisciplineEvaluation[]>([]);

  const [notes, setNotes] = useState<StudyNote[]>([]);
  const [groups, setGroups] = useState<StudyNoteGroup[]>([]);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [editorSaveState, setEditorSaveState] = useState<EditorSaveState>('saved');

  // Visualização persistida (no mobile prioriza lista por padrão)
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      const saved = localStorage.getItem(VIEW_PREF_KEY) as ViewMode | null;
      if (
        saved === 'canvas' ||
        saved === 'spatial' ||
        saved === 'list' ||
        saved === 'kanban' ||
        saved === 'calendar' ||
        saved === 'syllabus'
      ) {
        return saved;
      }
    } catch {
      // ignore
    }
    return typeof window !== 'undefined' && window.innerWidth < 768 ? 'list' : 'canvas';
  });
  const [listGrouping, setListGrouping] = useState<ListGrouping>('recent');

  // Pesquisa e filtros combináveis (4 espaços da Central: Entrada, Minhas notas, Revisar, Conexões + extras)
  const [quickSegment, setQuickSegment] = useState<'inbox' | 'all' | 'review' | 'connections' | 'doubts' | 'pinned'>('all');
  const [disciplineFilter, setDisciplineFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [headerOptionsOpen, setHeaderOptionsOpen] = useState(false);
  const [sharedWorkspaceOpen, setSharedWorkspaceOpen] = useState(() =>
    Boolean(searchParams.get('workspaceId'))
  );
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StudyNoteStatus | ''>('');
  const [sourceFilter, setSourceFilter] = useState<StudyNoteSourceType | ''>('');
  const [onlyDoubts, setOnlyDoubts] = useState(false);
  const [onlyDueReview, setOnlyDueReview] = useState(false);
  const [onlyUngrouped, setOnlyUngrouped] = useState(false);
  const [includeArchived, setIncludeArchived] = useState(false);

  // Seleção múltipla em lote (arquivar ou aplicar tag)
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedBulkIds, setSelectedBulkIds] = useState<string[]>([]);
  const [bulkTagInput, setBulkTagInput] = useState('');

  // Grupos e Drag-and-drop acessível
  const [newGroupName, setNewGroupName] = useState('');
  const [showNewGroupForm, setShowNewGroupForm] = useState(false);
  const [draggingNoteId, setDraggingNoteId] = useState<string | null>(null);
  const [dragOverGroupId, setDragOverGroupId] = useState<string | null>(null);
  const [lastMoveUndo, setLastMoveUndo] = useState<{
    noteId: string;
    prevGroupId?: string;
  } | null>(null);

  const autosaveTimerRef = useRef<number | null>(null);

  const changeViewMode = (mode: ViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem(VIEW_PREF_KEY, mode);
    } catch {
      // ignore
    }
  };

  // 1. Carrega disciplina, ementa oficial, grupos e migra notas legadas compatíveis
  useEffect(() => {
    if (!user?.uid) return;
    let mounted = true;

    const loadAll = async () => {
      setLoading(true);
      try {
        if (isGlobalMode) {
          const allNotes = await StudyNotesService.listAllUserNotes(user.uid, {
            includeArchived: true,
          });
          if (!mounted) return;
          setNotes(allNotes);
          setGroups([]);
        } else if (disciplineId) {
          const [disc, ls, mats, asgs, evs, grps] = await Promise.all([
            DisciplineService.getDiscipline(disciplineId).catch(() => null),
            DisciplineService.getLessons(disciplineId).catch(() => []),
            DisciplineService.getMaterials(disciplineId).catch(() => []),
            DisciplineService.getAssignments(disciplineId).catch(() => []),
            DisciplineService.getEvaluations(disciplineId).catch(() => []),
            StudyNotesService.listNoteGroups(disciplineId, user.uid),
          ]);

          const syncedNotes = await StudyNotesService.syncLegacyPersonalNotes(
            disciplineId,
            user.uid,
            disc?.name
          );

          if (!mounted) return;
          setDiscipline(disc);
          setLessons(ls);
          setMaterials(mats);
          setAssignments(asgs as any);
          setEvaluations(evs);
          setGroups(grps);
          setNotes(syncedNotes);

          // Foca nota vinda via deep-link (?itemId=... ou ?noteId=... ou ?materialId=...)
          const paramNoteId = searchParams.get('noteId');
          const paramItemId = searchParams.get('itemId') || searchParams.get('materialId');
          if (paramNoteId) {
            const match = syncedNotes.find((n) => n.id === paramNoteId);
            if (match) setSelectedNoteId(match.id);
          } else if (paramItemId) {
            const match = syncedNotes.find(
              (n) => n.source?.itemId === paramItemId || n.source?.materialId === paramItemId
            );
            if (match) {
              setSelectedNoteId(match.id);
            } else {
              // Cria nota vinculada automaticamente ao item de origem clicado!
              const itemType =
                (searchParams.get('itemType') as StudyNoteSourceType) ||
                (searchParams.get('materialId') ? 'material' : 'lesson');
              const itemTitle = searchParams.get('itemTitle') || 'Conteúdo da disciplina';
              const pageParam = parseInt(searchParams.get('page') || '', 10);
              const created = await StudyNotesService.createNote({
                userId: user.uid,
                disciplineId,
                disciplineName: disc?.name,
                title: itemTitle,
                content: '',
                status: 'to_study',
                color: 'cream',
                tags: [],
                source: {
                  itemId: paramItemId,
                  itemType,
                  itemTitle,
                  ...(itemType === 'material' ? { materialId: paramItemId } : {}),
                  ...(!Number.isNaN(pageParam) ? { pageNumber: pageParam } : {}),
                },
              });
              if (mounted) {
                setNotes((prev) => [created.note, ...prev]);
                setSelectedNoteId(created.note.id);
              }
            }
          }
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    loadAll();
    return () => {
      mounted = false;
    };
  }, [disciplineId, isGlobalMode, user?.uid]);

  // Reconexão offline
  useEffect(() => {
    const onOnline = async () => {
      if (!user?.uid) return;
      const synced = await StudyNotesService.flushOfflineQueue(user.uid);
      if (synced > 0) {
        setEditorSaveState('saved');
        toast.success(`${synced} nota(s) sincronizada(s)!`);
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [user?.uid]);

  const selectedNote = useMemo(
    () => notes.find((n) => n.id === selectedNoteId) || null,
    [notes, selectedNoteId]
  );

  // Criar nova nota (livre, por template ou ligada a item da ementa)
  const handleCreateNote = useCallback(
    async (opts?: {
      title?: string;
      content?: string;
      color?: StudyNote['color'];
      tags?: string[];
      groupId?: string;
      source?: StudyNote['source'];
    }) => {
      if (!user?.uid) return;
      const targetDisciplineId = disciplineId || 'geral';
      const res = await StudyNotesService.createNote({
        userId: user.uid,
        disciplineId: targetDisciplineId,
        disciplineName: discipline?.name || (isGlobalMode ? 'Geral' : undefined),
        title: opts?.title || 'Nova nota de estudo',
        content: opts?.content || '',
        status: 'to_study',
        color: opts?.color || 'cream',
        tags: opts?.tags || [],
        groupId: opts?.groupId || '',
        source: opts?.source,
      });
      setNotes((prev) => [res.note, ...prev]);
      setSelectedNoteId(res.note.id);
      setEditorSaveState(res.synced ? 'saved' : 'local');
    },
    [user?.uid, disciplineId, discipline?.name, isGlobalMode]
  );

  // Atalho N para criar nota (somente fora de input/textarea)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditable) return;
      if (e.key.toLowerCase() === 'n' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleCreateNote();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleCreateNote]);

  // Edição com autosave com debounce (700ms)
  const handleUpdateSelectedNote = (patch: Partial<StudyNote>) => {
    if (!selectedNote || !user?.uid) return;
    const noteId = selectedNote.id;
    const discId = selectedNote.disciplineId;
    const now = Date.now();

    setNotes((prev) =>
      prev.map((n) => (n.id === noteId ? { ...n, ...patch, updatedAt: now } : n))
    );
    setEditorSaveState('saving');

    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = window.setTimeout(async () => {
      const res = await StudyNotesService.updateNote(user.uid, discId, noteId, patch);
      setEditorSaveState(res.synced ? 'saved' : 'local');
    }, 700);
  };

  const handleManualSave = async () => {
    if (!selectedNote || !user?.uid) return;
    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    setEditorSaveState('saving');
    const res = await StudyNotesService.updateNote(
      user.uid,
      selectedNote.disciplineId,
      selectedNote.id,
      {
        title: selectedNote.title,
        content: selectedNote.content,
        status: selectedNote.status,
        color: selectedNote.color,
        tags: selectedNote.tags,
        groupId: selectedNote.groupId,
        isPinned: selectedNote.isPinned,
        reviewAt: selectedNote.reviewAt,
      }
    );
    setEditorSaveState(res.synced ? 'saved' : 'local');
    toast.success(res.synced ? 'Nota salva!' : 'Salvo localmente (sincronizará ao reconectar).');
  };

  const handleMoveNoteToGroup = async (noteId: string, nextGroupId: string) => {
    if (!user?.uid) return;
    const target = notes.find((n) => n.id === noteId);
    if (!target || (target.groupId || '') === nextGroupId) return;

    setLastMoveUndo({ noteId, prevGroupId: target.groupId || '' });
    setNotes((prev) =>
      prev.map((n) => (n.id === noteId ? { ...n, groupId: nextGroupId, updatedAt: Date.now() } : n))
    );
    await StudyNotesService.updateNotePosition(
      user.uid,
      target.disciplineId,
      noteId,
      nextGroupId,
      0
    );
  };

  const handleUndoLastMove = async () => {
    if (!lastMoveUndo || !user?.uid) return;
    const { noteId, prevGroupId } = lastMoveUndo;
    const target = notes.find((n) => n.id === noteId);
    if (!target) return;
    setNotes((prev) =>
      prev.map((n) => (n.id === noteId ? { ...n, groupId: prevGroupId || '' } : n))
    );
    await StudyNotesService.updateNotePosition(
      user.uid,
      target.disciplineId,
      noteId,
      prevGroupId || '',
      0
    );
    setLastMoveUndo(null);
    toast.success('Movimentação desfeita.');
  };

  const handleCreateGroup = async (title: string) => {
    const clean = title.trim();
    if (!clean || !user?.uid || !disciplineId) return;
    const res = await StudyNotesService.createNoteGroup({
      userId: user.uid,
      disciplineId,
      title: clean,
      position: groups.length,
    });
    setGroups((prev) => [...prev, res.group]);
    setNewGroupName('');
    setShowNewGroupForm(false);
  };

  const handleOpenSource = (note: StudyNote) => {
    if (note.source?.materialId && note.disciplineId) {
      navigate(`/disciplinas/${note.disciplineId}/estudar/${note.source.materialId}`);
      return;
    }
    if (note.disciplineId && note.disciplineId !== 'geral') {
      navigate(`/disciplinas/${note.disciplineId}`);
    }
  };

  const handleExportAll = () => {
    const md = exportDisciplineNotesAsMarkdown(discipline?.name || 'Todas as disciplinas', filteredNotes);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `minhas_notas_${(discipline?.code || 'thoth').toLowerCase()}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 3000);
    toast.success('Notas exportadas em Markdown!');
  };

  const availableDisciplines = useMemo(() => {
    const map = new Map<string, string>();
    notes.forEach((n) => {
      if (n.disciplineId && n.disciplineId !== 'geral') {
        map.set(n.disciplineId, n.disciplineName || n.disciplineId);
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [notes]);

  const toggleBulkId = (noteId: string) => {
    setSelectedBulkIds((prev) =>
      prev.includes(noteId) ? prev.filter((id) => id !== noteId) : [...prev, noteId]
    );
  };

  const handleBulkArchive = async () => {
    if (!user?.uid || selectedBulkIds.length === 0) return;
    const targets = notes.filter((n) => selectedBulkIds.includes(n.id));
    setNotes((prev) =>
      prev.map((n) => (selectedBulkIds.includes(n.id) ? { ...n, isArchived: true } : n))
    );
    await Promise.all(
      targets.map((n) =>
        StudyNotesService.updateNote(user.uid, n.disciplineId, n.id, { isArchived: true })
      )
    );
    toast.success(`${targets.length} nota(s) arquivada(s).`);
    setSelectedBulkIds([]);
    setBulkMode(false);
  };

  const handleBulkAddTag = async () => {
    const cleanTag = bulkTagInput.trim().replace(/^#/, '');
    if (!user?.uid || !cleanTag || selectedBulkIds.length === 0) return;
    const targets = notes.filter((n) => selectedBulkIds.includes(n.id));
    setNotes((prev) =>
      prev.map((n) => {
        if (!selectedBulkIds.includes(n.id)) return n;
        const nextTags = Array.from(new Set([...(n.tags || []), cleanTag]));
        return { ...n, tags: nextTags };
      })
    );
    await Promise.all(
      targets.map((n) =>
        StudyNotesService.updateNote(user.uid, n.disciplineId, n.id, {
          tags: Array.from(new Set([...(n.tags || []), cleanTag])),
        })
      )
    );
    toast.success(`Tag #${cleanTag} aplicada em ${targets.length} nota(s).`);
    setBulkTagInput('');
    setSelectedBulkIds([]);
    setBulkMode(false);
  };

  const filteredNotes = useMemo(() => {
    const base = filterStudyNotes(notes, {
      status: statusFilter || undefined,
      sourceType: sourceFilter || undefined,
      onlyDoubts: onlyDoubts || quickSegment === 'doubts',
      onlyDueReview: onlyDueReview || quickSegment === 'review',
      onlyUngrouped,
      includeArchived,
      search: searchQuery,
    });

    const byDiscipline = disciplineFilter
      ? base.filter((n) => n.disciplineId === disciplineFilter)
      : base;

    if (quickSegment === 'inbox') {
      return byDiscipline.filter((n) => !n.groupId && (n.tags || []).length === 0);
    }
    if (quickSegment === 'connections') {
      return byDiscipline.filter(
        (n) =>
          Boolean(n.source?.materialId || n.source?.itemId) ||
          (n.content || '').includes('[[') ||
          (n.tags || []).some((t) =>
            ['apoia', 'contrasta', 'exemplo', 'causa', 'depende', 'conexão', 'conexao'].some((k) =>
              t.toLowerCase().includes(k)
            )
          )
      );
    }
    if (quickSegment === 'pinned') {
      return byDiscipline.filter((n) => n.isPinned);
    }
    return byDiscipline;
  }, [
    notes,
    statusFilter,
    sourceFilter,
    onlyDoubts,
    onlyDueReview,
    onlyUngrouped,
    includeArchived,
    searchQuery,
    quickSegment,
    disciplineFilter,
  ]);

  // Métricas reais de aprendizagem
  const metrics = useMemo(() => {
    const active = notes.filter((n) => !n.isArchived);
    const now = Date.now();
    const toStudy = active.filter((n) => n.status === 'to_study' || n.status === 'in_progress').length;
    const reviewing = active.filter((n) => n.status === 'reviewing').length;
    const mastered = active.filter((n) => n.status === 'mastered').length;
    const doubts = active.filter(
      (n) =>
        n.color === 'rose' ||
        (n.tags || []).some((t) => t.toLowerCase().includes('dúvida') || t.toLowerCase().includes('duvida'))
    ).length;
    const dueReview = active.filter(
      (n) =>
        (typeof n.reviewAt === 'number' && n.reviewAt <= now + 24 * 3600 * 1000) ||
        n.status === 'reviewing'
    ).length;
    const totalSyllabusItems = lessons.length + materials.length + assignments.length + evaluations.length;
    const syllabusCovered = new Set(
      active.map((n) => n.source?.itemId).filter(Boolean)
    ).size;
    const syllabusPct =
      totalSyllabusItems > 0 ? Math.min(100, Math.round((syllabusCovered / totalSyllabusItems) * 100)) : 0;

    return { total: active.length, toStudy, reviewing, mastered, doubts, dueReview, syllabusPct };
  }, [notes, lessons.length, materials.length, assignments.length, evaluations.length]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
      statusFilter ||
      sourceFilter ||
      disciplineFilter ||
      quickSegment !== 'all' ||
      onlyDoubts ||
      onlyDueReview ||
      onlyUngrouped ||
      includeArchived
  );

  const clearFilters = () => {
    setQuickSegment('all');
    setDisciplineFilter('');
    setSearchQuery('');
    setStatusFilter('');
    setSourceFilter('');
    setOnlyDoubts(false);
    setOnlyDueReview(false);
    setOnlyUngrouped(false);
    setIncludeArchived(false);
  };

  // Itens da ementa oficial para a Trilha Personalizada
  const syllabusItems = useMemo(() => {
    const list: Array<{
      id: string;
      type: StudyNoteSourceType;
      title: string;
      subtitle: string;
      materialId?: string;
    }> = [];
    lessons.forEach((l, i) =>
      list.push({
        id: l.id,
        type: 'lesson',
        title: l.title,
        subtitle: `Aula ${String(i + 1).padStart(2, '0')} · ${l.date || 'Data a definir'}`,
      })
    );
    materials.forEach((m) =>
      list.push({
        id: m.id,
        type: 'material',
        title: m.name,
        subtitle: `${m.type || 'Material'} · ${m.date || 'Disponível'}`,
        materialId: m.id,
      })
    );
    evaluations.forEach((ev) =>
      list.push({
        id: ev.id,
        type: 'evaluation',
        title: ev.title,
        subtitle: `Avaliação · ${ev.date || 'A definir'}`,
      })
    );
    assignments.forEach((a) =>
      list.push({
        id: a.id,
        type: 'assignment',
        title: a.title,
        subtitle: `Trabalho · ${a.dueDate || 'Sem prazo'}`,
      })
    );
    return list;
  }, [lessons, materials, evaluations, assignments]);

  const renderCanvasCard = (note: StudyNote) => {
    const colorMeta = NOTE_COLOR_META[note.color || 'cream'];
    const statusMeta = NOTE_STATUS_META[note.status || 'to_study'];
    const isSelected = selectedNoteId === note.id;
    const isBulkSelected = selectedBulkIds.includes(note.id);

    return (
      <article
        key={note.id}
        draggable={!bulkMode}
        onDragStart={(e) => {
          if (bulkMode) return;
          setDraggingNoteId(note.id);
          e.dataTransfer.effectAllowed = 'move';
        }}
        onDragEnd={() => {
          setDraggingNoteId(null);
          setDragOverGroupId(null);
        }}
        onClick={() => {
          if (bulkMode) {
            toggleBulkId(note.id);
          } else {
            setSelectedNoteId(note.id);
          }
        }}
        className={`relative rounded-2xl border p-3.5 transition-all cursor-pointer select-none shadow-[0_4px_14px_-4px_rgba(15,23,42,0.12)] hover:shadow-[0_10px_22px_-6px_rgba(15,23,42,0.18)] ${
          colorMeta.cardBg
        } ${colorMeta.cardBorder} ${
          isBulkSelected || isSelected ? 'ring-2 ring-[#006c55] dark:ring-emerald-400' : ''
        } ${draggingNoteId === note.id ? 'opacity-50' : ''}`}
      >
        {/* Fita adesiva discreta no topo do cartão */}
        <div
          className={`absolute -top-1.5 left-1/2 -translate-x-1/2 w-10 h-2.5 rounded-sm ${colorMeta.tapeBg} pointer-events-none`}
          aria-hidden="true"
        />

        {/* Cabeçalho com handle de arraste + status + pin */}
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 min-w-0">
            {bulkMode ? (
              <span className="text-[#006c55] dark:text-emerald-400 shrink-0">
                {isBulkSelected ? <CheckSquare size={15} /> : <Square size={15} className="text-slate-400" />}
              </span>
            ) : null}
            <span
              title="Arraste pelo ícone para mover de grupo"
              className="text-slate-400 cursor-grab active:cursor-grabbing shrink-0"
            >
              <GripVertical size={13} />
            </span>
            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold truncate ${statusMeta.badgeClass}`}>
              {statusMeta.label}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {note.isPinned && <Pin size={12} className="text-[#006c55] dark:text-emerald-400" />}
            {note.reviewAt && (
              <span title="Revisão agendada" className="text-amber-600 dark:text-amber-400">
                <Clock3 size={12} />
              </span>
            )}
          </div>
        </div>

        <h3 className="text-[13.5px] font-bold text-slate-900 dark:text-white leading-snug line-clamp-2">
          {note.title || 'Nota sem título'}
        </h3>

        {note.content && (
          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-4 whitespace-pre-line">
            {note.content}
          </p>
        )}

        {/* Origem acadêmica (explicita "Sem fonte vinculada" quando nota livre) */}
        <div className="mt-2.5 pt-2 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2">
          {note.source?.itemTitle ? (
            <span className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 truncate inline-flex items-center gap-1">
              <BookOpen size={11} className="text-[#006c55] dark:text-emerald-400 shrink-0" />
              <span className="truncate">
                {note.source.itemTitle}
                {note.source.pageNumber ? ` · Pág. ${note.source.pageNumber}` : ''}
              </span>
            </span>
          ) : (
            <span className="text-[10.5px] text-slate-400 dark:text-slate-500">
              Sem fonte vinculada
            </span>
          )}
        </div>

        {/* Tags + Alternativa acessível para mover grupo sem drag */}
        <div className="mt-2 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex flex-wrap gap-1 min-w-0">
            {(note.tags || []).slice(0, 3).map((t) => (
              <span
                key={t}
                className="px-1.5 py-0.5 rounded bg-black/[0.05] dark:bg-white/10 text-[10px] font-semibold text-slate-600 dark:text-slate-300"
              >
                #{t}
              </span>
            ))}
          </div>

          {groups.length > 0 && (
            <select
              aria-label={`Mover nota ${note.title} para grupo`}
              value={note.groupId || ''}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => handleMoveNoteToGroup(note.id, e.target.value)}
              className="h-6 px-1.5 rounded-md bg-white/75 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-[10px] font-semibold text-slate-600 dark:text-slate-300 outline-none"
            >
              <option value="">Geral</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </select>
          )}
        </div>
      </article>
    );
  };

  if (loading) {
    return (
      <div
        className="w-full min-h-[100dvh] bg-[#F7F6F2] dark:bg-[#0D1117] flex flex-col items-center justify-center gap-3 text-slate-500"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <Loader2 size={26} className="animate-spin text-[#006c55] dark:text-emerald-400" />
        <p className="text-xs font-medium">Preparando seu caderno privado de notas...</p>
      </div>
    );
  }

  return (
    <div
      className="w-full min-h-[100dvh] flex flex-col bg-[#F7F6F2] dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
      style={{
        backgroundImage:
          'radial-gradient(rgba(15, 23, 42, 0.06) 1px, transparent 1px)',
        backgroundSize: '20px 20px',
      }}
    >
      {/* CABEÇALHO SINGELO E EXPANSÍVEL DA PÁGINA MINHAS NOTAS (COM SAFE AREA IPHONE) */}
      <header
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 0.5rem)' }}
        className="sticky top-0 z-30 bg-white dark:bg-[#141821] border-b border-black/[0.07] dark:border-white/[0.08] px-3 sm:px-6 pb-2.5"
      >
        <div className="max-w-[1440px] mx-auto flex flex-col gap-2.5">
          {/* Linha única limpa e minimalista */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() =>
                  navigate(disciplineId ? `/disciplinas/${disciplineId}` : '/disciplinas')
                }
                aria-label="Voltar para a disciplina"
                className="w-9 h-9 rounded-xl bg-[#F5F5F7] dark:bg-white/[0.06] hover:bg-[#EBEBEF] dark:hover:bg-white/[0.1] text-slate-700 dark:text-slate-200 inline-flex items-center justify-center shrink-0"
              >
                <ArrowLeft size={15} strokeWidth={1.8} />
              </button>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h1 className="text-[15.5px] sm:text-[17px] font-semibold tracking-[-0.015em] text-slate-900 dark:text-white truncate">
                    {isGlobalMode ? 'Minhas notas' : discipline?.name || 'Minhas notas'}
                  </h1>
                  <Lock size={11.5} className="text-[#006c55] dark:text-emerald-400 shrink-0" aria-label="Privado" />
                </div>
                <p className="text-[10.5px] text-slate-400 dark:text-slate-500 truncate">
                  {metrics.total} nota(s) · Seu espaço privado de estudo
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setHeaderOptionsOpen((v) => !v)}
                aria-expanded={headerOptionsOpen}
                aria-label="Expandir ou recolher opções de notas"
                className={`h-9 px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                  headerOptionsOpen || hasActiveFilters || bulkMode
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                    : 'bg-[#F5F5F7] dark:bg-white/[0.06] border-black/[0.06] dark:border-white/[0.09] text-slate-700 dark:text-slate-200 hover:bg-[#EBEBEF]'
                }`}
              >
                <SlidersHorizontal size={13.5} strokeWidth={1.7} />
                <span className="hidden sm:inline">Opções</span>
                {hasActiveFilters && !headerOptionsOpen && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#006c55] dark:bg-emerald-400" />
                )}
              </button>

              <button
                type="button"
                onClick={() => handleCreateNote()}
                className="h-9 px-3 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
              >
                <Plus size={15} />
                <span>Nova nota</span>
              </button>
            </div>
          </div>

          {/* Painel expansível sob demanda: aparece quando o estudante abre Opções e some ao recolher */}
          {(headerOptionsOpen || bulkMode) && (
            <div className="pt-2 border-t border-black/[0.05] dark:border-white/[0.07] space-y-2.5">
              {/* Espaços + Visualização + Ações rápidas */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <StudySegmentedControl
                  ariaLabel="Espaços da Central Minhas Notas"
                  value={quickSegment}
                  onChange={setQuickSegment}
                  options={[
                    {
                      value: 'inbox',
                      label: 'Entrada',
                      count: notes.filter((n) => !n.isArchived && !n.groupId && (n.tags || []).length === 0).length,
                    },
                    { value: 'all', label: 'Minhas notas', count: metrics.total },
                    { value: 'review', label: 'Revisar', count: metrics.dueReview },
                    { value: 'connections', label: 'Conexões' },
                    { value: 'doubts', label: 'Dúvidas', count: metrics.doubts },
                    {
                      value: 'pinned',
                      label: 'Fixadas',
                      count: notes.filter((n) => !n.isArchived && n.isPinned).length,
                    },
                  ]}
                />

                <div className="flex items-center gap-1.5 flex-wrap">
                  <div
                    role="group"
                    aria-label="Modo de visualização"
                    className="inline-flex items-center p-0.5 rounded-xl bg-[#F5F5F7] dark:bg-white/[0.06] border border-black/[0.05] dark:border-white/10"
                  >
                    {[
                      { id: 'canvas' as ViewMode, label: 'Canvas', icon: LayoutGrid },
                      { id: 'spatial' as ViewMode, label: 'Mapa', icon: Network },
                      { id: 'list' as ViewMode, label: 'Lista', icon: List },
                      { id: 'kanban' as ViewMode, label: 'Kanban', icon: Columns3 },
                      { id: 'calendar' as ViewMode, label: 'Calendário', icon: Calendar },
                      ...(!isGlobalMode
                        ? [{ id: 'syllabus' as ViewMode, label: 'Ementa', icon: GitBranch }]
                        : []),
                    ].map((opt) => {
                      const Icon = opt.icon;
                      const active = viewMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => changeViewMode(opt.id)}
                          className={`h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 transition-all ${
                            active
                              ? 'bg-white dark:bg-[#1E2431] text-[#006c55] dark:text-emerald-300 shadow-xs'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
                          }`}
                        >
                          <Icon size={13} />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setOnlyDueReview((v) => !v)}
                    aria-pressed={onlyDueReview}
                    className={`h-8 px-2.5 rounded-xl border text-[11.5px] font-medium inline-flex items-center gap-1 ${
                      onlyDueReview
                        ? 'bg-amber-500 border-amber-500 text-white'
                        : 'bg-white dark:bg-white/[0.06] border-black/[0.07] dark:border-white/10 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Clock3 size={13} />
                    <span>Revisar agora</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSharedWorkspaceOpen((v) => !v)}
                    aria-pressed={sharedWorkspaceOpen}
                    className={`h-8 px-2.5 rounded-xl border text-[11.5px] font-medium inline-flex items-center gap-1 ${
                      sharedWorkspaceOpen
                        ? 'bg-[#006c55] border-[#006c55] text-white'
                        : 'bg-white dark:bg-white/[0.06] border-black/[0.07] dark:border-white/10 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Users size={13} />
                    <span>Compartilhado</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate('/estudos')}
                    title="Abrir Assistente de Estudos"
                    className="h-8 px-2.5 rounded-xl bg-white dark:bg-white/[0.06] border border-black/[0.07] dark:border-white/10 text-slate-700 dark:text-slate-200 text-[11.5px] font-medium inline-flex items-center gap-1"
                  >
                    <Compass size={13} className="text-[#006c55] dark:text-emerald-400" />
                    <span>Assistente</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setBulkMode((v) => !v);
                      setSelectedBulkIds([]);
                    }}
                    aria-pressed={bulkMode}
                    className={`h-8 px-2.5 rounded-xl border text-[11.5px] font-medium inline-flex items-center gap-1 ${
                      bulkMode
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                        : 'bg-white dark:bg-white/[0.06] border-black/[0.07] dark:border-white/10 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <CheckSquare size={13} />
                    <span>Selecionar</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportAll}
                    title="Exportar todas as notas em Markdown"
                    aria-label="Exportar todas as notas"
                    className="w-8 h-8 rounded-xl bg-white dark:bg-white/[0.06] border border-black/[0.07] dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] flex items-center justify-center"
                  >
                    <Download size={13.5} />
                  </button>
                </div>
              </div>

              {isGlobalMode && availableDisciplines.length > 0 && (
                <select
                  aria-label="Filtrar por disciplina"
                  value={disciplineFilter}
                  onChange={(e) => setDisciplineFilter(e.target.value)}
                  className="h-9 px-3 rounded-xl bg-[#F5F5F7] dark:bg-white/[0.06] border border-black/[0.07] dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 outline-none focus:border-[#006c55]"
                >
                  <option value="">Todas as disciplinas</option>
                  {availableDisciplines.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              )}

              {bulkMode && (
                <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-500/30">
                  <span className="text-xs font-semibold text-emerald-950 dark:text-emerald-100">
                    {selectedBulkIds.length} selecionada(s)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedBulkIds(
                        selectedBulkIds.length === filteredNotes.length
                          ? []
                          : filteredNotes.map((n) => n.id)
                      )
                    }
                    className="h-7 px-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                  >
                    {selectedBulkIds.length === filteredNotes.length ? 'Limpar seleção' : 'Selecionar visíveis'}
                  </button>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={bulkTagInput}
                      onChange={(e) => setBulkTagInput(e.target.value)}
                      placeholder="Tag em lote..."
                      className="h-7 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-[16px] sm:text-[11px] outline-none"
                    />
                    <button
                      type="button"
                      disabled={!bulkTagInput.trim() || selectedBulkIds.length === 0}
                      onClick={handleBulkAddTag}
                      className="h-7 px-2.5 rounded-lg bg-[#006c55] text-white text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-40"
                    >
                      <Tag size={11} />
                      <span>Aplicar tag</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={selectedBulkIds.length === 0}
                    onClick={handleBulkArchive}
                    className="h-7 px-2.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-40 ml-auto"
                  >
                    <Archive size={11} />
                    <span>Arquivar selecionadas</span>
                  </button>
                </div>
              )}

              {/* Busca + Filtros avançados */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-1 max-w-md">
                  <div className="relative flex-1">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Buscar por título, texto, tag, aula ou material..."
                      aria-label="Pesquisar nas minhas notas"
                      className="w-full h-9 pl-8 pr-3 rounded-xl bg-[#F5F5F7] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/10 text-[16px] sm:text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setFiltersOpen((v) => !v)}
                    aria-expanded={filtersOpen}
                    className={`h-9 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 shrink-0 ${
                      filtersOpen || hasActiveFilters
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                        : 'bg-white dark:bg-white/[0.06] border-black/[0.07] dark:border-white/10 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Filter size={13} />
                    <span>Filtros</span>
                  </button>
                </div>

                {/* Resumo real compacto (sem placar competitivo) */}
                <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500 dark:text-slate-400 overflow-x-auto no-scrollbar">
                  <span><strong className="text-slate-800 dark:text-white tabular-nums">{metrics.total}</strong> notas</span>
                  <span>·</span>
                  <span><strong className="text-sky-600 dark:text-sky-400 tabular-nums">{metrics.toStudy}</strong> a estudar</span>
                  <span>·</span>
                  <span><strong className="text-amber-600 dark:text-amber-400 tabular-nums">{metrics.reviewing}</strong> revisando</span>
                  <span>·</span>
                  <span><strong className="text-[#006c55] dark:text-emerald-400 tabular-nums">{metrics.mastered}</strong> dominado</span>
                  {metrics.doubts > 0 && (
                    <>
                      <span>·</span>
                      <span><strong className="text-rose-600 dark:text-rose-400 tabular-nums">{metrics.doubts}</strong> dúvidas</span>
                    </>
                  )}
                  {!isGlobalMode && (
                    <>
                      <span>·</span>
                      <span>Ementa <strong className="text-[#006c55] dark:text-emerald-400 tabular-nums">{metrics.syllabusPct}%</strong></span>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Barra retrátil de filtros combináveis */}
          {filtersOpen && (
            <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap items-center gap-2">
              <select
                aria-label="Filtrar por status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-xs font-semibold"
              >
                <option value="">Todos os status</option>
                {(Object.keys(NOTE_STATUS_META) as StudyNoteStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {NOTE_STATUS_META[st].label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por origem"
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value as any)}
                className="h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-xs font-semibold"
              >
                <option value="">Todas as origens</option>
                {(Object.keys(SOURCE_TYPE_LABELS) as StudyNoteSourceType[]).map((src) => (
                  <option key={src} value={src}>
                    {SOURCE_TYPE_LABELS[src]}
                  </option>
                ))}
              </select>

              <button
                type="button"
                aria-pressed={onlyDoubts}
                onClick={() => setOnlyDoubts((v) => !v)}
                className={`h-8 px-2.5 rounded-lg border text-xs font-semibold ${
                  onlyDoubts
                    ? 'bg-rose-500 border-rose-500 text-white'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-white/10'
                }`}
              >
                Só dúvidas
              </button>

              <button
                type="button"
                aria-pressed={onlyUngrouped}
                onClick={() => setOnlyUngrouped((v) => !v)}
                className={`h-8 px-2.5 rounded-lg border text-xs font-semibold ${
                  onlyUngrouped
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-white/10'
                }`}
              >
                Sem grupo
              </button>

              <button
                type="button"
                aria-pressed={includeArchived}
                onClick={() => setIncludeArchived((v) => !v)}
                className={`h-8 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 ${
                  includeArchived
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-white/10'
                }`}
              >
                <Archive size={12} />
                <span>Arquivadas</span>
              </button>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="h-8 px-2.5 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline inline-flex items-center gap-1"
                >
                  <X size={12} />
                  <span>Limpar filtros</span>
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      {/* CORPO PRINCIPAL: WORKSPACE + EDITOR LATERAL AMPLO */}
      <div className="flex-1 min-h-0 flex overflow-hidden max-w-[1440px] w-full mx-auto">
        <main className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* N38 & N42: Espaço Compartilhado e Presença Temporária (100% oculto em notas privadas!) */}
          {sharedWorkspaceOpen && user?.uid && (
            <SharedWorkspaceBar
              userId={user.uid}
              userName={user.displayName || user.email || 'Estudante'}
              disciplineId={disciplineId}
              initialWorkspaceId={searchParams.get('workspaceId')}
              onClose={() => setSharedWorkspaceOpen(false)}
            />
          )}

          {/* Barra de desfazer movimentação no Canvas */}
          {lastMoveUndo && (
            <div className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold flex items-center justify-between gap-2">
              <span>Nota movida para outro grupo.</span>
              <button
                type="button"
                onClick={handleUndoLastMove}
                className="inline-flex items-center gap-1 underline"
              >
                <Undo2 size={13} />
                <span>Desfazer</span>
              </button>
            </div>
          )}

          {/* EMPTY STATE ACOLHEDOR QUANDO AINDA NÃO HÁ NOTAS */}
          {notes.length === 0 && viewMode !== 'syllabus' ? (
            <div className="max-w-xl mx-auto my-10 p-6 sm:p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 shadow-sm text-center space-y-5">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-400 flex items-center justify-center mx-auto">
                <StickyNote size={24} />
              </div>
              <div className="space-y-2">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Seu caderno privado de estudo
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Este é o seu espaço para transformar a ementa em conhecimento. Crie uma nota a partir de uma aula, material, aviso ou lembrete.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCreateNote()}
                  className="h-10 px-4 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Plus size={15} />
                  <span>Criar minha primeira nota</span>
                </button>
                {!isGlobalMode && (
                  <button
                    type="button"
                    onClick={() => changeViewMode('syllabus')}
                    className="h-10 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <GitBranch size={14} />
                    <span>Ver ementa</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const tpl = STUDY_NOTE_TEMPLATES[0];
                    handleCreateNote({
                      title: `${tpl.titlePrefix}${discipline?.name || 'Estudo'}`,
                      content: tpl.body,
                      color: tpl.color,
                      tags: tpl.defaultTags,
                    });
                  }}
                  className="h-10 px-4 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-900 dark:text-amber-200 border border-amber-200/80 dark:border-amber-500/30 text-xs font-semibold"
                >
                  Usar um template
                </button>
              </div>
            </div>
          ) : viewMode === 'syllabus' ? (
            /* VISÃO 3: TRILHA DA EMENTA PERSONALIZADA */
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Ementa personalizada da disciplina
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Conteúdos oficiais lado a lado com suas notas e status individuais (100% privado).
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                {syllabusItems.map((item) => {
                  const linkedNotes = notes.filter(
                    (n) => !n.isArchived && (n.source?.itemId === item.id || n.source?.materialId === item.id)
                  );
                  const primaryNote = linkedNotes[0];

                  return (
                    <div
                      key={`${item.type}_${item.id}`}
                      className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/10 text-[10px] font-bold uppercase text-slate-600 dark:text-slate-300">
                            {SOURCE_TYPE_LABELS[item.type]}
                          </span>
                          {primaryNote ? (
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${NOTE_STATUS_META[primaryNote.status].badgeClass}`}>
                              {NOTE_STATUS_META[primaryNote.status].label}
                            </span>
                          ) : (
                            <span className="text-[10.5px] font-medium text-slate-400">
                              Ainda sem nota
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-1 truncate">
                          {item.title}
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{item.subtitle}</p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {item.materialId && disciplineId && (
                          <button
                            type="button"
                            onClick={() => navigate(`/disciplinas/${disciplineId}/estudar/${item.materialId}`)}
                            className="h-8 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <BookOpen size={13} />
                            <span>Estudar</span>
                          </button>
                        )}
                        {primaryNote ? (
                          <button
                            type="button"
                            onClick={() => setSelectedNoteId(primaryNote.id)}
                            className="h-8 px-3 rounded-xl bg-[#006c55] text-white text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <StickyNote size={13} />
                            <span>Abrir nota ({linkedNotes.length})</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              handleCreateNote({
                                title: item.title,
                                source: {
                                  itemId: item.id,
                                  itemType: item.type,
                                  itemTitle: item.title,
                                  ...(item.materialId ? { materialId: item.materialId } : {}),
                                },
                              })
                            }
                            className="h-8 px-3 rounded-xl border border-[#006c55]/40 text-[#006c55] dark:text-emerald-300 hover:bg-[#006c55] hover:text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                          >
                            <Plus size={13} />
                            <span>Anotar</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : viewMode === 'spatial' && user?.uid ? (
            /* VISÃO MAPA ESPACIAL INFINITO */
            <SpatialNotesCanvas
              userId={user.uid}
              scopeKey={disciplineId || 'global'}
              notes={filteredNotes}
              selectedNoteId={selectedNoteId}
              onSelectNote={(id) => setSelectedNoteId(id)}
            />
          ) : viewMode === 'kanban' ? (
            /* VISÃO KANBAN POR ETAPA DE ESTUDO */
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              {(
                [
                  { id: 'to_study', label: 'A estudar' },
                  { id: 'in_progress', label: 'Em andamento' },
                  { id: 'reviewing', label: 'Revisando' },
                  { id: 'mastered', label: 'Dominado' },
                ] as Array<{ id: StudyNoteStatus; label: string }>
              ).map((col) => {
                const colNotes = filteredNotes.filter((n) => (n.status || 'to_study') === col.id);
                return (
                  <div
                    key={col.id}
                    className="rounded-2xl bg-white/85 dark:bg-slate-900/70 border border-black/[0.07] dark:border-white/10 p-3 space-y-2.5 min-h-[260px]"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold text-slate-700 dark:text-slate-200">{col.label}</h3>
                      <span className="px-2 py-0.5 rounded-full bg-[#F5F5F7] dark:bg-white/10 text-[10.5px] font-mono text-slate-500">
                        {colNotes.length}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {colNotes.map((note) => (
                        <div
                          key={note.id}
                          onClick={() => setSelectedNoteId(note.id)}
                          className={`p-3 rounded-xl border bg-white dark:bg-[#1C212C] border-black/[0.07] dark:border-white/10 cursor-pointer space-y-1.5 hover:border-[#006c55]/50 transition-colors ${
                            selectedNoteId === note.id ? 'ring-2 ring-[#006c55]' : ''
                          }`}
                        >
                          <p className="text-[12.5px] font-semibold text-slate-900 dark:text-white line-clamp-2">
                            {note.title || 'Nota sem título'}
                          </p>
                          {note.content && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                              {note.content}
                            </p>
                          )}
                          <div className="flex items-center justify-between pt-1 gap-1">
                            <span className="text-[10px] text-slate-400 truncate">
                              {note.source?.itemTitle || 'Sem fonte vinculada'}
                            </span>
                            <select
                              aria-label={`Mover ${note.title} para etapa`}
                              value={note.status}
                              onClick={(e) => e.stopPropagation()}
                              onChange={async (e) => {
                                const nextStatus = e.target.value as StudyNoteStatus;
                                setNotes((prev) =>
                                  prev.map((x) => (x.id === note.id ? { ...x, status: nextStatus } : x))
                                );
                                if (user?.uid) {
                                  await StudyNotesService.updateNote(user.uid, note.disciplineId, note.id, {
                                    status: nextStatus,
                                  });
                                }
                              }}
                              className="h-6 px-1.5 rounded bg-[#F5F5F7] dark:bg-slate-800 text-[10px] font-medium"
                            >
                              <option value="to_study">A estudar</option>
                              <option value="in_progress">Em andamento</option>
                              <option value="reviewing">Revisando</option>
                              <option value="mastered">Dominado</option>
                            </select>
                          </div>
                        </div>
                      ))}
                      {colNotes.length === 0 && (
                        <p className="text-[11px] text-slate-400 text-center py-6">Nenhuma nota nesta etapa.</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : viewMode === 'calendar' ? (
            /* VISÃO CALENDÁRIO DE REVISÕES E ATUALIZAÇÕES */
            <div className="space-y-3">
              {(() => {
                const dated = [...filteredNotes].sort(
                  (a, b) => (a.reviewAt || a.updatedAt || 0) - (b.reviewAt || b.updatedAt || 0)
                );
                const byDay = new Map<string, StudyNote[]>();
                for (const n of dated) {
                  const ts = n.reviewAt || n.updatedAt || Date.now();
                  const key = new Date(ts).toLocaleDateString('pt-BR', {
                    weekday: 'short',
                    day: '2-digit',
                    month: 'short',
                  });
                  byDay.set(key, [...(byDay.get(key) || []), n]);
                }
                const entries = Array.from(byDay.entries());
                if (entries.length === 0) {
                  return <p className="text-xs text-slate-500 text-center py-10">Nenhuma nota para exibir no calendário.</p>;
                }
                return entries.map(([dayLabel, dayNotes]) => (
                  <div
                    key={dayLabel}
                    className="rounded-2xl bg-white dark:bg-[#141821] border border-black/[0.07] dark:border-white/10 p-3.5 space-y-2"
                  >
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#006c55] dark:text-emerald-400">
                      {dayLabel} ({dayNotes.length})
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {dayNotes.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => setSelectedNoteId(n.id)}
                          className="p-2.5 rounded-xl bg-[#F5F5F7] dark:bg-white/[0.04] hover:border-[#006c55]/40 border border-transparent text-left space-y-1 transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {n.title || 'Nota sem título'}
                            </span>
                            {n.reviewAt && (
                              <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                                Revisão
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {n.source?.itemTitle || 'Sem fonte vinculada'}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                ));
              })()}
            </div>
          ) : viewMode === 'list' ? (
            /* VISÃO 2: MODO LISTA / CADERNO EFICIENTE PARA REVISÃO */
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {filteredNotes.length} nota(s) exibida(s)
                </span>
                <select
                  aria-label="Agrupar lista por"
                  value={listGrouping}
                  onChange={(e) => setListGrouping(e.target.value as ListGrouping)}
                  className="h-8 px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs font-semibold"
                >
                  <option value="recent">Mais recentes</option>
                  <option value="status">Por status de estudo</option>
                  <option value="source">Por tipo de origem</option>
                  <option value="group">Por grupo</option>
                </select>
              </div>

              <div className="space-y-2">
                {filteredNotes.map((note) => {
                  const colorMeta = NOTE_COLOR_META[note.color || 'cream'];
                  const statusMeta = NOTE_STATUS_META[note.status || 'to_study'];
                  return (
                    <article
                      key={note.id}
                      onClick={() => setSelectedNoteId(note.id)}
                      className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        colorMeta.cardBg
                      } ${colorMeta.cardBorder} ${
                        selectedNoteId === note.id ? 'ring-2 ring-[#006c55]' : ''
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`w-2.5 h-2.5 rounded-full ${colorMeta.dotBg}`} />
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${statusMeta.badgeClass}`}>
                            {statusMeta.label}
                          </span>
                          {note.source?.itemTitle && (
                            <span className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                              {SOURCE_TYPE_LABELS[note.source.itemType || 'discipline']} · {note.source.itemTitle}
                            </span>
                          )}
                          {note.isPinned && <Pin size={11.5} className="text-[#006c55]" />}
                        </div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {note.title || 'Nota sem título'}
                        </h3>
                        {note.content && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                            {note.content}
                          </p>
                        )}
                        <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                          {(note.tags || []).map((t) => (
                            <span key={t} className="px-1.5 py-0.5 rounded bg-black/[0.05] dark:bg-white/10 text-[10px] font-semibold">
                              #{t}
                            </span>
                          ))}
                          <span className="text-[10px] text-slate-400 ml-auto">
                            {new Date(note.updatedAt || Date.now()).toLocaleDateString('pt-BR')}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {note.source?.itemTitle && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenSource(note);
                            }}
                            className="h-8 px-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                          >
                            <BookOpen size={12} />
                            <span>Origem</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedNoteId(note.id);
                          }}
                          className="h-8 px-3 rounded-xl bg-[#006c55] text-white text-[11px] font-semibold"
                        >
                          Editar
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ) : (
            /* VISÃO 1: MODO CANVAS ACADÊMICO COM GRUPOS E CARTÕES ADESIVOS */
            <div className="space-y-5">
              {/* Controle de grupos no Canvas */}
              {!isGlobalMode && (
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setShowNewGroupForm((v) => !v)}
                      className="h-8 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#006c55] inline-flex items-center gap-1.5"
                    >
                      <FolderPlus size={14} />
                      <span>Novo grupo</span>
                    </button>

                    {groups.length === 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] text-slate-400">Sugestões:</span>
                        {SUGGESTED_GROUPS.slice(0, 4).map((sg) => (
                          <button
                            key={sg}
                            type="button"
                            onClick={() => handleCreateGroup(sg)}
                            className="h-7 px-2.5 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-dashed border-slate-300 dark:border-white/15 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:border-[#006c55] hover:text-[#006c55]"
                          >
                            + {sg}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {showNewGroupForm && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleCreateGroup(newGroupName);
                  }}
                  className="flex items-center gap-2 max-w-md"
                >
                  <input
                    autoFocus
                    type="text"
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    placeholder="Nome do grupo (ex: Revisar antes da prova)"
                    className="flex-1 h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-[16px] sm:text-xs outline-none focus:border-[#006c55]"
                  />
                  <button
                    type="submit"
                    disabled={!newGroupName.trim()}
                    className="h-9 px-3.5 rounded-xl bg-[#006c55] text-white text-xs font-semibold disabled:opacity-45"
                  >
                    Criar
                  </button>
                </form>
              )}

              {/* Colunas / Seções dos Grupos personalizados */}
              {groups.map((group) => {
                const groupNotes = filteredNotes.filter((n) => n.groupId === group.id);
                const isDragTarget = dragOverGroupId === group.id;
                return (
                  <section
                    key={group.id}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverGroupId(group.id);
                    }}
                    onDragLeave={() => setDragOverGroupId(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (draggingNoteId) handleMoveNoteToGroup(draggingNoteId, group.id);
                      setDragOverGroupId(null);
                    }}
                    className={`rounded-3xl p-4 border transition-colors ${
                      isDragTarget
                        ? 'bg-emerald-50/70 dark:bg-emerald-500/10 border-[#006c55] border-dashed'
                        : 'bg-white/80 dark:bg-slate-900/75 border-slate-200/80 dark:border-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <button
                        type="button"
                        aria-expanded={!group.collapsed}
                        onClick={() => {
                          const next = !group.collapsed;
                          setGroups((prev) =>
                            prev.map((g) => (g.id === group.id ? { ...g, collapsed: next } : g))
                          );
                          if (user?.uid && disciplineId) {
                            StudyNotesService.updateNoteGroup(user.uid, disciplineId, group.id, {
                              collapsed: next,
                            });
                          }
                        }}
                        className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-800 dark:text-slate-100"
                      >
                        {group.collapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
                        <span>{group.title}</span>
                        <span className="px-1.5 py-0.5 rounded-md bg-slate-200/80 dark:bg-white/10 text-[10px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                          {groupNotes.length}
                        </span>
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleCreateNote({ groupId: group.id })}
                          className="h-7 px-2 rounded-lg text-[11px] font-semibold text-[#006c55] dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 inline-flex items-center gap-1"
                        >
                          <Plus size={12} />
                          <span>Nota</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!user?.uid || !disciplineId) return;
                            await StudyNotesService.deleteNoteGroup(user.uid, disciplineId, group.id);
                            setGroups((prev) => prev.filter((g) => g.id !== group.id));
                          }}
                          aria-label={`Remover grupo ${group.title}`}
                          className="w-7 h-7 rounded-lg text-slate-400 hover:text-rose-500 flex items-center justify-center"
                        >
                          <Trash2 size={12.5} />
                        </button>
                      </div>
                    </div>

                    {!group.collapsed && (
                      groupNotes.length === 0 ? (
                        <p className="text-xs text-slate-400 py-3 text-center">
                          Arraste uma nota para cá ou clique em <strong>+ Nota</strong>.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
                          {groupNotes.map(renderCanvasCard)}
                        </div>
                      )
                    )}
                  </section>
                );
              })}

              {/* Notas gerais / sem grupo */}
              <section
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverGroupId('__ungrouped__');
                }}
                onDragLeave={() => setDragOverGroupId(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  if (draggingNoteId) handleMoveNoteToGroup(draggingNoteId, '');
                  setDragOverGroupId(null);
                }}
                className={`rounded-3xl p-1 transition-colors ${
                  dragOverGroupId === '__ungrouped__'
                    ? 'ring-2 ring-dashed ring-[#006c55] bg-emerald-50/40'
                    : ''
                }`}
              >
                {groups.length > 0 && (
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3 px-1">
                    Notas soltas ({filteredNotes.filter((n) => !n.groupId).length})
                  </h2>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {(groups.length > 0
                    ? filteredNotes.filter((n) => !n.groupId)
                    : filteredNotes
                  ).map(renderCanvasCard)}
                </div>
              </section>
            </div>
          )}
        </main>

        {/* EDITOR LATERAL AMPLO (TELA PRÓPRIA NO MOBILE) */}
        {selectedNote && (
          <StudyNoteEditor
            note={selectedNote}
            groups={groups}
            allNotes={notes}
            onSelectLinkedNote={(id) => setSelectedNoteId(id)}
            saveState={editorSaveState}
            onChange={handleUpdateSelectedNote}
            onManualSave={handleManualSave}
            onDuplicate={async () => {
              const dup = await StudyNotesService.duplicateNote(selectedNote);
              setNotes((prev) => [dup.note, ...prev]);
              setSelectedNoteId(dup.note.id);
              toast.success('Nota duplicada!');
            }}
            onArchive={async () => {
              if (!user?.uid) return;
              const nextArchived = !selectedNote.isArchived;
              await StudyNotesService.archiveNote(
                selectedNote.id,
                user.uid,
                selectedNote.disciplineId,
                nextArchived
              );
              setNotes((prev) =>
                prev.map((n) => (n.id === selectedNote.id ? { ...n, isArchived: nextArchived } : n))
              );
              if (nextArchived) setSelectedNoteId(null);
              toast.success(nextArchived ? 'Nota arquivada.' : 'Nota restaurada.');
            }}
            onDelete={async () => {
              if (!user?.uid) return;
              await StudyNotesService.deleteNote(
                selectedNote.id,
                user.uid,
                selectedNote.disciplineId
              );
              setNotes((prev) => prev.filter((n) => n.id !== selectedNote.id));
              setSelectedNoteId(null);
              toast.success('Nota apagada.');
            }}
            onConvertToReviewCard={async () => {
              if (!user?.uid) return;
              await StudyPreviewService.upsertReviewCard({
                userId: user.uid,
                disciplineId: selectedNote.disciplineId,
                materialId: selectedNote.source?.materialId || selectedNote.source?.itemId || selectedNote.id,
                pageNumber: selectedNote.source?.pageNumber || 1,
                kind: 'review',
                title: `Revisar: ${selectedNote.title}`,
                answer: selectedNote.content || 'Revise sua anotação completa.',
                reviewState: 'new',
              });
              toast.success('Cartão de revisão criado no Toffee Study Preview!');
            }}
            onOpenSource={handleOpenSource}
            onClose={() => setSelectedNoteId(null)}
          />
        )}
      </div>
    </div>
  );
};

export default StudyNotesWorkspacePage;
