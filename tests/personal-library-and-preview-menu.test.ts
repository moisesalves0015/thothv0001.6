import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildPersonalLibraryCopy,
  buildPersonalLibraryItemId,
  findPersonalLibraryCopy,
  requiresLibraryDuplicationToAnnotate,
} from '../modules/study-preview/personal-library.utils.ts';

const ROOT = process.cwd();

test('Regressão: StudyPreviewPage passa handleSelectTab (e nunca handleSelectDocumentTab) para StudyRailAndPanels', () => {
  const src = fs.readFileSync(
    path.join(ROOT, 'pages/Disciplinas/StudyPreview/StudyPreviewPage.tsx'),
    'utf8'
  );
  const railIdx = src.indexOf('<StudyRailAndPanels');
  assert.ok(railIdx > -1, 'StudyRailAndPanels deve existir em StudyPreviewPage.tsx');
  const railChunk = src.slice(railIdx, railIdx + 400);
  assert.match(railChunk, /onSelectTab=\{handleSelectTab\}/);
  assert.doesNotMatch(railChunk, /onSelectTab=\{handleSelectDocumentTab\}/);
});

test('PersonalLibrary utils: gera ID determinístico e preserva metadados do material original', () => {
  const id = buildPersonalLibraryItemId('disc-101', 'mat-pdf-9');
  assert.equal(id, 'lib__disc-101__mat-pdf-9');

  const copy = buildPersonalLibraryCopy({
    userId: 'user-1',
    disciplineId: 'disc-101',
    disciplineName: 'Antropologia I',
    material: {
      id: 'mat-pdf-9',
      name: 'Texto Base 01.pdf',
      type: 'PDF',
      date: '21/12/2026',
      url: 'https://example.com/texto.pdf',
      section: 'Unidade 1',
      pageCount: 24,
    },
    now: 1700000000000,
  });

  assert.equal(copy.id, id);
  assert.equal(copy.userId, 'user-1');
  assert.equal(copy.isPersonalCopy, true);
  assert.equal(copy.sourceDisciplineId, 'disc-101');
  assert.equal(copy.sourceDisciplineName, 'Antropologia I');
  assert.equal(copy.sourceMaterialId, 'mat-pdf-9');
  assert.equal(copy.url, 'https://example.com/texto.pdf');
  assert.equal(copy.pageCount, 24);
});

test('PersonalLibrary utils: localiza cópia existente pela origem ou pelo próprio ID', () => {
  const copy = buildPersonalLibraryCopy({
    userId: 'user-1',
    disciplineId: 'disc-1',
    disciplineName: 'História',
    material: {
      id: 'mat-abc',
      name: 'Capítulo 1.pdf',
      type: 'PDF',
      date: '21/12/2026',
      url: 'https://example.com/cap1.pdf',
    },
  });

  assert.equal(findPersonalLibraryCopy([copy], 'disc-1', 'mat-abc')?.id, copy.id);
  assert.equal(findPersonalLibraryCopy([copy], '', copy.id)?.id, copy.id);
  assert.equal(findPersonalLibraryCopy([copy], 'disc-2', 'mat-xyz'), null);
});

test('Regra de duplicação obrigatória: bloqueia gravação no original e libera na cópia pessoal', () => {
  assert.equal(requiresLibraryDuplicationToAnnotate({ isPersonalCopy: false }), true);
  assert.equal(requiresLibraryDuplicationToAnnotate({ isPersonalCopy: true }), false);
});

test('Rotas e Firestore Rules da Minha Biblioteca estão configuradas corretamente', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'App.tsx'), 'utf8');
  assert.match(appSrc, /path="\/biblioteca"/);
  assert.match(appSrc, /path="\/biblioteca\/estudar\/:materialId"/);

  const rulesSrc = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
  assert.match(rulesSrc, /match \/personalLibrary\/\{itemId\}/);
});
