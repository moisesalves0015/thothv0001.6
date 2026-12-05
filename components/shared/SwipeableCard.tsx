import React, { useEffect } from 'react';
import { motion, useMotionValue, useTransform, animate, PanInfo } from 'framer-motion';

interface SwipeableCardProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  disabled?: boolean;
  allowOverflow?: boolean;
  trayWidth?: number;
  tray: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/**
 * Swipe-left wrapper for vertical list cards.
 * Keeps the underlying action tray completely hidden (opacity 0, pointer-events none)
 * at rest so it never bleeds through or overlaps the foreground card, and reveals it
 * progressively as the user drags left.
 */
const SwipeableCard: React.FC<SwipeableCardProps> = ({
  isOpen,
  onOpenChange,
  disabled = false,
  allowOverflow = false,
  trayWidth = 132,
  tray,
  children,
  className = '',
}) => {
  const x = useMotionValue(0);
  const trayOpacity = useTransform(x, [-12, -52], [0, 1]);
  const trayScale = useTransform(x, [-12, -96], [0.92, 1]);

  useEffect(() => {
    const controls = animate(x, isOpen ? -trayWidth : 0, {
      type: 'spring',
      stiffness: 380,
      damping: 34,
    });
    return () => controls.stop();
  }, [isOpen, trayWidth, x]);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const currentX = x.get();
    if (currentX < -42 || info.velocity.x < -260) {
      onOpenChange(true);
    } else {
      onOpenChange(false);
    }
  };

  return (
    <div className={`relative rounded-2xl isolate ${allowOverflow ? 'overflow-visible' : 'overflow-hidden'} ${className}`}>
      {/* Underlying Action Tray (hidden at rest, revealed only during/after swipe-left) */}
      <motion.div
        style={{
          width: trayWidth,
          opacity: trayOpacity,
          scale: trayScale,
        }}
        className={`absolute inset-y-0 right-0 rounded-2xl bg-slate-900 dark:bg-slate-800 border border-slate-700/70 flex items-center justify-around px-1.5 z-0 ${
          isOpen ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        {tray}
      </motion.div>

      {/* Foreground Draggable Card Surface */}
      <motion.div
        drag={disabled ? false : 'x'}
        dragDirectionLock
        dragConstraints={{ left: -trayWidth, right: 0 }}
        dragElastic={0.06}
        style={{ x }}
        onDragEnd={handleDragEnd}
        className="relative z-10 rounded-2xl"
      >
        {children}
      </motion.div>
    </div>
  );
};

export default SwipeableCard;
