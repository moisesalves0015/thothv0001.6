import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Award,
  BadgeCheck,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Plus,
} from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { ConnectionService } from '../../../modules/connection/connection.service';
import { saveOrbitPeopleCache } from '../../../modules/connection/orbit-cache.utils';
import BadgeSystemBox from '../../../components/shared/BadgeSystemBox';
import { resolveUserAvatar } from '../../../modules/user/avatar.utils';

interface WallOwner {
  id: string;
  name: string;
  username?: string;
  avatar: string;
  verified?: boolean;
  isSelf: boolean;
}

const SLIDE_DURATION_MS = 8500;
const TICK_MS = 60;

const HomeBadgeWallBox: React.FC = () => {
  const { user, userProfile } = useAuth();
  const navigate = useNavigate();

  const containerRef = useRef<HTMLDivElement>(null);
  const [friends, setFriends] = useState<WallOwner[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [isVisible, setIsVisible] = useState(false);
  const [isHoverPaused, setIsHoverPaused] = useState(false);
  const [isManuallyPaused, setIsManuallyPaused] = useState(false);

  // Carrega conexões ativas (amigos) para alternar entre o meu mural e o dos amigos
  useEffect(() => {
    if (!user?.uid) {
      setFriends([]);
      return;
    }
    let active = true;
    ConnectionService.getConnections(user.uid)
      .then((conns) => {
        if (!active) return;
        const mapped: WallOwner[] = conns
          .filter((c) => !c.deleted && c.status !== 'deleted' && !c.suspended)
          .slice(0, 12)
          .map((c) => ({
            id: c.id,
            name: c.fullName || c.name || 'Amigo',
            username: c.username ? c.username.replace(/^@/, '') : undefined,
            avatar: resolveUserAvatar(c.avatar, c.fullName || c.name || 'Amigo'),
            verified: Boolean(c.verified),
            isSelf: false,
          }));
        setFriends(mapped);
        saveOrbitPeopleCache(
          conns
            .filter((c) => !c.deleted && c.status !== 'deleted' && !c.suspended)
            .slice(0, 6)
            .map((c) => ({
              id: c.id,
              name: c.fullName || c.name || 'Amigo',
              course: c.course || c.university || '',
              avatar: resolveUserAvatar(c.avatar, c.fullName || c.name || 'Amigo'),
              verified: Boolean(c.verified),
            }))
        );
      })
      .catch(() => {
        if (active) setFriends([]);
      });
    return () => {
      active = false;
    };
  }, [user?.uid]);

  const owners = useMemo<WallOwner[]>(() => {
    if (!user?.uid) return [];
    const myName =
      userProfile?.fullName || userProfile?.name || user.displayName || 'Meu Mural';
    const selfOwner: WallOwner = {
      id: user.uid,
      name: myName,
      username: userProfile?.username ? String(userProfile.username).replace(/^@/, '') : undefined,
      avatar: resolveUserAvatar(userProfile?.photoURL, myName, user.photoURL),
      verified: Boolean(userProfile?.verified),
      isSelf: true,
    };
    return [selfOwner, ...friends];
  }, [user?.uid, user?.displayName, user?.photoURL, userProfile, friends]);

  const safeIndex = owners.length > 0 ? activeIndex % owners.length : 0;
  const activeOwner = owners[safeIndex] || null;

  // Só ativa a passagem automática quando a caixa está visível na viewport e a aba está ativa
  useEffect(() => {
    const node = containerRef.current;
    let inViewport = false;

    const syncVisibility = () => {
      const tabVisible =
        typeof document === 'undefined' ? true : document.visibilityState === 'visible';
      setIsVisible(inViewport && tabVisible);
    };

    let observer: IntersectionObserver | null = null;
    if (node && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          inViewport = entries.some(
            (entry) => entry.isIntersecting && entry.intersectionRatio >= 0.35
          );
          syncVisibility();
        },
        { threshold: [0, 0.35, 0.6] }
      );
      observer.observe(node);
    }

    document.addEventListener('visibilitychange', syncVisibility);
    syncVisibility();

    return () => {
      if (observer) observer.disconnect();
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, []);

  // Temporizador automático de usuário para usuário
  useEffect(() => {
    if (!isVisible || isHoverPaused || isManuallyPaused || owners.length <= 1) {
      return;
    }

    const step = (TICK_MS / SLIDE_DURATION_MS) * 100;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        if (prev + step >= 100) {
          setActiveIndex((curr) => (curr + 1) % owners.length);
          return 0;
        }
        return prev + step;
      });
    }, TICK_MS);

    return () => window.clearInterval(timer);
  }, [isVisible, isHoverPaused, isManuallyPaused, owners.length]);

  const goTo = (nextIdx: number) => {
    if (owners.length === 0) return;
    setActiveIndex((nextIdx + owners.length) % owners.length);
    setProgress(0);
  };

  if (!activeOwner) return null;

  return (
    <div
      ref={containerRef}
      onMouseEnter={() => setIsHoverPaused(true)}
      onMouseLeave={() => setIsHoverPaused(false)}
      onPointerDown={() => setIsHoverPaused(true)}
      onPointerUp={() => setIsHoverPaused(false)}
      onPointerCancel={() => setIsHoverPaused(false)}
      className="relative w-full liquid-glass rounded-[24px] px-3.5 pt-3.5 pb-4 shadow-2xl border border-white/40 dark:border-white/10 overflow-hidden select-none"
    >
      {/* Cabeçalho padronizado com a Home */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-slate-200/60 dark:border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (activeOwner.isSelf) {
                navigate('/badges');
              } else if (activeOwner.username) {
                navigate(`/${activeOwner.username}`);
              }
            }}
            className="flex items-center gap-2.5 min-w-0 text-left group"
          >
            <img
              src={activeOwner.avatar}
              alt={activeOwner.name}
              className="w-9 h-9 rounded-full object-cover border-2 border-white dark:border-slate-700 shadow-sm shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <h2 className="text-[16px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none truncate group-hover:text-[#006c55] dark:group-hover:text-emerald-400 transition-colors">
                  Emblemas
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 text-[9.5px] font-bold uppercase tracking-wider shrink-0">
                  {activeOwner.isSelf ? 'Meus Emblemas' : 'Amigo'}
                </span>
              </div>
              <div className="flex items-center gap-1 mt-1 min-w-0">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
                  {activeOwner.isSelf
                    ? 'Expresse-se e organize seus emblemas'
                    : activeOwner.name}
                </span>
                {activeOwner.verified && !activeOwner.isSelf && (
                  <BadgeCheck size={12} className="text-[#006c55] dark:text-emerald-400 shrink-0" />
                )}
              </div>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {owners.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setIsManuallyPaused((p) => !p)}
                className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 border border-slate-200/70 dark:border-white/10 flex items-center justify-center transition-all active:scale-95"
                title={isManuallyPaused ? 'Retomar rotação automática' : 'Pausar rotação automática'}
              >
                {isManuallyPaused ? <Play size={13} /> : <Pause size={13} />}
              </button>
              <button
                type="button"
                onClick={() => goTo(safeIndex - 1)}
                className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 text-[#006c55] dark:text-emerald-400 hover:bg-white dark:hover:bg-slate-700 border border-slate-200/70 dark:border-white/10 flex items-center justify-center transition-all active:scale-95"
                aria-label="Mural anterior"
              >
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                onClick={() => goTo(safeIndex + 1)}
                className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 text-[#006c55] dark:text-emerald-400 hover:bg-white dark:hover:bg-slate-700 border border-slate-200/70 dark:border-white/10 flex items-center justify-center transition-all active:scale-95"
                aria-label="Próximo mural"
              >
                <ChevronRight size={15} />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => navigate('/badges')}
            className="h-8 px-3 rounded-full bg-[#006c55] hover:bg-[#005a46] text-white text-[11px] font-semibold inline-flex items-center gap-1 shadow-sm transition-all active:scale-95"
            title="Gerenciar meus emblemas"
          >
            <Plus size={13} />
            <span className="hidden sm:inline">Emblemas</span>
          </button>
        </div>
      </div>

      {/* Seletor rápido de avatares (Meu Mural + Amigos) */}
      {owners.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-2.5">
          {owners.map((owner, idx) => {
            const isCurrent = idx === safeIndex;
            return (
              <button
                key={owner.id}
                type="button"
                onClick={() => goTo(idx)}
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full border text-[11px] font-medium whitespace-nowrap transition-all shrink-0 ${
                  isCurrent
                    ? 'bg-[#006c55] text-white border-[#006c55] shadow-sm'
                    : 'bg-white/70 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border-slate-200/70 dark:border-white/10 hover:border-[#006c55]/40'
                }`}
              >
                <img
                  src={owner.avatar}
                  alt={owner.name}
                  className="w-4 h-4 rounded-full object-cover"
                />
                <span>{owner.isSelf ? 'Você' : owner.name.split(' ')[0]}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Grid real de Emblemas */}
      <div key={activeOwner.id} className="animate-in fade-in duration-300">
        <BadgeSystemBox
          userId={activeOwner.id}
          isOwner={activeOwner.isSelf}
          embedded
        />
      </div>

      {/* Barra de progresso fina no rodapé interno (só avança quando visível na tela) */}
      {owners.length > 1 && (
        <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-slate-200/60 dark:bg-white/10 overflow-hidden">
          <div
            className="h-full bg-[#006c55] dark:bg-emerald-400 transition-[width] duration-75 ease-linear"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
    </div>
  );
};

export default HomeBadgeWallBox;
