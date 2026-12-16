import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, Loader2, AlertTriangle } from 'lucide-react';
import { useBadgeSystem } from '../../hooks/useBadgeSystem';
import { isVideoUrl } from '../../modules/media/media.utils';
import LoopingVideo from './LoopingVideo';

interface BadgeSystemBoxProps {
  userId?: string;
  isOwner?: boolean;
  embedded?: boolean;
}

const BadgeSystemBox: React.FC<BadgeSystemBoxProps> = ({ userId, isOwner = true, embedded = false }) => {
  const navigate = useNavigate();
  const {
    isMobile,
    tileSize,
    slots,
    loading,
    error,
    gridRef,
    draggingId,
    dragInfo,
    dragOffset,
    mousePos,
    handleStartDrag,
    toVisual,
    draggingSlot
  } = useBadgeSystem(userId);

  const gridContent = (
      <div className="flex-1 bg-slate-100/30 dark:bg-slate-900/30 rounded-xl relative overflow-hidden flex flex-col">
        {loading && (
          <div className="absolute inset-0 z-50 bg-white/40 dark:bg-slate-900/40 backdrop-blur-sm flex items-center justify-center">
            <Loader2 className="animate-spin text-[#006c55] dark:text-emerald-400" size={32} />
          </div>
        )}

        {error && (
          <div className="absolute inset-0 z-50 flex flex-col items-center justify-center text-slate-400 p-8 text-center">
            <AlertTriangle size={32} className="mb-2" />
            <p className="text-xs font-bold uppercase tracking-widest">{error}</p>
          </div>
        )}

        {!loading && !error && slots.length === 0 && embedded && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center text-center p-6 pointer-events-none">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {isOwner ? 'Seu mural ainda está vazio' : 'Nenhum emblema posicionado ainda'}
            </p>
            {isOwner && (
              <p className="text-[11px] text-slate-400 mt-1">
                Crie ou salve emblemas para personalizar seu espaço.
              </p>
            )}
          </div>
        )}

        <div
          ref={gridRef}
          className="w-full relative bg-slate-50/50 dark:bg-slate-800/20 rounded-lg overflow-hidden shadow-inner transition-all duration-300"
          style={{ height: tileSize * (isMobile ? 16 : 8) }}
        >
          {/* Red Line Divider for Mobile — aparece somente enquanto o dono arrasta um emblema */}
          {isMobile && isOwner && Boolean(draggingId) && (
            <div className="absolute left-0 w-full h-[2px] bg-red-500/40 z-30 pointer-events-none flex items-center justify-center animate-in fade-in duration-150" style={{ top: `${tileSize * 8}px` }}>
              <span className="bg-red-50 dark:bg-red-900/60 text-[8px] font-black text-red-500 dark:text-red-300 px-2 py-0.5 rounded-full uppercase tracking-widest shadow-sm">Limite de Quadro</span>
            </div>
          )}

          {/* Grid Background */}
          <div
            className="absolute inset-0 z-0 opacity-10 pointer-events-none"
            style={{
              backgroundImage: `linear-gradient(#006c55 1px, transparent 1px), linear-gradient(90deg, #006c55 1px, transparent 1px)`,
              backgroundSize: `${tileSize}px ${tileSize}px`
            }}
          />

          {/* Badges */}
          {slots.map(slot => {
            const { vx, vy } = toVisual(slot.x, slot.y);
            const isDragging = slot.badge.id === draggingId;

            return (
              <div
                key={slot.badge.id}
                onMouseDown={(e) => isOwner && !isMobile && handleStartDrag(e.clientX, e.clientY, slot)}
                onTouchStart={(e) => isOwner && isMobile && handleStartDrag(e.touches[0].clientX, e.touches[0].clientY, slot)}
                className={`absolute group ${isOwner ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'} transition-transform ${isDragging ? 'opacity-0 scale-95' : 'opacity-100 hover:scale-[1.02]'}`}
                style={{
                  left: vx * tileSize,
                  top: vy * tileSize,
                  width: slot.badge.width * tileSize,
                  height: slot.badge.height * tileSize,
                  padding: '0px'
                }}
              >
                <div className={`w-full h-full relative overflow-hidden rounded-sm bg-white dark:bg-slate-800 ${isDragging ? 'shadow-none' : 'shadow-none'}`}>
                  {slot.badge.mediaType === 'video' || isVideoUrl(slot.badge.imageUrl) ? (
                    <LoopingVideo
                      src={slot.badge.imageUrl}
                      className="w-full h-full object-cover pointer-events-none select-none"
                    />
                  ) : (
                    <img
                      src={slot.badge.imageUrl}
                      className="w-full h-full object-cover pointer-events-none select-none"
                      alt={slot.badge.name}
                    />
                  )}
                </div>
              </div>
            );
          })}

          {/* Drag Preview */}
          {draggingId && dragInfo && draggingSlot && (
            <>
              {/* Box Indicator (Red/Green) */}
              <div
                className={`absolute pointer-events-none rounded-none border-2 border-dashed z-40 ${dragInfo.isValid ? 'bg-emerald-500/20 border-emerald-500/60' : 'bg-red-500/20 border-red-500/60'}`}
                style={{
                  left: dragInfo.vx * tileSize,
                  top: dragInfo.vy * tileSize,
                  width: draggingSlot.badge.width * tileSize,
                  height: draggingSlot.badge.height * tileSize,
                }}
              />
            </>
          )}
        </div>
      </div>
  );

  if (embedded) {
    return gridContent;
  }

  return (
    <div className="w-full h-full liquid-glass rounded-[24px] flex flex-col px-3.5 sm:px-4 pt-3.5 pb-4 shadow-2xl border border-white/40 dark:border-white/10 relative overflow-hidden select-none transition-all duration-500">
      <div className="flex items-center justify-between pb-3 flex-shrink-0">
        <div className="flex flex-col">
          <h3 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">Emblemas</h3>
          <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1">
            sua coleção no mural
          </span>
        </div>
        {isOwner && (
          <button
            onClick={() => navigate('/badges')}
            className="w-9 h-9 rounded-full bg-white/60 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 hover:bg-white dark:hover:bg-slate-700 transition-all border border-white/90 dark:border-white/10 shadow-sm active:scale-95 flex items-center justify-center"
            title="Novo Emblema"
          >
            <Sparkles size={18} />
          </button>
        )}
      </div>

      {gridContent}
    </div>
  );
};

export default BadgeSystemBox;