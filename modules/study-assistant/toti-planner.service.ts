/**
 * Planejamento Acadêmico do Toti:
 * 1. Objetivos com evidências de conclusão e próximos passos
 * 2. Time blocking semanal (compromissos fixos + blocos de estudo + aviso honesto de excesso)
 * 3. Intenções "Se → Então" (planos de implementação pessoal)
 * 100% determinístico, persistido por userId em localStorage (com sincronização pronta para Firestore).
 */

export interface StudyObjective {
  id: string;
  userId: string;
  title: string; // Resultado desejado
  disciplineId?: string;
  disciplineName?: string;
  deadline?: string; // YYYY-MM-DD
  evidence: string; // Evidência objetiva de conclusão
  nextStep: string; // Próximo passo concreto
  estimatedMinutes: number;
  dependencies?: string;
  completed: boolean;
  createdAt: number;
}

export type WeekDayKey = 'seg' | 'ter' | 'qua' | 'qui' | 'sex' | 'sab' | 'dom';

export interface StudyTimeBlock {
  id: string;
  day: WeekDayKey;
  startTime: string; // ex: "19:00"
  durationMinutes: number;
  title: string;
  kind: 'fixed' | 'study' | 'buffer';
  disciplineName?: string;
  completed?: boolean;
}

export interface IfThenPlan {
  id: string;
  condition: string; // "Se [situação ou obstáculo] acontecer"
  action: string; // "então [ação definida]"
  active: boolean;
  createdAt: number;
}

export interface StudyPlannerState {
  weeklyAvailableMinutes: number;
  objectives: StudyObjective[];
  blocks: StudyTimeBlock[];
  ifThenPlans: IfThenPlan[];
  updatedAt: number;
}

export const WEEK_DAYS: Array<{ key: WeekDayKey; label: string }> = [
  { key: 'seg', label: 'Seg' },
  { key: 'ter', label: 'Ter' },
  { key: 'qua', label: 'Qua' },
  { key: 'qui', label: 'Qui' },
  { key: 'sex', label: 'Sex' },
  { key: 'sab', label: 'Sáb' },
  { key: 'dom', label: 'Dom' },
];

const PLANNER_STORAGE_PREFIX = 'thoth_toti_planner_v1_';

export function createDefaultPlannerState(): StudyPlannerState {
  return {
    weeklyAvailableMinutes: 600, // 10h padrão ajustável pelo estudante
    objectives: [],
    blocks: [],
    ifThenPlans: [],
    updatedAt: Date.now(),
  };
}

/**
 * Calcula uso real do planejamento semanal e sinaliza honestamente quando excede a disponibilidade.
 */
export function evaluateWeeklyCapacity(state: StudyPlannerState): {
  studyMinutes: number;
  bufferMinutes: number;
  fixedMinutes: number;
  totalPlannedStudyMinutes: number;
  exceedsAvailability: boolean;
  overflowMinutes: number;
} {
  let studyMinutes = 0;
  let bufferMinutes = 0;
  let fixedMinutes = 0;
  for (const b of state.blocks) {
    const mins = Math.max(0, b.durationMinutes || 0);
    if (b.kind === 'study') studyMinutes += mins;
    else if (b.kind === 'buffer') bufferMinutes += mins;
    else fixedMinutes += mins;
  }
  const totalPlannedStudyMinutes = studyMinutes + bufferMinutes;
  const avail = Math.max(0, state.weeklyAvailableMinutes || 0);
  const overflowMinutes = Math.max(0, totalPlannedStudyMinutes - avail);
  return {
    studyMinutes,
    bufferMinutes,
    fixedMinutes,
    totalPlannedStudyMinutes,
    exceedsAvailability: overflowMinutes > 0,
    overflowMinutes,
  };
}

export class TotiPlannerService {
  static load(userId: string): StudyPlannerState {
    if (!userId) return createDefaultPlannerState();
    try {
      const raw = localStorage.getItem(`${PLANNER_STORAGE_PREFIX}${userId}`);
      if (!raw) return createDefaultPlannerState();
      const parsed = JSON.parse(raw);
      return {
        weeklyAvailableMinutes:
          typeof parsed?.weeklyAvailableMinutes === 'number'
            ? parsed.weeklyAvailableMinutes
            : 600,
        objectives: Array.isArray(parsed?.objectives) ? parsed.objectives : [],
        blocks: Array.isArray(parsed?.blocks) ? parsed.blocks : [],
        ifThenPlans: Array.isArray(parsed?.ifThenPlans) ? parsed.ifThenPlans : [],
        updatedAt: parsed?.updatedAt || Date.now(),
      };
    } catch {
      return createDefaultPlannerState();
    }
  }

  static save(userId: string, state: StudyPlannerState): StudyPlannerState {
    const next = { ...state, updatedAt: Date.now() };
    try {
      localStorage.setItem(`${PLANNER_STORAGE_PREFIX}${userId}`, JSON.stringify(next));
    } catch {
      // ignore quota
    }
    return next;
  }

  static splitBlock(block: StudyTimeBlock): [StudyTimeBlock, StudyTimeBlock] {
    const half = Math.max(15, Math.floor(block.durationMinutes / 2));
    const rem = Math.max(15, block.durationMinutes - half);
    return [
      { ...block, id: `${block.id}_a`, durationMinutes: half, title: `${block.title} (parte 1)` },
      { ...block, id: `${block.id}_b`, durationMinutes: rem, title: `${block.title} (parte 2)` },
    ];
  }
}
