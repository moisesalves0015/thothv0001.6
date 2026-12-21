import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  normalizeCommandText,
  parseTotiCommand,
} from '../modules/study-assistant/toti-nlu.ts';
import {
  createInitialTotiMachine,
  transitionTotiMachine,
} from '../modules/study-assistant/toti-machine.ts';
import {
  createDefaultPlannerState,
  evaluateWeeklyCapacity,
  TotiPlannerService,
} from '../modules/study-assistant/toti-planner.service.ts';

const root = process.cwd();
const readRepoFile = (relPath: string) => fs.readFileSync(path.join(root, relPath), 'utf8');

test('Toti NLU: reconhece todas as 18 intenções do catálogo, valida placeholders e aplica fallback honesto', () => {
  assert.equal(normalizeCommandText('  De onde eu parei?!  '), 'de onde eu parei');

  assert.equal(parseTotiCommand('De onde eu parei?').intent, 'resume_last_position');
  assert.equal(parseTotiCommand('Quais disciplinas tenho?').intent, 'list_active_disciplines');
  assert.equal(parseTotiCommand('O que preciso estudar?').intent, 'list_attention_items');
  assert.equal(parseTotiCommand('Abrir o PDF de Antropologia').intent, 'open_material');
  assert.equal(parseTotiCommand('Abrir o PDF de Antropologia').slots.materialQuery, 'antropologia');

  const p18 = parseTotiCommand('Ir para a página 18');
  assert.equal(p18.intent, 'open_page');
  assert.equal(p18.slots.pageNumber, 18);

  // Validação de página inválida (0 ou negativo)
  const pInvalid = parseTotiCommand('Ir para a página 0');
  assert.equal(pInvalid.intent, 'open_page');
  assert.ok(pInvalid.validationError, 'Página <= 0 deve gerar validationError');

  const noteCmd = parseTotiCommand('Salvar nota Fubini: ordem de integração em retângulos');
  assert.equal(noteCmd.intent, 'create_note');
  assert.equal(noteCmd.slots.title, 'Fubini');
  assert.equal(noteCmd.slots.content, 'ordem de integração em retângulos');

  assert.equal(parseTotiCommand('Anotar que a tese central é estrutural').intent, 'create_note');
  assert.equal(parseTotiCommand('Criar dúvida sobre este trecho').intent, 'create_question');

  const notesHist = parseTotiCommand('Mostrar minhas notas de História');
  assert.equal(notesHist.intent, 'show_notes');
  assert.equal(notesHist.slots.disciplineQuery, 'historia');

  assert.equal(parseTotiCommand('Quais notas fiz neste arquivo?').intent, 'show_material_notes');

  const sess25 = parseTotiCommand('Estudar por 25 minutos');
  assert.equal(sess25.intent, 'start_session');
  assert.equal(sess25.slots.durationMinutes, 25);

  const sessBad = parseTotiCommand('Estudar por 999 minutos');
  assert.ok(sessBad.validationError, 'Duração fora de [5, 240] deve ser bloqueada');

  assert.equal(parseTotiCommand('Finalizar sessão').intent, 'finish_session');

  const revTomorrow = parseTotiCommand('Revisar amanhã');
  assert.equal(revTomorrow.intent, 'schedule_review');
  assert.equal(revTomorrow.slots.daysOffset, 1);

  assert.equal(parseTotiCommand('O que tenho para revisar?').intent, 'start_review');
  assert.equal(parseTotiCommand('Organizar minha semana').intent, 'plan_week');
  assert.equal(parseTotiCommand('Como está minha organização?').intent, 'show_metrics');
  assert.equal(parseTotiCommand('Essa página está errada').intent, 'correct_data');
  assert.equal(parseTotiCommand('O que você consegue fazer?').intent, 'help');
  assert.equal(parseTotiCommand('Deixa pra lá').intent, 'cancel');

  // Fora do catálogo -> fallback honesto
  const unknown = parseTotiCommand('Qual o sentido da vida no universo?');
  assert.equal(unknown.intent, 'unknown');
  assert.equal(unknown.matchType, 'fallback');
});

test('Toti State Machine: replay determinístico de transições e geração de AssistantTrace', () => {
  let ctx = createInitialTotiMachine();
  assert.equal(ctx.state, 'idle');

  const parsed = parseTotiCommand('Abrir o PDF de Antropologia');
  ctx = transitionTotiMachine(ctx, { type: 'SUBMIT_COMMAND', parsed, userId: 'u1' }, 1000);
  assert.equal(ctx.state, 'executing_action');
  assert.equal(ctx.traces.length, 1);
  assert.equal(ctx.traces[0].intent, 'open_material');

  ctx = transitionTotiMachine(
    ctx,
    { type: 'REQUIRE_MATERIAL_SELECTION', intent: 'open_material', count: 3, userId: 'u1' },
    2000
  );
  assert.equal(ctx.state, 'selecting_material');
  assert.equal(ctx.traces[ctx.traces.length - 1].result, 'ambiguous');

  ctx = transitionTotiMachine(ctx, { type: 'CANCEL', userId: 'u1' }, 3000);
  assert.equal(ctx.state, 'awaiting_command');

  ctx = transitionTotiMachine(ctx, { type: 'ACTION_FAILED', reason: 'offline', userId: 'u1' }, 4000);
  assert.equal(ctx.state, 'error_recoverable');
  assert.equal(ctx.lastError, 'offline');
});

test('Toti Planejador Semanal: detecta excesso sobre disponibilidade e divide blocos corretamente', () => {
  const state = createDefaultPlannerState();
  state.weeklyAvailableMinutes = 120;
  state.blocks = [
    { id: 'b1', day: 'seg', startTime: '19:00', durationMinutes: 90, title: 'Leitura', kind: 'study' },
    { id: 'b2', day: 'ter', startTime: '19:00', durationMinutes: 60, title: 'Revisão', kind: 'study' },
  ];

  const cap = evaluateWeeklyCapacity(state);
  assert.equal(cap.totalPlannedStudyMinutes, 150);
  assert.equal(cap.exceedsAvailability, true);
  assert.equal(cap.overflowMinutes, 30);

  const [part1, part2] = TotiPlannerService.splitBlock(state.blocks[0]);
  assert.equal(part1.durationMinutes + part2.durationMinutes, 90);
});

test('Toti UI + Touch Preview + Minhas Notas: conversa determinística, recuperação ativa e 4 espaços da Central', () => {
  const estudosSrc = readRepoFile('pages/Estudos/Estudos.tsx');
  assert.ok(estudosSrc.includes('O que você quer retomar hoje?'));
  assert.ok(estudosSrc.includes('Como cheguei a isso?'));
  assert.ok(estudosSrc.includes('parseTotiCommand') && estudosSrc.includes('transitionTotiMachine'));

  const railSrc = readRepoFile('pages/Disciplinas/StudyPreview/StudyRailAndPanels.tsx');
  assert.ok(railSrc.includes('Tentar lembrar antes de abrir') && railSrc.includes('Não sei'));
  assert.ok(railSrc.includes('O que diz / O que faz') && railSrc.includes('Explique para alguém'));
  assert.ok(railSrc.includes('Ideia principal') && railSrc.includes('Contraponto'));

  const notesSrc = readRepoFile('pages/Disciplinas/StudyNotes/StudyNotesWorkspacePage.tsx');
  assert.ok(
    notesSrc.includes("label: 'Entrada'") &&
      notesSrc.includes("label: 'Minhas notas'") &&
      notesSrc.includes("label: 'Revisar'") &&
      notesSrc.includes("label: 'Conexões'")
  );
  assert.ok(notesSrc.includes('Sem fonte vinculada'));

  const editorSrc = readRepoFile('pages/Disciplinas/StudyNotes/StudyNoteEditor.tsx');
  assert.ok(editorSrc.includes('apoia') && editorSrc.includes('contrasta') && editorSrc.includes('depende de'));
});
