import React from 'react';
import { Lock, NotebookPen } from 'lucide-react';
import { PERSONAL_STATUS_META, PersonalStudyStatus } from './discipline-ui.tokens';

interface PersonalStudyBadgeProps {
  studyStatus?: PersonalStudyStatus;
  hasNote?: boolean;
  onClick?: (e: React.MouseEvent) => void;
}

const STATUS_TEXT_CLASS: Record<PersonalStudyStatus, string> = {
  to_study: 'text-sky-600 dark:text-sky-400',
  reviewing: 'text-amber-600 dark:text-amber-400',
  mastered: 'text-[#006c55] dark:text-emerald-400',
};

/**
 * Indicador editorial discreto e privado da organização individual do aluno.
 * Usa sinal luminoso vertical fino (sem pílulas pesadas genéricas), sempre com ícone de cadeado.
 */
const PersonalStudyBadge: React.FC<PersonalStudyBadgeProps> = ({
  studyStatus,
  hasNote,
  onClick,
}) => {
  if (!studyStatus && !hasNote) return null;

  const meta = studyStatus ? PERSONAL_STATUS_META[studyStatus] : null;
  const textTone = studyStatus ? STATUS_TEXT_CLASS[studyStatus] : 'text-slate-500 dark:text-slate-400';

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(e);
      }}
      className="inline-flex items-center gap-2 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#006c55] rounded-md"
      title="Organização privada visível apenas para você"
      aria-label={`Sua organização privada: ${meta ? meta.label : ''}${hasNote ? ' com nota salva' : ''}`}
    >
      {meta && (
        <span className={`inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.04em] ${textTone}`}>
          <span className={`w-[2.5px] h-2.5 rounded-full ${meta.dotClass}`} aria-hidden="true" />
          <Lock size={9.5} strokeWidth={2} className="opacity-70" aria-hidden="true" />
          <span>{meta.shortLabel}</span>
        </span>
      )}
      {hasNote && (
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400 group-hover:text-[#006c55] dark:group-hover:text-emerald-400 transition-colors">
          {!meta && <Lock size={9.5} strokeWidth={2} className="opacity-70" aria-hidden="true" />}
          <NotebookPen size={10} strokeWidth={2} aria-hidden="true" />
          <span>Nota</span>
        </span>
      )}
    </button>
  );
};

export default PersonalStudyBadge;
