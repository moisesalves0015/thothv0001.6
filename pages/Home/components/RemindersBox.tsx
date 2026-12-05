import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Reminder } from '../../../types';
import KineticCard from '../../../components/shared/KineticCard';
import SwipeableCard from '../../../components/shared/SwipeableCard';
import { auth } from '../../../firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { ReminderService } from '../../../modules/reminder/reminder.service';
import {
  Plus,
  Check,
  Trash2,
  Star,
  Share2,
  Clock,
  Calendar as CalendarIcon,
  X,
  ChevronRight,
  MessageCircle,
  AlertCircle,
  ArrowRight,
  ChevronLeft,
  User,
  BookOpen,
  Target,
  GraduationCap,
  Filter as FilterIcon,
  Bell,
  AlertTriangle,
  Pencil,
  MoreHorizontal,
  Eye
} from 'lucide-react';
import { NotificationService } from '../../../modules/notification/notification.service';

interface RemindersBoxProps {
  className?: string;
}

const RemindersBox: React.FC<RemindersBoxProps> = ({ className }) => {
  const today = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(today.getDate() + 1);

  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Carregar lembretes
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (user) {
        try {
          setLoading(true);
          const data = await ReminderService.getReminders(user.uid);
          setReminders(data);
        } catch (error) {
          console.error("Error loading reminders:", error);
        } finally {
          setLoading(false);
        }
      } else {
        setReminders([]);
        setLoading(false);
      }
    });
    return () => unsub();
  }, []);

  const [selectedReminder, setSelectedReminder] = useState<Reminder | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [isAgendaOpen, setIsAgendaOpen] = useState(false);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [activeCardMenuId, setActiveCardMenuId] = useState<string | null>(null);
  const [swipedId, setSwipedId] = useState<string | null>(null);
  const filterRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Close filter dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(event.target as Node)) {
        setIsFilterOpen(false);
      }
    };

    if (isFilterOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isFilterOpen]);

  const [isAdding, setIsAdding] = useState(false);
  const [viewDate, setViewDate] = useState(new Date());
  const [selectedDay, setSelectedDay] = useState<number | null>(new Date().getDate());
  const [activeFilter, setActiveFilter] = useState<'all' | 'study' | 'work' | 'personal' | 'exam'>('all');
  const [editingReminderId, setEditingReminderId] = useState<string | null>(null);

  const capitalizeFirst = (text: string) => {
    if (!text) return '';
    return text.charAt(0).toUpperCase() + text.slice(1);
  };

  const [newTitle, setNewTitle] = useState('');
  const [newText, setNewText] = useState('');

  const handleTitleChange = (val: string) => setNewTitle(capitalizeFirst(val));
  const handleTextChange = (val: string) => setNewText(capitalizeFirst(val));

  const [newDate, setNewDate] = useState(today.toISOString().split('T')[0]);
  const [newTime, setNewTime] = useState('12:00');
  const [newType, setNewType] = useState<'study' | 'work' | 'personal' | 'exam'>('study');

  const addReminder = async () => {
    if (!newTitle.trim() || !currentUser) return;

    const combinedDate = new Date(`${newDate}T${newTime}`);
    const itemData: Omit<Reminder, 'id'> = {
      title: newTitle,
      text: newText,
      completed: false,
      isHighlighted: false,
      isStarred: false,
      type: newType,
      timestamp: combinedDate.getTime(),
      date: newDate,
      time: newTime,
    };

    try {
      if (editingReminderId) {
        // Update Mode
        await ReminderService.updateReminder(currentUser.uid, editingReminderId, itemData);
        setReminders(reminders.map(r => r.id === editingReminderId ? { ...r, ...itemData } : r));
        if (selectedReminder?.id === editingReminderId) {
          setSelectedReminder({ id: editingReminderId, ...itemData } as Reminder);
        }
      } else {
        // Create Mode
        const addedReminder = await ReminderService.addReminder(currentUser.uid, itemData);
        setReminders([addedReminder, ...reminders]);

        // Notify about new reminder
        await NotificationService.createNotification({
          userId: currentUser.uid,
          type: 'reminder',
          title: 'Novo Lembrete Criado',
          desc: `Você agendou "${newTitle}" para ${newDate.split('-').reverse().join('/')}.`,
          metadata: { reminderId: addedReminder.id }
        });
      }

      resetForm();
    } catch (error) {
      console.error("Error saving reminder:", error);
    }
  };

  const getDueAlert = (timestamp: number) => {
    const now = new Date();
    const dueDate = new Date(timestamp);
    const diffTime = dueDate.getTime() - now.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) return { text: "Atrasado", color: "text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 border-rose-200/70 dark:border-rose-400/25" };
    if (diffDays === 0) return { text: "Hoje", color: "text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200/70 dark:border-emerald-400/25" };
    if (diffDays === 1) return { text: "Amanhã", color: "text-blue-600 dark:text-blue-300 bg-blue-50 dark:bg-blue-500/15 border-blue-200/70 dark:border-blue-400/25" };
    if (diffDays <= 3) return { text: `em ${diffDays} dias`, color: "text-amber-600 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 border-amber-200/70 dark:border-amber-400/25" };
    return null;
  };

  // Trigger notifications for upcoming reminders
  useEffect(() => {
    if (!currentUser || reminders.length === 0) return;

    const checkReminders = async () => {
      const now = new Date().getTime();
      const upcoming = reminders.filter(r =>
        !r.completed &&
        r.timestamp > now &&
        (r.timestamp - now) <= 3 * 24 * 60 * 60 * 1000 // 3 days
      );

      // Simple deduplication logic: only notify if not recently notified (mocked here or use metadata)
      // Since this is client-side, we'll just implement the alert labels for now
    };

    checkReminders();
  }, [currentUser, reminders]);

  const resetForm = () => {
    setNewTitle('');
    setNewText('');
    setNewDate(today.toISOString().split('T')[0]);
    setNewTime('12:00');
    setNewType('study');
    setEditingReminderId(null);
    setIsAdding(false);
  };

  const startEdit = (reminder: Reminder) => {
    setNewTitle(reminder.title);
    setNewText(reminder.text);
    setNewDate(reminder.date || today.toISOString().split('T')[0]);
    setNewTime(reminder.time || '12:00');
    setNewType(reminder.type);
    setEditingReminderId(reminder.id);
    setIsAdding(true);
  };

  const toggleComplete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentUser) return;

    const reminder = reminders.find(r => r.id === id);
    if (!reminder) return;

    const newCompleted = !reminder.completed;

    // Otimistic Global Update
    setReminders(reminders.map(r => r.id === id ? { ...r, completed: newCompleted } : r));

    try {
      await ReminderService.updateReminder(currentUser.uid, id, { completed: newCompleted });
    } catch (error) {
      console.error("Error updating reminder:", error);
      // Revert on error if needed
    }
  };

  const toggleStar = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentUser) return;

    const reminder = reminders.find(r => r.id === id);
    if (!reminder) return;

    const newStarred = !reminder.isStarred;

    setReminders(reminders.map(r => r.id === id ? { ...r, isStarred: newStarred } : r));

    try {
      await ReminderService.updateReminder(currentUser.uid, id, { isStarred: newStarred });
    } catch (error) {
      console.error("Error updating star:", error);
    }
  };

  const handleDelete = async (id: string) => {
    if (!currentUser) return;

    // Optimistic
    setReminders(reminders.filter(r => r.id !== id));
    setDeleteConfirmId(null);
    if (selectedReminder?.id === id) setSelectedReminder(null);

    try {
      await ReminderService.deleteReminder(currentUser.uid, id);
    } catch (error) {
      console.error("Error deleting reminder:", error);
    }
  };

  const shareReminder = async (reminder: Reminder, type: 'internal' | 'external') => {
    if (type === 'external') {
      const formattedDate = reminder.date ? reminder.date.split('-').reverse().join('/') : 'Hoje';
      const formattedTime = reminder.time || '--:--';

      const shareText = `✨ Olha esse lembrete que eu criei no Thoth\n\n📌 Título: ${reminder.title}\n\n📝 ${reminder.text}\n\n⏰ Data e hora:\n${formattedDate} às ${formattedTime}\n\n🚀 Junte-se a essa comunidade no Thoth`;

      if (navigator.share) {
        try {
          await navigator.share({
            title: reminder.title,
            text: shareText,
          });
        } catch (err) {
          console.debug('User cancelled share or browser error:', err);
        }
      } else {
        try {
          await navigator.clipboard.writeText(shareText);
          alert('Conteúdo copiado para a área de transferência!');
        } catch (err) {
          console.error('Failed to copy text: ', err);
        }
      }
    } else {
      alert(`Compartilhando "${reminder.title}" com suas conexões Thoth...`);
    }
  };

  const calendarData = useMemo(() => {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDayOfMonth = new Date(year, month, 1).getDay();
    const days = [];
    for (let i = 0; i < firstDayOfMonth; i++) days.push(null);
    for (let i = 1; i <= daysInMonth; i++) days.push(i);
    const monthName = viewDate.toLocaleString('pt-BR', { month: 'long' });
    return { days, monthName, year, month };
  }, [viewDate]);

  const prevMonth = () => setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1));
  const nextMonth = () => setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1));

  const getRemindersForDay = (day: number | null) => {
    if (!day) return [];
    return reminders.filter(r => {
      const d = new Date(r.timestamp);
      return d.getDate() === day &&
        d.getMonth() === calendarData.month &&
        d.getFullYear() === calendarData.year;
    });
  };

  const filteredReminders = useMemo(() => {
    const filtered = activeFilter === 'all'
      ? reminders
      : reminders.filter(r => r.type === activeFilter);

    // Sort: Non-completed first, then by date
    return [...filtered].sort((a, b) => {
      if (a.completed === b.completed) return a.timestamp - b.timestamp;
      return a.completed ? 1 : -1;
    });
  }, [reminders, activeFilter]);

  const getTypeConfig = (type?: string) => {
    switch (type) {
      case 'study': return { label: 'Estudo', color: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-100', icon: BookOpen };
      case 'work': return { label: 'Trabalho', color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-100', icon: Target };
      case 'exam': return { label: 'Prova', color: 'text-red-600', bg: 'bg-red-50', border: 'border-red-100', icon: GraduationCap };
      case 'personal': return { label: 'Pessoal', color: 'text-purple-600', bg: 'bg-purple-50', border: 'border-purple-100', icon: User };
      default: return { label: 'Geral', color: 'text-slate-600', bg: 'bg-slate-50', border: 'border-slate-100', icon: BookOpen };
    }
  };

  const typeFilters = [
    { id: 'all', label: 'Todos', icon: BookOpen, color: 'text-slate-600', bg: 'bg-slate-50' },
    { id: 'study', label: 'Estudo', icon: BookOpen, color: 'text-emerald-600', bg: 'bg-emerald-50' },
    { id: 'work', label: 'Trabalho', icon: Target, color: 'text-blue-600', bg: 'bg-blue-50' },
    { id: 'exam', label: 'Provas', icon: GraduationCap, color: 'text-red-600', bg: 'bg-red-50' },
    { id: 'personal', label: 'Pessoal', icon: User, color: 'text-purple-600', bg: 'bg-purple-50' },
  ];

  return (
    <div className={`w-full lg:w-[315px] flex flex-col liquid-glass rounded-[24px] overflow-hidden shadow-2xl relative border border-white/40 dark:border-white/10 group ${className || 'h-auto lg:h-[380px]'}`}>
      {/* Header */}
      <div className="flex flex-col px-3 pt-3 pb-2 flex-shrink-0 z-10">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col">
            <h2 className="text-lg font-black text-slate-900 dark:text-white tracking-tight leading-none">Lembretes</h2>
            <span className="text-[10px] uppercase tracking-[0.2em] font-black text-[#006c55] dark:text-emerald-400 mt-0.5">
              organização acadêmica
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Type Filter Dropdown */}
            <div className="relative" ref={filterRef}>
              <button
                onClick={() => setIsFilterOpen(!isFilterOpen)}
                className={`w-8 h-8 flex items-center justify-center rounded-full transition-all ${isFilterOpen ?
                  'bg-[#006c55] text-white shadow-lg shadow-[#006c55]/25' :
                  'bg-white/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:text-[#006c55] dark:hover:text-emerald-400 hover:bg-white dark:hover:bg-slate-700 border border-slate-200/80 dark:border-white/15 shadow-sm'
                  } active:scale-95`}
                title="Filtrar"
              >
                <FilterIcon size={16} />
              </button>

              {/* Dropdown Menu */}
              {isFilterOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-44 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/80 dark:border-white/15 rounded-2xl shadow-2xl z-50 py-1.5 animate-in fade-in slide-in-from-top-2 duration-200">
                  <div className="px-3 py-1.5 border-b border-slate-100 dark:border-white/10">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">Tipo de Lembrete</span>
                  </div>
                  {typeFilters.map((filter) => {
                    const Icon = filter.icon;
                    const isActive = activeFilter === filter.id;
                    const count = filter.id === 'all'
                      ? reminders.length
                      : reminders.filter(r => r.type === filter.id).length;

                    return (
                      <button
                        key={filter.id}
                        onClick={() => {
                          setActiveFilter(filter.id as any);
                          setIsFilterOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-1.5 text-left transition-colors ${isActive ?
                          'bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 font-semibold' :
                          'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06]'
                          }`}
                      >
                        <div className="flex items-center gap-2">
                          <Icon size={12} className={isActive ? filter.color : 'text-slate-400'} />
                          <span className="text-[11px] font-medium">{filter.label}</span>
                        </div>
                        {count > 0 && (
                          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${isActive ?
                            'bg-[#006c55] text-white' :
                            'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                            }`}>
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              onClick={() => setIsAdding(true)}
              className="w-8 h-8 rounded-full bg-white/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:text-[#006c55] dark:hover:text-emerald-400 hover:bg-white dark:hover:bg-slate-700 transition-all border border-slate-200/80 dark:border-white/15 shadow-sm active:scale-95 flex items-center justify-center"
              title="Novo Lembrete"
            >
              <Plus size={16} strokeWidth={3} />
            </button>
          </div>
        </div>
      </div>

      {/* Lista de Lembretes */}
      <div
        ref={listRef}
        className="relative flex-1 overflow-y-auto no-scrollbar px-3 pb-3 pt-1 space-y-1.5 bg-transparent"
      >
        {loading ? (
          <div className="flex flex-col items-center justify-center h-full">
            <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-[#006c55] dark:border-emerald-400"></div>
            <p className="mt-2 text-xs font-semibold text-slate-500 dark:text-slate-400">Carregando...</p>
          </div>
        ) : filteredReminders.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center py-8 opacity-65 text-center animate-in fade-in">
            <div className="w-12 h-12 bg-white/80 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 rounded-2xl flex items-center justify-center mb-3">
              <Check size={22} className="text-[#006c55] dark:text-emerald-400" />
            </div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-slate-700 dark:text-slate-200">Tudo em dia!</p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 max-w-[180px]">
              {activeFilter === 'all'
                ? 'Nenhum lembrete criado ainda'
                : `Nenhum lembrete do tipo ${typeFilters.find(f => f.id === activeFilter)?.label.toLowerCase()}`}
            </p>
          </div>
        ) : (
          filteredReminders.map((reminder, idx) => {
            const typeConfig = getTypeConfig(reminder.type);
            const TypeIcon = typeConfig.icon;
            const alert = getDueAlert(reminder.timestamp);
            const isMenuActive = activeCardMenuId === reminder.id;
            const isSwiped = swipedId === reminder.id;

            return (
              <KineticCard
                key={reminder.id}
                scrollContainerRef={listRef}
                axis="y"
                index={idx}
                accent={reminder.isStarred ? 'amber' : 'emerald'}
                elevated={isMenuActive}
                layoutAnimate
                className="rounded-2xl"
              >
                <SwipeableCard
                  isOpen={isSwiped}
                  onOpenChange={(open) => {
                    setSwipedId(open ? reminder.id : null);
                    if (open) setActiveCardMenuId(null);
                  }}
                  disabled={isMenuActive}
                  allowOverflow={isMenuActive}
                  tray={
                    <>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          startEdit(reminder);
                          setSwipedId(null);
                        }}
                        className="flex flex-col items-center justify-center gap-0.5 w-10 h-11 rounded-xl text-white/90 hover:bg-white/15 transition-colors"
                        title="Editar lembrete"
                      >
                        <Pencil size={13} className="text-emerald-400" />
                        <span className="text-[8.5px] font-semibold">Editar</span>
                      </button>
                      <button
                        onClick={(e) => {
                          toggleStar(reminder.id, e);
                          setSwipedId(null);
                        }}
                        className="flex flex-col items-center justify-center gap-0.5 w-10 h-11 rounded-xl text-white/90 hover:bg-white/15 transition-colors"
                        title="Priorizar"
                      >
                        <Star size={13} className="text-amber-400" fill={reminder.isStarred ? 'currentColor' : 'none'} />
                        <span className="text-[8.5px] font-semibold">Prior.</span>
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteConfirmId(reminder.id);
                          setSwipedId(null);
                        }}
                        className="flex flex-col items-center justify-center gap-0.5 w-10 h-11 rounded-xl text-rose-300 hover:bg-rose-500/25 transition-colors"
                        title="Excluir lembrete"
                      >
                        <Trash2 size={13} />
                        <span className="text-[8.5px] font-semibold">Excluir</span>
                      </button>
                    </>
                  }
                >
                  <div
                    onClick={() => {
                      if (isSwiped) {
                        setSwipedId(null);
                        return;
                      }
                      setSelectedReminder(reminder);
                    }}
                    className={`thoth-card-surface group/card relative flex flex-col p-2.5 rounded-2xl border transition-colors cursor-pointer ${reminder.completed
                      ? 'bg-slate-50 dark:bg-slate-900 border-slate-200/70 dark:border-white/[0.06]'
                      : reminder.isStarred
                        ? 'bg-gradient-to-br from-amber-50 via-white to-white dark:from-amber-950/60 dark:via-slate-900 dark:to-slate-900 border-amber-300/75 dark:border-amber-400/35'
                        : 'bg-white dark:bg-slate-900 border-slate-200/85 dark:border-white/[0.1] hover:border-slate-300 dark:hover:border-white/20'
                      }`}
                  >
                    {/* Top Row: Circular Check + Editorial Title + Star & Menu */}
                    <div className="flex items-start gap-2">
                      <motion.button
                        whileHover={{ scale: 1.12 }}
                        whileTap={{ scale: 0.85 }}
                        transition={{ type: 'spring', stiffness: 420, damping: 20 }}
                        onClick={(e) => toggleComplete(reminder.id, e)}
                        className={`mt-0.5 w-[18px] h-[18px] rounded-full flex items-center justify-center shrink-0 transition-all ${reminder.completed
                          ? 'bg-[#006c55] text-white border border-[#006c55]'
                          : 'bg-white dark:bg-slate-800 text-transparent hover:text-[#006c55]/60 border border-slate-300 dark:border-slate-600 hover:border-[#006c55] dark:hover:border-emerald-400'
                          }`}
                        title={reminder.completed ? 'Marcar como pendente' : 'Concluir lembrete'}
                      >
                        <Check size={10} strokeWidth={3} />
                      </motion.button>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <h4 className={`text-[12.5px] font-semibold tracking-[-0.015em] leading-snug line-clamp-1 transition-colors ${reminder.completed ? 'text-slate-400 dark:text-slate-500 line-through' : 'text-slate-900 dark:text-white group-hover/card:text-[#006c55] dark:group-hover/card:text-emerald-400'}`}>
                            {reminder.title}
                          </h4>

                          <div className="flex items-center gap-0.5 shrink-0">
                            <motion.button
                              whileHover={{ scale: 1.18, rotate: 10 }}
                              whileTap={{ scale: 0.84 }}
                              transition={{ type: 'spring', stiffness: 420, damping: 18 }}
                              onClick={(e) => toggleStar(reminder.id, e)}
                              className={`w-5 h-5 flex items-center justify-center rounded-full transition-colors ${reminder.isStarred ? 'text-amber-400' : 'text-slate-300 dark:text-slate-600 hover:text-amber-400'}`}
                              title="Priorizar"
                            >
                              <Star size={12} fill={reminder.isStarred ? 'currentColor' : 'none'} strokeWidth={2.2} />
                            </motion.button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setSwipedId(null);
                                setActiveCardMenuId(isMenuActive ? null : reminder.id);
                              }}
                              className="w-5 h-5 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
                              title="Mais opções"
                            >
                              <MoreHorizontal size={12} />
                            </button>
                          </div>
                        </div>

                        {/* Description + Subtle Due Indicator */}
                        {(reminder.text || (alert && !reminder.completed)) && (
                          <div className="flex items-center justify-between gap-1.5 mt-0.5">
                            <p className="text-[11px] font-normal text-slate-500 dark:text-slate-400 line-clamp-1 leading-snug">
                              {reminder.text}
                            </p>
                            {alert && !reminder.completed && (
                              <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9.5px] font-medium whitespace-nowrap border ${alert.color}`}>
                                {alert.text}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Bottom Hairline Meta Strip */}
                    <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-slate-100 dark:border-white/[0.08]">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100/90 dark:bg-white/[0.06] text-[10px] font-medium text-slate-700 dark:text-slate-200">
                        <TypeIcon size={10} className={typeConfig.color} />
                        {typeConfig.label}
                      </span>

                      <div className="flex items-center gap-1.5 text-[10px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                        <CalendarIcon size={10} className="text-slate-400" />
                        <span>{reminder.date ? reminder.date.split('-').reverse().slice(0, 2).join('/') : 'Hoje'}</span>
                        <span className="text-slate-300 dark:text-slate-600">·</span>
                        <span>{reminder.time || '--:--'}</span>
                      </div>
                    </div>

                    {/* Menu Dropdown do Card de Lembrete */}
                    {isMenuActive && (
                      <>
                        <div className="fixed inset-0 z-[40]" onClick={(e) => { e.stopPropagation(); setActiveCardMenuId(null); }} />
                        <div
                          className="absolute right-2 top-8 w-44 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-xl shadow-[0_12px_36px_rgba(0,0,0,0.2)] border border-slate-200/80 dark:border-white/15 z-[51] py-1 animate-in fade-in zoom-in-95 duration-200"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            onClick={() => {
                              setSelectedReminder(reminder);
                              setActiveCardMenuId(null);
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors"
                          >
                            <Eye size={12} /> Ver detalhes
                          </button>
                          <button
                            onClick={() => {
                              startEdit(reminder);
                              setActiveCardMenuId(null);
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors"
                          >
                            <Pencil size={12} /> Editar lembrete
                          </button>
                          <button
                            onClick={(e) => {
                              toggleComplete(reminder.id, e);
                              setActiveCardMenuId(null);
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors"
                          >
                            <Check size={12} /> {reminder.completed ? 'Reabrir' : 'Concluir'}
                          </button>
                          <button
                            onClick={(e) => {
                              toggleStar(reminder.id, e);
                              setActiveCardMenuId(null);
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors"
                          >
                            <Star size={12} /> {reminder.isStarred ? 'Remover prioridade' : 'Priorizar'}
                          </button>
                          <button
                            onClick={() => {
                              shareReminder(reminder, 'external');
                              setActiveCardMenuId(null);
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors"
                          >
                            <Share2 size={12} /> Compartilhar
                          </button>
                          <div className="h-px bg-slate-100 dark:bg-white/10 my-1 mx-2" />
                          <button
                            onClick={() => {
                              setDeleteConfirmId(reminder.id);
                              setActiveCardMenuId(null);
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[11px] font-medium text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20 transition-colors"
                          >
                            <Trash2 size={12} /> Excluir
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </SwipeableCard>
              </KineticCard>
            );
          })
        )}
      </div>


      {/* Modal: Novo Lembrete */}
      {isAdding && (
        <div className="absolute inset-0 z-[60] bg-gradient-to-br from-white to-white/95 dark:from-slate-900 dark:to-slate-800 p-3.5 flex flex-col animate-in slide-in-from-right duration-300">
          <div className="flex justify-between items-center mb-3">
            <div className="flex flex-col">
              <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-tight">
                {editingReminderId ? 'Editar Lembrete' : 'Novo Lembrete'}
              </h3>
              <span className="text-[9px] uppercase tracking-[0.2em] font-bold text-[#006c55] mt-0.5 opacity-80">
                {editingReminderId ? 'atualize sua rotina' : 'organize sua rotina'}
              </span>
            </div>
            <button onClick={resetForm} className="p-1 text-slate-400 hover:text-slate-900 transition-colors">
              <X size={20} />
            </button>
          </div>

          <div className="space-y-3 flex-1 overflow-y-auto no-scrollbar pb-2">
            {/* Type Selection */}
            <div className="space-y-1">
              <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-0.5">Tipo</label>
              <div className="grid grid-cols-4 gap-1.5">
                {typeFilters.slice(1).map((filter) => {
                  const Icon = filter.icon;
                  const isActive = newType === filter.id;
                  return (
                    <button
                      key={filter.id}
                      type="button"
                      onClick={() => setNewType(filter.id as any)}
                      className={`flex flex-col items-center justify-center p-2 rounded-xl border transition-all ${isActive
                        ? `${filter.bg} dark:bg-emerald-950/30 border-2 ${filter.color.replace('text-', 'border-')} font-bold`
                        : 'bg-white dark:bg-slate-800 border-slate-100 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                        }`}
                    >
                      <Icon size={14} className={isActive ? filter.color : 'text-slate-400'} />
                      <span className={`text-[9px] font-bold mt-1 ${isActive ? filter.color : 'text-slate-500'}`}>
                        {filter.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-0.5">Título</label>
              <input
                type="text"
                placeholder="Ex: Entrega de Projeto"
                value={newTitle}
                onChange={e => handleTitleChange(e.target.value)}
                className="w-full h-10 bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-xl px-3 font-bold text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#006c55]/20 focus:border-[#006c55] transition-all"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-0.5">Descrição</label>
              <textarea
                placeholder="Detalhes do lembrete..."
                value={newText}
                onChange={e => handleTextChange(e.target.value)}
                className="w-full h-20 bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-xl p-3 font-medium text-sm text-slate-600 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-[#006c55]/20 focus:border-[#006c55] transition-all resize-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-slate-500 dark:text-slate-400 tracking-widest ml-0.5">Data</label>
                <input
                  type="date"
                  value={newDate}
                  onChange={e => setNewDate(e.target.value)}
                  className="w-full h-10 bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-xl px-3 font-bold text-sm text-slate-700 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#006c55]/20 focus:border-[#006c55] transition-all"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-slate-500 dark:text-slate-400 tracking-widest ml-0.5">Hora</label>
                <input
                  type="time"
                  value={newTime}
                  onChange={e => setNewTime(e.target.value)}
                  className="w-full h-10 bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-xl px-3 font-bold text-sm text-slate-700 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#006c55]/20 focus:border-[#006c55] transition-all"
                />
              </div>
            </div>
          </div>

          <button
            onClick={addReminder}
            disabled={!newTitle.trim()}
            className="w-full h-10 bg-gradient-to-r from-[#006c55] via-[#007a62] to-[#00876a] text-white rounded-xl font-black text-[9px] uppercase tracking-widest shadow-xl shadow-[#006c55]/20 hover:shadow-2xl hover:shadow-[#006c55]/30 disabled:opacity-50 disabled:cursor-not-allowed transition-all mt-3 flex items-center justify-center gap-1.5"
          >
            {editingReminderId ? <Check size={14} /> : <Plus size={14} />}
            <span>{editingReminderId ? 'Salvar Alterações' : 'Adicionar Lembrete'}</span>
          </button>
        </div>
      )}

      {/* Modal: Detalhes do Lembrete */}
      {selectedReminder && (
        <div className="absolute inset-0 z-[70] bg-gradient-to-br from-white to-white/95 dark:from-slate-900 dark:to-slate-800 p-3.5 flex flex-col animate-in slide-in-from-bottom duration-300">
          <div className="flex justify-between items-center mb-3">
            <div className="flex gap-1.5 items-center">
              <button
                onClick={(e) => toggleStar(selectedReminder.id, e as any)}
                className={`${selectedReminder.isStarred ? 'text-amber-400' : 'text-slate-300'} transition-colors`}
              >
                <Star size={20} fill={selectedReminder.isStarred ? 'currentColor' : 'none'} strokeWidth={3} />
              </button>
              <button
                onClick={() => {
                  startEdit(selectedReminder);
                  setSelectedReminder(null);
                }}
                className="w-8 h-8 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center hover:bg-slate-200 transition-all active:scale-95"
                title="Editar lembrete"
              >
                <Pencil size={14} />
              </button>
            </div>
            <button onClick={() => setSelectedReminder(null)} className="p-1 text-slate-400 hover:text-slate-900 transition-colors">
              <X size={20} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto no-scrollbar">
            {/* Type Badge */}
            <div className="mb-2.5">
              {(() => {
                const typeConfig = getTypeConfig(selectedReminder.type);
                const TypeIcon = typeConfig.icon;
                return (
                  <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg ${typeConfig.bg} ${typeConfig.border}`}>
                    <TypeIcon size={12} className={typeConfig.color} />
                    <span className={`text-[10px] font-black uppercase tracking-tighter ${typeConfig.color}`}>
                      {typeConfig.label}
                    </span>
                  </div>
                );
              })()}
            </div>

            <h3 className="text-lg font-black text-slate-900 dark:text-white mb-2.5 leading-tight">{selectedReminder.title}</h3>

            <div className="flex flex-wrap gap-2 mb-3">
              <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 rounded-xl border border-slate-200/70 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                <CalendarIcon size={13} className="text-[#006c55] dark:text-emerald-400" />
                {selectedReminder.date?.split('-').reverse().join('/')}
              </div>
              <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 rounded-xl border border-slate-200/70 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                <Clock size={13} className="text-[#006c55] dark:text-emerald-400" />
                {selectedReminder.time}
              </div>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 font-medium leading-relaxed bg-gradient-to-br from-slate-50/50 to-white dark:from-slate-800/50 dark:to-slate-800 p-3 rounded-xl border border-slate-100 dark:border-slate-700 mb-4">
              {selectedReminder.text}
            </p>

            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase text-slate-500 dark:text-slate-400 tracking-widest ml-0.5">Compartilhar</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => shareReminder(selectedReminder, 'internal')}
                  className="h-9 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  <Share2 size={13} />
                  <span>Thoth Rede</span>
                </button>
                <button
                  onClick={() => shareReminder(selectedReminder, 'external')}
                  className="h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-400/25 font-bold text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all hover:bg-emerald-100 dark:hover:bg-emerald-500/25"
                >
                  <MessageCircle size={13} />
                  <span>Nativo</span>
                </button>
              </div>
            </div>
          </div>

          <button
            onClick={() => setDeleteConfirmId(selectedReminder.id)}
            className="h-9 w-full rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white transition-all font-bold uppercase text-[10px] tracking-wider mt-3 flex items-center justify-center gap-1.5 border border-rose-200/70 dark:border-rose-400/25"
          >
            <Trash2 size={13} />
            <span>Excluir Lembrete</span>
          </button>
        </div>
      )}

      {isAgendaOpen && (
        <div className="absolute inset-0 z-[80] glass-panel-dark backdrop-blur-2xl p-3.5 flex flex-col animate-in slide-in-from-bottom duration-500">
          <div className="flex justify-between items-center mb-1.5">
            <h3 className="text-base font-black text-slate-900 uppercase tracking-tight">Agenda</h3>
            <button onClick={() => setIsAgendaOpen(false)} className="p-1 text-slate-400 hover:text-slate-900 transition-colors">
              <X size={20} />
            </button>
          </div>

          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-xs font-black uppercase tracking-widest text-[#006c55] capitalize">
                {calendarData.monthName} {calendarData.year}
              </span>
              <div className="hidden md:flex gap-1.5">
                <button onClick={prevMonth} className="p-1 text-slate-400 hover:text-[#006c55] transition-colors">
                  <ChevronLeft size={16} />
                </button>
                <button onClick={nextMonth} className="p-1 text-slate-400 hover:text-[#006c55] transition-colors">
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 mb-1">
              {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, i) => (
                <div key={i} className="text-center text-[10px] font-black text-slate-300 uppercase py-0.5">
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 flex-1">
              {calendarData.days.map((day, i) => {
                const dayReminders = getRemindersForDay(day);
                const isToday = day === new Date().getDate() &&
                  calendarData.month === new Date().getMonth() &&
                  calendarData.year === new Date().getFullYear();
                const hasPriority = dayReminders.some(r => r.isStarred);
                const hasFuture = day && (new Date(calendarData.year, calendarData.month, day) > new Date());

                return (
                  <div
                    key={i}
                    onClick={() => dayReminders.length > 0 && setSelectedDay(day)}
                    className={`aspect-square rounded-lg border flex flex-col items-center justify-center relative transition-all cursor-pointer ${!day
                      ? 'opacity-0 pointer-events-none'
                      : (day === selectedDay)
                        ? 'bg-[#006c55]/10 border-[#006c55] text-[#006c55]'
                        : isToday
                          ? 'bg-gradient-to-br from-[#006c55] to-[#00876a] border-[#006c55] text-white'
                          : dayReminders.length > 0
                            ? 'bg-gradient-to-br from-white to-white/95 border-[#006c55]/20 text-slate-900'
                            : 'bg-slate-50/50 border-slate-100 text-slate-400'
                      }`}
                  >
                    <span className={`text-xs font-black ${isToday ? 'text-white' : 'text-slate-900'}`}>
                      {day}
                    </span>

                    {dayReminders.length > 0 && (
                      <div className="absolute bottom-1 flex gap-0.5">
                        <div className={`w-1.5 h-1.5 rounded-full ${isToday ? 'bg-white' : 'bg-[#006c55]'}`} />
                        {hasPriority && <div className={`w-1.5 h-1.5 rounded-full ${isToday ? 'bg-white' : 'bg-amber-400'}`} />}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-2.5 flex flex-wrap gap-3">
              <div className="flex items-center gap-1.5">
                <div className="w-2 h-2 rounded-full bg-[#006c55]" />
                <span className="text-[9px] font-black text-slate-400 uppercase tracking-tighter">Hoje</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-2 h-2 rounded-full bg-amber-400" />
                <span className="text-[9px] font-black text-slate-400 uppercase tracking-tighter">Prioritário</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-2 h-2 rounded-full bg-slate-300" />
                <span className="text-[9px] font-black text-slate-400 uppercase tracking-tighter">Com Lembrete</span>
              </div>
            </div>

            {/* Reminders for Selected Day */}
            <div className="mt-3 flex-1 overflow-y-auto no-scrollbar">
              {selectedDay ? (
                <>
                  <div className="flex items-center justify-between mb-2 border-b border-slate-100 pb-1.5">
                    <span className="text-[10px] font-black uppercase tracking-widest text-[#006c55]">
                      Lembretes do dia {selectedDay}
                    </span>
                    <span className="text-[9px] font-bold text-slate-400">
                      {getRemindersForDay(selectedDay).length} item(s)
                    </span>
                  </div>
                  <div className="space-y-1.5 pb-2">
                    {getRemindersForDay(selectedDay).map(reminder => {
                      const typeCfg = getTypeConfig(reminder.type);
                      const ICfg = typeCfg.icon;
                      return (
                        <div
                          key={reminder.id}
                          onClick={() => setSelectedReminder(reminder)}
                          className="flex items-center justify-between p-2 rounded-xl bg-slate-50/50 border border-slate-100 hover:bg-white hover:shadow-md transition-all cursor-pointer group"
                        >
                          <div className="flex items-center gap-2">
                            <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${typeCfg.bg}`}>
                              <ICfg size={13} className={typeCfg.color} />
                            </div>
                            <div>
                              <h5 className="text-[12px] font-bold text-slate-900 leading-tight line-clamp-1">{reminder.title}</h5>
                              <p className="text-[10px] text-slate-500 line-clamp-1">{reminder.time}</p>
                            </div>
                          </div>
                          <ChevronRight size={14} className="text-slate-300 group-hover:text-[#006c55] group-hover:translate-x-1 transition-all" />
                        </div>
                      );
                    })}
                    {getRemindersForDay(selectedDay).length === 0 && (
                      <p className="text-center py-5 text-[10px] font-bold text-slate-400">Nenhum lembrete para este dia.</p>
                    )}
                  </div>
                </>
              ) : (
                <div className="h-full flex flex-col items-center justify-center opacity-40">
                  <CalendarIcon size={28} className="text-slate-300 mb-1.5" />
                  <p className="text-[10px] font-black uppercase tracking-widest">Selecione um dia</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirmação de Exclusão */}
      {deleteConfirmId && (
        <div className="absolute inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3.5 animate-in fade-in duration-300">
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/15 rounded-2xl p-4 w-full max-w-[260px] shadow-2xl flex flex-col items-center text-center animate-in zoom-in-95 duration-300">
            <div className="w-11 h-11 bg-rose-50 dark:bg-rose-500/20 text-rose-500 rounded-full flex items-center justify-center mb-2.5">
              <AlertCircle size={20} />
            </div>
            <h4 className="text-sm font-black text-slate-900 dark:text-white mb-1">Excluir lembrete?</h4>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-4 leading-relaxed">
              Esta ação não pode ser desfeita. O lembrete será removido permanentemente.
            </p>

            <div className="flex flex-col gap-1.5 w-full">
              <button
                onClick={() => handleDelete(deleteConfirmId)}
                className="h-10 bg-gradient-to-r from-rose-500 to-rose-600 text-white rounded-xl font-bold text-[10px] uppercase tracking-widest hover:from-rose-600 hover:to-rose-700 transition-all"
              >
                Confirmar Exclusão
              </button>
              <button
                onClick={() => setDeleteConfirmId(null)}
                className="h-10 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-200 rounded-xl font-bold text-[10px] uppercase tracking-widest hover:bg-slate-50 dark:hover:bg-slate-700 transition-all border border-slate-200 dark:border-slate-700"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      <style jsx="true">{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
        input[type="date"], input[type="time"] { 
          appearance: none; 
          -webkit-appearance: none; 
        }
      `}</style>
    </div>
  );
};

export default RemindersBox;