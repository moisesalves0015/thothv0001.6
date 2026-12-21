import type { StudyAnchoredTask, StudyNote } from '../../types';

/**
 * Motor puro e determinístico de Rollups, Dependências, Hábitos de Estudo e Automações Simples
 * para o Canvas de Minhas Notas (N16, N30, N33, N34, N35, N36, N37).
 */

export interface StudyRollupSummary {
  totalNotes: number;
  masteredNotes: number;
  masteryPercent: number;
  totalTasks: number;
  doneTasks: number;
  blockedTasks: number;
  nextDueDate: string | null;
}

export function computeStudyRollup(
  notes: StudyNote[],
  tasks: StudyAnchoredTask[]
): StudyRollupSummary {
  const activeNotes = notes.filter((n) => !n.isArchived);
  const masteredNotes = activeNotes.filter((n) => n.status === 'mastered').length;
  const doneIds = new Set(tasks.filter((t) => t.status === 'done').map((t) => t.id));
  const blockedTasks = tasks.filter(
    (t) => t.status !== 'done' && t.dependsOnId && !doneIds.has(t.dependsOnId)
  ).length;

  const dueDates = tasks
    .filter((t) => t.status !== 'done' && t.dueDate)
    .map((t) => t.dueDate!)
    .sort();

  return {
    totalNotes: activeNotes.length,
    masteredNotes,
    masteryPercent:
      activeNotes.length > 0 ? Math.round((masteredNotes / activeNotes.length) * 100) : 0,
    totalTasks: tasks.length,
    doneTasks: doneIds.size,
    blockedTasks,
    nextDueDate: dueDates[0] || null,
  };
}

/**
 * Calcula sequência (streak) factual de dias consecutivos com sessões registradas (N33).
 */
export function computeStudyStreakDays(sessionTimestamps: number[], now = Date.now()): number {
  if (!sessionTimestamps.length) return 0;
  const dayKey = (ms: number) => {
    const d = new Date(ms);
    return `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
  };
  const days = new Set(sessionTimestamps.map(dayKey));
  const DAY_MS = 24 * 60 * 60 * 1000;
  let streak = 0;
  let cursor = now;

  // Se hoje ainda não tem sessão, permite contar a partir de ontem
  if (!days.has(dayKey(cursor))) {
    cursor -= DAY_MS;
  }

  while (days.has(dayKey(cursor))) {
    streak += 1;
    cursor -= DAY_MS;
  }
  return streak;
}

export interface SimpleStudyAutomationRule {
  id: string;
  trigger: 'note_tagged_doubt' | 'note_status_reviewing' | 'task_completed';
  action: 'schedule_review_tomorrow' | 'mark_color_rose' | 'increment_habit';
  enabled: boolean;
}

/**
 * Executa automações simples determinísticas (evento -> condição -> ação) (N34).
 */
export function evaluateStudyAutomations(
  rules: SimpleStudyAutomationRule[],
  event: SimpleStudyAutomationRule['trigger'],
  now = Date.now()
): { patch: Partial<StudyNote>; appliedRuleIds: string[] } {
  const patch: Partial<StudyNote> = {};
  const appliedRuleIds: string[] = [];

  for (const rule of rules) {
    if (!rule.enabled || rule.trigger !== event) continue;
    appliedRuleIds.push(rule.id);
    if (rule.action === 'schedule_review_tomorrow') {
      patch.reviewAt = now + 24 * 60 * 60 * 1000;
    } else if (rule.action === 'mark_color_rose') {
      patch.color = 'rose';
    }
  }

  return { patch, appliedRuleIds };
}
