import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { Reminder } from '../../../types';
import KineticCard from '../../../components/shared/KineticCard';
import SwipeableCard from '../../../components/shared/SwipeableCard';
import { useMobileExpandFocus } from '../../../hooks/useMobileExpandFocus';
import { useShareToChat } from '../../../contexts/ShareToChatContext';
import { ChatShareService } from '../../../modules/chat/chat-share.service';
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
import { useProgressiveList } from '../../../hooks/useProgressiveList';
import { LoadMoreTrigger } from '../../../components/shared/LoadMoreTrigger';

interface RemindersBoxProps {
  className?: string;
}

const RemindersBox: React.FC<RemindersBoxProps> = ({ className }) => {
  const { openShareToChat } = useShareToChat();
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
    setSelectedReminder(prev => (prev && prev.id === id ? { ...prev, completed: newCompleted } : prev));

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
    setSelectedReminder(prev => (prev && prev.id === id ? { ...prev, isStarred: newStarred } : prev));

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
          toast.success('Lembrete copiado para a área de transferência!');
        } catch (err) {
          console.error('Failed to copy text: ', err);
        }
      }
    } else {
      openShareToChat(ChatShareService.fromReminder(reminder));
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

  const {
    visibleItems: visibleReminders,
    hasMore: hasMoreReminders,
    remainingCount: remainingReminders,
    loadMore: loadMoreReminders,
    sentinelRef: remindersSentinelRef,
  } = useProgressiveList(filteredReminders, {
    initialCount: 6,
    step: 6,
    resetKey: activeFilter,
  });

  const getTypeConfig = (type?: string) => {
    switch (type) {
      case 'study': return {
        label: 'Estudo',
        color: 'text-emerald-700 dark:text-emerald-300',
        bg: 'bg-emerald-50 dark:bg-emerald-500/15',
        border: 'border-emerald-200/70 dark:border-emerald-400/25',
        activeBorder: 'border-[#006c55] dark:border-emerald-400',
        icon: BookOpen
      };
      case 'work': return {
        label: 'Trabalho',
        color: 'text-blue-700 dark:text-blue-300',
        bg: 'bg-blue-50 dark:bg-blue-500/15',
        border: 'border-blue-200/70 dark:border-blue-400/25',
        activeBorder: 'border-blue-600 dark:border-blue-400',
        icon: Target
      };
      case 'exam': return {
        label: 'Prova',
        color: 'text-rose-700 dark:text-rose-300',
        bg: 'bg-rose-50 dark:bg-rose-500/15',
        border: 'border-rose-200/70 dark:border-rose-400/25',
        activeBorder: 'border-rose-600 dark:border-rose-400',
        icon: GraduationCap
      };
      case 'personal': return {
        label: 'Pessoal',
        color: 'text-violet-700 dark:text-violet-300',
        bg: 'bg-violet-50 dark:bg-violet-500/15',
        border: 'border-violet-200/70 dark:border-violet-400/25',
        activeBorder: 'border-violet-600 dark:border-violet-400',
        icon: User
      };
      default: return {
        label: 'Geral',
        color: 'text-slate-600 dark:text-slate-300',
        bg: 'bg-slate-100 dark:bg-white/10',
        border: 'border-slate-200/70 dark:border-white/15',
        activeBorder: 'border-slate-500 dark:border-slate-400',
        icon: BookOpen
      };
    }
  };

  const typeFilters = [
    { id: 'all', label: 'Todos', icon: BookOpen, color: 'text-slate-700 dark:text-slate-200', bg: 'bg-slate-100 dark:bg-white/10', activeBorder: 'border-slate-500 dark:border-slate-400' },
    { id: 'study', label: 'Estudo', icon: BookOpen, color: 'text-emerald-700 dark:text-emerald-300', bg: 'bg-emerald-50 dark:bg-emerald-500/15', activeBorder: 'border-[#006c55] dark:border-emerald-400' },
    { id: 'work', label: 'Trabalho', icon: Target, color: 'text-blue-700 dark:text-blue-300', bg: 'bg-blue-50 dark:bg-blue-500/15', activeBorder: 'border-blue-600 dark:border-blue-400' },
    { id: 'exam', label: 'Provas', icon: GraduationCap, color: 'text-rose-700 dark:text-rose-300', bg: 'bg-rose-50 dark:bg-rose-500/15', activeBorder: 'border-rose-600 dark:border-rose-400' },
    { id: 'personal', label: 'Pessoal', icon: User, color: 'text-violet-700 dark:text-violet-300', bg: 'bg-violet-50 dark:bg-violet-500/15', activeBorder: 'border-violet-600 dark:border-violet-400' },
  ];

  const isOverlayOpen = isAdding || !!selectedReminder || isAgendaOpen || !!deleteConfirmId;
  const { containerRef, mobileExpandedStyle } = useMobileExpandFocus<HTMLDivElement>(isOverlayOpen, {
    expandedHeight: 'min(78dvh, 610px)',
  });

  return (
    <div
      ref={containerRef}
      style={mobileExpandedStyle}
      className={`w-full lg:w-[315px] flex flex-col liquid-glass rounded-[24px] overflow-hidden shadow-2xl relative border border-white/40 dark:border-white/10 group transition-[height] duration-300 ease-out ${className || 'h-auto lg:h-[380px]'}`}
    >
      {/* Header */}
      <div className="flex flex-col px-3 pt-3 pb-2 flex-shrink-0 z-10">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col">
            <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">Lembretes</h2>
            <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1">
              organização acadêmica
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Type Filter Dropdown */}
            <div className="relative" ref={filterRef}>
              <button
                onClick={() => setIsFilterOpen(!isFilterOpen)}
                className={`w-8 h-8 flex items-center justify-center rounded-full transition-all ${isFilterOpen ?
                  'bg-[#006c55] text-white shadow-md shadow-[#006c55]/20' :
                  'bg-white/75 dark:bg-slate-800/75 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 hover:bg-white dark:hover:bg-slate-700 border border-slate-200/70 dark:border-white/10 shadow-sm'
                  } active:scale-95`}
                title="Filtrar"
              >
                <FilterIcon size={15} strokeWidth={1.75} />
              </button>

              {/* Dropdown Menu */}
              {isFilterOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-44 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/70 dark:border-white/10 rounded-2xl shadow-2xl z-50 py-1.5 animate-in fade-in slide-in-from-top-2 duration-200">
                  <div className="px-3 py-1.5 border-b border-slate-100 dark:border-white/10">
                    <span className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">Tipo de Lembrete</span>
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
                          <Icon size={12} strokeWidth={1.75} className={isActive ? filter.color : 'text-slate-400'} />
                          <span className="text-[11px] font-medium">{filter.label}</span>
                        </div>
                        {count > 0 && (
                          <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded-full tabular-nums ${isActive ?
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
              className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 hover:bg-white dark:hover:bg-slate-700 transition-all border border-slate-200/70 dark:border-white/10 shadow-sm active:scale-95 flex items-center justify-center"
              title="Novo Lembrete"
            >
              <Plus size={16} strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </div>

      {/* Lista de Lembretes */}
      <div
        ref={listRef}
        className="relative flex-1 overflow-y-auto no-scrollbar px-3 pb-4 pt-3 space-y-2 bg-transparent"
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
          <>
            {visibleReminders.map((reminder, idx) => {
            const typeConfig = getTypeConfig(reminder.type);
            const TypeIcon = typeConfig.icon;
            const alert = getDueAlert(reminder.timestamp);
            const isSwiped = swipedId === reminder.id;

            return (
              <KineticCard
                key={reminder.id}
                scrollContainerRef={listRef}
                axis="y"
                index={idx}
                accent={reminder.isStarred ? 'amber' : 'emerald'}
                layoutAnimate
                className="rounded-2xl"
              >
                <SwipeableCard
                  isOpen={isSwiped}
                  onOpenChange={(open) => setSwipedId(open ? reminder.id : null)}
                  trayWidth={168}
                  tray={
                    <>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          startEdit(reminder);
                          setSwipedId(null);
                        }}
                        className="flex flex-col items-center justify-center gap-0.5 w-9 h-11 rounded-xl text-white/90 hover:bg-white/15 transition-colors"
                        title="Editar lembrete"
                      >
                        <Pencil size={13} className="text-emerald-400" />
                        <span className="text-[8px] font-semibold">Editar</span>
                      </button>
                      <button
                        onClick={(e) => {
                          toggleStar(reminder.id, e);
                          setSwipedId(null);
                        }}
                        className="flex flex-col items-center justify-center gap-0.5 w-9 h-11 rounded-xl text-white/90 hover:bg-white/15 transition-colors"
                        title="Priorizar"
                      >
                        <Star size={13} className="text-amber-400" fill={reminder.isStarred ? 'currentColor' : 'none'} />
                        <span className="text-[8px] font-semibold">Prior.</span>
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          shareReminder(reminder, 'external');
                          setSwipedId(null);
                        }}
                        className="flex flex-col items-center justify-center gap-0.5 w-9 h-11 rounded-xl text-white/90 hover:bg-white/15 transition-colors"
                        title="Compartilhar"
                      >
                        <Share2 size={13} className="text-sky-300" />
                        <span className="text-[8px] font-semibold">Enviar</span>
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteConfirmId(reminder.id);
                          setSwipedId(null);
                        }}
                        className="flex flex-col items-center justify-center gap-0.5 w-9 h-11 rounded-xl text-rose-300 hover:bg-rose-500/25 transition-colors"
                        title="Excluir lembrete"
                      >
                        <Trash2 size={13} />
                        <span className="text-[8px] font-semibold">Excluir</span>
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
                    {/* Top Row: Circular Check + Editorial Title + Star & Swipe Trigger */}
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
                                setSwipedId(isSwiped ? null : reminder.id);
                              }}
                              className={`w-5 h-5 flex items-center justify-center rounded-full transition-colors ${isSwiped ? 'bg-[#006c55] text-white' : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'}`}
                              title="Abrir ações rápidas"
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
                  </div>
                </SwipeableCard>
              </KineticCard>
            );
          })}
            <LoadMoreTrigger
              hasMore={hasMoreReminders}
              remainingCount={remainingReminders}
              onLoadMore={loadMoreReminders}
              sentinelRef={remindersSentinelRef}
              label="Ver mais lembretes"
              compact
            />
          </>
        )}
      </div>


      {/* Modal: Novo / Editar Lembrete */}
      <AnimatePresence>
        {isAdding && (
          <motion.div
            key="reminder-form"
            initial={{ opacity: 0, x: 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 18 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className="absolute inset-0 z-[60] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl p-3.5 flex flex-col"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-slate-200/70 dark:border-white/10">
              <div className="flex flex-col">
                <h3 className="text-[15px] font-bold text-slate-900 dark:text-white tracking-[-0.015em] leading-tight">
                  {editingReminderId ? 'Editar Lembrete' : 'Novo Lembrete'}
                </h3>
                <span className="text-[9.5px] uppercase tracking-[0.18em] font-semibold text-[#006c55] dark:text-emerald-400 mt-0.5">
                  {editingReminderId ? 'atualize sua rotina' : 'organize sua rotina'}
                </span>
              </div>
              <button
                type="button"
                onClick={resetForm}
                className="w-7 h-7 rounded-full bg-slate-100/90 dark:bg-white/10 text-slate-500 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/15 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-all active:scale-95"
                title="Fechar"
              >
                <X size={15} />
              </button>
            </div>

            <div className="space-y-2.5 flex-1 overflow-y-auto no-scrollbar pb-1">
              {/* Type Selection */}
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 ml-0.5">
                  Categoria
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {typeFilters.slice(1).map((filter) => {
                    const Icon = filter.icon;
                    const isActive = newType === filter.id;
                    return (
                      <button
                        key={filter.id}
                        type="button"
                        onClick={() => setNewType(filter.id as any)}
                        className={`flex flex-col items-center justify-center py-2 px-1 rounded-xl border transition-all active:scale-95 ${
                          isActive
                            ? `${filter.bg} ${filter.activeBorder} shadow-sm`
                            : 'bg-slate-50/80 dark:bg-slate-800/60 border-slate-200/70 dark:border-white/10 hover:bg-white dark:hover:bg-slate-800'
                        }`}
                      >
                        <Icon size={14} className={isActive ? filter.color : 'text-slate-400 dark:text-slate-500'} />
                        <span
                          className={`text-[10px] font-semibold mt-1 leading-none ${
                            isActive ? filter.color : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {filter.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Title */}
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 ml-0.5">
                  Título
                </label>
                <input
                  type="text"
                  placeholder="Ex: Entrega de Projeto"
                  value={newTitle}
                  onChange={e => handleTitleChange(e.target.value)}
                  className="w-full h-9 bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-white/10 rounded-xl px-3 font-semibold text-[13px] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-[#006c55]/15 dark:focus:ring-emerald-400/20 focus:border-[#006c55] dark:focus:border-emerald-400 transition-all"
                />
              </div>

              {/* Description */}
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 ml-0.5">
                  Notas
                </label>
                <textarea
                  placeholder="Detalhes, links ou observações..."
                  value={newText}
                  onChange={e => handleTextChange(e.target.value)}
                  className="w-full h-[72px] bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-white/10 rounded-xl px-3 py-2 font-normal text-[12.5px] leading-relaxed text-slate-700 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-[#006c55]/15 dark:focus:ring-emerald-400/20 focus:border-[#006c55] dark:focus:border-emerald-400 transition-all resize-none"
                />
              </div>

              {/* Date & Time */}
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 ml-0.5">
                    Data
                  </label>
                  <input
                    type="date"
                    value={newDate}
                    onChange={e => setNewDate(e.target.value)}
                    className="w-full h-9 bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-white/10 rounded-xl px-2.5 font-semibold text-[12px] tabular-nums text-slate-800 dark:text-slate-100 focus:outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-[#006c55]/15 dark:focus:ring-emerald-400/20 focus:border-[#006c55] dark:focus:border-emerald-400 transition-all"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 ml-0.5">
                    Hora
                  </label>
                  <input
                    type="time"
                    value={newTime}
                    onChange={e => setNewTime(e.target.value)}
                    className="w-full h-9 bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-white/10 rounded-xl px-2.5 font-semibold text-[12px] tabular-nums text-slate-800 dark:text-slate-100 focus:outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-[#006c55]/15 dark:focus:ring-emerald-400/20 focus:border-[#006c55] dark:focus:border-emerald-400 transition-all"
                  />
                </div>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="pt-2.5 mt-2 border-t border-slate-200/70 dark:border-white/10 flex items-center gap-2">
              <button
                type="button"
                onClick={resetForm}
                className="h-9 px-3 rounded-xl bg-slate-100/90 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-200/90 dark:hover:bg-white/15 font-semibold text-[11.5px] transition-all active:scale-95"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={addReminder}
                disabled={!newTitle.trim()}
                className="flex-1 h-9 bg-[#006c55] hover:bg-[#005a46] dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 rounded-xl font-semibold text-[12px] shadow-md shadow-[#006c55]/20 dark:shadow-emerald-500/20 disabled:opacity-45 disabled:cursor-not-allowed transition-all active:scale-[0.98] flex items-center justify-center gap-1.5"
              >
                {editingReminderId ? <Check size={14} strokeWidth={2.5} /> : <Plus size={14} strokeWidth={2.5} />}
                <span>{editingReminderId ? 'Salvar Alterações' : 'Criar Lembrete'}</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal: Detalhes do Lembrete */}
      <AnimatePresence>
        {selectedReminder && (
          <motion.div
            key="reminder-detail"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className="absolute inset-0 z-[70] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl p-3.5 flex flex-col"
          >
            {/* Top Action Bar */}
            <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-200/70 dark:border-white/10">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={(e) => toggleComplete(selectedReminder.id, e)}
                  className={`h-7 px-2.5 rounded-full text-[10.5px] font-semibold flex items-center gap-1.5 transition-all active:scale-95 border ${
                    selectedReminder.completed
                      ? 'bg-[#006c55] dark:bg-emerald-500 border-[#006c55] dark:border-emerald-500 text-white dark:text-slate-950'
                      : 'bg-slate-100/90 dark:bg-white/10 border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-200 hover:border-[#006c55]/50 hover:text-[#006c55] dark:hover:text-emerald-400'
                  }`}
                  title={selectedReminder.completed ? 'Reabrir lembrete' : 'Marcar como concluído'}
                >
                  <Check size={12} strokeWidth={2.75} />
                  <span>{selectedReminder.completed ? 'Concluído' : 'Concluir'}</span>
                </button>

                <button
                  type="button"
                  onClick={(e) => toggleStar(selectedReminder.id, e)}
                  className={`w-7 h-7 rounded-full flex items-center justify-center border transition-all active:scale-95 ${
                    selectedReminder.isStarred
                      ? 'bg-amber-50 dark:bg-amber-500/20 border-amber-200 dark:border-amber-400/30 text-amber-500 dark:text-amber-300'
                      : 'bg-slate-100/90 dark:bg-white/10 border-slate-200/70 dark:border-white/10 text-slate-400 dark:text-slate-400 hover:text-amber-500'
                  }`}
                  title={selectedReminder.isStarred ? 'Remover prioridade' : 'Marcar como prioritário'}
                >
                  <Star size={13} fill={selectedReminder.isStarred ? 'currentColor' : 'none'} strokeWidth={2.25} />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    startEdit(selectedReminder);
                    setSelectedReminder(null);
                  }}
                  className="w-7 h-7 rounded-full bg-slate-100/90 dark:bg-white/10 border border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 hover:bg-slate-200/80 dark:hover:bg-white/15 flex items-center justify-center transition-all active:scale-95"
                  title="Editar lembrete"
                >
                  <Pencil size={13} />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setSelectedReminder(null)}
                className="w-7 h-7 rounded-full bg-slate-100/90 dark:bg-white/10 text-slate-500 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/15 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-all active:scale-95"
                title="Fechar"
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto no-scrollbar space-y-2.5">
              {/* Badges Row */}
              <div className="flex items-center flex-wrap gap-1.5">
                {(() => {
                  const typeConfig = getTypeConfig(selectedReminder.type);
                  const TypeIcon = typeConfig.icon;
                  return (
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold ${typeConfig.bg} ${typeConfig.border} ${typeConfig.color}`}>
                      <TypeIcon size={11} />
                      <span>{typeConfig.label}</span>
                    </span>
                  );
                })()}

                {(() => {
                  const due = !selectedReminder.completed ? getDueAlert(selectedReminder.timestamp) : null;
                  if (!due) return null;
                  return (
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-semibold ${due.color}`}>
                      {due.text}
                    </span>
                  );
                })()}
              </div>

              {/* Title */}
              <h3
                className={`text-[16px] font-bold tracking-[-0.015em] leading-snug ${
                  selectedReminder.completed
                    ? 'text-slate-400 dark:text-slate-500 line-through'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {selectedReminder.title}
              </h3>

              {/* Schedule Chips */}
              <div className="flex flex-wrap gap-1.5">
                <div className="inline-flex items-center gap-1.5 bg-slate-50/90 dark:bg-slate-800/70 px-2.5 py-1 rounded-xl border border-slate-200/70 dark:border-white/10 text-[11px] font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                  <CalendarIcon size={12} className="text-[#006c55] dark:text-emerald-400" />
                  <span>{selectedReminder.date?.split('-').reverse().join('/') || '--/--/----'}</span>
                </div>
                <div className="inline-flex items-center gap-1.5 bg-slate-50/90 dark:bg-slate-800/70 px-2.5 py-1 rounded-xl border border-slate-200/70 dark:border-white/10 text-[11px] font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                  <Clock size={12} className="text-[#006c55] dark:text-emerald-400" />
                  <span>{selectedReminder.time || '--:--'}</span>
                </div>
              </div>

              {/* Description Card */}
              <div className="bg-slate-50/80 dark:bg-slate-800/60 p-3 rounded-2xl border border-slate-200/70 dark:border-white/10">
                <p
                  className={`text-[12.5px] leading-relaxed whitespace-pre-wrap ${
                    selectedReminder.text?.trim()
                      ? 'text-slate-600 dark:text-slate-300 font-normal'
                      : 'text-slate-400 dark:text-slate-500 italic'
                  }`}
                >
                  {selectedReminder.text?.trim() || 'Sem observações adicionais.'}
                </p>
              </div>

              {/* Share */}
              <div className="space-y-1.5 pt-0.5">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 ml-0.5 block">
                  Compartilhar
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => shareReminder(selectedReminder, 'internal')}
                    className="h-8 rounded-xl bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 font-semibold text-[11px] flex items-center justify-center gap-1.5 transition-all hover:bg-white dark:hover:bg-slate-800 active:scale-95"
                  >
                    <Share2 size={12} />
                    <span>Thoth Rede</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => shareReminder(selectedReminder, 'external')}
                    className="h-8 rounded-xl bg-emerald-50/90 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-400/25 font-semibold text-[11px] flex items-center justify-center gap-1.5 transition-all hover:bg-emerald-100/80 dark:hover:bg-emerald-500/25 active:scale-95"
                  >
                    <MessageCircle size={12} />
                    <span>Enviar</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Footer Delete */}
            <div className="pt-2.5 mt-2 border-t border-slate-200/70 dark:border-white/10">
              <button
                type="button"
                onClick={() => setDeleteConfirmId(selectedReminder.id)}
                className="h-8 w-full rounded-xl bg-rose-50/90 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white dark:hover:bg-rose-500 dark:hover:text-white transition-all font-semibold text-[11.5px] flex items-center justify-center gap-1.5 border border-rose-200/70 dark:border-rose-400/25 active:scale-[0.98]"
              >
                <Trash2 size={13} />
                <span>Excluir Lembrete</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal: Agenda Completa */}
      <AnimatePresence>
        {isAgendaOpen && (
          <motion.div
            key="reminder-agenda"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 18 }}
            transition={{ type: 'spring', stiffness: 400, damping: 34 }}
            className="absolute inset-0 z-[80] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl p-3.5 flex flex-col"
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200/70 dark:border-white/10">
              <div className="flex flex-col">
                <h3 className="text-[15px] font-bold text-slate-900 dark:text-white tracking-[-0.015em] leading-tight">
                  Agenda
                </h3>
                <span className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#006c55] dark:text-emerald-400 capitalize mt-0.5">
                  {calendarData.monthName} {calendarData.year}
                </span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={prevMonth}
                  className="w-7 h-7 rounded-full bg-slate-100/90 dark:bg-white/10 text-slate-500 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 hover:bg-slate-200/80 dark:hover:bg-white/15 flex items-center justify-center transition-all active:scale-95"
                  title="Mês anterior"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  onClick={nextMonth}
                  className="w-7 h-7 rounded-full bg-slate-100/90 dark:bg-white/10 text-slate-500 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 hover:bg-slate-200/80 dark:hover:bg-white/15 flex items-center justify-center transition-all active:scale-95"
                  title="Próximo mês"
                >
                  <ChevronRight size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setIsAgendaOpen(false)}
                  className="w-7 h-7 rounded-full bg-slate-100/90 dark:bg-white/10 text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/80 dark:hover:bg-white/15 flex items-center justify-center transition-all active:scale-95 ml-0.5"
                  title="Fechar agenda"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            <div className="flex-1 flex flex-col min-h-0">
              {/* Weekdays */}
              <div className="grid grid-cols-7 gap-1 mb-1">
                {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, i) => (
                  <div key={i} className="text-center text-[9.5px] font-semibold text-slate-400 dark:text-slate-500 uppercase py-0.5">
                    {d}
                  </div>
                ))}
              </div>

              {/* Days Grid */}
              <div className="grid grid-cols-7 gap-1">
                {calendarData.days.map((day, i) => {
                  const dayReminders = getRemindersForDay(day);
                  const isToday =
                    day === new Date().getDate() &&
                    calendarData.month === new Date().getMonth() &&
                    calendarData.year === new Date().getFullYear();
                  const hasPriority = dayReminders.some(r => r.isStarred);
                  const isSelected = day !== null && day === selectedDay;

                  return (
                    <button
                      type="button"
                      key={i}
                      disabled={!day}
                      onClick={() => day && setSelectedDay(day)}
                      className={`aspect-square rounded-lg border flex flex-col items-center justify-center relative transition-all tabular-nums ${
                        !day
                          ? 'opacity-0 pointer-events-none border-transparent'
                          : isSelected
                            ? 'bg-[#006c55]/15 dark:bg-emerald-500/20 border-[#006c55] dark:border-emerald-400 text-[#006c55] dark:text-emerald-300 shadow-sm'
                            : isToday
                              ? 'bg-[#006c55] dark:bg-emerald-500 border-[#006c55] dark:border-emerald-400 text-white dark:text-slate-950 shadow-sm'
                              : dayReminders.length > 0
                                ? 'bg-white dark:bg-slate-800/90 border-slate-200/80 dark:border-white/15 text-slate-900 dark:text-white hover:border-[#006c55]/50'
                                : 'bg-slate-50/70 dark:bg-slate-800/30 border-slate-100 dark:border-white/5 text-slate-400 dark:text-slate-500 hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <span className="text-[11px] font-semibold leading-none">{day}</span>

                      {dayReminders.length > 0 && (
                        <div className="absolute bottom-1 flex gap-0.5">
                          <div
                            className={`w-1 h-1 rounded-full ${
                              isToday && !isSelected
                                ? 'bg-white dark:bg-slate-950'
                                : 'bg-[#006c55] dark:bg-emerald-400'
                            }`}
                          />
                          {hasPriority && (
                            <div
                              className={`w-1 h-1 rounded-full ${
                                isToday && !isSelected ? 'bg-amber-200' : 'bg-amber-400'
                              }`}
                            />
                          )}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="mt-2 flex flex-wrap gap-3 px-0.5">
                <div className="flex items-center gap-1.5">
                  <div className="w-1.5 h-1.5 rounded-full bg-[#006c55] dark:bg-emerald-400" />
                  <span className="text-[9.5px] font-medium text-slate-500 dark:text-slate-400">Hoje</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                  <span className="text-[9.5px] font-medium text-slate-500 dark:text-slate-400">Prioritário</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-1.5 h-1.5 rounded-full bg-slate-300 dark:bg-slate-600" />
                  <span className="text-[9.5px] font-medium text-slate-500 dark:text-slate-400">Com lembrete</span>
                </div>
              </div>

              {/* Reminders for Selected Day */}
              <div className="mt-2.5 flex-1 overflow-y-auto no-scrollbar min-h-0">
                {selectedDay ? (
                  <>
                    <div className="flex items-center justify-between mb-1.5 border-b border-slate-200/70 dark:border-white/10 pb-1">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#006c55] dark:text-emerald-400">
                        Dia {selectedDay}
                      </span>
                      <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500 tabular-nums">
                        {getRemindersForDay(selectedDay).length} item(s)
                      </span>
                    </div>
                    <div className="space-y-1.5 pb-1">
                      {getRemindersForDay(selectedDay).map(reminder => {
                        const typeCfg = getTypeConfig(reminder.type);
                        const ICfg = typeCfg.icon;
                        return (
                          <div
                            key={reminder.id}
                            onClick={() => setSelectedReminder(reminder)}
                            className="flex items-center justify-between p-2 rounded-xl bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/70 dark:border-white/10 hover:bg-white dark:hover:bg-slate-800 hover:shadow-sm transition-all cursor-pointer group/item"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 border ${typeCfg.bg} ${typeCfg.border}`}>
                                <ICfg size={13} className={typeCfg.color} />
                              </div>
                              <div className="min-w-0">
                                <h5 className="text-[12px] font-semibold text-slate-900 dark:text-white leading-tight truncate">
                                  {reminder.title}
                                </h5>
                                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                                  {reminder.time}
                                </p>
                              </div>
                            </div>
                            <ChevronRight size={14} className="text-slate-400 dark:text-slate-500 group-hover/item:text-[#006c55] dark:group-hover/item:text-emerald-400 group-hover/item:translate-x-0.5 transition-all flex-shrink-0" />
                          </div>
                        );
                      })}
                      {getRemindersForDay(selectedDay).length === 0 && (
                        <p className="text-center py-4 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                          Nenhum lembrete para este dia.
                        </p>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 py-3">
                    <CalendarIcon size={22} className="mb-1 opacity-60" />
                    <p className="text-[10.5px] font-medium">Toque em um dia para visualizar</p>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Confirmação de Exclusão */}
      <AnimatePresence>
        {deleteConfirmId && (
          <motion.div
            key="reminder-delete"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="absolute inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3.5"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 8 }}
              transition={{ type: 'spring', stiffness: 450, damping: 32 }}
              className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/15 rounded-2xl p-4 w-full max-w-[260px] shadow-2xl flex flex-col items-center text-center"
            >
              <div className="w-10 h-10 bg-rose-50 dark:bg-rose-500/20 border border-rose-200/70 dark:border-rose-400/25 text-rose-500 dark:text-rose-400 rounded-full flex items-center justify-center mb-2.5">
                <AlertCircle size={19} />
              </div>
              <h4 className="text-[14px] font-bold text-slate-900 dark:text-white tracking-[-0.01em] mb-1">
                Excluir lembrete?
              </h4>
              <p className="text-[11.5px] font-normal text-slate-500 dark:text-slate-400 mb-3.5 leading-relaxed">
                Esta ação não pode ser desfeita e o lembrete será removido permanentemente.
              </p>

              <div className="flex flex-col gap-1.5 w-full">
                <button
                  type="button"
                  onClick={() => handleDelete(deleteConfirmId)}
                  className="h-9 bg-rose-600 hover:bg-rose-700 dark:bg-rose-500 dark:hover:bg-rose-400 text-white rounded-xl font-semibold text-[11.5px] transition-all active:scale-[0.98]"
                >
                  Confirmar Exclusão
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteConfirmId(null)}
                  className="h-9 bg-slate-100/90 dark:bg-white/10 text-slate-700 dark:text-slate-200 rounded-xl font-semibold text-[11.5px] hover:bg-slate-200/90 dark:hover:bg-white/15 transition-all active:scale-[0.98]"
                >
                  Cancelar
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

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