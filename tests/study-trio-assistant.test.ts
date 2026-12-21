import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildStudyAssistantPlan,
  computeNextReviewTimestamp,
} from '../modules/study-assistant/study-assistant.rules.ts';

const root = process.cwd();
const readRepoFile = (relPath: string) => fs.readFileSync(path.join(root, relPath), 'utf8');

const NOW = Date.UTC(2026, 11, 20, 15, 0, 0);
const DAY_MS = 24 * 60 * 60 * 1000;

test('Assistente de Estudos: motor determinístico prioriza prazo real próximo > revisão > retomada > dúvida', () => {
  const input = {
    now: NOW,
    disciplines: [
      { id: 'd1', name: 'Cálculo II', code: 'MAT202', teacherId: 't1', members: ['u1'] } as any,
    ],
    progressList: [
      {
        id: 'd1__m1',
        userId: 'u1',
        disciplineId: 'd1',
        disciplineName: 'Cálculo II',
        materialId: 'm1',
        materialName: 'Integrais Múltiplas.pdf',
        lastPage: 18,
        totalPages: 40,
        progressPercent: 45,
        status: 'in_progress' as const,
        lastOpenedAt: NOW - 2 * 3600 * 1000,
        updatedAt: NOW - 2 * 3600 * 1000,
      },
      {
        id: 'd1__m2',
        userId: 'u1',
        disciplineId: 'd1',
        materialId: 'm2',
        materialName: 'Revisão Concluída.pdf',
        lastPage: 20,
        totalPages: 20,
        progressPercent: 100,
        status: 'completed' as const,
        manualOverride: true,
        lastOpenedAt: NOW - DAY_MS,
        updatedAt: NOW - DAY_MS,
      },
    ],
    annotations: [
      {
        id: 'q1',
        userId: 'u1',
        disciplineId: 'd1',
        materialId: 'm1',
        pageNumber: 12,
        kind: 'question' as const,
        content: 'Quando inverter a ordem de integração?',
        isResolved: false,
        createdAt: NOW - DAY_MS,
        updatedAt: NOW - DAY_MS,
      },
      {
        id: 'q2',
        userId: 'u1',
        disciplineId: 'd1',
        materialId: 'm1',
        pageNumber: 5,
        kind: 'question' as const,
        content: 'Dúvida já resolvida',
        isResolved: true,
        createdAt: NOW - 2 * DAY_MS,
        updatedAt: NOW - DAY_MS,
      },
    ],
    notes: [
      {
        id: 'n1',
        userId: 'u1',
        disciplineId: 'd1',
        disciplineName: 'Cálculo II',
        title: 'Teorema de Fubini',
        content: 'Resumo próprio',
        status: 'reviewing' as const,
        color: 'yellow' as const,
        tags: ['Prova'],
        reviewAt: NOW - 3600 * 1000,
        createdAt: NOW - 3 * DAY_MS,
        updatedAt: NOW - DAY_MS,
      } as any,
    ],
    sessions: [],
    deadlines: [
      {
        id: 'ev1',
        disciplineId: 'd1',
        disciplineName: 'Cálculo II',
        title: 'Prova P2',
        kind: 'evaluation' as const,
        dueAt: NOW + 2 * DAY_MS,
      },
    ],
  };

  const planA = buildStudyAssistantPlan(input);
  const planB = buildStudyAssistantPlan(input);

  // Determinismo absoluto
  assert.deepEqual(planA, planB, 'O mesmo conjunto de dados deve sempre produzir exatamente o mesmo plano');

  // Prazo próximo (2 dias) com material incompleto deve liderar
  assert.equal(planA.primary?.kind, 'upcoming_deadline');
  assert.equal(planA.primary?.confidence, 'confirmed');
  assert.ok(planA.primary?.whyText.includes('Prova P2'), 'Explicabilidade deve citar o prazo real');

  // Alternativas (até 2)
  assert.equal(planA.alternatives.length, 2);

  // Retomada aponta exatamente para página 18 (e ignora material concluído)
  assert.equal(planA.resumeItem?.materialId, 'm1');
  assert.equal(planA.resumeItem?.lastPage, 18);

  // Dúvida resolvida NÃO entra nas pendências (apenas q1 entra)
  const pendingMetric = planA.metrics.find((m) => m.id === 'pending_notes_doubts');
  assert.equal(pendingMetric?.value, 1);

  // Material concluído manualmente não entra em materiais em andamento
  const inProgMetric = planA.metrics.find((m) => m.id === 'in_progress_materials');
  assert.equal(inProgMetric?.value, 1);
});

test('Assistente de Estudos: ausência de dados, adiamento (snooze), dispensa e revisão espaçada determinística', () => {
  const emptyPlan = buildStudyAssistantPlan({
    now: NOW,
    disciplines: [],
    progressList: [],
    annotations: [],
    notes: [],
    sessions: [],
  });

  assert.equal(emptyPlan.primary?.kind, 'start_session');
  assert.equal(emptyPlan.primary?.confidence, 'insufficient_data');
  assert.ok(emptyPlan.factualSummary.includes('Ainda não há registros suficientes'));

  // Testar dispensa e adiamento
  const dismissedPlan = buildStudyAssistantPlan({
    now: NOW,
    disciplines: [],
    progressList: [],
    annotations: [],
    notes: [],
    sessions: [],
    controls: { snoozedUntil: {}, dismissedIds: ['start_first_week_session'] },
  });
  assert.equal(dismissedPlan.primary, null);

  // Revisão espaçada determinística: 1d -> 3d -> 7d -> 14d -> 30d
  assert.equal(computeNextReviewTimestamp(NOW, 0), NOW + 1 * DAY_MS);
  assert.equal(computeNextReviewTimestamp(NOW, 1), NOW + 3 * DAY_MS);
  assert.equal(computeNextReviewTimestamp(NOW, 2), NOW + 7 * DAY_MS);
  assert.equal(computeNextReviewTimestamp(NOW, 3), NOW + 14 * DAY_MS);
  assert.equal(computeNextReviewTimestamp(NOW, 4), NOW + 30 * DAY_MS);
  assert.equal(computeNextReviewTimestamp(NOW, 99), NOW + 30 * DAY_MS);
});

test('Trio Acadêmico Toffee: fundação visual, documentação, rotas canônicas, recuperação ativa, notas em lote e zero mock em /estudos', () => {
  const docSrc = readRepoFile('docs/study-experience.md');
  assert.ok(docSrc.includes('Touch Preview') && docSrc.includes('Assistente de Estudos'));

  const dsSrc = readRepoFile('components/study/StudyDesignSystem.tsx');
  for (const sym of [
    'StudySurface',
    'StudyIconButton',
    'StudySegmentedControl',
    'StudyStatusPill',
    'StudyProgressBar',
    'StudyEmptyState',
    'StudyLoadingState',
    'StudyErrorState',
    'StudyDrawer',
  ]) {
    assert.ok(dsSrc.includes(sym), `StudyDesignSystem deve exportar ${sym}`);
  }

  const appSrc = readRepoFile('App.tsx');
  assert.ok(appSrc.includes('/touch-preview/:materialId') && appSrc.includes('/toti-preview/:materialId'));

  const railSrc = readRepoFile('pages/Disciplinas/StudyPreview/StudyRailAndPanels.tsx');
  assert.ok(railSrc.includes('Quais são as três ideias principais?') && railSrc.includes('Explique este trecho com suas palavras.'));

  const notesSrc = readRepoFile('pages/Disciplinas/StudyNotes/StudyNotesWorkspacePage.tsx');
  assert.ok(notesSrc.includes('StudySegmentedControl') && notesSrc.includes('Arquivar selecionadas') && notesSrc.includes('Aplicar tag'));

  const estudosSrc = readRepoFile('pages/Estudos/Estudos.tsx');
  assert.ok(!estudosSrc.includes('mockMaterials'), 'Estudos.tsx não deve conter materiais mockados');
  assert.ok(!estudosSrc.includes('Excelente desempenho hoje!'), 'Estudos.tsx não deve conter frase genérica mockada');
  assert.ok(!estudosSrc.includes('Math.random'), 'Estudos.tsx não deve usar Math.random()');
  assert.ok(estudosSrc.includes('Como cheguei a isso?') && estudosSrc.includes('Corrigir dado'));

  const drawerSrc = readRepoFile('pages/Disciplinas/components/ItemInteractionDrawer.tsx');
  assert.ok(drawerSrc.includes('Abrir no Touch Preview') && drawerSrc.includes('Abrir em Minhas Notas'));
});
