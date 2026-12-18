import React from 'react';
import { Lock, StickyNote } from 'lucide-react';
import { PERSONAL_STATUS_META, PersonalStudyStatus } from './discipline-ui.tokens';

interface PersonalStudyBadgeProps {
  studyStatus?: PersonalStudyStatus;
  hasNote?: boolean;
  onClick?: (e: React.MouseEvent) => void;
}

/**
 * Indicador discreto e claramente privado da organização individual do aluno.
 * Exibe o status de estudo pessoal ("A estudar", "Revisando", "Dominado")
 * e/ou confirmação de nota privada salva, sempre com ícone de cadeado.
 */
const PersonalStudyBadge: React.FC<PersonalStudyBadgeProps> = ({
  studyStatus,
  hasNote,
  onClick,
}) => {
  if (!studyStatus && !hasNote) return null;

  const meta = studyStatus ? PERSONAL_STATUS_META[studyStatus] : null;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(e);
      }}
      className="inline-flex items-center flex-wrap gap-1.5 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#006c55] rounded-full"
      title="Organização privada visível apenas para você"
      aria-label={`Sua organização privada: ${meta ? meta.label : ''}${hasNote ? ' com nota salva' : ''}`}
    >
      {meta && (
        <span
          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10px] font-semibold ${meta.badgeClass}`}
        >
          <Lock size={10} strokeWidth={2} aria-hidden="true" />
          <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} aria-hidden="true" />
          <span>{meta.shortLabel}</span>
        </span>
      )}
      {hasNote && (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-slate-200/80 dark:border-white/10 bg-slate-100/90 dark:bg-white/[0.06] text-[10px] font-semibold text-slate-600 dark:text-slate-300 group-hover:border-[#006c55]/40">
          {!meta && <Lock size={10} strokeWidth={2} aria-hidden="true" />}
          <StickyNote size={10} strokeWidth={2} aria-hidden="true" />
          <span>Nota salva</span>
        </span>
      )}
    </button>
  );
};

export default PersonalStudyBadge;
