import { Discipline } from '../../types';
import { DisciplineService } from '../discipline/discipline.service';
import { StudyNotesService } from '../study-notes/study-notes.service';
import { StudyPreviewService } from '../study-preview/study-preview.service';
import {
  AssistantUserControls,
  buildStudyAssistantPlan,
  StudyAssistantOutput,
  StudyDeadlineItem,
} from './study-assistant.rules';

const CONTROLS_STORAGE_PREFIX = 'thoth_study_assistant_controls_v1_';

function parseDisciplineDate(raw?: string): number | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  // Formatos aceitos: YYYY-MM-DD, DD/MM/YYYY ou ISO
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    const ms = Date.parse(trimmed);
    return Number.isNaN(ms) ? null : ms;
  }
  const br = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (br) {
    const ms = new Date(Number(br[3]), Number(br[2]) - 1, Number(br[1]), 23, 59).getTime();
    return Number.isNaN(ms) ? null : ms;
  }
  const fallback = Date.parse(trimmed);
  return Number.isNaN(fallback) ? null : fallback;
}

export class StudyAssistantService {
  static getControls(userId: string): AssistantUserControls {
    try {
      const raw = localStorage.getItem(`${CONTROLS_STORAGE_PREFIX}${userId}`);
      if (!raw) return { snoozedUntil: {}, dismissedIds: [] };
      const parsed = JSON.parse(raw);
      return {
        snoozedUntil: parsed?.snoozedUntil || {},
        dismissedIds: Array.isArray(parsed?.dismissedIds) ? parsed.dismissedIds : [],
      };
    } catch {
      return { snoozedUntil: {}, dismissedIds: [] };
    }
  }

  static saveControls(userId: string, controls: AssistantUserControls): void {
    try {
      localStorage.setItem(`${CONTROLS_STORAGE_PREFIX}${userId}`, JSON.stringify(controls));
    } catch {
      // ignore quota
    }
  }

  static snoozeRecommendation(userId: string, recId: string, hours = 24): AssistantUserControls {
    const prev = this.getControls(userId);
    const next: AssistantUserControls = {
      ...prev,
      snoozedUntil: {
        ...prev.snoozedUntil,
        [recId]: Date.now() + hours * 60 * 60 * 1000,
      },
    };
    this.saveControls(userId, next);
    return next;
  }

  static dismissRecommendation(userId: string, recId: string): AssistantUserControls {
    const prev = this.getControls(userId);
    const next: AssistantUserControls = {
      ...prev,
      dismissedIds: Array.from(new Set([...prev.dismissedIds, recId])),
    };
    this.saveControls(userId, next);
    return next;
  }

  static resetControls(userId: string): AssistantUserControls {
    const empty: AssistantUserControls = { snoozedUntil: {}, dismissedIds: [] };
    this.saveControls(userId, empty);
    return empty;
  }

  /**
   * Carrega todos os dados reais do estudante (disciplinas, progresso, anotações, notas, sessões e prazos)
   * e calcula o plano determinístico do Assistente de Estudos.
   */
  static async loadAssistantDashboard(userId: string): Promise<{
    disciplines: Discipline[];
    plan: StudyAssistantOutput;
    recentSessions: Awaited<ReturnType<typeof StudyPreviewService.listRecentStudySessions>>;
    controls: AssistantUserControls;
    pendingSyncCount: number;
  }> {
    const controls = this.getControls(userId);

    const [disciplines, progressList, annotations, notes, recentSessions] = await Promise.all([
      DisciplineService.getUserDisciplines(userId).catch(() => [] as Discipline[]),
      StudyPreviewService.listAllUserProgress(userId).catch(() => []),
      StudyPreviewService.listAllUserAnnotations(userId).catch(() => []),
      StudyNotesService.listAllUserNotes(userId, { includeArchived: false }).catch(() => []),
      StudyPreviewService.listRecentStudySessions(userId, 20).catch(() => []),
    ]);

    // Busca prazos reais (avaliações e entregas) e valida materiais existentes para evitar links órfãos
    const deadlines: StudyDeadlineItem[] = [];
    const validMaterialIdsByDiscipline = new Map<string, Set<string>>();
    const targetDisciplines = disciplines.slice(0, 6);
    await Promise.all(
      targetDisciplines.map(async (disc) => {
        const [evals, assigns, mats] = await Promise.all([
          DisciplineService.getEvaluations(disc.id).catch(() => []),
          DisciplineService.getAssignments(disc.id).catch(() => []),
          StudyPreviewService.listStudyMaterials(disc.id).catch(() => []),
        ]);
        validMaterialIdsByDiscipline.set(disc.id, new Set(mats.map((m) => m.id)));
        for (const ev of evals) {
          const dueAt = parseDisciplineDate((ev as any).date || (ev as any).dueDate);
          if (dueAt) {
            deadlines.push({
              id: ev.id,
              disciplineId: disc.id,
              disciplineName: disc.name,
              title: ev.title,
              kind: 'evaluation',
              dueAt,
            });
          }
        }
        for (const asg of assigns) {
          const dueAt = parseDisciplineDate((asg as any).dueDate || (asg as any).date);
          if (dueAt) {
            deadlines.push({
              id: asg.id,
              disciplineId: disc.id,
              disciplineName: disc.name,
              title: asg.title,
              kind: 'assignment',
              dueAt,
            });
          }
        }
      })
    );

    // Filtra progressos órfãos (ex: migrados de avisos/aulas antigos ou materiais removidos)
    const verifiedProgressList = progressList.filter((p) => {
      if (!p.materialId || p.materialId === 'sessao_livre') return false;
      const validSet = validMaterialIdsByDiscipline.get(p.disciplineId);
      if (validSet && validSet.size > 0) {
        return validSet.has(p.materialId);
      }
      return Boolean(p.materialName);
    });

    const plan = buildStudyAssistantPlan({
      now: Date.now(),
      disciplines,
      progressList: verifiedProgressList,
      annotations,
      notes,
      sessions: recentSessions,
      deadlines,
      controls,
    });

    const pendingSyncCount = StudyPreviewService.getPendingSyncCount(userId);

    return {
      disciplines,
      plan,
      recentSessions,
      controls,
      pendingSyncCount,
    };
  }
}
