import React, { useState, useMemo, useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Clock, MapPin, MoreHorizontal, Bell, Target, BookOpen, Users, Filter, CheckCircle2 } from 'lucide-react';
import { DisciplineEvaluation, DisciplineLesson } from '../../../types';
import SwipeableCard from '../../../components/shared/SwipeableCard';

interface SchedulerEventItem {
    id: string;
    title: string;
    subject: string;
    type: 'aula' | 'entrega' | 'prova';
    date: string; // YYYY-MM-DD
    time: string;
    location: string;
    color: string;
    disciplineId: string;
    status: 'pending' | 'done';
}

function toLocalIsoDate(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function normalizeDateToIso(raw?: string): string | null {
    if (!raw) return null;
    const clean = String(raw).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(clean)) return clean.slice(0, 10);
    const brMatch = clean.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
    if (brMatch) {
        const dd = brMatch[1].padStart(2, '0');
        const mm = brMatch[2].padStart(2, '0');
        const yyyy = brMatch[3].length === 2 ? `20${brMatch[3]}` : brMatch[3];
        return `${yyyy}-${mm}-${dd}`;
    }
    const parsed = new Date(clean);
    if (!Number.isNaN(parsed.getTime())) return toLocalIsoDate(parsed);
    return null;
}

// Fallback genérico quando usado sem listas reais na página geral
const FALLBACK_EVENTS: SchedulerEventItem[] = [
    { id: 'e1', title: 'Aula de História do Brasil II', subject: 'História do Brasil II', type: 'aula', date: toLocalIsoDate(new Date()), time: '10:40', location: 'Sala 302', color: '#006c55', disciplineId: 'EkRWqhVyNf8mW9fzlPTN', status: 'pending' },
    { id: 'e2', title: 'Entrega de Trabalho', subject: 'Antropologia Visual', type: 'entrega', date: toLocalIsoDate(new Date()), time: '23:59', location: 'Online', color: '#006c55', disciplineId: 'anthro123', status: 'pending' },
];

interface UnifiedSchedulerProps {
    filterDisciplineId?: string | null;
    /** Altura compacta no desktop (até os números do calendário) para a página interna da disciplina */
    compactDesktop?: boolean;
    /** Dados reais sincronizados da disciplina (aulas, entregas e avaliações) */
    lessons?: DisciplineLesson[];
    assignments?: any[];
    evaluations?: DisciplineEvaluation[];
    subjectName?: string;
    subjectRoom?: string;
    subjectTime?: string;
    themeColor?: string;
}

interface CalendarDay {
    date: Date;
    day: number;
    year: number;
    month: number;
    isCurrentMonth: boolean;
    hasEvents: boolean;
    isToday: boolean;
    isSelected: boolean;
}

const UnifiedScheduler: React.FC<UnifiedSchedulerProps> = ({
    filterDisciplineId,
    compactDesktop = false,
    lessons,
    assignments,
    evaluations,
    subjectName,
    subjectRoom,
    subjectTime,
    themeColor = '#006c55',
}) => {
    const today = useMemo(() => new Date(), []);
    const [viewDate, setViewDate] = useState<Date>(() => new Date());
    const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
    const [activeFilter, setActiveFilter] = useState<'all' | 'aula' | 'entrega' | 'prova'>('all');
    const [showFilters, setShowFilters] = useState(false);
    const [swipedEventId, setSwipedEventId] = useState<string | null>(null);

    // Sincroniza aulas, entregas e avaliações reais da disciplina no cronograma
    const syncedEvents = useMemo<SchedulerEventItem[]>(() => {
        const hasRealData = Boolean(lessons || assignments || evaluations);
        if (!hasRealData) {
            return filterDisciplineId
                ? FALLBACK_EVENTS.filter((e) => e.disciplineId === filterDisciplineId)
                : FALLBACK_EVENTS;
        }

        const list: SchedulerEventItem[] = [];
        const discId = filterDisciplineId || 'current';
        const discTitle = subjectName || 'Disciplina';

        (lessons || []).forEach((lesson) => {
            const iso = normalizeDateToIso(lesson.date);
            if (!iso) return;
            list.push({
                id: `lesson-${lesson.id}`,
                title: lesson.title,
                subject: `Aula · ${discTitle}`,
                type: 'aula',
                date: iso,
                time: subjectTime || 'Horário da turma',
                location: subjectRoom || 'Sala da turma',
                color: themeColor,
                disciplineId: discId,
                status: lesson.watched ? 'done' : 'pending',
            });
        });

        (assignments || []).forEach((a: any) => {
            const iso = normalizeDateToIso(a.dueDate);
            if (!iso) return;
            list.push({
                id: `assign-${a.id}`,
                title: a.title,
                subject: Number(a.points) > 0 ? `Entrega · ${a.points} pts` : 'Entrega de Trabalho',
                type: 'entrega',
                date: iso,
                time: a.dueTime || '23:59',
                location: 'Entrega da disciplina',
                color: themeColor,
                disciplineId: discId,
                status: a.status === 'Entregue' || a.status === 'Encerrado' ? 'done' : 'pending',
            });
        });

        (evaluations || []).forEach((ev) => {
            const iso = normalizeDateToIso(ev.date);
            if (!iso) return;
            list.push({
                id: `eval-${ev.id}`,
                title: ev.title,
                subject: 'Avaliação / Prova',
                type: 'prova',
                date: iso,
                time: subjectTime || 'Horário da prova',
                location: subjectRoom || 'Sala da turma',
                color: themeColor,
                disciplineId: discId,
                status: ev.status === 'Concluída' ? 'done' : 'pending',
            });
        });

        return list;
    }, [lessons, assignments, evaluations, filterDisciplineId, subjectName, subjectRoom, subjectTime, themeColor]);

    // Calendar Logic (42-day grid for stability)
    const calendarDays = useMemo(() => {
        const year = viewDate.getFullYear();
        const month = viewDate.getMonth();
        const firstDayOfMonth = new Date(year, month, 1);
        const lastDayOfMonth = new Date(year, month + 1, 0).getDate();
        const startingDayOfWeek = firstDayOfMonth.getDay();

        const days: CalendarDay[] = [];

        const matchesFilter = (dateStr: string) =>
            syncedEvents.some(
                (e) => e.date === dateStr && (activeFilter === 'all' || e.type === activeFilter)
            );

        // Previous month days
        const prevMonthLastDay = new Date(year, month, 0).getDate();
        for (let i = startingDayOfWeek - 1; i >= 0; i--) {
            const date = new Date(year, month - 1, prevMonthLastDay - i);
            const dateStr = toLocalIsoDate(date);
            days.push({
                date,
                day: prevMonthLastDay - i,
                year: date.getFullYear(),
                month: date.getMonth(),
                isCurrentMonth: false,
                hasEvents: matchesFilter(dateStr),
                isToday: false,
                isSelected: false,
            });
        }

        // Current month days
        for (let i = 1; i <= lastDayOfMonth; i++) {
            const date = new Date(year, month, i);
            const dateStr = toLocalIsoDate(date);
            const isToday = date.toDateString() === today.toDateString();
            const isSelected = date.toDateString() === selectedDate.toDateString();

            days.push({
                date,
                day: i,
                year: date.getFullYear(),
                month: date.getMonth(),
                isCurrentMonth: true,
                hasEvents: matchesFilter(dateStr),
                isToday,
                isSelected,
            });
        }

        // Next month days to complete 42 cells (6 rows)
        const remainingSlots = 42 - days.length;
        for (let i = 1; i <= remainingSlots; i++) {
            const date = new Date(year, month + 1, i);
            const dateStr = toLocalIsoDate(date);
            days.push({
                date,
                day: i,
                year: date.getFullYear(),
                month: date.getMonth(),
                isCurrentMonth: false,
                hasEvents: matchesFilter(dateStr),
                isToday: false,
                isSelected: false,
            });
        }

        return days;
    }, [viewDate, selectedDate, syncedEvents, activeFilter, today]);

    const prevMonth = () => setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1));
    const nextMonth = () => setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1));

    const handleDateSelect = (day: CalendarDay) => {
        setSelectedDate(day.date);
        if (!day.isCurrentMonth) {
            setViewDate(new Date(day.date.getFullYear(), day.date.getMonth(), 1));
        }
    };

    const getEventsForDay = (date: Date) => {
        const dateStr = toLocalIsoDate(date);
        let filtered = syncedEvents.filter((e) => e.date === dateStr);
        if (activeFilter !== 'all') {
            filtered = filtered.filter((e) => e.type === activeFilter);
        }
        return filtered;
    };

    const selectedDayEvents = getEventsForDay(selectedDate);
    const monthName = viewDate.toLocaleString('pt-BR', { month: 'long' });
    const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    const currentMonthDays = calendarDays.filter((d) => d.isCurrentMonth);
    const mobileCarouselRef = React.useRef<HTMLDivElement | null>(null);
    const mobileDayRefs = React.useRef<Record<string, HTMLButtonElement | null>>({});

    // Centraliza automaticamente o dia de hoje (ou selecionado) no carrossel mobile
    React.useEffect(() => {
        const container = mobileCarouselRef.current;
        if (!container) return;
        const targetDay =
            currentMonthDays.find((d) => d.isSelected) ||
            currentMonthDays.find((d) => d.isToday) ||
            currentMonthDays[0];
        if (!targetDay) return;
        const key = `${targetDay.year}-${targetDay.month}-${targetDay.day}`;
        const el = mobileDayRefs.current[key];
        if (!el) return;
        const left = Math.max(0, el.offsetLeft - (container.clientWidth - el.clientWidth) / 2);
        container.scrollTo({ left, behavior: 'smooth' });
    }, [viewDate, selectedDate]);

    const filterOptions = [
        { id: 'all', label: 'Tudo', icon: <Filter size={12} /> },
        { id: 'aula', label: 'Aulas', icon: <BookOpen size={12} /> },
        { id: 'entrega', label: 'Entregas', icon: <Target size={12} /> },
        { id: 'prova', label: 'Provas', icon: <Bell size={12} /> },
    ];

    return (
        <div className={`liquid-glass rounded-[24px] flex flex-col md:flex-row gap-0 h-auto ${compactDesktop ? 'lg:h-[364px] lg:max-h-[364px]' : 'lg:h-[660px]'} w-full relative overflow-hidden shadow-xl border border-white/40 dark:border-white/10`}>
            {/* Esquerda: Calendário Grid */}
            <div className={`w-full md:w-[54%] flex flex-col min-w-0 ${compactDesktop ? 'p-3.5' : 'p-4'} border-b md:border-b-0 md:border-r border-slate-200/60 dark:border-white/10`}>
                <div className={`flex items-center justify-between gap-2 ${compactDesktop ? 'mb-2.5' : 'mb-4'}`}>
                    <div className="flex flex-col">
                        <h3 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
                            Cronograma
                        </h3>
                        <p className="text-[9.5px] font-medium text-[#006c55] dark:text-emerald-400 uppercase tracking-[0.22em] mt-1">
                            agenda acadêmica
                        </p>
                    </div>

                    <div className="flex items-center gap-1 bg-white/75 dark:bg-slate-800/75 rounded-full p-1 border border-slate-200/70 dark:border-white/10 shadow-sm">
                        <button
                            type="button"
                            onClick={prevMonth}
                            className="w-6 h-6 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 flex items-center justify-center transition-colors"
                        >
                            <ChevronLeft size={14} strokeWidth={1.75} />
                        </button>
                        <span className="text-[10.5px] font-semibold capitalize text-slate-800 dark:text-slate-100 min-w-[96px] text-center tabular-nums">
                            {monthName} {viewDate.getFullYear()}
                        </span>
                        <button
                            type="button"
                            onClick={nextMonth}
                            className="w-6 h-6 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 flex items-center justify-center transition-colors"
                        >
                            <ChevronRight size={14} strokeWidth={1.75} />
                        </button>
                    </div>
                </div>

                {/* Mobile: Carrossel de Dias horizontal centralizando Hoje / Selecionado */}
                <div
                    ref={mobileCarouselRef}
                    className="md:hidden flex items-center gap-2 overflow-x-auto snap-x snap-mandatory no-scrollbar py-1 px-1"
                >
                    {currentMonthDays.map((day) => {
                        const key = `${day.year}-${day.month}-${day.day}`;
                        const weekdayIdx = new Date(day.year, day.month, day.day).getDay();
                        const weekdayLabel = WEEKDAY_SHORT[weekdayIdx];
                        return (
                            <button
                                key={key}
                                ref={(el) => {
                                    mobileDayRefs.current[key] = el;
                                }}
                                type="button"
                                onClick={() => handleDateSelect(day)}
                                className={`snap-center shrink-0 w-[60px] h-[74px] rounded-2xl flex flex-col items-center justify-center gap-1 relative transition-all border ${
                                    day.isSelected
                                        ? 'bg-[#006c55] dark:bg-emerald-500 border-[#006c55] dark:border-emerald-400 text-white dark:text-slate-950 shadow-lg shadow-[#006c55]/25 scale-[1.03]'
                                        : day.isToday
                                        ? 'bg-emerald-50/90 dark:bg-emerald-500/15 border-[#006c55]/50 dark:border-emerald-400/40 text-[#006c55] dark:text-emerald-300'
                                        : 'bg-white/75 dark:bg-slate-800/60 border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200'
                                }`}
                            >
                                <span className="text-[19px] font-bold leading-none tabular-nums">
                                    {day.day}
                                </span>
                                <span
                                    className={`text-[10px] font-semibold uppercase tracking-wide ${
                                        day.isSelected
                                            ? 'text-white/90 dark:text-slate-950/80'
                                            : 'text-slate-400 dark:text-slate-400'
                                    }`}
                                >
                                    {weekdayLabel}
                                </span>
                                {day.hasEvents && (
                                    <span
                                        className={`absolute bottom-1.5 w-1.5 h-1.5 rounded-full ${
                                            day.isSelected
                                                ? 'bg-white dark:bg-slate-950'
                                                : 'bg-[#006c55] dark:bg-emerald-400'
                                        }`}
                                    />
                                )}
                            </button>
                        );
                    })}
                </div>

                {/* Desktop: Day Names + Calendar Grid (Intacto no computador) */}
                <div className="hidden md:grid grid-cols-7 gap-1 text-center mb-2">
                    {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((day, idx) => (
                        <span key={idx} className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase py-1">
                            {day}
                        </span>
                    ))}
                </div>

                {/* Desktop Calendar Grid */}
                <div className={`hidden md:grid grid-cols-7 ${compactDesktop ? 'gap-1' : 'gap-1.5'} flex-1 content-start`}>
                    {calendarDays.map((day, i) => (
                        <button
                            type="button"
                            key={i}
                            onClick={() => handleDateSelect(day)}
                            className={`
                                ${compactDesktop ? 'h-[36px]' : 'aspect-square'} rounded-xl flex flex-col items-center justify-center relative transition-all tabular-nums border
                                ${day.isSelected
                                    ? 'bg-[#006c55] dark:bg-emerald-500 border-[#006c55] dark:border-emerald-400 text-white dark:text-slate-950 shadow-md z-10'
                                    : day.isToday
                                        ? 'bg-emerald-50/90 dark:bg-emerald-500/15 border-[#006c55]/50 dark:border-emerald-400/40 text-[#006c55] dark:text-emerald-300'
                                        : 'bg-white/60 dark:bg-slate-800/40 hover:bg-white dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200/60 dark:border-white/5'
                                }
                                ${!day.isCurrentMonth ? 'opacity-25' : ''}
                            `}
                        >
                            <span className="text-[12px] font-semibold leading-none">{day.day}</span>
                            {day.hasEvents && (
                                <div
                                    className={`absolute bottom-1.5 w-1.5 h-1.5 rounded-full ${
                                        day.isSelected
                                            ? 'bg-white dark:bg-slate-950'
                                            : 'bg-[#006c55] dark:bg-emerald-400'
                                    }`}
                                />
                            )}
                        </button>
                    ))}
                </div>
            </div>

            {/* Direita: Atividades Filtradas */}
            <div className="w-full md:w-[46%] flex flex-col bg-slate-50/60 dark:bg-slate-950/30 min-w-0">
                {/* Header da Agenda com Filtro retrátil ao lado do ícone de hora */}
                <div className="p-3.5 border-b border-slate-200/60 dark:border-white/10 bg-white/50 dark:bg-slate-900/40">
                    <div className="flex items-center justify-between">
                        <div>
                            <h4 className="text-[28px] font-semibold text-slate-900 dark:text-white tracking-tight leading-none tabular-nums">
                                {selectedDate.getDate()}
                            </h4>
                            <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 capitalize mt-1">
                                {selectedDate.toLocaleString('pt-BR', { weekday: 'long', month: 'long' })}
                            </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => setShowFilters((v) => !v)}
                                aria-expanded={showFilters}
                                aria-label="Filtrar atividades do cronograma"
                                title="Filtrar (Tudo, Aulas, Entregas, Provas)"
                                className={`relative w-9 h-9 rounded-full border flex items-center justify-center transition-all active:scale-95 ${
                                    showFilters || activeFilter !== 'all'
                                        ? 'bg-[#006c55] dark:bg-emerald-500 border-[#006c55] dark:border-emerald-500 text-white dark:text-slate-950 shadow-sm'
                                        : 'bg-white/85 dark:bg-slate-800/80 border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400'
                                }`}
                            >
                                <Filter size={15} strokeWidth={1.85} />
                                {activeFilter !== 'all' && !showFilters && (
                                    <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-white dark:bg-slate-950" />
                                )}
                            </button>
                            <div className="w-9 h-9 rounded-full bg-white/85 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-[#006c55] dark:text-emerald-400">
                                <Clock size={16} strokeWidth={1.75} />
                            </div>
                        </div>
                    </div>

                    {/* Filtros de Tipo (retraídos por padrão; abrem ao clicar no ícone ao lado da hora) */}
                    {showFilters && (
                        <div className="flex gap-1 overflow-x-auto no-scrollbar mt-2.5 pt-2.5 border-t border-slate-200/55 dark:border-white/[0.08]">
                            {filterOptions.map(opt => (
                                <button
                                    type="button"
                                    key={opt.id}
                                    onClick={() => setActiveFilter(opt.id as any)}
                                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-medium transition-all whitespace-nowrap border ${
                                        activeFilter === opt.id
                                            ? 'bg-[#006c55] dark:bg-emerald-500 border-[#006c55] dark:border-emerald-500 text-white dark:text-slate-950'
                                            : 'bg-white/75 dark:bg-slate-800/70 border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                                    }`}
                                >
                                    {opt.icon}
                                    <span>{opt.label}</span>
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* Scrollable Atividades */}
                <div className="flex-1 overflow-y-auto p-3 space-y-2 no-scrollbar">
                    {selectedDayEvents.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-center py-8 px-4">
                            <div className="w-11 h-11 bg-white/85 dark:bg-slate-800/80 rounded-2xl flex items-center justify-center mb-2.5 border border-slate-200/70 dark:border-white/10 text-slate-400">
                                <CalendarIcon size={18} strokeWidth={1.5} />
                            </div>
                            <h5 className="text-[12px] font-semibold text-slate-700 dark:text-slate-200">
                                Dia livre
                            </h5>
                            <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 max-w-[180px]">
                                Nenhum registro para esta categoria ou data.
                            </p>
                        </div>
                    ) : (
                        selectedDayEvents.map(event => {
                            const isSwiped = swipedEventId === event.id;
                            const targetSection =
                                event.type === 'aula'
                                    ? 'section-lessons'
                                    : event.type === 'entrega'
                                    ? 'section-assignments'
                                    : 'section-evaluations';

                            return (
                                <SwipeableCard
                                    key={event.id}
                                    isOpen={isSwiped}
                                    onOpenChange={(open) => setSwipedEventId(open ? event.id : null)}
                                    trayWidth={112}
                                    tray={
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setSwipedEventId(null);
                                                document.getElementById(targetSection)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                            }}
                                            className="flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-xl text-emerald-400 hover:bg-white/10 transition-colors"
                                        >
                                            <BookOpen size={14} />
                                            <span className="text-[9px] font-semibold">Ir ao item</span>
                                        </button>
                                    }
                                >
                                    <div
                                        onClick={() => {
                                            if (isSwiped) {
                                                setSwipedEventId(null);
                                                return;
                                            }
                                            document.getElementById(targetSection)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                        }}
                                        className="group/card bg-white dark:bg-slate-900 rounded-2xl p-2.5 border border-slate-200/85 dark:border-white/[0.1] hover:border-slate-300 dark:hover:border-white/20 transition-all cursor-pointer select-none"
                                    >
                                        <div className="flex items-center justify-between gap-1.5">
                                            <h5 className="text-[12.5px] font-semibold text-slate-900 dark:text-white tracking-[-0.015em] leading-snug line-clamp-1 group-hover/card:text-[#006c55] dark:group-hover/card:text-emerald-400 transition-colors">
                                                {event.title}
                                            </h5>
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setSwipedEventId(isSwiped ? null : event.id);
                                                }}
                                                aria-label="Ações do evento"
                                                className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                                                    isSwiped
                                                        ? 'bg-[#006c55] text-white'
                                                        : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                                                }`}
                                            >
                                                <MoreHorizontal size={12} />
                                            </button>
                                        </div>

                                        <div className="flex items-center justify-between gap-1.5 mt-1.5 pt-1 border-t border-slate-100 dark:border-white/[0.08]">
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100/90 dark:bg-white/[0.06] text-[10px] font-medium text-slate-700 dark:text-slate-200 truncate">
                                                {event.subject}
                                            </span>
                                            <div className="flex items-center gap-1.5 text-[10px] font-medium text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                                                <Clock size={10} className="text-slate-400" />
                                                <span>{event.time}</span>
                                            </div>
                                        </div>
                                    </div>
                                </SwipeableCard>
                            );
                        })
                    )}
                </div>
            </div>

            <style>{`
                .no-scrollbar::-webkit-scrollbar { display: none; }
                .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
            `}</style>
        </div>
    );
};

export default UnifiedScheduler;
