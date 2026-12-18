import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bell,
  BookOpen,
  FileText,
  Target,
  GraduationCap,
  HelpCircle,
  RefreshCw,
  Filter,
  X,
  ArrowUpRight,
  Clock,
  CheckCircle2,
  Lightbulb,
} from 'lucide-react';
import { Discipline, DisciplineAutoReminder } from '../../../types';
import { DisciplineService } from '../../../modules/discipline/discipline.service';
import { useMobileExpandFocus } from '../../../hooks/useMobileExpandFocus';
import { useAuth } from '../../../contexts/AuthContext';
import { toast } from 'sonner';
import DisciplineCarousel from './DisciplineCarousel';
import DisciplineSocialCard from './DisciplineSocialCard';
import {
  buildParticipationSummary,
  DISCIPLINE_UI,
  PersonalNoteSummary,
} from './discipline-ui.tokens';

interface DisciplineAutoRemindersBoxProps {
  /** Lista completa de disciplinas (modo página geral agregada) */
  disciplines?: Discipline[];
  /** Disciplina única (modo página individual da disciplina) */
  discipline?: Discipline | null;
  personalNotesMap?: Record<string, PersonalNoteSummary>;
  onOpenNote?: (item: DisciplineAutoReminder) => void;
  variant?: 'main' | 'sidebar';
  className?: string;
}

const CATEGORY_META: Record<
  DisciplineAutoReminder['category'],
  { label: string; icon: React.ComponentType<any>; pill: string }
> = {
  lesson: {
    label: 'Aula',
    icon: BookOpen,
    pill: 'bg-emerald-50 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-400/25',
  },
  material: {
    label: 'Material',
    icon: FileText,
    pill: 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200/70 dark:border-sky-400/25',
  },
  assignment: {
    label: 'Entrega',
    icon: Target,
    pill: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/70 dark:border-amber-400/25',
  },
  evaluation: {
    label: 'Avaliação',
    icon: GraduationCap,
    pill: 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200/70 dark:border-rose-400/25',
  },
  faq: {
    label: 'FAQ',
    icon: HelpCircle,
    pill: 'bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-200/70 dark:border-violet-400/25',
  },
  update: {
    label: 'Atualização',
    icon: Bell,
    pill: 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 border-slate-200/70 dark:border-white/15',
  },
};

function formatRelative(ts: number): string {
  const diff = Math.max(0, Date.now() - ts);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'agora';
  if (mins < 60) return `há ${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `há ${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `há ${days}d`;
  return new Date(ts).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

const DisciplineAutoRemindersBox: React.FC<DisciplineAutoRemindersBoxProps> = ({
  disciplines,
  discipline,
  personalNotesMap = {},
  onOpenNote,
  variant = 'sidebar',
  className,
}) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isSingleMode = Boolean(discipline);

  const [items, setItems] = useState<DisciplineAutoReminder[]>([]);
  const [reactionsMap, setReactionsMap] = useState<Record<string, Record<string, string[]>>>({});
  const [pendingKeys, setPendingKeys] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<'all' | DisciplineAutoReminder['category']>('all');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<DisciplineAutoReminder | null>(null);
  const filterRef = useRef<HTMLDivElement>(null);

  const targetList = useMemo(() => {
    if (discipline) return [discipline];
    return disciplines || [];
  }, [discipline, disciplines]);

  const targetKey = useMemo(
    () => targetList.map((d) => d.id).sort().join(','),
    [targetList]
  );

  const fetchItems = async (silent = false) => {
    if (!targetList.length) {
      setItems([]);
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    else setRefreshing(true);

    try {
      const data = isSingleMode && discipline
        ? await DisciplineService.getAutoReminders(discipline)
        : await DisciplineService.getAggregatedAutoReminders(targetList);
      setItems(data);

      if (isSingleMode && discipline) {
        DisciplineService.getAllItemReactions(discipline.id)
          .then(setReactionsMap)
          .catch(() => {});
      }
    } catch (error) {
      console.error('[DisciplineAutoRemindersBox] Error loading:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchItems(false);
  }, [targetKey]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setIsFilterOpen(false);
      }
    };
    if (isFilterOpen) document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [isFilterOpen]);

  const filteredItems = useMemo(() => {
    if (categoryFilter === 'all') return items;
    return items.filter((item) => item.category === categoryFilter);
  }, [items, categoryFilter]);

  const handleToggleReminderReaction = async (
    e: React.MouseEvent | null,
    item: DisciplineAutoReminder,
    key: 'acknowledged' | 'useful'
  ) => {
    e?.stopPropagation();
    if (!user?.uid) return;
    const reactionDocId = `rem_${item.id}`;
    const lockKey = `${reactionDocId}:${key}`;
    if (pendingKeys[lockKey]) return;

    const prevDoc = reactionsMap[reactionDocId] || {};
    const prevList = Array.isArray(prevDoc[key]) ? prevDoc[key] : [];
    const exists = prevList.includes(user.uid);
    const optimisticDoc = {
      ...prevDoc,
      [key]: exists ? prevList.filter((id) => id !== user.uid) : [...prevList, user.uid],
    };

    setPendingKeys((p) => ({ ...p, [lockKey]: true }));
    setReactionsMap((prev) => ({ ...prev, [reactionDocId]: optimisticDoc }));

    try {
      const updated = await DisciplineService.toggleItemReaction(
        item.disciplineId,
        reactionDocId,
        user.uid,
        key
      );
      setReactionsMap((prev) => ({ ...prev, [reactionDocId]: updated }));
    } catch {
      // Rollback visual em caso de falha no Firebase
      setReactionsMap((prev) => ({ ...prev, [reactionDocId]: prevDoc }));
      toast.error('Não foi possível salvar sua reação.');
    } finally {
      setPendingKeys((p) => {
        const next = { ...p };
        delete next[lockKey];
        return next;
      });
    }
  };

  const { containerRef, mobileExpandedStyle } = useMobileExpandFocus<HTMLDivElement>(
    Boolean(selectedItem),
    { expandedHeight: 'min(74dvh, 560px)' }
  );

  // Modo individual na página de disciplina: usa DisciplineCarousel + DisciplineSocialCard
  if (isSingleMode) {
    return (
      <div className={`relative ${className || ''}`}>
        <DisciplineCarousel
          title="Lembretes"
          subtitle="alterações desta disciplina"
          count={filteredItems.length}
          loading={loading}
          itemCount={filteredItems.length}
          variant={variant}
          emptyIcon={<Bell size={18} strokeWidth={1.7} />}
          emptyTitle="Sem alterações recentes"
          emptyDescription="Mudanças em aulas, entregas, provas e materiais aparecem aqui automaticamente."
          headerRightExtra={
            <button
              type="button"
              onClick={() => fetchItems(true)}
              disabled={refreshing}
              aria-label="Atualizar lembretes"
              title="Atualizar lembretes"
              className={`w-9 h-9 rounded-full bg-white/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 border border-slate-200/75 dark:border-white/10 flex items-center justify-center transition-all active:scale-95 ${DISCIPLINE_UI.FOCUS_RING}`}
            >
              <RefreshCw size={14} strokeWidth={1.9} className={refreshing ? 'animate-spin' : ''} />
            </button>
          }
        >
          {filteredItems.map((item) => {
            const meta = CATEGORY_META[item.category] || CATEGORY_META.update;
            const reactionDocId = `rem_${item.id}`;
            const r = reactionsMap[reactionDocId] || {};
            const ackList = r.acknowledged || [];
            const personal = personalNotesMap[reactionDocId];

            return (
              <DisciplineSocialCard
                key={item.id}
                variant={variant}
                leading={
                  <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/[0.08] border border-slate-200/70 dark:border-white/10 text-[#006c55] dark:text-emerald-400 flex items-center justify-center">
                    <Bell size={14} strokeWidth={1.9} />
                  </div>
                }
                metaTop={meta.label}
                metaSub={formatRelative(item.createdAt)}
                statusLabel={meta.label}
                statusTone={
                  item.category === 'assignment'
                    ? 'amber'
                    : item.category === 'evaluation'
                    ? 'rose'
                    : item.category === 'lesson'
                    ? 'emerald'
                    : 'neutral'
                }
                title={item.title}
                description={item.message}
                participationSummary={buildParticipationSummary({
                  currentUid: user?.uid,
                  acks: ackList,
                })}
                personalStatus={personal?.studyStatus}
                hasPersonalNote={Boolean(personal?.hasNote)}
                onOpenDetails={() => setSelectedItem(item)}
                actions={{
                  acknowledge: {
                    mode: 'ack',
                    label: 'Ciente',
                    count: ackList.length,
                    active: Boolean(user?.uid && ackList.includes(user.uid)),
                    loading: Boolean(pendingKeys[`${reactionDocId}:acknowledged`]),
                    onClick: () => handleToggleReminderReaction(null, item, 'acknowledged'),
                  },
                  note: onOpenNote
                    ? {
                        hasSavedState: Boolean(personal?.hasNote || personal?.studyStatus),
                        label: 'Minha organização sobre este lembrete',
                        onClick: () => onOpenNote(item),
                      }
                    : undefined,
                }}
              />
            );
          })}
        </DisciplineCarousel>

        <AnimatePresence>
          {selectedItem && (
            <div
              className="fixed inset-0 z-[115] bg-slate-950/50 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
              onClick={() => setSelectedItem(null)}
            >
              <motion.div
                role="dialog"
                aria-modal="true"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 16 }}
                className="w-full sm:max-w-md bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-t-[28px] sm:rounded-[28px] border border-white/50 dark:border-white/10 shadow-2xl p-5 space-y-3.5"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200/70 dark:border-white/10">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-semibold ${
                      (CATEGORY_META[selectedItem.category] || CATEGORY_META.update).pill
                    }`}
                  >
                    {(CATEGORY_META[selectedItem.category] || CATEGORY_META.update).label}
                  </span>
                  <button
                    type="button"
                    aria-label="Fechar lembrete"
                    onClick={() => setSelectedItem(null)}
                    className="w-9 h-9 rounded-full bg-slate-100 dark:bg-white/10 text-slate-500 flex items-center justify-center"
                  >
                    <X size={15} />
                  </button>
                </div>

                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#006c55] dark:text-emerald-400">
                    {selectedItem.disciplineName}
                  </p>
                  <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug mt-0.5">
                    {selectedItem.title}
                  </h3>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-white/10 text-[12.5px] text-slate-700 dark:text-slate-200 leading-relaxed">
                  {selectedItem.message}
                </div>

                {(() => {
                  const reactionDocId = `rem_${selectedItem.id}`;
                  const r = reactionsMap[reactionDocId] || {};
                  const ackList = r.acknowledged || [];
                  const isAck = Boolean(user?.uid && ackList.includes(user.uid));
                  return (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        aria-pressed={isAck}
                        onClick={(e) => handleToggleReminderReaction(e, selectedItem, 'acknowledged')}
                        className={`flex-1 min-h-[38px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                          isAck
                            ? 'bg-[#006c55] text-white border-[#006c55]'
                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/10 hover:border-[#006c55]'
                        }`}
                      >
                        <CheckCircle2 size={14} />
                        <span>{isAck ? 'Ciente confirmado' : 'Marcar Ciente'}</span>
                        {ackList.length > 0 && <span className="tabular-nums">({ackList.length})</span>}
                      </button>
                      {onOpenNote && (
                        <button
                          type="button"
                          onClick={() => {
                            const target = selectedItem;
                            setSelectedItem(null);
                            onOpenNote(target);
                          }}
                          className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                        >
                          Minha nota
                        </button>
                      )}
                    </div>
                  );
                })()}
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      style={mobileExpandedStyle}
      className={`w-full flex flex-col liquid-glass rounded-[24px] overflow-hidden shadow-2xl relative border border-white/40 dark:border-white/10 transition-[height] duration-300 ease-out ${
        className || (isSingleMode ? 'min-h-[255px]' : 'h-[320px]')
      }`}
    >
      {/* Header Padronizado estilo Home */}
      <div className="flex flex-col px-3 pt-3 pb-2 flex-shrink-0 z-10 border-b border-slate-200/60 dark:border-white/10">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col min-w-0">
            <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none truncate">
              Lembretes
            </h2>
            <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1 truncate">
              {isSingleMode ? 'alterações desta disciplina' : 'automáticos das disciplinas'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="relative" ref={filterRef}>
              <button
                type="button"
                onClick={() => setIsFilterOpen((v) => !v)}
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-all active:scale-95 ${
                  isFilterOpen || categoryFilter !== 'all'
                    ? 'bg-[#006c55] text-white shadow-md shadow-[#006c55]/20'
                    : 'bg-white/75 dark:bg-slate-800/75 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 border border-slate-200/70 dark:border-white/10 shadow-sm'
                }`}
                title="Filtrar alterações"
              >
                <Filter size={14} strokeWidth={1.75} />
              </button>

              {isFilterOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-44 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/70 dark:border-white/10 rounded-2xl shadow-2xl z-50 py-1.5">
                  <div className="px-3 py-1 border-b border-slate-100 dark:border-white/10">
                    <span className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                      Categoria
                    </span>
                  </div>
                  {[
                    { id: 'all', label: 'Todas' },
                    { id: 'assignment', label: 'Entregas' },
                    { id: 'evaluation', label: 'Avaliações' },
                    { id: 'lesson', label: 'Aulas' },
                    { id: 'material', label: 'Materiais' },
                    { id: 'update', label: 'Atualizações' },
                  ].map((opt) => (
                    <button
                      type="button"
                      key={opt.id}
                      onClick={() => {
                        setCategoryFilter(opt.id as any);
                        setIsFilterOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-1.5 text-[11.5px] transition-colors ${
                        categoryFilter === opt.id
                          ? 'bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 font-semibold'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 font-medium'
                      }`}
                    >
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => fetchItems(true)}
              disabled={refreshing}
              className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 border border-slate-200/70 dark:border-white/10 shadow-sm active:scale-95 flex items-center justify-center transition-all"
              title="Atualizar lembretes"
            >
              <RefreshCw size={14} strokeWidth={1.75} className={refreshing ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>
      </div>

      {/* Lista de Lembretes Automáticos (estilo editorial limpo com divisórias finas) */}
      <div className="flex-1 overflow-y-auto no-scrollbar px-3 py-1.5">
        {loading ? (
          <div className="space-y-2.5 py-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex gap-2.5 py-2 animate-pulse">
                <div className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-28 bg-slate-200 dark:bg-slate-800 rounded" />
                  <div className="h-2.5 w-full bg-slate-200/70 dark:bg-slate-800/70 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8">
            <div className="w-11 h-11 rounded-2xl bg-white/80 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 flex items-center justify-center mb-2.5 text-[#006c55] dark:text-emerald-400">
              <Bell size={18} strokeWidth={1.6} />
            </div>
            <p className="text-[12px] font-semibold text-slate-700 dark:text-slate-200">
              Sem alterações recentes
            </p>
            <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-1 max-w-[200px]">
              Mudanças em aulas, entregas, provas e materiais aparecem aqui automaticamente.
            </p>
          </div>
        ) : isSingleMode ? (
          <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar py-2 px-0.5">
            {filteredItems.map((item) => {
              const meta = CATEGORY_META[item.category] || CATEGORY_META.update;
              const r = reactionsMap[`rem_${item.id}`] || {};
              const ackList = r.acknowledged || [];
              const usefulList = r.useful || [];
              const isAck = Boolean(user?.uid && ackList.includes(user.uid));
              const isUseful = Boolean(user?.uid && usefulList.includes(user.uid));
              return (
                <article
                  key={item.id}
                  onClick={() => setSelectedItem(item)}
                  className="thoth-card-surface select-none flex-shrink-0 snap-center sm:snap-start w-[min(80vw,272px)] sm:w-[272px] min-h-[172px] flex flex-col justify-between bg-white/95 dark:bg-slate-800/95 backdrop-blur-xl rounded-[22px] p-3.5 border border-slate-200/70 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 transition-all cursor-pointer"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-7 h-7 rounded-full bg-slate-100 dark:bg-white/[0.08] border border-slate-200/70 dark:border-white/10 text-[#006c55] dark:text-emerald-400 flex items-center justify-center shrink-0">
                          <Bell size={13} strokeWidth={1.85} />
                        </div>
                        <span className="text-[10.5px] font-medium text-slate-400 dark:text-slate-500 tabular-nums truncate">
                          {formatRelative(item.createdAt)}
                        </span>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full border text-[9.5px] font-semibold shrink-0 ${meta.pill}`}>
                        {meta.label}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <h4 className="text-[13.5px] font-semibold text-slate-900 dark:text-white tracking-[-0.01em] leading-snug line-clamp-1">
                        {item.title}
                      </h4>
                      <p className="text-[12px] text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                        {item.message}
                      </p>
                    </div>
                  </div>

                  {/* Dock flutuante único padronizado com o PostCard */}
                  <div className="flex items-center justify-between pt-2.5 mt-2.5 border-t border-slate-100 dark:border-white/10">
                    <div className="inline-flex items-center gap-2.5 px-3 py-1 rounded-full bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/60 dark:border-white/10">
                      <button
                        type="button"
                        onClick={(e) => handleToggleReminderReaction(e, item, 'acknowledged')}
                        className={`flex items-center gap-1.5 transition-colors ${
                          isAck
                            ? 'text-[#006c55] dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400 hover:text-[#006c55] dark:hover:text-emerald-400'
                        }`}
                        title="Confirmar que está ciente"
                      >
                        <CheckCircle2 size={14} strokeWidth={2.1} />
                        <span className="text-[11px] font-semibold tabular-nums">
                          {ackList.length > 0 ? ackList.length : 'Ciente'}
                        </span>
                      </button>
                      <span className="w-px h-3 bg-slate-200/90 dark:bg-white/10" />
                      <button
                        type="button"
                        onClick={(e) => handleToggleReminderReaction(e, item, 'useful')}
                        className={`flex items-center gap-1.5 transition-colors ${
                          isUseful
                            ? 'text-[#006c55] dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400 hover:text-[#006c55] dark:hover:text-emerald-400'
                        }`}
                        title="Marcar como útil"
                      >
                        <ThumbsUp size={13.5} strokeWidth={2.1} fill={isUseful ? 'currentColor' : 'none'} />
                        <span className="text-[11px] font-semibold tabular-nums">{usefulList.length}</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="divide-y divide-slate-200/70 dark:divide-white/10">
            {filteredItems.map((item) => {
              const meta = CATEGORY_META[item.category] || CATEGORY_META.update;
              return (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => setSelectedItem(item)}
                  className="w-full py-2.5 px-1.5 flex items-start gap-2.5 text-left hover:bg-white/60 dark:hover:bg-white/5 rounded-xl transition-colors group"
                >
                  <div className="w-7 h-7 rounded-full bg-slate-100/90 dark:bg-white/10 border border-slate-200/70 dark:border-white/10 text-[#006c55] dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                    <Bell size={13} strokeWidth={1.75} />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-[12.5px] font-semibold text-slate-900 dark:text-white truncate leading-snug group-hover:text-[#006c55] dark:group-hover:text-emerald-400 transition-colors">
                        {isSingleMode ? item.title : item.disciplineName}
                      </h4>
                      <span className="text-[9.5px] font-medium text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
                        {formatRelative(item.createdAt)}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2 mt-0.5">
                      {item.message}
                    </p>

                    <div className="flex items-center justify-between gap-2 mt-1.5 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <span className={`inline-flex items-center px-1.5 py-0.5 rounded-full border text-[9px] font-medium ${meta.pill}`}>
                          {meta.label}
                        </span>
                        {!isSingleMode && item.disciplineCode && (
                          <span className="text-[9.5px] font-medium text-slate-400 dark:text-slate-500 uppercase tracking-wide">
                            {item.disciplineCode}
                          </span>
                        )}
                      </div>

                      {(() => {
                        const r = reactionsMap[`rem_${item.id}`] || {};
                        const ackList = r.acknowledged || [];
                        const usefulList = r.useful || [];
                        const isAck = Boolean(user?.uid && ackList.includes(user.uid));
                        const isUseful = Boolean(user?.uid && usefulList.includes(user.uid));
                        return (
                          <div className="flex items-center gap-1">
                            <span
                              role="button"
                              tabIndex={0}
                              onClick={(e) => handleToggleReminderReaction(e, item, 'acknowledged')}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  handleToggleReminderReaction(e as any, item, 'acknowledged');
                                }
                              }}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[9.5px] font-semibold transition-all ${
                                isAck
                                  ? 'bg-[#006c55] text-white border-[#006c55] shadow-sm'
                                  : 'bg-white/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-white/10 hover:border-[#006c55]/50 hover:text-[#006c55]'
                              }`}
                              title="Confirmar que está ciente"
                            >
                              <CheckCircle2 size={10} />
                              <span>Ciente</span>
                              {ackList.length > 0 && <span className="tabular-nums">{ackList.length}</span>}
                            </span>
                            <span
                              role="button"
                              tabIndex={0}
                              onClick={(e) => handleToggleReminderReaction(e, item, 'useful')}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  handleToggleReminderReaction(e as any, item, 'useful');
                                }
                              }}
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[9.5px] font-semibold transition-all ${
                                isUseful
                                  ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-400/50'
                                  : 'bg-white/80 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 border-slate-200/80 dark:border-white/10 hover:text-sky-600'
                              }`}
                              title="Marcar como útil"
                            >
                              <Lightbulb size={10} />
                              {usefulList.length > 0 && <span className="tabular-nums">{usefulList.length}</span>}
                            </span>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Overlay de Detalhes do Lembrete Automático */}
      <AnimatePresence>
        {selectedItem && (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 14 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className="absolute inset-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl p-3.5 flex flex-col"
          >
            <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-200/70 dark:border-white/10">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                  (CATEGORY_META[selectedItem.category] || CATEGORY_META.update).pill
                }`}
              >
                {(CATEGORY_META[selectedItem.category] || CATEGORY_META.update).label}
              </span>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="w-7 h-7 rounded-full bg-slate-100/90 dark:bg-white/10 text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-colors"
              >
                <X size={14} strokeWidth={1.75} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto no-scrollbar space-y-2.5">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#006c55] dark:text-emerald-400">
                  {selectedItem.disciplineName}
                  {selectedItem.disciplineCode ? ` · ${selectedItem.disciplineCode}` : ''}
                </p>
                <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white tracking-[-0.015em] leading-snug mt-0.5">
                  {selectedItem.title}
                </h3>
              </div>

              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-white/10 text-[10.5px] font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                <Clock size={11} strokeWidth={1.75} className="text-[#006c55] dark:text-emerald-400" />
                <span>
                  {new Date(selectedItem.createdAt).toLocaleString('pt-BR', {
                    day: '2-digit',
                    month: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/70 dark:border-white/10 text-[12.5px] text-slate-700 dark:text-slate-200 leading-relaxed">
                {selectedItem.message}
              </div>

              {/* Ações sociais no detalhe do lembrete: Ciente + Útil */}
              {(() => {
                const r = reactionsMap[`rem_${selectedItem.id}`] || {};
                const ackList = r.acknowledged || [];
                const usefulList = r.useful || [];
                const isAck = Boolean(user?.uid && ackList.includes(user.uid));
                const isUseful = Boolean(user?.uid && usefulList.includes(user.uid));
                return (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={(e) => handleToggleReminderReaction(e, selectedItem, 'acknowledged')}
                      className={`flex-1 h-9 px-3 rounded-xl border text-[11.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                        isAck
                          ? 'bg-[#006c55] text-white border-[#006c55] shadow-sm'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/10 hover:border-[#006c55]'
                      }`}
                    >
                      <CheckCircle2 size={14} />
                      <span>{isAck ? 'Ciente confirmado' : 'Marcar Ciente'}</span>
                      {ackList.length > 0 && <span className="tabular-nums">({ackList.length})</span>}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleToggleReminderReaction(e, selectedItem, 'useful')}
                      className={`h-9 px-3 rounded-xl border text-[11.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                        isUseful
                          ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-400/50'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:border-sky-400'
                      }`}
                    >
                      <Lightbulb size={14} />
                      <span>{usefulList.length > 0 ? usefulList.length : 'Útil'}</span>
                    </button>
                  </div>
                );
              })()}
            </div>

            {!isSingleMode && (
              <div className="pt-2.5 mt-2 border-t border-slate-200/70 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    const targetId = selectedItem.disciplineId;
                    setSelectedItem(null);
                    navigate(`/disciplinas/${targetId}`);
                  }}
                  className="w-full h-9 rounded-xl bg-[#006c55] hover:bg-[#005a46] dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 text-[12px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                >
                  <span>Abrir Disciplina</span>
                  <ArrowUpRight size={14} strokeWidth={1.85} />
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default DisciplineAutoRemindersBox;
