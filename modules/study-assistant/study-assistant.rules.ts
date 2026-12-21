import type {
  Discipline,
  StudyDocumentAnnotation,
  StudyDocumentProgress,
  StudyNote,
  StudySession,
} from '../../types';

export type RecommendationConfidence = 'confirmed' | 'partial' | 'insufficient_data';

export type RecommendationKind =
  | 'upcoming_deadline'
  | 'review_note'
  | 'resume_reading'
  | 'resolve_doubt'
  | 'start_session';

export interface StudyDeadlineItem {
  id: string;
  disciplineId: string;
  disciplineName: string;
  title: string;
  kind: 'evaluation' | 'assignment';
  dueAt: number; // epoch ms
}

export interface AssistantUserControls {
  /** Mapa recommendationId -> epoch ms até quando foi adiada */
  snoozedUntil: Record<string, number>;
  /** Lista de recommendationId dispensadas pelo estudante */
  dismissedIds: string[];
}

export interface PriorityBreakdown {
  urgency: number;
  continuity: number;
  review: number;
  pending: number;
  friction: number;
  total: number;
}

export interface StudyRecommendation {
  id: string;
  kind: RecommendationKind;
  title: string;
  description: string;
  actionLabel: string;
  targetRoute: string;
  priority: number;
  breakdown: PriorityBreakdown;
  sources: string[];
  reasons: string[];
  whyText: string;
  confidence: RecommendationConfidence;
  disciplineId?: string;
  disciplineName?: string;
  materialId?: string;
  materialName?: string;
  noteId?: string;
  pageNumber?: number;
}

export interface AssistantMetric {
  id: 'active_disciplines' | 'in_progress_materials' | 'pending_notes_doubts' | 'week_sessions';
  label: string;
  value: number;
  unitLabel: string;
  explanation: string;
}

export interface StudyAssistantInput {
  now: number;
  disciplines: Discipline[];
  progressList: StudyDocumentProgress[];
  annotations: StudyDocumentAnnotation[];
  notes: StudyNote[];
  sessions: StudySession[];
  deadlines?: StudyDeadlineItem[];
  controls?: AssistantUserControls;
}

export interface StudyAssistantOutput {
  primary: StudyRecommendation | null;
  alternatives: StudyRecommendation[];
  attentionItems: StudyRecommendation[];
  resumeItem: StudyDocumentProgress | null;
  metrics: AssistantMetric[];
  totalRecordedSecondsWeek: number;
  factualSummary: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Revisão espaçada 100% determinística (1d -> 3d -> 7d -> 14d -> 30d).
 */
export function computeNextReviewTimestamp(baseTimestamp: number, reviewCount: number): number {
  const intervalsDays = [1, 3, 7, 14, 30];
  const idx = Math.max(0, Math.min(intervalsDays.length - 1, Math.floor(reviewCount)));
  return baseTimestamp + intervalsDays[idx] * DAY_MS;
}

function computePriority(parts: Omit<PriorityBreakdown, 'total'>): PriorityBreakdown {
  const total =
    parts.urgency + parts.continuity + parts.review + parts.pending - parts.friction;
  return { ...parts, total };
}

function isDoubtNote(note: StudyNote): boolean {
  if (note.isArchived) return false;
  if (note.color === 'rose') return true;
  return (note.tags || []).some(
    (t) => t.toLowerCase().includes('dúvida') || t.toLowerCase().includes('duvida')
  );
}

/**
 * Motor puro e determinístico do Assistente de Estudos Toffee.
 * Sem chamadas a IA, sem Math.random(), sem previsões de nota ou comparações sociais.
 * Fórmula: prioridade = urgência + continuidade + revisão + pendência - fricção
 */
export function buildStudyAssistantPlan(input: StudyAssistantInput): StudyAssistantOutput {
  const {
    now,
    disciplines,
    progressList,
    annotations,
    notes,
    sessions,
    deadlines = [],
    controls = { snoozedUntil: {}, dismissedIds: [] },
  } = input;

  const dismissedSet = new Set(controls.dismissedIds || []);
  const snoozedMap = controls.snoozedUntil || {};
  const disciplineNameById = new Map(disciplines.map((d) => [d.id, d.name]));

  const activeNotes = notes.filter((n) => !n.isArchived);
  const unresolvedQuestionAnnotations = annotations.filter(
    (a) => !a.archived && a.kind === 'question' && !a.isResolved
  );
  const doubtNotes = activeNotes.filter(isDoubtNote);

  const weekStart = now - 7 * DAY_MS;
  const weekSessions = sessions.filter((s) => (s.startedAt || 0) >= weekStart);
  const totalRecordedSecondsWeek = weekSessions.reduce(
    (acc, s) => acc + Math.max(0, s.focusedSeconds || 0),
    0
  );

  const inProgressMaterials = progressList.filter(
    (p) => p.status === 'in_progress' || p.status === 'review'
  );

  // Último material em andamento para "Retomar de onde parei"
  const resumeItem =
    [...inProgressMaterials].sort(
      (a, b) => (b.lastOpenedAt || b.updatedAt || 0) - (a.lastOpenedAt || a.updatedAt || 0)
    )[0] || null;

  const candidates: StudyRecommendation[] = [];

  // 1. Prazos reais próximos (próximos 7 dias) em disciplinas com materiais incompletos
  for (const dl of deadlines) {
    const daysUntil = Math.ceil((dl.dueAt - now) / DAY_MS);
    if (daysUntil < 0 || daysUntil > 7) continue;
    const recId = `deadline_${dl.disciplineId}_${dl.id}`;
    if (dismissedSet.has(recId)) continue;

    const discIncomplete = progressList.filter(
      (p) => p.disciplineId === dl.disciplineId && p.status !== 'completed'
    );
    const urgency = daysUntil <= 2 ? 60 : daysUntil <= 5 ? 48 : 36;
    const pending = discIncomplete.length > 0 ? 15 : 6;
    const isSnoozed = (snoozedMap[recId] || 0) > now;
    const friction = isSnoozed ? 45 : 0;
    const breakdown = computePriority({
      urgency,
      continuity: 0,
      review: 10,
      pending,
      friction,
    });

    const dateLabel = new Date(dl.dueAt).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: 'short',
    });

    candidates.push({
      id: recId,
      kind: 'upcoming_deadline',
      title: `Preparar ${dl.kind === 'evaluation' ? 'avaliação' : 'entrega'}: ${dl.title}`,
      description: `${dl.disciplineName} · prazo em ${dateLabel}${
        discIncomplete.length > 0
          ? ` (${discIncomplete.length} material(is) ainda não concluído(s))`
          : ''
      }.`,
      actionLabel: 'Abrir disciplina',
      targetRoute: `/disciplinas/${dl.disciplineId}`,
      priority: breakdown.total,
      breakdown,
      sources: ['Calendário da disciplina', 'Progresso de leitura'],
      reasons: [
        `Prazo real registrado para ${dateLabel} (em ${daysUntil} dia(s)).`,
        discIncomplete.length > 0
          ? `Há ${discIncomplete.length} material(is) em andamento nesta disciplina.`
          : 'Revisar os registros antes da data ajuda a consolidar o conteúdo.',
      ],
      whyText: `Sugerimos priorizar "${dl.title}" porque há um prazo real em ${dateLabel} em ${dl.disciplineName}${
        discIncomplete.length > 0
          ? ` e você ainda possui ${discIncomplete.length} material(is) não concluído(s) nessa disciplina.`
          : '.'
      }`,
      confidence: 'confirmed',
      disciplineId: dl.disciplineId,
      disciplineName: dl.disciplineName,
    });
  }

  // 2. Revisões marcadas para hoje ou vencidas
  for (const note of activeNotes) {
    const dueReview =
      typeof note.reviewAt === 'number' && note.reviewAt <= now + DAY_MS;
    if (!dueReview && note.status !== 'reviewing') continue;
    const recId = `review_note_${note.id}`;
    if (dismissedSet.has(recId)) continue;

    const overdue = typeof note.reviewAt === 'number' && note.reviewAt < now;
    const isSnoozed = (snoozedMap[recId] || 0) > now;
    const breakdown = computePriority({
      urgency: overdue ? 30 : 18,
      continuity: 0,
      review: 42,
      pending: 8,
      friction: isSnoozed ? 45 : 0,
    });

    const discName =
      note.disciplineName || disciplineNameById.get(note.disciplineId) || 'Minhas Notas';

    candidates.push({
      id: recId,
      kind: 'review_note',
      title: `Revisar anotação: ${note.title || 'Nota sem título'}`,
      description: `${discName}${
        note.source?.pageNumber ? ` · Pág. ${note.source.pageNumber}` : ''
      } · marcada para revisão.`,
      actionLabel: 'Revisar nota',
      targetRoute:
        note.disciplineId && note.disciplineId !== 'geral'
          ? `/disciplinas/${note.disciplineId}/notas?noteId=${encodeURIComponent(note.id)}`
          : `/notas?noteId=${encodeURIComponent(note.id)}`,
      priority: breakdown.total,
      breakdown,
      sources: ['Minhas Notas', 'Agenda de revisão'],
      reasons: [
        overdue
          ? 'A data de revisão agendada por você já passou.'
          : 'Você marcou esta nota para revisão.',
        `Vinculada a ${discName}.`,
      ],
      whyText: `Sugerimos revisar "${note.title || 'esta nota'}" porque você ${
        overdue ? 'agendou uma revisão que já venceu' : 'marcou este conteúdo como Em revisão'
      } em ${discName}.`,
      confidence: 'confirmed',
      disciplineId: note.disciplineId,
      disciplineName: discName,
      noteId: note.id,
      materialId: note.source?.materialId,
      pageNumber: note.source?.pageNumber,
    });
  }

  // 3. Posição de leitura salva em material em andamento (ignora concluídos manualmente)
  for (const prog of progressList) {
    if (prog.status === 'completed') continue;
    if (prog.status !== 'in_progress' && prog.status !== 'review' && (prog.lastPage || 1) <= 1) {
      continue;
    }
    const recId = `resume_${prog.disciplineId}_${prog.materialId}`;
    if (dismissedSet.has(recId)) continue;

    const latestSessionForMat = sessions
      .filter((s) => s.materialId === prog.materialId)
      .sort((a, b) => (b.endedAt || b.startedAt || 0) - (a.endedAt || a.startedAt || 0))[0];
    const noSessionAfterOpen =
      !latestSessionForMat ||
      (latestSessionForMat.endedAt || latestSessionForMat.startedAt || 0) <
        (prog.lastOpenedAt || 0);

    const isSnoozed = (snoozedMap[recId] || 0) > now;
    const breakdown = computePriority({
      urgency: 0,
      continuity: 38,
      review: prog.status === 'review' ? 22 : 0,
      pending: noSessionAfterOpen ? 10 : 0,
      friction: isSnoozed ? 45 : 0,
    });

    const discName =
      prog.disciplineName || disciplineNameById.get(prog.disciplineId) || 'Disciplina';
    const matName = prog.materialName || 'Material em andamento';
    const hasReliablePages = typeof prog.totalPages === 'number' && prog.totalPages > 1;

    candidates.push({
      id: recId,
      kind: 'resume_reading',
      title: `Retomar leitura: ${matName}`,
      description: `${discName} · página ${prog.lastPage || 1}${
        hasReliablePages ? ` de ${prog.totalPages} (${prog.progressPercent}%)` : ''
      }.`,
      actionLabel: 'Retomar leitura',
      targetRoute: `/disciplinas/${prog.disciplineId}/estudar/${prog.materialId}`,
      priority: breakdown.total,
      breakdown,
      sources: ['Touch Preview', 'Progresso de leitura'],
      reasons: [
        `Posição salva na página ${prog.lastPage || 1}.`,
        `Status atual marcado como ${prog.status === 'review' ? 'Em revisão' : 'Em andamento'}.`,
        ...(noSessionAfterOpen
          ? ['Nenhuma sessão registrada após a última abertura deste arquivo.']
          : []),
      ],
      whyText: `Sugerimos continuar "${matName}" porque você salvou a página ${
        prog.lastPage || 1
      }, marcou o material como ${
        prog.status === 'review' ? 'em revisão' : 'em andamento'
      }${
        noSessionAfterOpen
          ? ' e ainda não registrou uma sessão depois disso.'
          : '.'
      }`,
      confidence: hasReliablePages ? 'confirmed' : 'partial',
      disciplineId: prog.disciplineId,
      disciplineName: discName,
      materialId: prog.materialId,
      materialName: matName,
      pageNumber: prog.lastPage || 1,
    });
  }

  // 4. Dúvidas não resolvidas (em anotações de documento ou em Minhas Notas)
  for (const q of unresolvedQuestionAnnotations) {
    const recId = `doubt_ann_${q.id}`;
    if (dismissedSet.has(recId)) continue;
    const isSnoozed = (snoozedMap[recId] || 0) > now;
    const breakdown = computePriority({
      urgency: 0,
      continuity: 10,
      review: 14,
      pending: 32,
      friction: isSnoozed ? 45 : 0,
    });
    const discName = disciplineNameById.get(q.disciplineId) || 'Disciplina';

    candidates.push({
      id: recId,
      kind: 'resolve_doubt',
      title: `Resolver dúvida na pág. ${q.pageNumber}`,
      description: (q.content || q.title || 'Pergunta aberta no documento').slice(0, 120),
      actionLabel: 'Abrir no Preview',
      targetRoute: `/disciplinas/${q.disciplineId}/estudar/${q.materialId}`,
      priority: breakdown.total,
      breakdown,
      sources: ['Anotações do Preview'],
      reasons: [
        `Dúvida registrada na página ${q.pageNumber} ainda está marcada como não resolvida.`,
      ],
      whyText: `Sugerimos revisar esta dúvida em ${discName} porque ela foi anotada na página ${q.pageNumber} e continua em aberto.`,
      confidence: 'confirmed',
      disciplineId: q.disciplineId,
      disciplineName: discName,
      materialId: q.materialId,
      pageNumber: q.pageNumber,
    });
  }

  for (const dn of doubtNotes) {
    const recId = `doubt_note_${dn.id}`;
    if (dismissedSet.has(recId)) continue;
    const isSnoozed = (snoozedMap[recId] || 0) > now;
    const breakdown = computePriority({
      urgency: 0,
      continuity: 8,
      review: 12,
      pending: 30,
      friction: isSnoozed ? 45 : 0,
    });
    const discName =
      dn.disciplineName || disciplineNameById.get(dn.disciplineId) || 'Minhas Notas';

    candidates.push({
      id: recId,
      kind: 'resolve_doubt',
      title: `Resolver dúvida: ${dn.title || 'Nota de dúvida'}`,
      description: `${discName} · marcada como dúvida em Minhas Notas.`,
      actionLabel: 'Abrir nota',
      targetRoute:
        dn.disciplineId && dn.disciplineId !== 'geral'
          ? `/disciplinas/${dn.disciplineId}/notas?noteId=${encodeURIComponent(dn.id)}`
          : `/notas?noteId=${encodeURIComponent(dn.id)}`,
      priority: breakdown.total,
      breakdown,
      sources: ['Minhas Notas'],
      reasons: ['Esta nota possui a marcação de dúvida ainda não resolvida.'],
      whyText: `Sugerimos retomar "${dn.title || 'esta nota'}" porque ela está marcada como dúvida em aberto em ${discName}.`,
      confidence: 'confirmed',
      disciplineId: dn.disciplineId,
      disciplineName: discName,
      noteId: dn.id,
    });
  }

  // 5. Nota recente (últimos 7 dias) ainda sem revisão
  for (const note of activeNotes) {
    if (note.lastReviewedAt || note.status === 'mastered') continue;
    if ((note.updatedAt || 0) < weekStart) continue;
    const recId = `recent_note_${note.id}`;
    if (dismissedSet.has(recId)) continue;
    // Evita duplicar se já entrou como revisão ou dúvida
    if (candidates.some((c) => c.noteId === note.id)) continue;

    const isSnoozed = (snoozedMap[recId] || 0) > now;
    const breakdown = computePriority({
      urgency: 0,
      continuity: 8,
      review: 22,
      pending: 4,
      friction: isSnoozed ? 45 : 0,
    });
    const discName =
      note.disciplineName || disciplineNameById.get(note.disciplineId) || 'Minhas Notas';

    candidates.push({
      id: recId,
      kind: 'review_note',
      title: `Consolidar nota recente: ${note.title || 'Nota sem título'}`,
      description: `${discName} · criada/editada nos últimos 7 dias sem revisão registrada.`,
      actionLabel: 'Abrir nota',
      targetRoute:
        note.disciplineId && note.disciplineId !== 'geral'
          ? `/disciplinas/${note.disciplineId}/notas?noteId=${encodeURIComponent(note.id)}`
          : `/notas?noteId=${encodeURIComponent(note.id)}`,
      priority: breakdown.total,
      breakdown,
      sources: ['Minhas Notas'],
      reasons: ['Nota editada nos últimos 7 dias sem nenhuma revisão marcada ainda.'],
      whyText: `Sugerimos revisar "${note.title || 'esta nota'}" porque você a registrou recentemente em ${discName} e ainda não marcou uma revisão.`,
      confidence: 'partial',
      disciplineId: note.disciplineId,
      disciplineName: discName,
      noteId: note.id,
    });
  }

  // 6. Sugestão leve se não houver sessão registrada na semana (nunca como rótulo de falha!)
  if (weekSessions.length === 0) {
    const recId = 'start_first_week_session';
    if (!dismissedSet.has(recId)) {
      const isSnoozed = (snoozedMap[recId] || 0) > now;
      const breakdown = computePriority({
        urgency: 0,
        continuity: 6,
        review: 0,
        pending: 6,
        friction: isSnoozed ? 45 : 0,
      });
      candidates.push({
        id: recId,
        kind: 'start_session',
        title: 'Iniciar uma sessão focada curta',
        description:
          'Você ainda não registrou uma sessão nesta semana. Escolha um tópico e registre seu ritmo sem pressa.',
        actionLabel: 'Iniciar sessão',
        targetRoute: '#start-session',
        priority: breakdown.total,
        breakdown,
        sources: ['Sessões registradas'],
        reasons: ['Nenhuma sessão foi registrada nos últimos 7 dias.'],
        whyText:
          'Esta é apenas uma sugestão leve porque ainda não há sessões registradas nesta semana. Você pode iniciar quando quiser ou dispensar.',
        confidence: disciplines.length > 0 ? 'partial' : 'insufficient_data',
      });
    }
  }

  // Ordenação determinística: maior prioridade -> desempate por id
  const sorted = [...candidates].sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return a.id.localeCompare(b.id);
  });

  const primary = sorted[0] || null;
  const alternatives = sorted.slice(1, 3);
  const attentionItems = sorted.slice(0, 6);

  const pendingCount = unresolvedQuestionAnnotations.length + doubtNotes.length;

  const metrics: AssistantMetric[] = [
    {
      id: 'active_disciplines',
      label: 'Disciplinas ativas',
      value: disciplines.length,
      unitLabel: disciplines.length === 1 ? 'disciplina' : 'disciplinas',
      explanation: 'Conta as disciplinas em que você está matriculado ou participa atualmente.',
    },
    {
      id: 'in_progress_materials',
      label: 'Materiais em andamento',
      value: inProgressMaterials.length,
      unitLabel: inProgressMaterials.length === 1 ? 'material' : 'materiais',
      explanation:
        'Materiais abertos no Touch Preview marcados como "Em andamento" ou "Em revisão" (exclui concluídos).',
    },
    {
      id: 'pending_notes_doubts',
      label: 'Dúvidas pendentes',
      value: pendingCount,
      unitLabel: pendingCount === 1 ? 'pendência' : 'pendências',
      explanation:
        'Soma de perguntas não resolvidas no Touch Preview e notas marcadas como dúvida em Minhas Notas.',
    },
    {
      id: 'week_sessions',
      label: 'Sessões na semana',
      value: weekSessions.length,
      unitLabel: weekSessions.length === 1 ? 'sessão' : 'sessões',
      explanation:
        'Total de sessões de estudo reais iniciadas e registradas por você nos últimos 7 dias.',
    },
  ];

  // Comunicação 100% factual (nunca motivacional genérica nem "Excelente desempenho hoje!")
  let factualSummary = '';
  if (disciplines.length === 0 && progressList.length === 0 && activeNotes.length === 0) {
    factualSummary =
      'Ainda não há registros suficientes de leitura, notas ou sessões. Abra uma disciplina ou crie sua primeira nota para receber recomendações.';
  } else {
    factualSummary = `Com base em ${disciplines.length} disciplina(s), ${inProgressMaterials.length} material(is) em andamento, ${activeNotes.length} nota(s) ativa(s) e ${weekSessions.length} sessão(ões) registrada(s) nos últimos 7 dias.`;
  }

  return {
    primary,
    alternatives,
    attentionItems,
    resumeItem,
    metrics,
    totalRecordedSecondsWeek,
    factualSummary,
  };
}
