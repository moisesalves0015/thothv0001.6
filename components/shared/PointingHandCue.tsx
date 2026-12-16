import React from 'react';
import { motion } from 'framer-motion';

interface PointingHandCueProps {
  label?: string;
  className?: string;
  direction?: 'up' | 'left' | 'right';
}

/**
 * Mãozinha ilustrada com dedo indicador apontado e animação de toque suave
 * para tutoriais interativos no Onboarding e guias de uso do Thoth.
 */
const PointingHandCue: React.FC<PointingHandCueProps> = ({
  label,
  className = '',
  direction = 'up',
}) => {
  const rotation =
    direction === 'left' ? -90 : direction === 'right' ? 90 : 0;

  return (
    <div
      className={`pointer-events-none inline-flex items-center gap-1.5 select-none ${className}`}
      aria-hidden="true"
    >
      <div className="relative flex items-center justify-center">
        {/* Onda de toque no ponto do dedo */}
        <motion.span
          className="absolute -top-1.5 w-5 h-5 rounded-full border-2 border-[#006c55] dark:border-emerald-400"
          animate={{ scale: [0.6, 1.5], opacity: [0.85, 0] }}
          transition={{ duration: 1.35, repeat: Infinity, ease: 'easeOut' }}
        />

        {/* Ilustração vetorial da mão apontando */}
        <motion.svg
          width="32"
          height="32"
          viewBox="0 0 48 48"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          style={{ rotate: rotation }}
          animate={{ y: [0, -5, 0], scale: [1, 0.94, 1] }}
          transition={{ duration: 1.35, repeat: Infinity, ease: 'easeInOut' }}
          className="drop-shadow-md"
        >
          {/* Palma e dedo indicador */}
          <path
            d="M21 8C21 5.79086 22.7909 4 25 4C27.2091 4 29 5.79086 29 8V20H31.5C33.433 20 35 21.567 35 23.5V24.5C36.6569 24.5 38 25.8431 38 27.5V31.5C38 38.4036 32.4036 44 25.5 44H22.5C17.2533 44 13 39.7467 13 34.5V27.5C13 25.567 14.567 24 16.5 24C17.619 24 18.6156 24.5249 19.2549 25.3418L21 27.5V8Z"
            fill="#FFFFFF"
            stroke="#006c55"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          {/* Detalhe de articulação */}
          <path
            d="M29 20V25M34.5 24.5V28"
            stroke="#006c55"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          {/* Brilho esmeralda na ponta do dedo */}
          <circle cx="25" cy="8.5" r="2" fill="#10b981" />
        </motion.svg>
      </div>

      {label && (
        <span className="px-2 py-0.5 rounded-full bg-[#006c55] text-white text-[10px] font-semibold shadow-sm whitespace-nowrap">
          {label}
        </span>
      )}
    </div>
  );
};

export default PointingHandCue;
