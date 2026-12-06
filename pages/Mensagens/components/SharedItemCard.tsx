import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileText,
  Calendar,
  User,
  Bell,
  Award,
  ArrowUpRight,
  MapPin,
  Clock,
  Plus,
  Check,
  Bookmark,
} from 'lucide-react';
import { toast } from 'sonner';
import { SharedChatItem } from '../../../types';
import { useAuth } from '../../../contexts/AuthContext';
import { ReminderService } from '../../../modules/reminder/reminder.service';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../../../firebase';

interface SharedItemCardProps {
  item: SharedChatItem;
  isOwnMessage?: boolean;
  compact?: boolean;
}

const KIND_META: Record<
  SharedChatItem['kind'],
  { label: string; icon: React.ComponentType<any>; pillClass: string }
> = {
  post: {
    label: 'Publicação',
    icon: FileText,
    pillClass: 'bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 border-emerald-500/25',
  },
  event: {
    label: 'Evento',
    icon: Calendar,
    pillClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/25',
  },
  profile: {
    label: 'Perfil',
    icon: User,
    pillClass: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/25',
  },
  reminder: {
    label: 'Lembrete',
    icon: Bell,
    pillClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25',
  },
  badge: {
    label: 'Emblema',
    icon: Award,
    pillClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/25',
  },
};

const SharedItemCard: React.FC<SharedItemCardProps> = ({
  item,
  isOwnMessage = false,
  compact = false,
}) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [savedLocal, setSavedLocal] = useState(false);
  const [saving, setSaving] = useState(false);

  const meta = KIND_META[item.kind] || KIND_META.post;
  const KindIcon = meta.icon;

  const handleOpen = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (compact) return;
    if (item.route) {
      navigate(item.route);
    }
  };

  const handleSaveReminder = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user || savedLocal || saving) return;
    setSaving(true);
    try {
      const today = new Date().toISOString().split('T')[0];
      const dateStr = item.meta?.date || today;
      const timeStr = item.meta?.time || '12:00';
      const ts = new Date(`${dateStr}T${timeStr}`).getTime() || Date.now();
      await ReminderService.addReminder(user.uid, {
        title: item.title,
        text: item.description || '',
        date: dateStr,
        time: timeStr,
        type: item.meta?.reminderType || 'study',
        completed: false,
        isHighlighted: false,
        isStarred: false,
        timestamp: ts,
      });
      setSavedLocal(true);
      toast.success('Lembrete salvo na sua lista!');
    } catch (err) {
      console.error('Erro ao salvar lembrete compartilhado:', err);
      toast.error('Não foi possível salvar o lembrete.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveBadge = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user || savedLocal || saving) return;
    setSaving(true);
    try {
      const [wStr, hStr] = (item.meta?.badgeSize || '1x1').split('x');
      await setDoc(doc(db, 'users', user.uid, 'savedBadges', item.id), {
        badgeId: item.id,
        savedAt: new Date(),
        badgeData: {
          id: item.id,
          name: item.title,
          imageUrl: item.imageUrl || '',
          width: Number(wStr) || 1,
          height: Number(hStr) || 1,
          creatorName: item.meta?.authorName || 'Thoth',
        },
      });
      setSavedLocal(true);
      toast.success('Emblema salvo na sua coleção!');
    } catch (err) {
      console.error('Erro ao salvar emblema:', err);
      toast.error('Não foi possível salvar o emblema.');
    } finally {
      setSaving(false);
    }
  };

  const surfaceClass = isOwnMessage
    ? 'bg-white/95 dark:bg-slate-900/95 text-slate-900 dark:text-white border border-white/50 dark:border-white/15'
    : 'bg-slate-50/90 dark:bg-slate-900/75 text-slate-900 dark:text-white border border-slate-200/80 dark:border-white/10';

  return (
    <div
      onClick={handleOpen}
      className={`w-full ${compact ? 'max-w-full' : 'min-w-[230px] max-w-[295px] cursor-pointer hover:border-[#006c55]/45 dark:hover:border-emerald-400/40'} rounded-2xl overflow-hidden transition-all ${surfaceClass}`}
    >
      {/* Event / Post Cover Banner */}
      {item.imageUrl && (item.kind === 'event' || item.kind === 'post') && (
        <div className={`relative w-full ${compact ? 'h-20' : 'h-28'} overflow-hidden bg-slate-100 dark:bg-slate-800`}>
          <img src={item.imageUrl} alt={item.title} className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />
          <span
            className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-950/65 backdrop-blur-md border border-white/20 text-white text-[9.5px] font-medium"
          >
            <KindIcon size={10} strokeWidth={1.75} />
            {meta.label}
          </span>
        </div>
      )}

      <div className={compact ? 'p-2.5' : 'p-3'}>
        {/* Top Kind Badge (when no top banner) */}
        {!(item.imageUrl && (item.kind === 'event' || item.kind === 'post')) && (
          <div className="flex items-center justify-between gap-2 mb-2">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[9.5px] font-semibold ${meta.pillClass}`}
            >
              <KindIcon size={10} strokeWidth={1.75} />
              {meta.label}
            </span>
            {!compact && (
              <ArrowUpRight size={13} strokeWidth={1.75} className="text-slate-400 dark:text-slate-500 shrink-0" />
            )}
          </div>
        )}

        {/* Main Content Row */}
        <div className="flex items-center gap-2.5">
          {/* Avatar for Profile */}
          {item.kind === 'profile' && (
            <img
              src={item.imageUrl || `https://api.dicebear.com/7.x/initials/svg?seed=${item.title}`}
              alt={item.title}
              className="w-10 h-10 rounded-full object-cover border border-slate-200/80 dark:border-white/15 shrink-0"
            />
          )}

          {/* Artwork preview for Badge */}
          {item.kind === 'badge' && (
            <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-white/10 p-1.5 flex items-center justify-center shrink-0">
              {item.imageUrl ? (
                <img src={item.imageUrl} alt={item.title} className="w-full h-full object-contain drop-shadow-sm" />
              ) : (
                <Award size={20} strokeWidth={1.75} className="text-[#006c55] dark:text-emerald-400" />
              )}
            </div>
          )}

          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-1.5">
              <h4 className="text-[12.5px] font-semibold text-slate-900 dark:text-white leading-snug line-clamp-1">
                {item.title}
              </h4>
              {!compact && item.imageUrl && (item.kind === 'event' || item.kind === 'post') && (
                <ArrowUpRight size={13} strokeWidth={1.75} className="text-slate-400 shrink-0 mt-0.5" />
              )}
            </div>

            {item.subtitle && (
              <p className="text-[10.5px] font-medium text-[#006c55] dark:text-emerald-400 truncate mt-0.5">
                {item.subtitle}
              </p>
            )}

            {item.description && (
              <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed mt-1">
                {item.description}
              </p>
            )}
          </div>
        </div>

        {/* Extra Metadata Chips */}
        {(item.kind === 'event' && (item.meta?.date || item.meta?.location)) && (
          <div className="flex flex-wrap gap-1.5 mt-2 pt-2 border-t border-slate-200/60 dark:border-white/10 text-[10px] text-slate-500 dark:text-slate-400">
            {item.meta?.date && (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Clock size={10} strokeWidth={1.75} className="text-[#006c55] dark:text-emerald-400" />
                {item.meta.date}
              </span>
            )}
            {item.meta?.location && (
              <span className="inline-flex items-center gap-1 truncate max-w-[160px]">
                <MapPin size={10} strokeWidth={1.75} className="text-[#006c55] dark:text-emerald-400 shrink-0" />
                <span className="truncate">{item.meta.location}</span>
              </span>
            )}
          </div>
        )}

        {/* Action Button inside chat for Reminders & Badges */}
        {!compact && item.kind === 'reminder' && (
          <button
            type="button"
            onClick={handleSaveReminder}
            disabled={savedLocal || saving}
            className={`mt-2.5 w-full h-7 rounded-xl text-[10.5px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-95 border ${
              savedLocal
                ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-400/25 text-[#006c55] dark:text-emerald-300'
                : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent hover:opacity-90'
            }`}
          >
            {savedLocal ? <Check size={11} strokeWidth={2} /> : <Plus size={11} strokeWidth={2} />}
            <span>{savedLocal ? 'Salvo nos seus lembretes' : 'Adicionar aos meus lembretes'}</span>
          </button>
        )}

        {!compact && item.kind === 'badge' && (
          <button
            type="button"
            onClick={handleSaveBadge}
            disabled={savedLocal || saving}
            className={`mt-2.5 w-full h-7 rounded-xl text-[10.5px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-95 border ${
              savedLocal
                ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-400/25 text-[#006c55] dark:text-emerald-300'
                : 'bg-slate-100 dark:bg-white/10 border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/15'
            }`}
          >
            {savedLocal ? <Check size={11} strokeWidth={2} /> : <Bookmark size={11} strokeWidth={1.75} />}
            <span>{savedLocal ? 'Emblema salvo' : 'Salvar emblema'}</span>
          </button>
        )}
      </div>
    </div>
  );
};

export default SharedItemCard;
