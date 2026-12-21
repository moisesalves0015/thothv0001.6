import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  canPerformWorkspaceAction,
  classifyPresenceStatus,
  enqueueIdempotentOfflineOp,
  mergeSharedCardFields,
  PRESENCE_EXPIRE_MS,
  PRESENCE_IDLE_MS,
  pruneExpiredPresence,
  type SharedWorkspaceCard,
} from '../modules/study-notes/shared-workspace.utils.ts';

const root = process.cwd();
const readRepoFile = (relPath: string) => fs.readFileSync(path.join(root, relPath), 'utf8');

test('Remoção completa de OCR (P23/P24): nenhum botão, seletor, worker ou dependência OCR existe no produto', () => {
  const pkgSrc = readRepoFile('package.json').toLowerCase();
  assert.ok(!pkgSrc.includes('tesseract'), 'package.json não deve conter tesseract');
  assert.ok(!pkgSrc.includes('vision'), 'package.json não deve conter Cloud Vision');

  const stageSrc = readRepoFile('pages/Disciplinas/StudyPreview/StudyPdfStage.tsx');
  assert.ok(!/\bocr\b/i.test(stageSrc), 'StudyPdfStage.tsx não deve conter referências a OCR');
  assert.ok(!stageSrc.includes('ocrLang') && !stageSrc.includes('ocrStatus'), 'Estados de OCR devem ter sido removidos');
  assert.ok(
    stageSrc.includes('Este arquivo não possui texto selecionável. A leitura visual continua disponível.'),
    'PDF sem camada textual deve informar limitação honestamente sem oferecer OCR'
  );

  const matrixSrc = readRepoFile('docs/matriz-100-funcionalidades.md');
  assert.ok(matrixSrc.includes('| P23 |') && matrixSrc.includes('removido do escopo por decisão de produto'));
  assert.ok(matrixSrc.includes('| P24 |') && matrixSrc.includes('removido do escopo por decisão de produto'));
  assert.ok(!matrixSrc.includes('| bloqueado'), 'Nenhum item ativo deve permanecer bloqueado na matriz');
});

test('N38 — Coedição multiusuário: merge 3-way em campos diferentes preserva ambos; conflito no mesmo campo resolve deterministicamente', () => {
  const base: SharedWorkspaceCard = {
    id: 'c1',
    title: 'Título original',
    content: 'Conteúdo original',
    color: 'cream',
    status: 'to_study',
    tags: ['cap1'],
    x: 0,
    y: 0,
    version: 1,
    lastEditedBy: 'u1',
    updatedAt: 1000,
  };

  // Cenário 1: Usuário A altera `title` e Usuário B altera `content` -> AMBOS preservados sem conflito!
  const localA: SharedWorkspaceCard = { ...base, title: 'Título editado por A', lastEditedBy: 'uA', updatedAt: 2000 };
  const remoteB: SharedWorkspaceCard = { ...base, content: 'Conteúdo editado por B', lastEditedBy: 'uB', updatedAt: 2100 };
  const resDiff = mergeSharedCardFields(base, localA, remoteB, 2200);
  assert.equal(resDiff.conflicts.length, 0);
  assert.equal(resDiff.merged.title, 'Título editado por A');
  assert.equal(resDiff.merged.content, 'Conteúdo editado por B');
  assert.equal(resDiff.merged.version, 2);

  // Cenário 2: Ambos editam o MESMO campo (`content`) -> resolução determinística + registro explícito de conflito!
  const localSame: SharedWorkspaceCard = { ...base, content: 'Versão A', lastEditedBy: 'uA', updatedAt: 3000 };
  const remoteSame: SharedWorkspaceCard = { ...base, content: 'Versão B mais nova', lastEditedBy: 'uB', updatedAt: 3500 };
  const resSame = mergeSharedCardFields(base, localSame, remoteSame, 3600);
  assert.equal(resSame.conflicts.length, 1);
  assert.equal(resSame.conflicts[0].field, 'content');
  assert.equal(resSame.conflicts[0].chosen, 'remote');
  assert.equal(resSame.merged.content, 'Versão B mais nova');

  // Fila offline idempotente: opId duplicado não duplica na fila
  const op = { opId: 'op_1', workspaceId: 'ws1', cardId: 'c1', base, local: localA, createdAt: 1000 };
  const q1 = enqueueIdempotentOfflineOp([], op);
  const q2 = enqueueIdempotentOfflineOp(q1, op);
  assert.equal(q2.length, 1);
});

test('N38 — RBAC estrito (owner/editor/commenter/viewer) e Firestore Rules de studySharedWorkspaces', () => {
  assert.equal(canPerformWorkspaceAction('owner', 'manage_members'), true);
  assert.equal(canPerformWorkspaceAction('owner', 'edit'), true);
  assert.equal(canPerformWorkspaceAction('editor', 'edit'), true);
  assert.equal(canPerformWorkspaceAction('editor', 'manage_members'), false);
  assert.equal(canPerformWorkspaceAction('commenter', 'comment'), true);
  assert.equal(canPerformWorkspaceAction('commenter', 'edit'), false);
  assert.equal(canPerformWorkspaceAction('viewer', 'read'), true);
  assert.equal(canPerformWorkspaceAction('viewer', 'comment'), false);
  assert.equal(canPerformWorkspaceAction(undefined, 'read'), false);

  const rulesSrc = readRepoFile('firestore.rules');
  assert.ok(rulesSrc.includes('match /studySharedWorkspaces/{workspaceId}'));
  assert.ok(rulesSrc.includes('canEditWorkspace()') && rulesSrc.includes('match /presence/{presenceUid}'));
  assert.ok(rulesSrc.includes('match /auditLogs/{logId}') && rulesSrc.includes('allow update, delete: if false;'));
});

test('N42 — Presença temporária: online -> ausente -> expirada após timeout e oculta em notas privadas', () => {
  const NOW = 100_000;
  assert.equal(classifyPresenceStatus(NOW - 5_000, NOW, PRESENCE_IDLE_MS, PRESENCE_EXPIRE_MS), 'online');
  assert.equal(classifyPresenceStatus(NOW - 35_000, NOW, PRESENCE_IDLE_MS, PRESENCE_EXPIRE_MS), 'away');
  assert.equal(classifyPresenceStatus(NOW - 90_000, NOW, PRESENCE_IDLE_MS, PRESENCE_EXPIRE_MS), 'expired');

  const active = pruneExpiredPresence(
    [
      { userId: 'u1', displayName: 'Ana', lastHeartbeatAt: NOW - 4_000, editingCardId: 'c1' },
      { userId: 'u2', displayName: 'Bruno', lastHeartbeatAt: NOW - 32_000 },
      { userId: 'u3', displayName: 'Caio (caiu)', lastHeartbeatAt: NOW - 120_000 },
    ],
    NOW
  );
  assert.equal(active.length, 2, 'Usuário com heartbeat expirado deve ser removido automaticamente');
  assert.equal(active[0].userId, 'u1');
  assert.equal(active[0].status, 'online');
  assert.equal(active[1].userId, 'u2');
  assert.equal(active[1].status, 'away');

  // Notas privadas não exibem presença: SharedWorkspaceBar só renderiza quando sharedWorkspaceOpen === true
  const notesSrc = readRepoFile('pages/Disciplinas/StudyNotes/StudyNotesWorkspacePage.tsx');
  assert.ok(notesSrc.includes('{sharedWorkspaceOpen && user?.uid && (') && notesSrc.includes('<SharedWorkspaceBar'));
});
