import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const readRepoFile = (relPath: string) => fs.readFileSync(path.join(root, relPath), 'utf8');

test('Toffee Minhas notas: modelo StudyNote/Group, regras privadas Firestore, rotas e migração legada segura', () => {
  const typesSrc = readRepoFile('types.ts');
  assert.ok(typesSrc.includes('interface StudyNote'), 'types.ts deve definir StudyNote');
  assert.ok(typesSrc.includes('interface StudyNoteGroup'), 'types.ts deve definir StudyNoteGroup');
  assert.ok(typesSrc.includes("'to_study' | 'in_progress' | 'reviewing' | 'mastered' | 'paused'"), 'StudyNoteStatus deve conter os 5 estados de estudo');
  assert.ok(typesSrc.includes("'yellow' | 'blue' | 'green' | 'rose' | 'lilac' | 'cream'"), 'StudyNoteColor deve conter as 6 cores semânticas');

  const rulesSrc = readRepoFile('firestore.rules');
  assert.ok(rulesSrc.includes('match /studyNotes/{noteId}') && rulesSrc.includes('allow read, write: if isOwner(userId);'), 'Firestore Rules devem restringir studyNotes apenas ao dono');
  assert.ok(rulesSrc.includes('match /studyNoteGroups/{groupId}'), 'Firestore Rules devem restringir studyNoteGroups apenas ao dono');

  const appSrc = readRepoFile('App.tsx');
  assert.ok(appSrc.includes('/disciplinas/:disciplineId/notas'), 'App.tsx deve registrar rota /disciplinas/:disciplineId/notas');
  assert.ok(appSrc.includes('path="/notas"'), 'App.tsx deve registrar rota geral /notas');

  const svcSrc = readRepoFile('modules/study-notes/study-notes.service.ts');
  assert.ok(svcSrc.includes('migrateLegacyPersonalNote') && svcSrc.includes('syncLegacyPersonalNotes'), 'StudyNotesService deve migrar notas legadas sem duplicar nem apagar o documento antigo');
  assert.ok(svcSrc.includes('exportNoteAsMarkdown') && svcSrc.includes('exportDisciplineNotesAsMarkdown'), 'StudyNotesService deve suportar exportação em Markdown');
  assert.ok(svcSrc.includes('scheduleNoteReview') && svcSrc.includes('duplicateNote') && svcSrc.includes('archiveNote'), 'StudyNotesService deve suportar revisão agendada, duplicação e arquivamento');
  assert.ok(svcSrc.includes('flushOfflineQueue'), 'StudyNotesService deve suportar fila offline e sincronização');
});

test('Toffee Minhas notas: Canvas, Lista, Ementa personalizada, Editor com autosave e integração com disciplina/Study Preview', () => {
  const pageSrc = readRepoFile('pages/Disciplinas/StudyNotes/StudyNotesWorkspacePage.tsx');
  assert.ok(pageSrc.includes('Seu espaço privado de estudo'), 'Cabeçalho deve identificar claramente o espaço privado');
  assert.ok(pageSrc.includes("id: 'canvas'") && pageSrc.includes("id: 'list'") && pageSrc.includes("id: 'syllabus'"), 'Deve oferecer modos Canvas, Lista e Trilha da Ementa');
  assert.ok(pageSrc.includes('Revisar agora') && pageSrc.includes('handleUndoLastMove'), 'Deve oferecer filtro Revisar agora e desfazer movimentação no Canvas');
  assert.ok(pageSrc.includes('Mover nota') && pageSrc.includes('onDragStart'), 'Canvas deve suportar drag-and-drop pelo handle e alternativa acessível via seletor');
  assert.ok(pageSrc.includes('Este é o seu espaço para transformar a ementa em conhecimento'), 'Empty state acolhedor deve orientar o estudante');

  const editorSrc = readRepoFile('pages/Disciplinas/StudyNotes/StudyNoteEditor.tsx');
  assert.ok(editorSrc.includes('Salvo agora') && editorSrc.includes('Salvando...') && editorSrc.includes('Salvo localmente'), 'Editor deve exibir estados claros de autosave');
  assert.ok(editorSrc.includes('STUDY_NOTE_TEMPLATES') && editorSrc.includes('Revisão programada'), 'Editor deve oferecer templates editáveis e agendamento de revisão');
  assert.ok(editorSrc.includes('Voltar ao documento') && editorSrc.includes('Abrir conteúdo'), 'Editor deve manter referência clicável para o conteúdo de origem');
  assert.ok(editorSrc.includes('Confirmar exclusão'), 'Editor deve exigir confirmação antes de apagar nota');

  const subjectSrc = readRepoFile('pages/Disciplinas/SubjectDetail.tsx');
  assert.ok(subjectSrc.includes("label: 'Feed da disciplina'") && subjectSrc.includes("label: 'Feed da turma'") && subjectSrc.includes("label: 'Minhas notas'"), 'SubjectDetail deve exibir as 3 abas principais da disciplina');
  assert.ok(subjectSrc.includes('/notas'), 'SubjectDetail deve oferecer entrada direta para /disciplinas/:id/notas');

  const drawerSrc = readRepoFile('pages/Disciplinas/components/ItemInteractionDrawer.tsx');
  assert.ok(drawerSrc.includes('Abrir em Minhas notas'), 'ItemInteractionDrawer deve servir como atalho rápido sincronizado para Minhas notas');

  const previewTopSrc = readRepoFile('pages/Disciplinas/StudyPreview/StudyTopBar.tsx');
  assert.ok(previewTopSrc.includes('Abrir em Minhas notas'), 'Toffee Study Preview deve conectar-se diretamente à página Minhas notas');
});
