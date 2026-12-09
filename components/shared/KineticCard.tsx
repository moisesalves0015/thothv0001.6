import React, { useRef } from 'react';
import {
  motion,
  useScroll,
  useTransform,
  useSpring,
  useReducedMotion,
  HTMLMotionProps,
} from 'framer-motion';

export type KineticAxis = 'x' | 'y';
export type KineticAccent = 'emerald' | 'purple' | 'blue' | 'amber';

interface KineticCardProps extends Omit<HTMLMotionProps<'div'>, 'children'> {
  children: React.ReactNode;
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
  axis?: KineticAxis;
  index?: number;
  accent?: KineticAccent;
  elevated?: boolean;
  enableSpotlight?: boolean;
  enableHoverLift?: boolean;
  layoutAnimate?: boolean;
  className?: string;
}

const ACCENT_GLOW: Record<KineticAccent, string> = {
  emerald: 'rgba(0, 108, 85, 0.08)',
  purple: 'rgba(15, 23, 42, 0.06)',
  blue: 'rgba(15, 23, 42, 0.06)',
  amber: 'rgba(180, 130, 50, 0.08)',
};

const SPRING_CONFIG = {
  stiffness: 260,
  damping: 28,
  mass: 0.55,
};

/**
 * Scroll-bound wrapper separating scroll-driven 3D depth (outer motion.div)
 * from entrance + hover/tap springs (inner motion.div) so transforms compose cleanly.
 */
const ScrollBoundKineticCard: React.FC<
  KineticCardProps & { scrollContainerRef: React.RefObject<HTMLElement | null> }
> = ({
  children,
  scrollContainerRef,
  axis = 'x',
  index = 0,
  accent = 'emerald',
  elevated = false,
  enableSpotlight = true,
  enableHoverLift = true,
  layoutAnimate = false,
  className = '',
  onMouseMove,
  onMouseLeave,
  ...rest
}) => {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  const { scrollXProgress, scrollYProgress } = useScroll({
    target: outerRef,
    container: scrollContainerRef,
    axis,
    offset: ['start end', 'end start'],
  });

  const rawProgress = axis === 'x' ? scrollXProgress : scrollYProgress;
  const smoothProgress = useSpring(rawProgress, {
    stiffness: 260,
    damping: 30,
    mass: 0.35,
  });

  // Flat plateau in the visible sweet-spot so first/center cards stay 100% crisp,
  // while cards entering or leaving edges glide with liquid 3D perspective & depth.
  const xScale = useTransform(smoothProgress, [0, 0.16, 0.84, 1], [0.94, 1, 1, 0.94]);
  const xOpacity = useTransform(smoothProgress, [0, 0.14, 0.86, 1], [0.68, 1, 1, 0.68]);
  const xY = useTransform(smoothProgress, [0, 0.16, 0.84, 1], [6, 0, 0, 6]);
  const xRotateY = useTransform(smoothProgress, [0, 0.16, 0.84, 1], [-5, 0, 0, 5]);

  const yScale = useTransform(smoothProgress, [0, 0.14, 0.86, 1], [0.96, 1, 1, 0.96]);
  const yOpacity = useTransform(smoothProgress, [0, 0.12, 0.88, 1], [0.64, 1, 1, 0.64]);
  const yTranslate = useTransform(smoothProgress, [0, 0.14, 0.86, 1], [8, 0, 0, -6]);
  const yRotateX = useTransform(smoothProgress, [0, 0.14, 0.86, 1], [4, 0, 0, -4]);

  const handlePointerMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (enableSpotlight && innerRef.current) {
      const rect = innerRef.current.getBoundingClientRect();
      innerRef.current.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
      innerRef.current.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
      innerRef.current.style.setProperty('--spot-opacity', '1');
    }
    onMouseMove?.(e);
  };

  const handlePointerLeave = (e: React.MouseEvent<HTMLDivElement>) => {
    if (enableSpotlight && innerRef.current) {
      innerRef.current.style.setProperty('--spot-opacity', '0');
    }
    onMouseLeave?.(e);
  };

  const staggerDelay = Math.min(index, 8) * 0.045;

  const scrollStyle = prefersReducedMotion
    ? undefined
    : axis === 'x'
      ? {
          scale: xScale,
          opacity: xOpacity,
          y: xY,
          rotateY: xRotateY,
          transformPerspective: 1000,
        }
      : {
          scale: yScale,
          opacity: yOpacity,
          y: yTranslate,
          rotateX: yRotateX,
          transformPerspective: 900,
        };

  return (
    <motion.div
      ref={outerRef}
      layout={layoutAnimate ? 'position' : undefined}
      style={scrollStyle}
      className={`relative will-change-transform ${elevated ? 'z-50' : 'z-auto hover:z-40'} ${className}`}
    >
      <motion.div
        ref={innerRef}
        initial={
          prefersReducedMotion
            ? false
            : {
                opacity: 0,
                y: axis === 'x' ? 14 : 10,
                scale: 0.96,
              }
        }
        animate={{
          opacity: 1,
          y: 0,
          scale: 1,
        }}
        transition={{
          type: 'spring',
          ...SPRING_CONFIG,
          delay: staggerDelay,
        }}
        whileHover={
          prefersReducedMotion || !enableHoverLift
            ? undefined
            : {
                y: axis === 'x' ? -4 : -2,
                scale: axis === 'x' ? 1.015 : 1.01,
                transition: { type: 'spring', stiffness: 420, damping: 24 },
              }
        }
        whileTap={
          prefersReducedMotion || !enableHoverLift
            ? undefined
            : {
                scale: 0.985,
                transition: { type: 'spring', stiffness: 500, damping: 30 },
              }
        }
        style={{
          ['--spot-color' as string]: ACCENT_GLOW[accent],
        }}
        onMouseMove={handlePointerMove}
        onMouseLeave={handlePointerLeave}
        className="thoth-kinetic-card relative w-full h-full rounded-[inherit]"
        {...rest}
      >
        {children}
        {enableSpotlight && (
          <div
            aria-hidden="true"
            className="thoth-kinetic-spotlight pointer-events-none absolute inset-0 rounded-[inherit] z-20"
          />
        )}
      </motion.div>
    </motion.div>
  );
};

/**
 * KineticCard: standardized motion, scroll-driven 3D depth, spring hover physics,
 * and cursor-tracked luminous glass spotlight for all interior cards.
 */
const KineticCard: React.FC<KineticCardProps> = (props) => {
  const {
    children,
    scrollContainerRef,
    axis = 'x',
    index = 0,
    accent = 'emerald',
    elevated = false,
    enableSpotlight = true,
    enableHoverLift = true,
    layoutAnimate = false,
    className = '',
    onMouseMove,
    onMouseLeave,
    ...rest
  } = props;

  const fallbackRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  if (scrollContainerRef) {
    return (
      <ScrollBoundKineticCard
        {...props}
        scrollContainerRef={scrollContainerRef}
      />
    );
  }

  const handlePointerMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (enableSpotlight && fallbackRef.current) {
      const rect = fallbackRef.current.getBoundingClientRect();
      fallbackRef.current.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
      fallbackRef.current.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
      fallbackRef.current.style.setProperty('--spot-opacity', '1');
    }
    onMouseMove?.(e);
  };

  const handlePointerLeave = (e: React.MouseEvent<HTMLDivElement>) => {
    if (enableSpotlight && fallbackRef.current) {
      fallbackRef.current.style.setProperty('--spot-opacity', '0');
    }
    onMouseLeave?.(e);
  };

  const staggerDelay = Math.min(index, 8) * 0.045;

  return (
    <motion.div
      ref={fallbackRef}
      layout={layoutAnimate ? 'position' : undefined}
      initial={prefersReducedMotion ? false : { opacity: 0, y: 14, scale: 0.96 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{
        type: 'spring',
        ...SPRING_CONFIG,
        delay: staggerDelay,
      }}
      whileHover={
        prefersReducedMotion || !enableHoverLift
          ? undefined
          : {
              y: axis === 'x' ? -4 : -2,
              scale: axis === 'x' ? 1.015 : 1.01,
              transition: { type: 'spring', stiffness: 420, damping: 24 },
            }
      }
      whileTap={
        prefersReducedMotion || !enableHoverLift
          ? undefined
          : {
              scale: 0.985,
              transition: { type: 'spring', stiffness: 500, damping: 30 },
            }
      }
      style={{
        ['--spot-color' as string]: ACCENT_GLOW[accent],
      }}
      onMouseMove={handlePointerMove}
      onMouseLeave={handlePointerLeave}
      className={`thoth-kinetic-card relative will-change-transform ${elevated ? 'z-50' : 'z-auto'} ${className}`}
      {...rest}
    >
      {children}
      {enableSpotlight && (
        <div
          aria-hidden="true"
          className="thoth-kinetic-spotlight pointer-events-none absolute inset-0 rounded-[inherit] z-20"
        />
      )}
    </motion.div>
  );
};

export default KineticCard;
