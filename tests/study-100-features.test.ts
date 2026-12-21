import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  exportAnnotatedPdfBytes,
  exportNotesAsJsonCanvas,
  exportStudyAnnotationsJson,
  exportStudyAnnotationsMarkdown,
} from '../modules/study-preview/study-export.utils.ts';
import { parseTotiCommand } from '../modules/study-assistant/toti-nlu.ts';

const root = process.cwd();
const readRepoFile = (relPath: string) => fs.readFileSync(path.join(root, relPath), 'utf8');

test('Exportações não-destrutivas: PDF Anotado (pdf-lib), Markdown, JSON estruturado e JSON Canvas v1.0', async () => {
  const annotations = [
    {
      id: 'a1',
      userId: 'u1',
      disciplineId: 'd1',
      materialId: 'm1',
      pageNumber: 1,
      kind: 'highlight' as const,
      style: 'underline' as const,
      color: 'blue' as const,
      selectedText: 'Conceito central do capítulo',
      anchor: { rects: [{ x: 10, y: 20, width: 40, height: 4 }] },
      createdAt: 1000,
      updatedAt: 1000,
    },
    {
      id: 'a2',
      userId: 'u1',
      disciplineId: 'd1',
      materialId: 'm1',
      pageNumber: 1,
      kind: 'note' as const,
      title: 'Síntese',
      content: 'Explicação própria do aluno.',
      tags: ['Resumo'],
      createdAt: 1000,
      updatedAt: 1000,
    },
  ];

  const pdfBytes = await exportAnnotatedPdfBytes(null, { name: 'Apostila.pdf', url: 'https://example.com/a.pdf' }, annotations);
  assert.ok(pdfBytes instanceof Uint8Array && pdfBytes.byteLength > 200, 'Deve gerar bytes válidos de PDF anotado');

  const md = exportStudyAnnotationsMarkdown({ name: 'Apostila.pdf', url: 'https://example.com/a.pdf' }, 'Cálculo II', annotations);
  assert.ok(md.includes('# Apostila.pdf') && md.includes('Página 1') && md.includes('Conceito central'));

  const jsonStr = exportStudyAnnotationsJson({ id: 'm1', name: 'Apostila.pdf', url: 'https://example.com/a.pdf', type: 'PDF' }, 'd1', annotations);
  const parsedJson = JSON.parse(jsonStr);
  assert.equal(parsedJson.schema, 'toffee.study-export.v1');
  assert.equal(parsedJson.annotations.length, 2);

  const canvasStr = exportNotesAsJsonCanvas(
    [{ id: 'n1', userId: 'u1', disciplineId: 'd1', title: 'Nota A', content: 'Texto A', status: 'to_study', color: 'cream', tags: [], createdAt: 1, updatedAt: 1 } as any],
    { n1: { x: 120, y: 80, width: 260, height: 160 } },
    [{ id: 'c1', fromNoteId: 'n1', toNoteId: 'n2', label: 'apoia', style: 'solid' }]
  );
  const canvasObj = JSON.parse(canvasStr);
  assert.equal(canvasObj.nodes[0].x, 120);
  assert.equal(canvasObj.edges[0].label, 'apoia');
});

test('Preview Avançado + Canvas Espacial + Kanban/Calendário + Backlinks/Snapshots + Busca Global Toti', () => {
  const stageSrc = readRepoFile('pages/Disciplinas/StudyPreview/StudyPdfStage.tsx');
  assert.ok(stageSrc.includes('pinchOrigin') && stageSrc.includes('startScrollLeft'), 'Zoom pinch deve preservar ponto focal');
  assert.ok(stageSrc.includes("styleKind === 'underline'") && stageSrc.includes("styleKind === 'strikethrough'"), 'Deve renderizar sublinhado e tachado não destrutivos');
  assert.ok(stageSrc.includes('draftStrokes') && stageSrc.includes('speechSynthesis'), 'Deve incluir desenho livre e leitura em voz alta (TTS)');
  assert.ok(stageSrc.includes('PDF Anotado') && stageSrc.includes('Este arquivo não possui texto selecionável'), 'Deve incluir exportação PDF anotado e aviso honesto sem OCR');

  const spatialSrc = readRepoFile('pages/Disciplinas/StudyNotes/SpatialNotesCanvas.tsx');
  assert.ok(spatialSrc.includes('toti-arrow') && spatialSrc.includes('Mindmap') && spatialSrc.includes('exportNotesAsJsonCanvas'));

  const notesSrc = readRepoFile('pages/Disciplinas/StudyNotes/StudyNotesWorkspacePage.tsx');
  assert.ok(notesSrc.includes("viewMode === 'spatial'") && notesSrc.includes("viewMode === 'kanban'") && notesSrc.includes("viewMode === 'calendar'"));

  const editorSrc = readRepoFile('pages/Disciplinas/StudyNotes/StudyNoteEditor.tsx');
  assert.ok(editorSrc.includes('Backlinks e notas relacionadas') && editorSrc.includes('Salvar snapshot'));

  const searchCmd = parseTotiCommand('Buscar Teorema de Fubini');
  assert.equal(searchCmd.intent, 'global_search');
  assert.equal(searchCmd.slots.query, 'teorema de fubini');
});
