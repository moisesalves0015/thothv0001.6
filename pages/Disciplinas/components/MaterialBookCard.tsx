import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence, PanInfo } from 'framer-motion';
import {
  BookOpen,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Highlighter,
  MessageCircle,
  MoreHorizontal,
  NotebookPen,
  X,
} from 'lucide-react';
import { DisciplineMaterial, StudyDocumentProgress } from '../../../types';
import { MaterialPrivateStudySummary } from '../../../modules/study-preview/study-preview.service';
import {
  detectFileTypeLabel,
  extractPdfFirstPageCover,
} from '../../../modules/discipline/pdf-cover.utils';
import { DisciplineViewMode, PersonalStudyStatus } from './discipline-ui.tokens';
import PersonalStudyBadge from './PersonalStudyBadge';

interface MaterialBookCardProps {
  file: DisciplineMaterial & { coverUrl?: string };
  viewMode?: DisciplineViewMode;
  accentColor?: string;
  ackCount: number;
  ackActive: boolean;
  ackLoading?: boolean;
  commentCount: number;
  personalStatus?: PersonalStudyStatus;
  hasPersonalNote?: boolean;
  studyProgress?: StudyDocumentProgress;
  privateStudySummary?: MaterialPrivateStudySummary;
  onToggleAck: () => void;
  onOpenPreview: () => void;
  onOpenComments: () => void;
  onOpenNote: () => void;
}

/**
 * Card de Material em formato de LIVRO editorial estilo Apple Books:
 * - Proporção compacta e elegante no celular (w-[118px] sm:w-[152px], aspect-[3/4])
 * - 1ª página real do documento preenchendo 100% da capa (object-cover object-top)
 * - Lombada sutil à esquerda com vinco realista + sombra multi-camada (sem faixa lateral artificial)
 * - Na capa: apenas o selo de tipo (PDF, WORD, SLIDES)
 * - Abaixo da capa: título em 1 única linha com reticências (`truncate`) + data
 * - Ao clicar, abre o Thoth Preview em tela cheia dentro do aplicativo
 */
const MaterialBookCard: React.FC<MaterialBookCardProps> = ({
  file,
  viewMode = 'cards',
  ackCount,
  ackActive,
  ackLoading = false,
  commentCount,
  personalStatus,
  hasPersonalNote = false,
  studyProgress,
  privateStudySummary,
  onToggleAck,
  onOpenPreview,
  onOpenComments,
  onOpenNote,
}) => {
  const [coverSrc, setCoverSrc] = useState<string | null>(file.coverUrl || null);
  const [loadingCover, setLoadingCover] = useState<boolean>(!file.coverUrl && Boolean(file.url));
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const fileTypeLabel = detectFileTypeLabel(file.name, file.type, file.url);

  useEffect(() => {
    let active = true;
    if (file.coverUrl) {
      setCoverSrc(file.coverUrl);
      setLoadingCover(false);
      return;
    }
    if (!file.url) {
      setLoadingCover(false);
      return;
    }
    setLoadingCover(true);
    extractPdfFirstPageCover(file.url, file.type)
      .then((extracted) => {
        if (active) setCoverSrc(extracted);
      })
      .finally(() => {
        if (active) setLoadingCover(false);
      });
    return () => {
      active = false;
    };
  }, [file.url, file.type, file.coverUrl]);

  const handlePanEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (Math.abs(info.offset.x) > Math.abs(info.offset.y) * 1.25) {
      if (info.offset.x < -40) setIsDrawerOpen(true);
      else if (info.offset.x > 30 && isDrawerOpen) setIsDrawerOpen(false);
    }
  };

  const downloadFile = () => {
    if (file.url) window.open(file.url, '_blank', 'noopener,noreferrer');
  };

  const summaryParts: string[] = [];
  if (ackActive) summaryParts.push(ackCount > 1 ? `Ciente (${ackCount})` : 'Ciente ✓');
  else if (ackCount > 0) summaryParts.push(`${ackCount} ${ackCount === 1 ? 'ciente' : 'cientes'}`);
  if (commentCount > 0) summaryParts.push(`${commentCount} ${commentCount === 1 ? 'comentário' : 'comentários'}`);

  // Capa real preenchendo 100% da área do livro
  const renderCoverSurface = (compact = false) => {
    if (coverSrc) {
      return (
        <img
          src={coverSrc}
          alt={file.name}
          className="absolute inset-0 w-full h-full object-cover object-top transition-transform duration-500 group-hover/book:scale-[1.03]"
        />
      );
    }

    if (loadingCover) {
      return (
        <div
          className={`absolute inset-0 w-full h-full bg-white flex flex-col justify-start gap-2 animate-pulse ${
            compact ? 'p-1.5' : 'p-3.5 pt-8 pl-4'
          }`}
        >
          <div className="h-2.5 w-3/4 bg-slate-200 rounded" />
          <div className="h-2 w-full bg-slate-100 rounded" />
          <div className="h-2 w-5/6 bg-slate-100 rounded" />
          {!compact && (
            <>
              <div className="h-2 w-2/3 bg-slate-100 rounded" />
              <div className="flex-1 w-full bg-slate-100/80 rounded-md mt-1.5" />
            </>
          )}
        </div>
      );
    }

    // Capa limpa minimalista para arquivos sem miniatura (Word/Slides/Excel ou offline) — nunca carrega o PDF completo em iframe
    return (
      <div className="absolute inset-0 w-full h-full bg-white flex flex-col items-center justify-center p-3 text-center">
        <FileText size={compact ? 14 : 24} className="text-slate-300" strokeWidth={1.5} />
        {!compact && (
          <span className="mt-1.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            {fileTypeLabel}
          </span>
        )}
      </div>
    );
  };

  // =========================================================================
  // MODO LISTA: Miniatura limpa Apple Books + título 1 linha + data
  // =========================================================================
  if (viewMode === 'list') {
    return (
      <motion.article
        onPanEnd={handlePanEnd}
        onClick={() => !isDrawerOpen && onOpenPreview()}
        className={`relative overflow-hidden group/bookrow px-3.5 py-2.5 bg-transparent hover:bg-white/65 dark:hover:bg-white/[0.04] transition-all select-none cursor-pointer ${
          isDrawerOpen ? 'min-h-[112px]' : ''
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="relative w-10 h-[54px] shrink-0 rounded-r-[6px] rounded-l-[2px] overflow-hidden bg-white shadow-[0_6px_14px_-4px_rgba(15,23,42,0.28)] ring-1 ring-black/10 dark:ring-white/15">
            {renderCoverSurface(true)}
            <div
              className="absolute inset-y-0 left-0 w-[5px] bg-gradient-to-r from-black/25 via-white/25 to-transparent pointer-events-none"
              aria-hidden="true"
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13px] font-semibold text-slate-900 dark:text-white leading-snug truncate group-hover/bookrow:text-[#006c55] dark:group-hover/bookrow:text-emerald-300 transition-colors">
                {file.name}
              </h3>
              <span className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400 shrink-0">
                {fileTypeLabel}
              </span>
            </div>

            <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums truncate">
              {studyProgress && studyProgress.progressPercent > 0
                ? `${studyProgress.progressPercent}% estudado · Retomar na página ${studyProgress.lastPage}`
                : file.date || 'Disponível'}
            </p>
            {studyProgress && studyProgress.progressPercent > 0 && (
              <div className="mt-1 h-1 w-full max-w-[180px] rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#006c55] dark:bg-emerald-400"
                  style={{ width: `${studyProgress.progressPercent}%` }}
                />
              </div>
            )}

            <div className="mt-1.5 pt-1.5 border-t border-slate-200/60 dark:border-white/[0.07] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {summaryParts.length > 0 && (
                  <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate tabular-nums">
                    {summaryParts.join(' · ')}
                  </span>
                )}
                {(personalStatus || hasPersonalNote) && (
                  <PersonalStudyBadge
                    studyStatus={personalStatus}
                    hasNote={hasPersonalNote}
                    onClick={onOpenNote}
                  />
                )}
              </div>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setIsDrawerOpen(true);
                }}
                aria-label="Abrir opções do livro"
                className="h-6 px-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10 inline-flex items-center"
              >
                <MoreHorizontal size={13} />
              </button>
            </div>
          </div>
        </div>

        {/* Menu deslizante opaco (modo lista) */}
        <AnimatePresence>
          {isDrawerOpen && (
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 400, damping: 36 }}
              onClick={(e) => e.stopPropagation()}
              className="absolute inset-0 z-30 bg-white dark:bg-slate-900 px-3.5 py-2 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200/80 dark:border-white/10">
                <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500 truncate">
                  Ações · {file.name}
                </span>
                <button
                  type="button"
                  onClick={() => setIsDrawerOpen(false)}
                  className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center"
                >
                  <X size={12} />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 py-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsDrawerOpen(false);
                    onOpenPreview();
                  }}
                  className="h-8 px-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <BookOpen size={12} />
                  <span>Abrir estudo</span>
                </button>
                <button
                  type="button"
                  disabled={ackLoading}
                  onClick={() => {
                    onToggleAck();
                    setIsDrawerOpen(false);
                  }}
                  className={`h-8 px-2.5 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1 ${
                    ackActive
                      ? 'bg-[#006c55] border-[#006c55] text-white'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <CheckCircle2 size={12} />
                  <span>Ciente</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsDrawerOpen(false);
                    onOpenComments();
                  }}
                  className="h-8 px-2.5 rounded-xl border bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <MessageCircle size={12} />
                  <span>Comentar</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsDrawerOpen(false);
                    onOpenNote();
                  }}
                  className="h-8 px-2.5 rounded-xl border bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <NotebookPen size={12} />
                  <span>Fichamento</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsDrawerOpen(false);
                    downloadFile();
                  }}
                  className="h-8 px-2.5 rounded-xl border bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <ExternalLink size={12} />
                  <span>Nova aba / Baixar</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.article>
    );
  }

  // =========================================================================
  // MODO CARDS: LIVRO EDITORIAL APPLE BOOKS — MENOR NO CELULAR, CAPA 100% CHEIA
  // =========================================================================
  return (
    <motion.article
      onPanEnd={handlePanEnd}
      onClick={() => !isDrawerOpen && onOpenPreview()}
      className="group/book relative flex-shrink-0 snap-start w-[118px] sm:w-[152px] select-none cursor-pointer flex flex-col"
    >
      {/* Palco do Livro com sombra realista e profundidade sutil (sem faixa lateral feia) */}
      <div className="relative w-full aspect-[3/4] mb-2 [perspective:900px]">
        {/* Sombra projetada suave no apoio */}
        <div
          className="absolute -bottom-1.5 left-2 right-2 h-3.5 rounded-full bg-slate-950/25 dark:bg-black/60 blur-md transition-all duration-300 group-hover/book:blur-lg group-hover/book:scale-x-95"
          aria-hidden="true"
        />

        {/* Corpo do Livro Apple Books */}
        <div
          className="relative w-full h-full rounded-r-[10px] rounded-l-[3px] overflow-hidden bg-white ring-1 ring-black/[0.09] dark:ring-white/15 shadow-[0_10px_22px_-6px_rgba(15,23,42,0.28),0_2px_6px_-1px_rgba(15,23,42,0.12)] transition-transform duration-300 ease-out group-hover/book:-translate-y-1.5"
          style={{ transformStyle: 'preserve-3d' }}
        >
          {/* 1ª página real preenchendo 100% da capa */}
          {renderCoverSurface(false)}

          {/* Lombada esquerda realista + vinco de encadernação */}
          <div
            className="absolute inset-y-0 left-0 w-[10px] pointer-events-none z-10"
            style={{
              background:
                'linear-gradient(90deg, rgba(15,23,42,0.26) 0%, rgba(255,255,255,0.28) 28%, rgba(15,23,42,0.12) 56%, rgba(255,255,255,0.14) 76%, transparent 100%)',
            }}
            aria-hidden="true"
          />

          {/* Brilho acetinado sutil no topo da capa */}
          <div
            className="absolute inset-0 pointer-events-none z-10 bg-gradient-to-br from-white/15 via-transparent to-black/[0.06]"
            aria-hidden="true"
          />

          {/* Apenas o selo do tipo de arquivo no topo esquerdo */}
          <div className="absolute top-1.5 left-2.5 z-20 pointer-events-none">
            <span className="inline-flex items-center px-1.5 py-0.5 rounded-[5px] bg-slate-900/80 backdrop-blur-md text-white text-[8px] font-bold uppercase tracking-[0.14em] shadow-xs">
              {fileTypeLabel}
            </span>
          </div>

          {/* Botão discreto de ações no canto superior direito */}
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setIsDrawerOpen(true);
            }}
            aria-label={`Ações para ${file.name}`}
            className="absolute top-1.5 right-1.5 z-20 w-6 h-6 rounded-full bg-slate-900/70 hover:bg-slate-900 text-white backdrop-blur-md border border-white/20 flex items-center justify-center transition-all"
          >
            <MoreHorizontal size={12} />
          </button>

          {/* Menu deslizante 100% opaco sobre a capa */}
          <AnimatePresence>
            {isDrawerOpen && (
              <motion.div
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', stiffness: 400, damping: 36 }}
                onClick={(e) => e.stopPropagation()}
                className="absolute inset-0 z-30 bg-white dark:bg-slate-900 p-2.5 flex flex-col justify-between"
              >
                <div className="flex items-center justify-between gap-1 pb-1 border-b border-slate-200/80 dark:border-white/10">
                  <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500 truncate">
                    {fileTypeLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsDrawerOpen(false)}
                    aria-label="Fechar menu do livro"
                    className="w-5 h-5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center"
                  >
                    <X size={11} />
                  </button>
                </div>

                <div className="flex flex-col gap-1 my-auto py-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsDrawerOpen(false);
                      onOpenPreview();
                    }}
                    className="h-7 px-2 rounded-lg bg-[#006c55] text-white text-[10px] font-semibold inline-flex items-center justify-center gap-1"
                  >
                    <BookOpen size={11} />
                    <span>Estudar</span>
                  </button>

                  <button
                    type="button"
                    disabled={ackLoading}
                    onClick={() => {
                      onToggleAck();
                      setIsDrawerOpen(false);
                    }}
                    className={`h-7 px-2 rounded-lg border text-[10px] font-semibold inline-flex items-center justify-center gap-1 ${
                      ackActive
                        ? 'bg-[#006c55] border-[#006c55] text-white'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <CheckCircle2 size={11} />
                    <span>Ciente</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsDrawerOpen(false);
                      onOpenComments();
                    }}
                    className="h-7 px-2 rounded-lg border bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 text-[10px] font-semibold inline-flex items-center justify-center gap-1"
                  >
                    <MessageCircle size={11} />
                    <span>Comentar</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsDrawerOpen(false);
                      onOpenNote();
                    }}
                    className={`h-7 px-2 rounded-lg border text-[10px] font-semibold inline-flex items-center justify-center gap-1 ${
                      hasPersonalNote || personalStatus
                        ? 'bg-[#006c55]/10 border-[#006c55]/30 text-[#006c55] dark:text-emerald-300'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <NotebookPen size={11} />
                    <span>Fichamento</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          {/* Barra discreta de progresso privado na base da capa (sem expor conteúdo) */}
          {studyProgress && studyProgress.progressPercent > 0 && (
            <div className="absolute inset-x-0 bottom-0 h-1.5 bg-slate-900/25 z-20 pointer-events-none">
              <div
                className="h-full bg-[#006c55] dark:bg-emerald-400"
                style={{ width: `${studyProgress.progressPercent}%` }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Título em 1 única linha com reticências (...) + Progresso privado / Data abaixo da capa */}
      <div className="px-0.5 space-y-0.5 min-w-0">
        <h3
          title={file.name}
          className="text-[11.5px] sm:text-[12px] font-semibold text-slate-900 dark:text-white leading-tight truncate group-hover/book:text-[#006c55] dark:group-hover/book:text-emerald-300 transition-colors"
        >
          {file.name}
        </h3>
        {studyProgress && studyProgress.progressPercent > 0 ? (
          <p className="text-[9.5px] font-semibold text-[#006c55] dark:text-emerald-400 truncate tabular-nums">
            {studyProgress.progressPercent}% estudado · Pág. {studyProgress.lastPage}
          </p>
        ) : null}
        <div className="flex items-center justify-between gap-1">
          <span className="text-[9.5px] sm:text-[10px] font-medium text-slate-400 dark:text-slate-500 truncate tabular-nums inline-flex items-center gap-1">
            <span>{file.date || 'Disponível'}</span>
            {privateStudySummary && (privateStudySummary.highlightsCount > 0 || privateStudySummary.doubtsCount > 0) && (
              <span
                title="Suas marcações privadas"
                className="inline-flex items-center gap-0.5 text-[#006c55] dark:text-emerald-400 font-semibold"
              >
                · <Highlighter size={9} /> {privateStudySummary.highlightsCount}
                {privateStudySummary.doubtsCount > 0 ? ` · ${privateStudySummary.doubtsCount}?` : ''}
              </span>
            )}
          </span>
          {(personalStatus || hasPersonalNote) && (
            <PersonalStudyBadge
              studyStatus={personalStatus}
              hasNote={hasPersonalNote}
              onClick={onOpenNote}
            />
          )}
        </div>
      </div>
    </motion.article>
  );
};

export default MaterialBookCard;
