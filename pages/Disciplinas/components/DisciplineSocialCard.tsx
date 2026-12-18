import React from 'react';
import { motion } from 'framer-motion';
import {
  Heart,
  MessageCircle,
  CheckCircle2,
  Bookmark,
  ThumbsUp,
} from 'lucide-react';

export interface DisciplineSocialCardProps {
  /** Largura padronizada do card no carrossel */
  size?: 'wide' | 'compact';
  /** Cabeçalho superior esquerdo: avatar ou ícone minimalista */
  leading?: React.ReactNode;
  /** Linha de metadados superior (ex: "Aula 01 · 18/12" ou "Entrega · Prazo 20/12") */
  metaTop: string;
  /** Subtítulo secundário opcional no cabeçalho (ex: nome do professor ou pontuação) */
  metaSub?: string;
  /** Selo discreto e padronizado no canto superior direito */
  statusLabel?: string;
  statusTone?: 'neutral' | 'emerald' | 'amber' | 'rose';
  /** Título principal do card */
  title: string;
  /** Descrição ou conteúdo opcional */
  description?: string;
  /** Conteúdo extra opcional (ex: resposta da FAQ ou ação de download) */
  extraContent?: React.ReactNode;
  /** Ação opcional no canto superior direito ao lado do selo (ex: botão de download) */
  topRightAction?: React.ReactNode;
  /** Métricas e ações da barra inferior (espelhada no dock flutuante do PostCard da Home) */
  likeCount?: number;
  isLiked?: boolean;
  onLike?: () => void;
  ackCount?: number;
  isAck?: boolean;
  onAck?: () => void;
  usefulCount?: number;
  isUseful?: boolean;
  onUseful?: () => void;
  commentCount?: number;
  onComment?: () => void;
  onNote?: () => void;
  noteLabel?: string;
  onClickCard?: () => void;
}

const STATUS_TONE_CLASS: Record<NonNullable<DisciplineSocialCardProps['statusTone']>, string> = {
  neutral:
    'bg-slate-100/90 dark:bg-white/[0.07] text-slate-600 dark:text-slate-300 border-slate-200/70 dark:border-white/10',
  emerald:
    'bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 border-[#006c55]/20 dark:border-emerald-400/25',
  amber:
    'bg-amber-500/10 dark:bg-amber-400/15 text-amber-700 dark:text-amber-300 border-amber-500/20 dark:border-amber-400/25',
  rose:
    'bg-rose-500/10 dark:bg-rose-400/15 text-rose-600 dark:text-rose-300 border-rose-500/20 dark:border-rose-400/25',
};

/**
 * Card social padronizado da página de Disciplina.
 * Herda fielmente a estética editorial da Home e do PostCard:
 * - Superfície limpa em vidro/branco (`rounded-[22px]`, borda sutil)
 * - Hierarquia tipográfica calma e uniforme
 * - Selo único discreto no topo
 * - Dock flutuante único em pílula no rodapé com divisórias finas (igual ao PostCard)
 */
const DisciplineSocialCard: React.FC<DisciplineSocialCardProps> = ({
  size = 'wide',
  leading,
  metaTop,
  metaSub,
  statusLabel,
  statusTone = 'neutral',
  title,
  description,
  extraContent,
  topRightAction,
  likeCount = 0,
  isLiked = false,
  onLike,
  ackCount = 0,
  isAck = false,
  onAck,
  usefulCount = 0,
  isUseful = false,
  onUseful,
  commentCount = 0,
  onComment,
  onNote,
  noteLabel = 'Minha nota / fichamento',
  onClickCard,
}) => {
  const widthClass =
    size === 'wide'
      ? 'w-[min(82vw,305px)] sm:w-[305px] min-h-[196px]'
      : 'w-[min(80vw,272px)] sm:w-[272px] min-h-[178px]';

  const dockItems: React.ReactNode[] = [];

  if (onLike) {
    dockItems.push(
      <motion.button
        key="like"
        type="button"
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.88 }}
        onClick={(e) => {
          e.stopPropagation();
          onLike();
        }}
        className={`flex items-center gap-1.5 transition-colors ${
          isLiked ? 'text-rose-500' : 'text-slate-500 dark:text-slate-400 hover:text-rose-500'
        }`}
        title="Curtir"
      >
        <Heart size={14} strokeWidth={2.1} fill={isLiked ? 'currentColor' : 'none'} />
        <span className="text-[11px] font-semibold tabular-nums">{likeCount}</span>
      </motion.button>
    );
  }

  if (onUseful) {
    dockItems.push(
      <motion.button
        key="useful"
        type="button"
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.88 }}
        onClick={(e) => {
          e.stopPropagation();
          onUseful();
        }}
        className={`flex items-center gap-1.5 transition-colors ${
          isUseful
            ? 'text-[#006c55] dark:text-emerald-400'
            : 'text-slate-500 dark:text-slate-400 hover:text-[#006c55] dark:hover:text-emerald-400'
        }`}
        title="Marcar como útil"
      >
        <ThumbsUp size={13.5} strokeWidth={2.1} fill={isUseful ? 'currentColor' : 'none'} />
        <span className="text-[11px] font-semibold tabular-nums">{usefulCount}</span>
      </motion.button>
    );
  }

  if (onAck) {
    dockItems.push(
      <motion.button
        key="ack"
        type="button"
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.88 }}
        onClick={(e) => {
          e.stopPropagation();
          onAck();
        }}
        className={`flex items-center gap-1.5 transition-colors ${
          isAck
            ? 'text-[#006c55] dark:text-emerald-400'
            : 'text-slate-500 dark:text-slate-400 hover:text-[#006c55] dark:hover:text-emerald-400'
        }`}
        title={isAck ? 'Ciente confirmado' : 'Confirmar ciente'}
      >
        <CheckCircle2 size={14} strokeWidth={2.1} />
        <span className="text-[11px] font-semibold tabular-nums">
          {ackCount > 0 ? ackCount : 'Ciente'}
        </span>
      </motion.button>
    );
  }

  if (onComment) {
    dockItems.push(
      <motion.button
        key="comment"
        type="button"
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.88 }}
        onClick={(e) => {
          e.stopPropagation();
          onComment();
        }}
        className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 hover:text-[#006c55] dark:hover:text-emerald-400 transition-colors"
        title="Comentar"
      >
        <MessageCircle size={14} strokeWidth={2.1} />
        <span className="text-[11px] font-semibold tabular-nums">{commentCount}</span>
      </motion.button>
    );
  }

  return (
    <article
      onClick={onClickCard}
      className={`thoth-card-surface select-none flex-shrink-0 snap-center sm:snap-start flex flex-col justify-between bg-white/95 dark:bg-slate-800/95 backdrop-blur-xl rounded-[22px] p-3.5 border border-slate-200/70 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 transition-all duration-300 ${widthClass} ${
        onClickCard ? 'cursor-pointer' : ''
      }`}
    >
      {/* Topo editorial (espelho do PostCard) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {leading && <div className="shrink-0">{leading}</div>}
            <div className="min-w-0 flex-1">
              <p className="text-[11.5px] font-semibold text-slate-800 dark:text-slate-100 truncate leading-tight">
                {metaTop}
              </p>
              {metaSub && (
                <p className="text-[10px] font-medium text-slate-400 dark:text-slate-500 truncate mt-0.5 tabular-nums">
                  {metaSub}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {statusLabel && (
              <span
                className={`px-2 py-0.5 rounded-full border text-[9.5px] font-semibold tracking-tight ${STATUS_TONE_CLASS[statusTone]}`}
              >
                {statusLabel}
              </span>
            )}
            {topRightAction}
          </div>
        </div>

        {/* Corpo editorial */}
        <div className="space-y-1">
          <h4 className="text-[13.5px] font-semibold text-slate-900 dark:text-white tracking-[-0.01em] leading-snug line-clamp-2">
            {title}
          </h4>
          {description && (
            <p className="text-[12px] text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
              {description}
            </p>
          )}
          {extraContent}
        </div>
      </div>

      {/* Dock flutuante inferior idêntico ao PostCard da Home */}
      <div className="flex items-center justify-between gap-2 pt-2.5 mt-3 border-t border-slate-100 dark:border-white/10">
        <div className="inline-flex items-center gap-2.5 px-3 py-1 rounded-full bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/60 dark:border-white/10">
          {dockItems.map((item, idx) => (
            <React.Fragment key={idx}>
              {idx > 0 && <span className="w-px h-3 bg-slate-200/90 dark:bg-white/10" />}
              {item}
            </React.Fragment>
          ))}
        </div>

        {onNote && (
          <motion.button
            type="button"
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.9 }}
            onClick={(e) => {
              e.stopPropagation();
              onNote();
            }}
            className="w-8 h-8 rounded-full bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/60 dark:border-white/10 text-slate-500 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 hover:border-[#006c55]/35 flex items-center justify-center transition-colors shrink-0"
            title={noteLabel}
          >
            <Bookmark size={14} strokeWidth={2} />
          </motion.button>
        )}
      </div>
    </article>
  );
};

export default DisciplineSocialCard;
