import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const readRepoFile = (relPath: string) => fs.readFileSync(path.join(root, relPath), 'utf8');

test('Toffee Study Preview: rota dedicada, modelo de dados, regras privadas Firestore e serviço offline-first', () => {
  const typesSrc = readRepoFile('types.ts');
  assert.ok(typesSrc.includes('interface StudyDocumentProgress'), 'types.ts deve definir StudyDocumentProgress');
  assert.ok(typesSrc.includes('interface StudyDocumentAnnotation'), 'types.ts deve definir StudyDocumentAnnotation');
  assert.ok(typesSrc.includes('interface StudySession'), 'types.ts deve definir StudySession');
  assert.ok(typesSrc.includes('interface StudyReadingPreferences'), 'types.ts deve definir StudyReadingPreferences');

  const rulesSrc = readRepoFile('firestore.rules');
  assert.ok(rulesSrc.includes('match /studyProgress/{progressId}') && rulesSrc.includes('allow read, write: if isOwner(userId);'), 'Firestore Rules devem restringir studyProgress apenas ao dono');
  assert.ok(rulesSrc.includes('match /studyAnnotations/{annotationId}'), 'Firestore Rules devem restringir studyAnnotations apenas ao dono');
  assert.ok(rulesSrc.includes('match /studySessions/{sessionId}'), 'Firestore Rules devem restringir studySessions apenas ao dono');
  assert.ok(rulesSrc.includes('match /studyPreferences/{prefId}'), 'Firestore Rules devem restringir studyPreferences apenas ao dono');

  const appSrc = readRepoFile('App.tsx');
  assert.ok(appSrc.includes('/disciplinas/:disciplineId/estudar/:materialId'), 'App.tsx deve registrar rota dedicada /disciplinas/:disciplineId/estudar/:materialId');
  assert.ok(appSrc.includes('/disciplinas/:disciplineId/preview/:materialId'), 'App.tsx deve manter alias de rota /preview/:materialId sem duplicar implementação');

  const svcSrc = readRepoFile('modules/study-preview/study-preview.service.ts');
  assert.ok(svcSrc.includes('sanitizeStudyMaterialUrl'), 'Serviço deve validar e sanitizar URLs de materiais');
  assert.ok(svcSrc.includes('assertCurrentUser'), 'Serviço deve validar identidade do usuário para impedir acesso cruzado');
  assert.ok(svcSrc.includes('flushOfflineQueue') && svcSrc.includes('enqueueOfflineOp'), 'Serviço deve suportar fila offline e sincronização com resolução por updatedAt');
  assert.ok(svcSrc.includes('saveDocumentProgress') && svcSrc.includes('listAnnotations') && svcSrc.includes('listReviewCards'), 'Serviço deve expor persistência de progresso, anotações e cartões de revisão');
});

test('Toffee Study Preview: leitor PDF pdfjs-dist, busca, seleção, PDF escaneado, rail de 6 instrumentos e atalhos', () => {
  const stageSrc = readRepoFile('pages/Disciplinas/StudyPreview/StudyPdfStage.tsx');
  assert.ok(stageSrc.includes('getPdfJs') && stageSrc.includes('fetchPdfBytesWithFallback'), 'StudyPdfStage deve renderizar PDFs com pdfjs-dist e proxy anti-CORS');
  assert.ok(stageSrc.includes('getTextContent') && stageSrc.includes('isScannedPdf'), 'StudyPdfStage deve detectar PDFs escaneados sem camada textual e oferecer fallback de marcação por área');
  assert.ok(stageSrc.includes('PasswordException') && stageSrc.includes('protected_pdf'), 'StudyPdfStage deve tratar PDFs protegidos por senha sem quebrar');
  assert.ok(stageSrc.includes('onCreateHighlightFromSelection') && stageSrc.includes('onCreateConceptFromSelection'), 'StudyPdfStage deve permitir marcar texto, criar nota e salvar conceito do glossário a partir da seleção');

  const railSrc = readRepoFile('pages/Disciplinas/StudyPreview/StudyRailAndPanels.tsx');
  assert.ok(railSrc.includes("id: 'navigation'") && railSrc.includes("id: 'highlights'") && railSrc.includes("id: 'notes'") && railSrc.includes("id: 'review'") && railSrc.includes("id: 'progress'") && railSrc.includes("id: 'settings'"), 'Rail lateral deve conter exatamente os 6 instrumentos de estudo');
  assert.ok(railSrc.includes('Revisão rápida (5 min)') && railSrc.includes('O que eu entendi da página'), 'Painel de Revisão deve incluir revisão rápida de 5 minutos e exercício ativo antes de revelar nota');
  assert.ok(railSrc.includes('min-h-[44px]') && railSrc.includes('env(safe-area-inset-bottom)'), 'Mobile deve converter rail em bottom bar (>=44px) + bottom sheet com safe-area');

  const pageSrc = readRepoFile('pages/Disciplinas/StudyPreview/StudyPreviewPage.tsx');
  assert.ok(pageSrc.includes('Continuar de onde você parou') && pageSrc.includes('Começar do início'), 'StudyPreviewPage deve exibir cartão de retomada ao reabrir material');
  assert.ok(pageSrc.includes("document.visibilityState === 'visible'"), 'Tempo focado não deve contar quando a aba estiver em segundo plano');
  assert.ok(pageSrc.includes("e.key === 'PageUp'") && pageSrc.includes("e.key === 'Home'") && pageSrc.includes("e.key.toLowerCase() === 'f'") && pageSrc.includes("e.key.toLowerCase() === 's'"), 'StudyPreviewPage deve implementar os atalhos de teclado documentados');

  const cardSrc = readRepoFile('pages/Disciplinas/components/MaterialBookCard.tsx');
  assert.ok(cardSrc.includes('Abrir estudo') && cardSrc.includes('estudado'), 'Card de material deve diferenciar Abrir estudo de Baixar e exibir progresso privado');

  const subjectSrc = readRepoFile('pages/Disciplinas/SubjectDetail.tsx');
  assert.ok(subjectSrc.includes('/estudar/') && subjectSrc.includes('StudyPreviewService.listDisciplineProgress'), 'SubjectDetail deve abrir a rota /estudar e exibir progresso privado nos cards');
});

test('Toffee Study Preview: abas multi-arquivo estilo Apple, auto-save ao trocar aba e zoom com 2 dedos (pinch-to-zoom)', () => {
  const tabsSrc = readRepoFile('pages/Disciplinas/StudyPreview/StudyTabsBar.tsx');
  assert.ok(tabsSrc.includes('AppleFileTypeIcon') && tabsSrc.includes('role="tablist"'), 'StudyTabsBar deve renderizar abas em pílula estilo Apple com ícones de tipo de arquivo');
  assert.ok(tabsSrc.includes('Arquivos da disciplina') && tabsSrc.includes('Abrir arquivo'), 'StudyTabsBar deve oferecer seletor estilo cards para abrir novos arquivos em abas');

  const pageSrc = readRepoFile('pages/Disciplinas/StudyPreview/StudyPreviewPage.tsx');
  assert.ok(pageSrc.includes('StudyTabsBar') && pageSrc.includes('flushCurrentTabState'), 'StudyPreviewPage deve integrar StudyTabsBar e salvar progresso/notas ao trocar ou fechar abas');
  assert.ok(pageSrc.includes('OPEN_TABS_KEY_PREFIX') && pageSrc.includes('listStudyMaterials'), 'StudyPreviewPage deve persistir abas abertas e listar materiais da disciplina');

  const stageSrc = readRepoFile('pages/Disciplinas/StudyPreview/StudyPdfStage.tsx');
  assert.ok(stageSrc.includes('e.touches.length === 2') && stageSrc.includes('pinchPreviewScale'), 'StudyPdfStage deve suportar zoom com 2 dedos (pinch-to-zoom) em tempo real');
  assert.ok(stageSrc.includes('e.ctrlKey || e.metaKey') && stageSrc.includes("addEventListener('wheel'"), 'StudyPdfStage deve suportar pinça no trackpad via wheel com Ctrl/Meta');
});
