import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  MoreHorizontal,
  NotebookPen,
} from 'lucide-react';
import SwipeableCard from '../../../components/shared/SwipeableCard';
import { toast } from 'sonner';
import { Discipline, DisciplineAutoReminder } from '../../../types';
import { DisciplineService } from '../../../modules/discipline/discipline.service';
import {
  NotificationService,
  ThothNotification,
} from '../../../modules/notification/notification.service';
import { useAuth } from '../../../contexts/AuthContext';

interface UnifiedDisciplineNotification {
  id: string;
  source: 'general' | 'auto';
  generalNotifId?: string;
  autoReminder?: DisciplineAutoReminder;
  title: string;
  message: string;
  badgeLabel: string;
  badgeTone: string;
  createdAt: number;
  acknowledged: boolean;
  route?: string;
}

interface DisciplineHeaderNotificationsStripProps {
  discipline: Discipline;
  refreshKey?: number;
  onOpenNote?: (item: DisciplineAutoReminder) => void;
}

const CATEGORY_BADGE: Record<string, { label: string; tone: string }> = {
  lesson: { label: 'Aula', tone: 'bg-emerald-500/12 text-[#006c55] dark:text-emerald-300' },
  material: { label: 'Material', tone: 'bg-sky-500/12 text-sky-700 dark:text-sky-300' },
  assignment: { label: 'Entrega', tone: 'bg-amber-500/12 text-amber-700 dark:text-amber-300' },
  evaluation: { label: 'Avaliação', tone: 'bg-rose-500/12 text-rose-700 dark:text-rose-300' },
  faq: { label: 'Dúvida', tone: 'bg-violet-500/12 text-violet-700 dark:text-violet-300' },
  academic: { label: 'Aviso', tone: 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300' },
  reminder: { label: 'Lembrete', tone: 'bg-emerald-500/12 text-[#006c55] dark:text-emerald-300' },
  update: { label: 'Aviso', tone: 'bg-slate-500/12 text-slate-600 dark:text-slate-300' },
};

function toMillis(ts: any): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts?.toMillis === 'function') return ts.toMillis();
  if (typeof ts?.seconds === 'number') return ts.seconds * 1000;
  const parsed = Date.parse(String(ts));
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Faixa ultra-fina de Notificações integrada DENTRO da caixa de cabeçalho da disciplina:
 * - Unifica notificações gerais/push do usuário (NotificationService) + eventos automáticos da disciplina
 * - Card ultra-fino sem rodapé: Título + Selo (Material/Aula/Aviso) + Menu (...) na mesma linha
 * - Efeito carrossel vertical (Wheel/Spotlight): item do meio sempre em destaque (scale 1, opacity 1)
 *   enquanto itens acima e abaixo diminuem e somem suavemente com máscara gradiente.
 */
const DisciplineHeaderNotificationsStrip: React.FC<DisciplineHeaderNotificationsStripProps> = ({
  discipline,
  refreshKey = 0,
  onOpenNote,
}) => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [items, setItems] = useState<UnifiedDisciplineNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [pendingAckId, setPendingAckId] = useState<string | null>(null);
  const [activeCenterIndex, setActiveCenterIndex] = useState(0);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    let mounted = true;
    const loadUnified = async () => {
      setLoading(true);
      try {
        const [generalList, autoList, reactionsMap] = await Promise.all([
          user?.uid
            ? NotificationService.getDisciplineNotifications(user.uid, discipline.id).catch(() => [])
            : Promise.resolve([] as ThothNotification[]),
          DisciplineService.getAutoReminders(discipline).catch(() => []),
          DisciplineService.getAllItemReactions(discipline.id).catch(
            () => ({} as Record<string, Record<string, string[]>>)
          ),
        ]);

        if (!mounted) return;

        const seenTitles = new Set<string>();
        const merged: UnifiedDisciplineNotification[] = [];

        // 1) Notificações gerais / push (prioridade para manter 100% paridade com Notificações e Push)
        for (const n of generalList) {
          const badge = CATEGORY_BADGE[n.metadata?.category || n.type || 'academic'] || CATEGORY_BADGE.update;
          const normKey = `${n.title || ''}`.trim().toLowerCase();
          if (normKey) seenTitles.add(normKey);
          merged.push({
            id: `gen_${n.id || Math.random()}`,
            source: 'general',
            generalNotifId: n.id,
            title: n.title || 'Notificação da disciplina',
            message: n.desc || '',
            badgeLabel: badge.label,
            badgeTone: badge.tone,
            createdAt: toMillis(n.timestamp),
            acknowledged: Boolean(n.acknowledged),
            route: n.metadata?.route,
          });
        }

        // 2) Eventos automáticos da disciplina (deduplicados contra os de cima)
        for (const rem of autoList) {
          const normKey = `${rem.title || ''}`.trim().toLowerCase();
          if (normKey && seenTitles.has(normKey)) continue;
          const badge = CATEGORY_BADGE[rem.category] || CATEGORY_BADGE.update;
          const ackList = reactionsMap[`rem_${rem.id}`]?.acknowledged || [];
          merged.push({
            id: `auto_${rem.id}`,
            source: 'auto',
            autoReminder: rem,
            title: rem.title,
            message: rem.message,
            badgeLabel: badge.label,
            badgeTone: badge.tone,
            createdAt: rem.createdAt || 0,
            acknowledged: Boolean(user?.uid && ackList.includes(user.uid)),
          });
        }

        merged.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setItems(merged.slice(0, 20));
        setActiveCenterIndex(0);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    loadUnified();
    return () => {
      mounted = false;
    };
  }, [discipline, user?.uid, refreshKey]);

  const updateCenterIndex = useCallback(() => {
    const container = scrollRef.current;
    if (!container || items.length === 0) return;
    const containerRect = container.getBoundingClientRect();
    const centerY = containerRect.top + containerRect.height / 2;

    let closestIdx = 0;
    let closestDist = Number.POSITIVE_INFINITY;
    itemRefs.current.forEach((el, idx) => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      const itemCenterY = r.top + r.height / 2;
      const dist = Math.abs(itemCenterY - centerY);
      if (dist < closestDist) {
        closestDist = dist;
        closestIdx = idx;
      }
    });
    setActiveCenterIndex(closestIdx);
  }, [items.length]);

  const handleToggleAck = async (item: UnifiedDisciplineNotification) => {
    if (!user?.uid || pendingAckId === item.id) return;
    const nextAck = !item.acknowledged;
    setPendingAckId(item.id);
    setItems((prev) =>
      prev.map((x) => (x.id === item.id ? { ...x, acknowledged: nextAck } : x))
    );
    try {
      if (item.source === 'general' && item.generalNotifId) {
        await NotificationService.acknowledgeNotification(item.generalNotifId, nextAck);
      } else if (item.autoReminder) {
        await DisciplineService.toggleItemReaction(
          discipline.id,
          `rem_${item.autoReminder.id}`,
          user.uid,
          'acknowledged'
        );
      }
      setOpenMenuId(null);
    } catch {
      setItems((prev) =>
        prev.map((x) => (x.id === item.id ? { ...x, acknowledged: !nextAck } : x))
      );
      toast.error('Não foi possível registrar ciência.');
    } finally {
      setPendingAckId(null);
    }
  };

  if (loading || items.length === 0) return null;

  const pendingCount = items.filter((i) => !i.acknowledged).length;

  return (
    <div className="pt-2.5 border-t border-slate-200/60 dark:border-white/[0.08]">
      {/* Cabeçalho discreto da faixa recolhível dentro do cabeçalho da disciplina */}
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-expanded={!collapsed}
          className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400 hover:text-[#006c55] dark:hover:text-emerald-400 transition-colors"
        >
          <Bell size={11.5} className="text-[#006c55] dark:text-emerald-400" />
          <span>Notificações</span>
          <span className="px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-white/[0.08] text-[9.5px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
            {pendingCount > 0 ? `${pendingCount} pendente${pendingCount > 1 ? 's' : ''}` : items.length}
          </span>
          {collapsed ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
        </button>

        <button
          type="button"
          onClick={() => navigate('/notificacoes')}
          className="text-[10px] font-semibold text-[#006c55] dark:text-emerald-400 hover:underline"
        >
          Ver central
        </button>
      </div>

      {/* Carrossel vertical com destaque no meio e fade suave em cima e embaixo */}
      {!collapsed && (
        <div
          ref={scrollRef}
          onScroll={updateCenterIndex}
          style={
            items.length > 1
              ? {
                  WebkitMaskImage:
                    'linear-gradient(to bottom, transparent 0%, black 22%, black 78%, transparent 100%)',
                  maskImage:
                    'linear-gradient(to bottom, transparent 0%, black 22%, black 78%, transparent 100%)',
                }
              : undefined
          }
          className={`relative overflow-y-auto no-scrollbar snap-y snap-mandatory space-y-1.5 ${
            items.length === 1 ? 'py-0.5' : 'h-[118px] py-8'
          }`}
        >
          {items.map((item, idx) => {
            const distance = Math.abs(idx - activeCenterIndex);
            const isCenter = distance === 0;
            const scaleVal = items.length === 1 ? 1 : isCenter ? 1 : distance === 1 ? 0.94 : 0.88;
            const opacityVal = items.length === 1 ? 1 : isCenter ? 1 : distance === 1 ? 0.56 : 0.28;
            const isMenuOpen = openMenuId === item.id;

            return (
              <div
                key={item.id}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                style={{
                  transform: `scale(${scaleVal})`,
                  opacity: opacityVal,
                }}
                className="snap-center transition-all duration-200"
              >
                <SwipeableCard
                  isOpen={isMenuOpen}
                  onOpenChange={(open) => setOpenMenuId(open ? item.id : null)}
                  trayWidth={item.autoReminder && onOpenNote ? 124 : 78}
                  tray={
                    <>
                      <button
                        type="button"
                        disabled={pendingAckId === item.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleAck(item);
                        }}
                        className={`flex flex-col items-center justify-center gap-0.5 px-2 py-0.5 rounded-xl transition-colors ${
                          item.acknowledged
                            ? 'text-emerald-400 bg-emerald-500/15'
                            : 'text-white hover:bg-white/10'
                        }`}
                      >
                        <CheckCircle2 size={13} />
                        <span className="text-[8.5px] font-semibold">
                          {item.acknowledged ? 'Ciente ✓' : 'Ciente'}
                        </span>
                      </button>

                      {item.autoReminder && onOpenNote && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuId(null);
                            onOpenNote(item.autoReminder!);
                          }}
                          className="flex flex-col items-center justify-center gap-0.5 px-2 py-0.5 rounded-xl text-slate-200 hover:bg-white/10 transition-colors"
                        >
                          <NotebookPen size={13} />
                          <span className="text-[8.5px] font-semibold">Nota</span>
                        </button>
                      )}
                    </>
                  }
                >
                  <div
                    className={`rounded-2xl border px-3 h-[38px] flex items-center justify-between gap-2 transition-colors select-none ${
                      isCenter
                        ? 'bg-white dark:bg-slate-900 border-slate-200/90 dark:border-white/15 shadow-sm'
                        : 'bg-white/75 dark:bg-slate-900/65 border-slate-200/60 dark:border-white/[0.06]'
                    }`}
                  >
                    {/* Linha única ultra-fina: Título + Selo + Menu (...) */}
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      {item.acknowledged && (
                        <CheckCircle2
                          size={12.5}
                          className="text-[#006c55] dark:text-emerald-400 shrink-0"
                        />
                      )}
                      <span
                        title={item.message || item.title}
                        className={`text-[12px] font-semibold truncate ${
                          item.acknowledged
                            ? 'text-slate-500 dark:text-slate-400'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {item.title}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[9px] font-semibold ${item.badgeTone}`}
                      >
                        {item.badgeLabel}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuId(isMenuOpen ? null : item.id);
                        }}
                        aria-label={`Opções para ${item.title}`}
                        className={`w-5 h-5 rounded-full flex items-center justify-center transition-colors ${
                          isMenuOpen
                            ? 'bg-[#006c55] text-white'
                            : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                        }`}
                      >
                        <MoreHorizontal size={12} />
                      </button>
                    </div>
                  </div>
                </SwipeableCard>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default DisciplineHeaderNotificationsStrip;
