import React, { useMemo, useState } from 'react';
import { Reorder, AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen,
  Calendar as CalendarIcon,
  CornerDownRight,
  FileText,
  Flag,
  GripVertical,
  HelpCircle,
  Lock,
  Megaphone,
  NotebookPen,
  Pencil,
  Plus,
  Save,
  Search,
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
  PERSONAL_STATUS_META,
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

type OriginFilter = 'all' | 'lesson' | 'assignment' | 'evaluation' | 'material' | 'faq' | 'announcement' | 'custom';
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
  assignment: { label: 'Trabalho', icon: Target },
  evaluation: { label: 'Avaliação', icon: CalendarIcon },
  material: { label: 'Material', icon: FileText },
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

/**
 * Workspace pessoal "Minhas notas" da disciplina (estilo Apple Notes / Notion):
 * - Visão consolidada de todas as anotações do período, identificando exatamente a origem
 *   (Aula, Trabalho, Avaliação, Material, Dúvida, Aviso ou Nota livre)
 * - Arrastar para reordenar (Reorder.Group), priorizar, editar inline, mudar status e criar
 *   "notas das notas" (subnotas derivadas) ou notas livres da disciplina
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

  // Criação de nota livre
  const [isCreatingFree, setIsCreatingFree] = useState(false);
  const [freeTitle, setFreeTitle] = useState('');
  const [freeContent, setFreeContent] = useState('');
  const [freePriority, setFreePriority] = useState<'normal' | 'high'>('normal');
  const [savingFree, setSavingFree] = useState(false);

  // Edição inline
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Subnota ("nota da nota")
  const [subnoteParentId, setSubnoteParentId] = useState<string | null>(null);
  const [subnoteTitle, setSubnoteTitle] = useState('');
  const [subnoteContent, setSubnoteContent] = useState('');
  const [savingSubnote, setSavingSubnote] = useState(false);

  // Mapa de resolução de origem real dos itens da disciplina
  const originLookup = useMemo(() => {
    const map: Record<string, { itemType: DisciplineItemType; title: string; sub?: string }> = {};
    lessons.forEach((l, i) => {
      map[l.id] = {
        itemType: 'lesson',
        title: l.title,
        sub: `Aula ${String(i + 1).padStart(2, '0')}${l.date ? ` · ${l.date}` : ''}`,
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
    materials.forEach((m) => {
      map[m.id] = {
        itemType: 'material',
        title: m.name,
        sub: m.type || 'Material',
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
  }, [lessons, assignments, evaluations, materials, announcements, faqs]);

  // Lista enriquecida de todas as notas e subnotas
  const allEnrichedNotes = useMemo<EnrichedNoteItem[]>(() => {
    const list: EnrichedNoteItem[] = [];
    Object.entries(personalNotesMap).forEach(([id, rec]) => {
      if (!rec.hasNote && !rec.studyStatus && !rec.content?.trim()) return;
      const resolved = originLookup[id];
      const itemType: DisciplineItemType = resolved?.itemType || rec.itemType || 'custom';
      const meta = ORIGIN_META[itemType] || ORIGIN_META.custom;
      list.push({
        id,
        itemType,
        originLabel: rec.parentNoteId ? 'Subnota' : meta.label,
        originTitle: rec.title || resolved?.title || 'Anotação pessoal',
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

  const stats = useMemo(() => {
    const total = rootNotes.length;
    const priorityCount = rootNotes.filter((n) => n.priority === 'high').length;
    const masteredCount = rootNotes.filter((n) => n.studyStatus === 'mastered').length;
    const subCount = allEnrichedNotes.length - rootNotes.length;
    return { total, priorityCount, masteredCount, subCount };
  }, [rootNotes, allEnrichedNotes]);

  const handleReorder = async (newOrder: EnrichedNoteItem[]) => {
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

  const handleCreateFreeNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || !freeContent.trim() || savingFree) return;
    setSavingFree(true);
    const newId = `custom_${Date.now()}`;
    const title = freeTitle.trim() || 'Anotação da disciplina';
    try {
      const updatedAt = await DisciplineService.savePersonalNote(
        disciplineId,
        userId,
        newId,
        'custom',
        freeContent.trim(),
        'to_study',
        { title, priority: freePriority, order: 0 }
      );
      onNotesMapChange((prev) => ({
        ...prev,
        [newId]: {
          itemId: newId,
          itemType: 'custom',
          title,
          content: freeContent.trim(),
          hasNote: true,
          studyStatus: 'to_study',
          priority: freePriority,
          order: 0,
          updatedAt,
        },
      }));
      setFreeTitle('');
      setFreeContent('');
      setFreePriority('normal');
      setIsCreatingFree(false);
      toast.success('Nota criada no seu caderno!');
    } catch {
      toast.error('Não foi possível salvar a nota.');
    } finally {
      setSavingFree(false);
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
      setSubnoteParentId(null);
      setSubnoteTitle('');
      setSubnoteContent('');
      toast.success('Subnota vinculada!');
    } catch {
      toast.error('Erro ao criar subnota.');
    } finally {
      setSavingSubnote(false);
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
        note.content,
        note.studyStatus,
        { priority: nextPriority }
      );
    } catch {
      toast.error('Não foi possível atualizar a prioridade.');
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
        note.content,
        nextStatus
      );
    } catch {
      toast.error('Não foi possível atualizar o status.');
    }
  };

  const handleSaveInlineEdit = async (note: EnrichedNoteItem) => {
    if (!userId || savingEdit) return;
    setSavingEdit(true);
    try {
      const updatedAt = await DisciplineService.savePersonalNote(
        disciplineId,
        userId,
        note.id,
        note.itemType,
        editContent.trim(),
        note.studyStatus,
        note.itemType === 'custom' ? { title: editTitle.trim() || note.originTitle } : undefined
      );
      onNotesMapChange((prev) => ({
        ...prev,
        [note.id]: {
          ...prev[note.id],
          ...(note.itemType === 'custom' ? { title: editTitle.trim() || note.originTitle } : {}),
          content: editContent.trim(),
          hasNote: editContent.trim().length > 0,
          updatedAt,
        },
      }));
      setEditingId(null);
      toast.success('Nota atualizada.');
    } catch {
      toast.error('Erro ao salvar alterações.');
    } finally {
      setSavingEdit(false);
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
      toast.success('Nota removida.');
    } catch {
      toast.error('Erro ao remover nota.');
    }
  };

  const originTabs: Array<{ id: OriginFilter; label: string; count: number }> = [
    { id: 'all', label: 'Todas', count: rootNotes.length },
    { id: 'lesson', label: 'Aulas', count: rootNotes.filter((n) => n.itemType === 'lesson').length },
    { id: 'assignment', label: 'Trabalhos', count: rootNotes.filter((n) => n.itemType === 'assignment').length },
    { id: 'evaluation', label: 'Avaliações', count: rootNotes.filter((n) => n.itemType === 'evaluation').length },
    { id: 'material', label: 'Materiais', count: rootNotes.filter((n) => n.itemType === 'material').length },
    { id: 'faq', label: 'Dúvidas', count: rootNotes.filter((n) => n.itemType === 'faq').length },
    { id: 'announcement', label: 'Avisos', count: rootNotes.filter((n) => n.itemType === 'announcement').length },
    { id: 'custom', label: 'Livres', count: rootNotes.filter((n) => n.itemType === 'custom').length },
  ];

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      {/* Cabeçalho do Caderno Pessoal + Controles de Organização */}
      <section className={`${DISCIPLINE_UI.SECTION_SHELL} p-4 sm:p-5 space-y-4`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#006c55] dark:text-emerald-400">
              <Lock size={11} />
              <span>Caderno privado da disciplina</span>
            </div>
            <h2 className="text-[19px] sm:text-[21px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] mt-0.5">
              Minhas Notas & Organização
            </h2>
            <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">
              Arraste para reordenar, priorize o que importa, edite e crie subnotas ligadas aos seus estudos.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsCreatingFree((v) => !v)}
            className="h-9 px-4 rounded-full bg-[#006c55] hover:bg-[#005a46] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm transition-all active:scale-95 shrink-0"
          >
            <Plus size={14} />
            <span>Nova nota livre</span>
          </button>
        </div>

        {/* Métricas enxutas do período */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { label: 'Anotações', value: stats.total },
            { label: 'Prioritárias', value: stats.priorityCount },
            { label: 'Dominadas', value: stats.masteredCount },
            { label: 'Subnotas', value: stats.subCount },
          ].map((m) => (
            <div
              key={m.label}
              className="px-3 py-2 rounded-2xl bg-white/80 dark:bg-slate-900/55 border border-slate-200/70 dark:border-white/10 flex items-baseline justify-between"
            >
              <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                {m.label}
              </span>
              <span className="text-[16px] font-bold text-slate-900 dark:text-white tabular-nums">
                {m.value}
              </span>
            </div>
          ))}
        </div>

        {/* Formulário expansível de nova nota livre */}
        <AnimatePresence>
          {isCreatingFree && (
            <motion.form
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              onSubmit={handleCreateFreeNote}
              className="overflow-hidden"
            >
              <div className="p-3.5 rounded-2xl bg-white/90 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/10 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#006c55] dark:text-emerald-400">
                    Nova nota livre
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsCreatingFree(false)}
                    className="w-6 h-6 rounded-lg text-slate-400 hover:text-slate-700 flex items-center justify-center"
                  >
                    <X size={13} />
                  </button>
                </div>
                <input
                  type="text"
                  value={freeTitle}
                  onChange={(e) => setFreeTitle(e.target.value)}
                  placeholder="Título da nota (ex: Resumo para P1)"
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[16px] text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
                />
                <textarea
                  rows={3}
                  value={freeContent}
                  onChange={(e) => setFreeContent(e.target.value)}
                  placeholder="Escreva sua anotação, síntese ou checklist pessoal..."
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[16px] text-slate-900 dark:text-white outline-none focus:border-[#006c55] resize-none"
                />
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setFreePriority((p) => (p === 'high' ? 'normal' : 'high'))}
                    className={`h-8 px-3 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-all ${
                      freePriority === 'high'
                        ? 'bg-[#006c55]/10 border-[#006c55]/40 text-[#006c55] dark:text-emerald-300'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    <Flag size={12} />
                    <span>{freePriority === 'high' ? 'Prioridade alta' : 'Marcar prioridade'}</span>
                  </button>
                  <button
                    type="submit"
                    disabled={!freeContent.trim() || savingFree}
                    className="h-8 px-4 rounded-xl bg-[#006c55] hover:bg-[#005a46] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45"
                  >
                    <Save size={13} />
                    <span>{savingFree ? 'Salvando...' : 'Salvar nota'}</span>
                  </button>
                </div>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        {/* Busca + Filtros por Origem e Status */}
        <div className="space-y-2.5 pt-1 border-t border-slate-200/55 dark:border-white/[0.07]">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar nas suas notas..."
                className="w-full h-9 pl-9 pr-3 rounded-xl bg-white/85 dark:bg-slate-800/80 border border-slate-200/75 dark:border-white/10 text-[16px] sm:text-[13px] text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {[
                { id: 'all' as StatusFilter, label: 'Todos' },
                { id: 'priority' as StatusFilter, label: 'Prioritárias' },
                { id: 'to_study' as StatusFilter, label: 'A estudar' },
                { id: 'reviewing' as StatusFilter, label: 'Revisando' },
                { id: 'mastered' as StatusFilter, label: 'Dominado' },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStatusFilter(st.id)}
                  className={`h-9 px-3 rounded-xl text-[11px] font-semibold whitespace-nowrap transition-all shrink-0 ${
                    statusFilter === st.id
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'bg-white/75 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-white/10'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {originTabs.map((tab) => {
              const active = originFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setOriginFilter(tab.id)}
                  className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-all shrink-0 ${
                    active
                      ? 'bg-[#006c55] text-white'
                      : 'bg-slate-100/85 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="text-[10px] opacity-80 tabular-nums">{tab.count}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Lista arrastável e personalizável de Notas + Subnotas */}
      {filteredRootNotes.length === 0 ? (
        <section className={`${DISCIPLINE_UI.SECTION_SHELL} p-10 text-center space-y-2`}>
          <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-white/10 flex items-center justify-center mx-auto text-slate-500">
            <NotebookPen size={20} />
          </div>
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            Nenhuma anotação encontrada
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
            Crie uma <strong>Nova nota livre</strong> acima ou abra o botão <strong>Nota</strong> em qualquer aula, trabalho, avaliação, material ou dúvida no <strong>Feed da turma</strong>.
          </p>
        </section>
      ) : (
        <Reorder.Group
          axis="y"
          values={filteredRootNotes}
          onReorder={handleReorder}
          className="space-y-3"
        >
          {filteredRootNotes.map((note) => {
            const meta = ORIGIN_META[note.itemType] || ORIGIN_META.custom;
            const OriginIcon = meta.icon;
            const childSubnotes = subnotesByParent[note.id] || [];
            const isEditing = editingId === note.id;

            return (
              <Reorder.Item
                key={note.id}
                value={note}
                className={`liquid-glass rounded-[22px] border shadow-sm overflow-hidden transition-shadow hover:shadow-md ${
                  note.priority === 'high'
                    ? 'border-[#006c55]/45 dark:border-emerald-400/40 border-l-[3.5px] border-l-[#006c55] dark:border-l-emerald-400'
                    : 'border-white/50 dark:border-white/10'
                }`}
              >
                <div className="p-4 space-y-3">
                  {/* Topo: Alça de arrasto + Origem clara + Prioridade + Ações */}
                  <div className="flex items-start justify-between gap-2.5 pb-2.5 border-b border-slate-200/60 dark:border-white/[0.07]">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <div
                        className="mt-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-grab active:cursor-grabbing shrink-0"
                        title="Arraste para reordenar"
                      >
                        <GripVertical size={16} />
                      </div>
                      <div className="w-7 h-7 rounded-lg bg-slate-100/90 dark:bg-white/[0.06] border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0">
                        <OriginIcon size={13.5} strokeWidth={1.8} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[#006c55] dark:text-emerald-400">
                            {note.originLabel}
                          </span>
                          {note.originSub && (
                            <span className="text-[10px] text-slate-400 tabular-nums">
                              · {note.originSub}
                            </span>
                          )}
                          {note.priority === 'high' && (
                            <span className="inline-flex items-center gap-1 text-[9.5px] font-semibold uppercase tracking-[0.11em] text-[#006c55] dark:text-emerald-400">
                              <span className="w-[2px] h-2.5 bg-[#006c55] dark:bg-emerald-400" />
                              Prioritária
                            </span>
                          )}
                        </div>
                        <h3 className="text-[14px] font-semibold text-slate-900 dark:text-white leading-snug mt-0.5">
                          {note.originTitle}
                        </h3>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleTogglePriority(note)}
                        title={note.priority === 'high' ? 'Remover prioridade' : 'Priorizar nota'}
                        aria-label="Priorizar nota"
                        className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                          note.priority === 'high'
                            ? 'bg-[#006c55]/12 text-[#006c55] dark:text-emerald-400'
                            : 'text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10'
                        }`}
                      >
                        <Flag size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(note.id);
                          setEditTitle(note.originTitle);
                          setEditContent(note.content);
                        }}
                        title="Editar nota"
                        aria-label="Editar nota"
                        className="w-7 h-7 rounded-lg text-slate-400 hover:text-[#006c55] hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center transition-colors"
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteNote(note.id)}
                        title="Excluir nota"
                        aria-label="Excluir nota"
                        className="w-7 h-7 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center transition-colors"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  {/* Corpo editável ou leitura limpa */}
                  {isEditing ? (
                    <div className="space-y-2">
                      {note.itemType === 'custom' && (
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="w-full h-9 px-3 rounded-xl bg-white dark:bg-slate-800 border border-[#006c55]/40 text-[16px] text-slate-900 dark:text-white outline-none"
                        />
                      )}
                      <textarea
                        rows={3}
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        className="w-full p-3 rounded-xl bg-white dark:bg-slate-800 border border-[#006c55]/40 text-[16px] text-slate-900 dark:text-white outline-none resize-none"
                      />
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="h-8 px-3 rounded-lg text-xs font-semibold text-slate-500"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={savingEdit}
                          onClick={() => handleSaveInlineEdit(note)}
                          className="h-8 px-3.5 rounded-lg bg-[#006c55] text-white text-xs font-semibold"
                        >
                          {savingEdit ? 'Salvando...' : 'Salvar'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[12.5px] text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                      {note.content || 'Sem texto escrito — apenas status de estudo marcado.'}
                    </p>
                  )}

                  {/* Rodapé delimitado: Status pessoal + Botão + Subnota */}
                  <div className="pt-2.5 border-t border-slate-200/60 dark:border-white/[0.07] flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1">
                      {STATUS_CHOICES.map((st) => {
                        const active = note.studyStatus === st.id;
                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => handleChangeStatus(note, st.id)}
                            className={`h-7 px-2.5 rounded-lg text-[10.5px] font-semibold transition-all ${
                              active
                                ? 'bg-[#006c55] text-white'
                                : 'bg-slate-100/80 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {st.label}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSubnoteParentId(subnoteParentId === note.id ? null : note.id);
                        setSubnoteTitle('');
                        setSubnoteContent('');
                      }}
                      className="h-7 px-2.5 rounded-lg bg-slate-100/80 dark:bg-white/[0.06] hover:bg-slate-200/70 dark:hover:bg-white/10 text-[11px] font-semibold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 transition-colors"
                    >
                      <CornerDownRight size={12} />
                      <span>Subnota</span>
                    </button>
                  </div>

                  {/* Composer de "nota da nota" (Subnota) */}
                  {subnoteParentId === note.id && (
                    <div className="ml-4 pl-3.5 border-l-2 border-[#006c55]/40 space-y-2 pt-1">
                      <input
                        type="text"
                        value={subnoteTitle}
                        onChange={(e) => setSubnoteTitle(e.target.value)}
                        placeholder="Título da subnota (ex: Pontos-chave para revisar)"
                        className="w-full h-9 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[16px] text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
                      />
                      <textarea
                        rows={2}
                        value={subnoteContent}
                        onChange={(e) => setSubnoteContent(e.target.value)}
                        placeholder="Escreva a anotação derivada desta nota..."
                        className="w-full p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[16px] text-slate-900 dark:text-white outline-none focus:border-[#006c55] resize-none"
                      />
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSubnoteParentId(null)}
                          className="h-7 px-2.5 rounded-lg text-[11px] font-semibold text-slate-500"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={!subnoteContent.trim() || savingSubnote}
                          onClick={() => handleCreateSubnote(note.id)}
                          className="h-7 px-3 rounded-lg bg-[#006c55] text-white text-[11px] font-semibold disabled:opacity-45"
                        >
                          {savingSubnote ? 'Salvando...' : 'Adicionar subnota'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Subnotas vinculadas (ramo conectado abaixo da nota principal) */}
                  {childSubnotes.length > 0 && (
                    <div className="ml-4 pl-3.5 border-l-2 border-slate-200/80 dark:border-white/10 space-y-2 pt-1">
                      {childSubnotes.map((sub) => (
                        <div
                          key={sub.id}
                          className="p-2.5 rounded-xl bg-white/75 dark:bg-slate-900/55 border border-slate-200/70 dark:border-white/[0.08] flex items-start justify-between gap-2"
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
                </div>
              </Reorder.Item>
            );
          })}
        </Reorder.Group>
      )}
    </div>
  );
};

export default DisciplineMyNotesWorkspace;
