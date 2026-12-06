import {
  Sparkles,
  BookmarkCheck,
  CheckCircle2,
  HelpCircle,
  BookOpen,
  Award,
  LucideIcon,
} from 'lucide-react';

export interface AcademicReactionDef {
  id: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  iconColor: string;
  activeBg: string;
  activeText: string;
  activeBorder: string;
  hoverBg: string;
}

/**
 * Reações acadêmicas autorais do Thoth (identidade editorial própria,
 * substituindo emojis genéricos de mensageiros comerciais).
 */
export const ACADEMIC_REACTIONS: AcademicReactionDef[] = [
  {
    id: 'brilliant',
    label: 'Brilhante',
    shortLabel: 'Ideia',
    icon: Sparkles,
    iconColor: 'text-amber-500 dark:text-amber-400',
    activeBg: 'bg-amber-50 dark:bg-amber-500/20',
    activeText: 'text-amber-700 dark:text-amber-300',
    activeBorder: 'border-amber-300/80 dark:border-amber-400/35',
    hoverBg: 'hover:bg-amber-50 dark:hover:bg-amber-500/15',
  },
  {
    id: 'noted',
    label: 'Anotado',
    shortLabel: 'Anotado',
    icon: BookmarkCheck,
    iconColor: 'text-[#006c55] dark:text-emerald-400',
    activeBg: 'bg-emerald-50 dark:bg-emerald-500/20',
    activeText: 'text-[#006c55] dark:text-emerald-300',
    activeBorder: 'border-emerald-300/80 dark:border-emerald-400/35',
    hoverBg: 'hover:bg-emerald-50 dark:hover:bg-emerald-500/15',
  },
  {
    id: 'valid',
    label: 'Concordo',
    shortLabel: 'Certo',
    icon: CheckCircle2,
    iconColor: 'text-teal-600 dark:text-teal-400',
    activeBg: 'bg-teal-50 dark:bg-teal-500/20',
    activeText: 'text-teal-700 dark:text-teal-300',
    activeBorder: 'border-teal-300/80 dark:border-teal-400/35',
    hoverBg: 'hover:bg-teal-50 dark:hover:bg-teal-500/15',
  },
  {
    id: 'reference',
    label: 'Referência',
    shortLabel: 'Ref.',
    icon: BookOpen,
    iconColor: 'text-indigo-600 dark:text-indigo-400',
    activeBg: 'bg-indigo-50 dark:bg-indigo-500/20',
    activeText: 'text-indigo-700 dark:text-indigo-300',
    activeBorder: 'border-indigo-300/80 dark:border-indigo-400/35',
    hoverBg: 'hover:bg-indigo-50 dark:hover:bg-indigo-500/15',
  },
  {
    id: 'question',
    label: 'Dúvida',
    shortLabel: 'Dúvida',
    icon: HelpCircle,
    iconColor: 'text-sky-600 dark:text-sky-400',
    activeBg: 'bg-sky-50 dark:bg-sky-500/20',
    activeText: 'text-sky-700 dark:text-sky-300',
    activeBorder: 'border-sky-300/80 dark:border-sky-400/35',
    hoverBg: 'hover:bg-sky-50 dark:hover:bg-sky-500/15',
  },
  {
    id: 'applause',
    label: 'Mérito',
    shortLabel: 'Mérito',
    icon: Award,
    iconColor: 'text-violet-600 dark:text-violet-400',
    activeBg: 'bg-violet-50 dark:bg-violet-500/20',
    activeText: 'text-violet-700 dark:text-violet-300',
    activeBorder: 'border-violet-300/80 dark:border-violet-400/35',
    hoverBg: 'hover:bg-violet-50 dark:hover:bg-violet-500/15',
  },
];

export const REACTION_MAP = new Map<string, AcademicReactionDef>(
  ACADEMIC_REACTIONS.map((r) => [r.id, r])
);

export function getAcademicReaction(key: string): AcademicReactionDef | undefined {
  return REACTION_MAP.get(key);
}
