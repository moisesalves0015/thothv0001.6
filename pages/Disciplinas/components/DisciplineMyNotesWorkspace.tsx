import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Reorder, AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen,
  Calendar as CalendarIcon,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  CornerDownRight,
  FileText,
  Flag,
  GripVertical,
  Heading2,
  HelpCircle,
  List,
  Loader2,
  Lock,
  Maximize2,
  Megaphone,
  Minimize2,
  NotebookPen,
  Plus,
  Quote,
  Search,
  SlidersHorizontal,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  DisciplineAnnouncement,
  DisciplineEvaluation,
  DisciplineFAQ,
  DisciplineLesson,
  DisciplineMaterial,
} from '../../../types';
import { DisciplineService } from '../../../modules/discipline/discipline.service';
import {
  DISCIPLINE_UI,
  DisciplineItemType,
  PersonalNoteSummary,
  PersonalStudyStatus,
} from './discipline-ui.tokens';

interface DisciplineMyNotesWorkspaceProps {
  disciplineId: string;
  userId?: string;
  lessons: DisciplineLesson[];
  assignments: any[];
  evaluations: DisciplineEvaluation[];
  materials: DisciplineMaterial[];
  announcements: DisciplineAnnouncement[];
  faqs: DisciplineFAQ[];
  personalNotesMap: Record<string, PersonalNoteSummary>;
  onNotesMapChange: React.Dispatch<React.SetStateAction<Record<string, PersonalNoteSummary>>>;
}

type OriginFilter =
  | 'all'
  | 'lesson'
  | 'material'
  | 'assignment'
  | 'evaluation'
  | 'faq'
  | 'announcement'
  | 'custom';
type StatusFilter = 'all' | 'priority' | PersonalStudyStatus;

interface EnrichedNoteItem {
  id: string;
  itemType: DisciplineItemType;
  originLabel: string;
  originTitle: string;
  originSub?: string;
  content: string;
  studyStatus?: PersonalStudyStatus;
  priority: 'normal' | 'high';
  pinned: boolean;
  order: number;
  parentNoteId?: string;
  updatedAt?: number;
}

const ORIGIN_META: Record<
  DisciplineItemType,
  { label: string; icon: React.ComponentType<any> }
> = {
  lesson: { label: 'Aula', icon: BookOpen },
  material: { label: 'Livro / Material', icon: FileText },
  assignment: { label: 'Trabalho', icon: Target },
  evaluation: { label: 'Avaliação', icon: CalendarIcon },
  faq: { label: 'Dúvida', icon: HelpCircle },
  announcement: { label: 'Aviso', icon: Megaphone },
  reminder: { label: 'Notificação', icon: Megaphone },
  custom: { label: 'Nota livre', icon: NotebookPen },
};

const STATUS_CHOICES: Array<{ id: PersonalStudyStatus; label: string }> = [
  { id: 'to_study', label: 'A estudar' },
  { id: 'reviewing', label: 'Revisando' },
  { id: 'mastered', label: 'Dominado' },
];

function formatShortDate(ts?: number): string {
  if (!ts) return '';
  return new Date(ts).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

/**
 * Workspace profissional de Notas da Disciplina (estilo Apple Notes / Bear / Craft):
 * - Layout Master-Detail (lista lateral arrastável + canvas editorial profissional)
 * - Painel de filtros retrátil (abre/fecha sob demanda — sem poluição visual)
 * - Modo Foco (expande o editor para 100% da largura, recolhendo a lista lateral)
 * - Barra de formatação rápida (Título, Lista, Checklist, Citação) + autosave silencioso
 * - Gaveta retrátil de Subnotas ("notas das notas") conectada ao rodapé do documento
 */
const DisciplineMyNotesWorkspace: React.FC<DisciplineMyNotesWorkspaceProps> = ({
  disciplineId,
  userId,
  lessons,
  assignments,
  evaluations,
  materials,
  announcements,
  faqs,
  personalNotesMap,
  onNotesMapChange,
}) => {
  const [originFilter, setOriginFilter] = useState<OriginFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Master-Detail & Modo Foco
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [isFocusExpanded, setIsFocusExpanded] = useState(false);
  const [mobileShowEditor, setMobileShowEditor] = useState(false);

  // Estado do editor ativo + autosave
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const autosaveTimerRef = useRef<number | null>(null);

  // Subnotas retráteis ("notas das notas")
  const [subnotesExpanded, setSubnotesExpanded] = useState(false);
  const [subnoteTitle, setSubnoteTitle] = useState('');
  const [subnoteContent, setSubnoteContent] = useState('');
  const [savingSubnote, setSavingSubnote] = useState(false);

  // Mapa de resolução da origem real (Aula, Livro/Material, Trabalho, Avaliação, Aviso, Dúvida)
  const originLookup = useMemo(() => {
    const map: Record<string, { itemType: DisciplineItemType; title: string; sub?: string }> = {};
    lessons.forEach((l, i) => {
      map[l.id] = {
        itemType: 'lesson',
        title: l.title,
        sub: `Aula ${String(i + 1).padStart(2, '0')}${l.date ? ` · ${l.date}` : ''}`,
      };
    });
    materials.forEach((m) => {
      map[m.id] = {
        itemType: 'material',
        title: m.name,
        sub: m.type || 'Livro / PDF',
      };
    });
    assignments.forEach((a) => {
      const due = a.dueDate ? a.dueDate.split('-').reverse().join('/') : '';
      map[a.id] = {
        itemType: 'assignment',
        title: a.title,
        sub: due ? `Prazo ${due}` : 'Entrega',
      };
    });
    evaluations.forEach((ev) => {
      map[ev.id] = {
        itemType: 'evaluation',
        title: ev.title,
        sub: ev.date || 'Avaliação',
      };
    });
    announcements.forEach((ann) => {
      map[ann.id] = {
        itemType: 'announcement',
        title: ann.title || 'Comunicado oficial',
        sub: ann.authorName,
      };
    });
    faqs.forEach((f) => {
      map[f.id] = {
        itemType: 'faq',
        title: f.question,
        sub: 'Dúvida',
      };
    });
    return map;
  }, [lessons, materials, assignments, evaluations, announcements, faqs]);

  const allEnrichedNotes = useMemo<EnrichedNoteItem[]>(() => {
    const list: EnrichedNoteItem[] = [];
    Object.entries(personalNotesMap).forEach(([id, rec]) => {
      if (!rec.hasNote && !rec.studyStatus && !rec.content?.trim() && !rec.title?.trim()) return;
      const resolved = originLookup[id];
      const itemType: DisciplineItemType = resolved?.itemType || rec.itemType || 'custom';
      const meta = ORIGIN_META[itemType] || ORIGIN_META.custom;
      list.push({
        id,
        itemType,
        originLabel: rec.parentNoteId ? 'Subnota' : meta.label,
        originTitle: rec.title || resolved?.title || 'Sem título',
        originSub: resolved?.sub,
        content: rec.content || '',
        studyStatus: rec.studyStatus,
        priority: rec.priority === 'high' ? 'high' : 'normal',
        pinned: Boolean(rec.pinned),
        order: typeof rec.order === 'number' ? rec.order : 999999,
        parentNoteId: rec.parentNoteId,
        updatedAt: rec.updatedAt,
      });
    });

    return list.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority === 'high' ? -1 : 1;
      if (a.order !== b.order) return a.order - b.order;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
  }, [personalNotesMap, originLookup]);

  const rootNotes = useMemo(
    () => allEnrichedNotes.filter((n) => !n.parentNoteId),
    [allEnrichedNotes]
  );

  const subnotesByParent = useMemo(() => {
    const map: Record<string, EnrichedNoteItem[]> = {};
    allEnrichedNotes
      .filter((n) => Boolean(n.parentNoteId))
      .forEach((n) => {
        const pid = n.parentNoteId!;
        if (!map[pid]) map[pid] = [];
        map[pid].push(n);
      });
    return map;
  }, [allEnrichedNotes]);

  const activeFiltersCount =
    (originFilter !== 'all' ? 1 : 0) + (statusFilter !== 'all' ? 1 : 0);

  const filteredRootNotes = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return rootNotes.filter((n) => {
      if (originFilter !== 'all' && n.itemType !== originFilter) return false;
      if (statusFilter === 'priority' && n.priority !== 'high') return false;
      if (
        statusFilter !== 'all' &&
        statusFilter !== 'priority' &&
        n.studyStatus !== statusFilter
      ) {
        return false;
      }
      if (q) {
        const subs = subnotesByParent[n.id] || [];
        const matchesSelf =
          n.originTitle.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q) ||
          n.originLabel.toLowerCase().includes(q);
        const matchesSub = subs.some(
          (s) => s.originTitle.toLowerCase().includes(q) || s.content.toLowerCase().includes(q)
        );
        if (!matchesSelf && !matchesSub) return false;
      }
      return true;
    });
  }, [rootNotes, originFilter, statusFilter, searchTerm, subnotesByParent]);

  // Seleciona automaticamente a primeira nota disponível no desktop
  const selectedNote = useMemo(
    () => rootNotes.find((n) => n.id === selectedNoteId) || filteredRootNotes[0] || null,
    [rootNotes, selectedNoteId, filteredRootNotes]
  );

  // Sincroniza rascunho ao trocar de nota selecionada
  useEffect(() => {
    if (!selectedNote) {
      setDraftTitle('');
      setDraftContent('');
      setSaveState('idle');
      return;
    }
    setSelectedNoteId(selectedNote.id);
    setDraftTitle(selectedNote.originTitle);
    setDraftContent(selectedNote.content);
    setSaveState('idle');
    setSubnotesExpanded((subnotesByParent[selectedNote.id]?.length || 0) > 0);
  }, [selectedNote?.id]);

  // Limpa timer de autosave ao desmontar
  useEffect(() => {
    return () => {
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    };
  }, []);

  const persistActiveNote = async (
    target: EnrichedNoteItem,
    nextTitle: string,
    nextContent: string
  ) => {
    if (!userId) return;
    setSaveState('saving');
    try {
      const updatedAt = await DisciplineService.savePersonalNote(
        disciplineId,
        userId,
        target.id,
        target.itemType,
        nextContent,
        target.studyStatus,
        target.itemType === 'custom'
          ? { title: nextTitle.trim() || 'Nota sem título', priority: target.priority }
          : { priority: target.priority }
      );
      onNotesMapChange((prev) => ({
        ...prev,
        [target.id]: {
          ...prev[target.id],
          ...(target.itemType === 'custom'
            ? { title: nextTitle.trim() || 'Nota sem título' }
            : {}),
          content: nextContent,
          hasNote: nextContent.trim().length > 0,
          updatedAt,
        },
      }));
      setSaveState('saved');
    } catch {
      setSaveState('idle');
      toast.error('Não foi possível salvar a nota.');
    }
  };

  const scheduleAutosave = (nextTitle: string, nextContent: string) => {
    if (!selectedNote) return;
    setSaveState('saving');
    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    const snapshotNote = selectedNote;
    autosaveTimerRef.current = window.setTimeout(() => {
      persistActiveNote(snapshotNote, nextTitle, nextContent);
    }, 850);
  };

  const handleCreateNewNote = async () => {
    if (!userId) return;
    const newId = `custom_${Date.now()}`;
    const initialTitle = 'Nova anotação';
    const updatedAt = Date.now();
    onNotesMapChange((prev) => ({
      ...prev,
      [newId]: {
        itemId: newId,
        itemType: 'custom',
        title: initialTitle,
        content: '',
        hasNote: true,
        studyStatus: 'to_study',
        priority: 'normal',
        order: 0,
        updatedAt,
      },
    }));
    setOriginFilter('all');
    setStatusFilter('all');
    setSearchTerm('');
    setSelectedNoteId(newId);
    setDraftTitle(initialTitle);
    setDraftContent('');
    setMobileShowEditor(true);

    try {
      await DisciplineService.savePersonalNote(
        disciplineId,
        userId,
        newId,
        'custom',
        '',
        'to_study',
        { title: initialTitle, priority: 'normal', order: 0 }
      );
      window.setTimeout(() => textareaRef.current?.focus(), 60);
    } catch {
      toast.error('Erro ao criar nova nota.');
    }
  };

  const handleReorder = (newOrder: EnrichedNoteItem[]) => {
    const orderedIds = newOrder.map((n) => n.id);
    onNotesMapChange((prev) => {
      const next = { ...prev };
      orderedIds.forEach((id, idx) => {
        if (next[id]) next[id] = { ...next[id], order: idx };
      });
      return next;
    });
    if (userId) {
      DisciplineService.savePersonalNotesOrder(disciplineId, userId, orderedIds).catch(() => {});
    }
  };

  const handleTogglePriority = async (note: EnrichedNoteItem) => {
    if (!userId) return;
    const nextPriority: 'normal' | 'high' = note.priority === 'high' ? 'normal' : 'high';
    onNotesMapChange((prev) => ({
      ...prev,
      [note.id]: { ...prev[note.id], priority: nextPriority },
    }));
    try {
      await DisciplineService.savePersonalNote(
        disciplineId,
        userId,
        note.id,
        note.itemType,
        note.id === selectedNote?.id ? draftContent : note.content,
        note.studyStatus,
        { priority: nextPriority }
      );
    } catch {
      toast.error('Erro ao alterar prioridade.');
    }
  };

  const handleChangeStatus = async (note: EnrichedNoteItem, nextStatus: PersonalStudyStatus) => {
    if (!userId) return;
    onNotesMapChange((prev) => ({
      ...prev,
      [note.id]: { ...prev[note.id], studyStatus: nextStatus },
    }));
    try {
      await DisciplineService.savePersonalNote(
        disciplineId,
        userId,
        note.id,
        note.itemType,
        note.id === selectedNote?.id ? draftContent : note.content,
        nextStatus
      );
    } catch {
      toast.error('Erro ao atualizar status.');
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    if (!userId) return;
    try {
      await DisciplineService.deletePersonalNote(disciplineId, userId, noteId);
      onNotesMapChange((prev) => {
        const next = { ...prev };
        delete next[noteId];
        return next;
      });
      if (selectedNoteId === noteId) {
        setSelectedNoteId(null);
        setMobileShowEditor(false);
      }
      toast.success('Nota removida.');
    } catch {
      toast.error('Erro ao remover nota.');
    }
  };

  const handleCreateSubnote = async (parentId: string) => {
    if (!userId || !subnoteContent.trim() || savingSubnote) return;
    setSavingSubnote(true);
    const newId = `sub_${Date.now()}`;
    const title = subnoteTitle.trim() || 'Nota derivada';
    try {
      const updatedAt = await DisciplineService.savePersonalNote(
        disciplineId,
        userId,
        newId,
        'custom',
        subnoteContent.trim(),
        'to_study',
        { title, parentNoteId: parentId, priority: 'normal' }
      );
      onNotesMapChange((prev) => ({
        ...prev,
        [newId]: {
          itemId: newId,
          itemType: 'custom',
          title,
          content: subnoteContent.trim(),
          hasNote: true,
          studyStatus: 'to_study',
          priority: 'normal',
          parentNoteId: parentId,
          updatedAt,
        },
      }));
      setSubnoteTitle('');
      setSubnoteContent('');
      toast.success('Subnota adicionada!');
    } catch {
      toast.error('Erro ao adicionar subnota.');
    } finally {
      setSavingSubnote(false);
    }
  };

  const insertFormatSnippet = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      const next = draftContent ? `${draftContent}\n${snippet}` : snippet;
      setDraftContent(next);
      scheduleAutosave(draftTitle, next);
      return;
    }
    const start = el.selectionStart ?? draftContent.length;
    const end = el.selectionEnd ?? draftContent.length;
    const prefix = start > 0 && draftContent[start - 1] !== '\n' ? '\n' : '';
    const next = draftContent.slice(0, start) + prefix + snippet + draftContent.slice(end);
    setDraftContent(next);
    scheduleAutosave(draftTitle, next);
    window.setTimeout(() => {
      el.focus();
      const pos = start + prefix.length + snippet.length;
      el.setSelectionRange(pos, pos);
    }, 10);
  };

  const wordCount = useMemo(() => {
    const trimmed = draftContent.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [draftContent]);

  const selectedSubnotes = selectedNote ? subnotesByParent[selectedNote.id] || [] : [];
  const SelectedOriginIcon = selectedNote
    ? (ORIGIN_META[selectedNote.itemType] || ORIGIN_META.custom).icon
    : NotebookPen;

  return (
    <section
      aria-label="Workspace profissional de Minhas Notas"
      className={`${DISCIPLINE_UI.SECTION_SHELL} min-h-[560px] lg:h-[640px] flex flex-col lg:flex-row overflow-hidden animate-in fade-in duration-300`}
    >
      {/* ================================================================= */}
      {/* PAINEL ESQUERDO (SIDEBAR DE NOTAS — RETRÁTIL NO MODO FOCO)        */}
      {/* ================================================================= */}
      {!isFocusExpanded && (
        <aside
          className={`w-full lg:w-[310px] shrink-0 flex flex-col border-b lg:border-b-0 lg:border-r border-slate-200/65 dark:border-white/[0.08] bg-white/45 dark:bg-slate-950/25 ${
            mobileShowEditor ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Topo compacto: Busca + Botão Filtros retrátil + Nova nota */}
          <div className="p-3 border-b border-slate-200/60 dark:border-white/[0.07] space-y-2 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Lock size={12} className="text-[#006c55] dark:text-emerald-400 shrink-0" />
                <span className="text-[12px] font-semibold text-slate-900 dark:text-white truncate">
                  Minhas notas
                </span>
                <span className="text-[10.5px] font-semibold text-slate-400 tabular-nums">
                  ({rootNotes.length})
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setFiltersOpen((v) => !v)}
                  aria-expanded={filtersOpen}
                  aria-label="Abrir ou fechar filtros"
                  title="Filtros"
                  className={`relative h-8 px-2.5 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1 transition-all ${
                    filtersOpen || activeFiltersCount > 0
                      ? 'bg-slate-900 dark:bg-white border-slate-900 dark:border-white text-white dark:text-slate-900'
                      : 'bg-white/80 dark:bg-slate-800/80 border-slate-200/75 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <SlidersHorizontal size={12.5} />
                  <span>Filtros</span>
                  {activeFiltersCount > 0 && (
                    <span className="text-[9.5px] tabular-nums opacity-85">
                      ({activeFiltersCount})
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleCreateNewNote}
                  aria-label="Criar nova nota"
                  title="Nova nota"
                  className="w-8 h-8 rounded-xl bg-[#006c55] hover:bg-[#005a46] text-white flex items-center justify-center transition-all active:scale-95"
                >
                  <Plus size={15} strokeWidth={2.2} />
                </button>
              </div>
            </div>

            {/* Busca limpa */}
            <div className="relative">
              <Search
                size={13.5}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar em notas e livros..."
                className="w-full h-9 pl-8 pr-8 rounded-xl bg-white/85 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 text-[16px] sm:text-[12.5px] text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-[#006c55]"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  aria-label="Limpar busca"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full text-slate-400 hover:text-slate-700 flex items-center justify-center"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            {/* Painel retrátil de filtros (abre e fecha dinamicamente) */}
            <AnimatePresence initial={false}>
              {filtersOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="overflow-hidden"
                >
                  <div className="pt-2 space-y-2.5 border-t border-slate-200/55 dark:border-white/[0.07]">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                          Origem
                        </span>
                        {activeFiltersCount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setOriginFilter('all');
                              setStatusFilter('all');
                            }}
                            className="text-[10px] font-semibold text-[#006c55] dark:text-emerald-400 hover:underline"
                          >
                            Limpar
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {(
                          [
                            { id: 'all', label: 'Todas' },
                            { id: 'lesson', label: 'Aulas' },
                            { id: 'material', label: 'Livros' },
                            { id: 'assignment', label: 'Trabalhos' },
                            { id: 'evaluation', label: 'Avaliações' },
                            { id: 'faq', label: 'Dúvidas' },
                            { id: 'announcement', label: 'Avisos' },
                            { id: 'custom', label: 'Livres' },
                          ] as Array<{ id: OriginFilter; label: string }>
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setOriginFilter(opt.id)}
                            className={`h-6 px-2 rounded-md text-[10.5px] font-semibold transition-colors ${
                              originFilter === opt.id
                                ? 'bg-[#006c55] text-white'
                                : 'bg-slate-100/90 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-slate-400 block mb-1">
                        Status
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {(
                          [
                            { id: 'all', label: 'Todos' },
                            { id: 'priority', label: 'Prioritárias' },
                            { id: 'to_study', label: 'A estudar' },
                            { id: 'reviewing', label: 'Revisando' },
                            { id: 'mastered', label: 'Dominado' },
                          ] as Array<{ id: StatusFilter; label: string }>
                        ).map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => setStatusFilter(st.id)}
                            className={`h-6 px-2 rounded-md text-[10.5px] font-semibold transition-colors ${
                              statusFilter === st.id
                                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                                : 'bg-slate-100/90 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Lista arrastável de notas estilo Apple Notes */}
          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-2">
            {filteredRootNotes.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-2">
                <NotebookPen size={22} className="mx-auto text-slate-300 dark:text-slate-600" />
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Nenhuma nota encontrada
                </p>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Toque em <strong>+</strong> acima ou faça anotações em aulas, livros e trabalhos no Feed.
                </p>
              </div>
            ) : (
              <Reorder.Group
                axis="y"
                values={filteredRootNotes}
                onReorder={handleReorder}
                className="space-y-1"
              >
                {filteredRootNotes.map((note) => {
                  const isActive = selectedNote?.id === note.id;
                  const subCount = subnotesByParent[note.id]?.length || 0;
                  return (
                    <Reorder.Item
                      key={note.id}
                      value={note}
                      onClick={() => {
                        setSelectedNoteId(note.id);
                        setMobileShowEditor(true);
                      }}
                      className={`group/item rounded-2xl p-2.5 border transition-all cursor-pointer select-none flex items-start gap-2 ${
                        isActive
                          ? 'bg-white dark:bg-slate-800/95 border-[#006c55]/35 dark:border-emerald-400/35 shadow-sm'
                          : 'bg-transparent border-transparent hover:bg-white/65 dark:hover:bg-white/[0.04]'
                      }`}
                    >
                      <div
                        className="mt-0.5 text-slate-300 dark:text-slate-600 group-hover/item:text-slate-500 cursor-grab active:cursor-grabbing shrink-0"
                        title="Arraste para reordenar"
                      >
                        <GripVertical size={13.5} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#006c55] dark:text-emerald-400 truncate">
                            {note.originLabel}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            {note.priority === 'high' && (
                              <Flag size={10} className="text-[#006c55] dark:text-emerald-400" />
                            )}
                            <span className="text-[9.5px] text-slate-400 tabular-nums">
                              {formatShortDate(note.updatedAt)}
                            </span>
                          </div>
                        </div>

                        <h4 className="text-[12.5px] font-semibold text-slate-900 dark:text-white leading-snug line-clamp-1 mt-0.5">
                          {note.originTitle}
                        </h4>

                        <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                          {note.content || 'Comece a escrever...'}
                        </p>

                        {subCount > 0 && (
                          <span className="inline-flex items-center gap-1 text-[9.5px] font-medium text-slate-400 mt-1">
                            <CornerDownRight size={10} />
                            {subCount} {subCount === 1 ? 'subnota' : 'subnotas'}
                          </span>
                        )}
                      </div>
                    </Reorder.Item>
                  );
                })}
              </Reorder.Group>
            )}
          </div>
        </aside>
      )}

      {/* ================================================================= */}
      {/* PAINEL DIREITO (CANVAS EDITORIAL PROFISSIONAL DA NOTA)            */}
      {/* ================================================================= */}
      <div
        className={`flex-1 min-w-0 flex flex-col bg-white/75 dark:bg-slate-900/55 ${
          !mobileShowEditor && !isFocusExpanded ? 'hidden lg:flex' : 'flex'
        }`}
      >
        {!selectedNote ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-slate-500">
              <NotebookPen size={22} />
            </div>
            <div className="space-y-1 max-w-sm">
              <h3 className="text-[15px] font-semibold text-slate-800 dark:text-slate-100">
                Seu caderno da disciplina
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Selecione uma anotação ao lado ou crie uma nova nota livre para organizar seus resumos, fichamentos de livros e revisões.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCreateNewNote}
              className="h-9 px-4 rounded-full bg-[#006c55] hover:bg-[#005a46] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
            >
              <Plus size={14} />
              <span>Criar primeira nota</span>
            </button>
          </div>
        ) : (
          <>
            {/* Barra superior do documento */}
            <div className="px-4 py-2.5 border-b border-slate-200/60 dark:border-white/[0.07] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileShowEditor(false)}
                  aria-label="Voltar para lista de notas"
                  className="lg:hidden w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0"
                >
                  <ChevronLeft size={16} />
                </button>

                <div className="w-7 h-7 rounded-lg bg-slate-100/90 dark:bg-white/[0.06] border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0">
                  <SelectedOriginIcon size={13.5} strokeWidth={1.8} />
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#006c55] dark:text-emerald-400 truncate">
                    <span>{selectedNote.originLabel}</span>
                    {selectedNote.originSub && (
                      <span className="text-slate-400 font-medium normal-case tracking-normal">
                        · {selectedNote.originSub}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Ações do editor: Status + Prioridade + Modo Foco + Excluir */}
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="hidden sm:inline-flex items-center gap-1 text-[10.5px] font-medium text-slate-400 mr-1">
                  {saveState === 'saving' ? (
                    <>
                      <Loader2 size={11} className="animate-spin" />
                      <span>Salvando</span>
                    </>
                  ) : saveState === 'saved' ? (
                    <>
                      <Check size={11} className="text-[#006c55] dark:text-emerald-400" />
                      <span>Salvo</span>
                    </>
                  ) : null}
                </span>

                <button
                  type="button"
                  onClick={() => handleTogglePriority(selectedNote)}
                  title={selectedNote.priority === 'high' ? 'Remover prioridade' : 'Marcar como prioritária'}
                  aria-label="Priorizar nota"
                  className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-colors ${
                    selectedNote.priority === 'high'
                      ? 'bg-[#006c55]/12 border-[#006c55]/35 text-[#006c55] dark:text-emerald-400'
                      : 'bg-white/80 dark:bg-slate-800/80 border-slate-200/70 dark:border-white/10 text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Flag size={13.5} />
                </button>

                <button
                  type="button"
                  onClick={() => setIsFocusExpanded((v) => !v)}
                  title={isFocusExpanded ? 'Mostrar lista de notas' : 'Expandir editor (Modo foco)'}
                  aria-label={isFocusExpanded ? 'Recolher modo foco' : 'Expandir modo foco'}
                  className="hidden lg:flex w-8 h-8 rounded-xl border bg-white/80 dark:bg-slate-800/80 border-slate-200/70 dark:border-white/10 text-slate-500 hover:text-slate-900 dark:hover:text-white items-center justify-center transition-colors"
                >
                  {isFocusExpanded ? <Minimize2 size={13.5} /> : <Maximize2 size={13.5} />}
                </button>

                <button
                  type="button"
                  onClick={() => handleDeleteNote(selectedNote.id)}
                  title="Excluir nota"
                  aria-label="Excluir nota"
                  className="w-8 h-8 rounded-xl border bg-white/80 dark:bg-slate-800/80 border-slate-200/70 dark:border-white/10 text-slate-400 hover:text-rose-500 hover:border-rose-300 flex items-center justify-center transition-colors"
                >
                  <Trash2 size={13.5} />
                </button>
              </div>
            </div>

            {/* Barra secundária enxuta: Status de estudo + Formatação rápida */}
            <div className="px-4 py-2 border-b border-slate-200/50 dark:border-white/[0.06] flex items-center justify-between gap-2 flex-wrap shrink-0 bg-slate-50/40 dark:bg-slate-950/20">
              <div className="flex items-center gap-1">
                {STATUS_CHOICES.map((st) => {
                  const active = selectedNote.studyStatus === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => handleChangeStatus(selectedNote, st.id)}
                      className={`h-6 px-2.5 rounded-md text-[10.5px] font-semibold transition-all ${
                        active
                          ? 'bg-[#006c55] text-white'
                          : 'text-slate-500 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-white/10'
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1">
                {[
                  { icon: Heading2, label: 'Título', snippet: '## ' },
                  { icon: List, label: 'Lista', snippet: '• ' },
                  { icon: CheckSquare, label: 'Checklist', snippet: '[ ] ' },
                  { icon: Quote, label: 'Citação', snippet: '> ' },
                ].map((fmt) => {
                  const Icon = fmt.icon;
                  return (
                    <button
                      key={fmt.label}
                      type="button"
                      onClick={() => insertFormatSnippet(fmt.snippet)}
                      title={`Inserir ${fmt.label}`}
                      aria-label={`Inserir ${fmt.label}`}
                      className="w-7 h-7 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10 flex items-center justify-center transition-colors"
                    >
                      <Icon size={13.5} strokeWidth={1.9} />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Canvas editorial de escrita */}
            <div className="flex-1 min-h-0 flex flex-col px-5 sm:px-7 py-4 overflow-y-auto no-scrollbar">
              {selectedNote.itemType === 'custom' ? (
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => {
                    setDraftTitle(e.target.value);
                    scheduleAutosave(e.target.value, draftContent);
                  }}
                  placeholder="Título da nota..."
                  className="w-full bg-transparent text-[20px] sm:text-[22px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] outline-none placeholder:text-slate-300 dark:placeholder:text-slate-600 mb-3"
                />
              ) : (
                <h2 className="text-[19px] sm:text-[21px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-snug mb-3">
                  {selectedNote.originTitle}
                </h2>
              )}

              <textarea
                ref={textareaRef}
                value={draftContent}
                onChange={(e) => {
                  setDraftContent(e.target.value);
                  scheduleAutosave(draftTitle, e.target.value);
                }}
                placeholder="Escreva suas anotações, fichamento do livro, resumo da aula ou pontos para revisão..."
                className="flex-1 min-h-[220px] w-full bg-transparent text-[16px] sm:text-[14.5px] text-slate-700 dark:text-slate-200 leading-[1.72] outline-none resize-none placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>

            {/* Gaveta retrátil de Subnotas ("Notas desta nota") + Contagem de palavras */}
            <div className="border-t border-slate-200/60 dark:border-white/[0.08] bg-slate-50/55 dark:bg-slate-950/30 shrink-0">
              <button
                type="button"
                onClick={() => setSubnotesExpanded((v) => !v)}
                aria-expanded={subnotesExpanded}
                className="w-full px-5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-white/60 dark:hover:bg-white/[0.03] transition-colors"
              >
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  <CornerDownRight size={13} className="text-[#006c55] dark:text-emerald-400" />
                  <span>Subnotas desta nota ({selectedSubnotes.length})</span>
                </span>
                <div className="flex items-center gap-3">
                  <span className="text-[10px] text-slate-400 tabular-nums">
                    {wordCount} {wordCount === 1 ? 'palavra' : 'palavras'}
                  </span>
                  {subnotesExpanded ? (
                    <ChevronDown size={14} className="text-slate-400" />
                  ) : (
                    <ChevronUp size={14} className="text-slate-400" />
                  )}
                </div>
              </button>

              <AnimatePresence initial={false}>
                {subnotesExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    className="overflow-hidden border-t border-slate-200/50 dark:border-white/[0.06]"
                  >
                    <div className="px-5 py-3 space-y-2.5 max-h-[210px] overflow-y-auto no-scrollbar">
                      {selectedSubnotes.length > 0 && (
                        <div className="space-y-1.5">
                          {selectedSubnotes.map((sub) => (
                            <div
                              key={sub.id}
                              className="p-2.5 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/70 dark:border-white/10 flex items-start justify-between gap-2"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="text-[11.5px] font-semibold text-slate-800 dark:text-slate-100">
                                  {sub.originTitle}
                                </p>
                                <p className="text-[11.5px] text-slate-600 dark:text-slate-300 leading-snug mt-0.5 whitespace-pre-wrap">
                                  {sub.content}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleDeleteNote(sub.id)}
                                aria-label="Excluir subnota"
                                className="w-6 h-6 rounded-md text-slate-400 hover:text-rose-500 flex items-center justify-center shrink-0"
                              >
                                <Trash2 size={11.5} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-col sm:flex-row gap-1.5">
                        <input
                          type="text"
                          value={subnoteTitle}
                          onChange={(e) => setSubnoteTitle(e.target.value)}
                          placeholder="Título da subnota..."
                          className="sm:w-44 h-9 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[16px] sm:text-[12px] text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
                        />
                        <input
                          type="text"
                          value={subnoteContent}
                          onChange={(e) => setSubnoteContent(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && subnoteContent.trim()) {
                              e.preventDefault();
                              handleCreateSubnote(selectedNote.id);
                            }
                          }}
                          placeholder="Adicionar síntese ou checklist derivado..."
                          className="flex-1 h-9 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[16px] sm:text-[12px] text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
                        />
                        <button
                          type="button"
                          disabled={!subnoteContent.trim() || savingSubnote}
                          onClick={() => handleCreateSubnote(selectedNote.id)}
                          className="h-9 px-3.5 rounded-xl bg-[#006c55] hover:bg-[#005a46] text-white text-[11.5px] font-semibold disabled:opacity-45 shrink-0"
                        >
                          {savingSubnote ? '...' : 'Adicionar'}
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </>
        )}
      </div>
    </section>
  );
};

export default DisciplineMyNotesWorkspace;
