import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  clampPanScroll,
  clampZoom,
  computeDistance,
  computeFocalZoomTransform,
  computeMidpoint,
  getGestureRotationDegrees,
  MAX_OVERSCROLL_PX,
  MAX_STUDY_ZOOM,
  MIN_STUDY_ZOOM,
} from '../modules/study-preview/focal-zoom.utils.ts';
import {
  computeStudyRollup,
  computeStudyStreakDays,
  evaluateStudyAutomations,
} from '../modules/study-notes/study-automation.utils.ts';
import { exportStudyAnnotationsDocHtml } from '../modules/study-preview/study-export.utils.ts';

const root = process.cwd();
const readRepoFile = (relPath: string) => fs.readFileSync(path.join(root, relPath), 'utf8');

test('Zoom Focal (P01/P02): preserva ponto sob os dedos no topo, centro, rodapé, cantos, doc longo, limites e bloqueio de rotação', () => {
  // 1. Ponto médio e distância
  const mid = computeMidpoint({ x: 100, y: 200 }, { x: 300, y: 400 });
  assert.deepEqual(mid, { x: 200, y: 300 });
  assert.equal(Math.round(computeDistance({ x: 0, y: 0 }, { x: 3, y: 4 })), 5);

  // 2. Limites de zoom mínimo e máximo
  assert.equal(clampZoom(0.1), MIN_STUDY_ZOOM);
  assert.equal(clampZoom(8.5), MAX_STUDY_ZOOM);
  assert.equal(clampZoom(Number.NaN), 1);

  // 3. Pinch no centro de documento longo (1000x4000) em viewport 400x700 -> ponto sob os dedos não salta!
  const centerRes = computeFocalZoomTransform({
    startZoom: 1,
    targetZoom: 2,
    focalViewport: { x: 200, y: 350 },
    scrollLeft: 100,
    scrollTop: 500,
    contentBaseWidth: 1000,
    contentBaseHeight: 4000,
    viewportWidth: 400,
    viewportHeight: 700,
  });
  // contentPoint = (300, 850); em zoom 2 -> (600, 1700); scroll = (600 - 200, 1700 - 350) = (400, 1350)
  assert.equal(centerRes.zoom, 2);
  assert.equal(centerRes.scrollLeft, 400);
  assert.equal(centerRes.scrollTop, 1350);

  // 4. Pinch no topo esquerdo (0, 0)
  const topLeftRes = computeFocalZoomTransform({
    startZoom: 1,
    targetZoom: 2,
    focalViewport: { x: 0, y: 0 },
    scrollLeft: 0,
    scrollTop: 0,
    contentBaseWidth: 800,
    contentBaseHeight: 1200,
    viewportWidth: 400,
    viewportHeight: 700,
  });
  assert.equal(topLeftRes.scrollLeft, 0);
  assert.equal(topLeftRes.scrollTop, 0);

  // 5. Pinch no rodapé / canto direito com clamp dentro das dimensões
  const bottomRightRes = computeFocalZoomTransform({
    startZoom: 1,
    targetZoom: 2,
    focalViewport: { x: 390, y: 690 },
    scrollLeft: 400,
    scrollTop: 500,
    contentBaseWidth: 800,
    contentBaseHeight: 1200,
    viewportWidth: 400,
    viewportHeight: 700,
  });
  assert.ok(bottomRightRes.scrollLeft <= 800 * 2 - 400);
  assert.ok(bottomRightRes.scrollTop <= 1200 * 2 - 700);

  // 6. Dois dedos iniciados fora do documento -> clampado sem NaN nem salto negativo
  const outOfBoundsRes = computeFocalZoomTransform({
    startZoom: 1,
    targetZoom: 1.5,
    focalViewport: { x: -50, y: 9999 },
    scrollLeft: 0,
    scrollTop: 0,
    contentBaseWidth: 600,
    contentBaseHeight: 900,
    viewportWidth: 400,
    viewportHeight: 700,
  });
  assert.ok(Number.isFinite(outOfBoundsRes.scrollLeft) && outOfBoundsRes.scrollLeft >= 0);
  assert.ok(Number.isFinite(outOfBoundsRes.scrollTop) && outOfBoundsRes.scrollTop >= 0);

  // 7. Overscroll controlado
  const clampedNoOver = clampPanScroll(-100, 9999, 800, 1200, 400, 700, false);
  assert.deepEqual(clampedNoOver, { scrollLeft: 0, scrollTop: 500 });
  const clampedOver = clampPanScroll(-100, 9999, 800, 1200, 400, 700, true);
  assert.deepEqual(clampedOver, {
    scrollLeft: -MAX_OVERSCROLL_PX,
    scrollTop: 500 + MAX_OVERSCROLL_PX,
  });

  // 8. Rotação acidental por gesto explicitamente bloqueada
  assert.equal(getGestureRotationDegrees(), 0);
});

test('Rollups, Dependências, Hábitos (Streak), Automações Simples e Exportação DOC com proteção anti-XSS', () => {
  const rollup = computeStudyRollup(
    [
      { id: 'n1', status: 'mastered', isArchived: false } as any,
      { id: 'n2', status: 'to_study', isArchived: false } as any,
    ],
    [
      { id: 't1', status: 'todo', dueDate: '2026-12-25' } as any,
      { id: 't2', status: 'todo', dependsOnId: 't1', dueDate: '2026-12-28' } as any,
      { id: 't3', status: 'done', dueDate: '2026-12-20' } as any,
    ]
  );
  assert.equal(rollup.masteryPercent, 50);
  assert.equal(rollup.doneTasks, 1);
  assert.equal(rollup.blockedTasks, 1);
  assert.equal(rollup.nextDueDate, '2026-12-25');

  const DAY = 24 * 60 * 60 * 1000;
  const now = Date.UTC(2026, 11, 21, 12, 0, 0);
  assert.equal(computeStudyStreakDays([now, now - DAY, now - 2 * DAY], now), 3);
  assert.equal(computeStudyStreakDays([now - DAY, now - 2 * DAY], now), 2);
  assert.equal(computeStudyStreakDays([], now), 0);

  const auto = evaluateStudyAutomations(
    [
      { id: 'r1', trigger: 'note_tagged_doubt', action: 'mark_color_rose', enabled: true },
      { id: 'r2', trigger: 'note_tagged_doubt', action: 'schedule_review_tomorrow', enabled: true },
    ],
    'note_tagged_doubt',
    now
  );
  assert.equal(auto.patch.color, 'rose');
  assert.equal(auto.patch.reviewAt, now + DAY);
  assert.deepEqual(auto.appliedRuleIds, ['r1', 'r2']);

  const docHtml = exportStudyAnnotationsDocHtml(
    { name: '<script>alert(1)</script>Aula.pdf', url: '' },
    'História',
    [{ id: 'a1', pageNumber: 2, kind: 'note', content: '<b>Texto</b>' } as any]
  );
  assert.ok(!docHtml.includes('<script>'), 'Exportação DOC/HTML deve escapar tags HTML contra XSS');
  assert.ok(docHtml.includes('&lt;script&gt;'));
});

test('Regras Firestore e Matriz Completa P01–P50 e N01–N50: cobertura integral dos 100 IDs sem omissões', () => {
  const rulesSrc = readRepoFile('firestore.rules');
  for (const col of [
    'studyProgress',
    'studyAnnotations',
    'studySessions',
    'studyPreferences',
    'studyNotes',
    'studyNoteGroups',
    'studyTasks',
    'studyCanvas',
  ]) {
    assert.ok(rulesSrc.includes(`match /${col}/`), `firestore.rules deve proteger ${col} por isOwner(userId)`);
  }

  const matrixSrc = readRepoFile('docs/matriz-100-funcionalidades.md');
  for (let i = 1; i <= 50; i++) {
    const pId = `P${String(i).padStart(2, '0')}`;
    const nId = `N${String(i).padStart(2, '0')}`;
    assert.ok(matrixSrc.includes(`| ${pId} |`), `Matriz deve conter o ID obrigatório ${pId}`);
    assert.ok(matrixSrc.includes(`| ${nId} |`), `Matriz deve conter o ID obrigatório ${nId}`);
  }
});
