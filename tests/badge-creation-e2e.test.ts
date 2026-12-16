import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  BADGE_GRID_COLS,
  BADGE_GRID_ROWS,
  BADGE_MOBILE_SPLIT_COL,
  findFirstFreeBadgeSlot,
  isBadgePositionAvailable,
  isSafeBadgeMediaUrl,
  validateBadgeDraft,
} from '../modules/badges/badge.utils.ts';
import { isUserAdmin } from '../modules/admin/admin.utils.ts';

const root = process.cwd();
const readRepoFile = (relPath: string) => fs.readFileSync(path.join(root, relPath), 'utf8');

test('Badge E2E — validação de rascunho bloqueia anônimo, nome inválido, sem mídia e dimensões inválidas', () => {
  assert.equal(
    validateBadgeDraft({ name: 'Meu Emblema', width: 2, height: 2, hasMedia: true, creatorId: '' }).ok,
    false
  );
  assert.equal(
    validateBadgeDraft({ name: 'Meu Emblema', width: 2, height: 2, hasMedia: true, creatorId: 'anonymous' }).ok,
    false
  );
  assert.equal(
    validateBadgeDraft({ name: 'A', width: 2, height: 2, hasMedia: true, creatorId: 'uid-1' }).ok,
    false
  );
  assert.equal(
    validateBadgeDraft({ name: 'Emblema Teste', width: 2, height: 2, hasMedia: false, creatorId: 'uid-1' }).ok,
    false
  );
  assert.equal(
    validateBadgeDraft({ name: 'Emblema Teste', width: 5, height: 2, hasMedia: true, creatorId: 'uid-1' }).ok,
    false
  );
  assert.equal(
    validateBadgeDraft({ name: 'Emblema Admin', width: 2, height: 2, hasMedia: true, creatorId: 'uid-admin' }).ok,
    true
  );
});

test('Badge E2E — posicionamento automático no mural 20x8 evita colisões e respeita fronteira mobile x=10', () => {
  assert.equal(BADGE_GRID_COLS, 20);
  assert.equal(BADGE_GRID_ROWS, 8);
  assert.equal(BADGE_MOBILE_SPLIT_COL, 10);

  // Não pode cruzar a coluna x=10 (ex: x=9 com largura 2)
  assert.equal(isBadgePositionAvailable(9, 0, 2, 1, []), false);
  assert.equal(isBadgePositionAvailable(8, 0, 2, 1, []), true);
  assert.equal(isBadgePositionAvailable(10, 0, 2, 1, []), true);

  // Encontra vaga livre pulando emblema já posicionado em (0, 0) 2x2
  const occupied = [{ x: 0, y: 0, width: 2, height: 2 }];
  const next = findFirstFreeBadgeSlot(occupied, 2, 2);
  assert.deepEqual(next, { x: 2, y: 0 });

  // Se toda a linha 0..7 da esquerda estiver ocupada na faixa de altura, avança corretamente
  const nextAfterMany = findFirstFreeBadgeSlot(
    [
      { x: 0, y: 0, width: 4, height: 2 },
      { x: 4, y: 0, width: 4, height: 2 },
    ],
    3,
    2
  );
  // x=8 com width=3 cruzaria x=10, então pula para x=10!
  assert.deepEqual(nextAfterMany, { x: 10, y: 0 });
});

test('Badge E2E — isSafeBadgeMediaUrl bloqueia blob: e Base64 gigante (>300KB) e aceita URLs HTTPS do Storage', () => {
  assert.equal(isSafeBadgeMediaUrl(''), false);
  assert.equal(isSafeBadgeMediaUrl('blob:https://thoth.app/1234-5678'), false);
  assert.equal(isSafeBadgeMediaUrl(`data:image/webp;base64,${'A'.repeat(400_000)}`), false);
  assert.equal(
    isSafeBadgeMediaUrl('https://firebasestorage.googleapis.com/v0/b/thothv0001-4.appspot.com/o/users%2Fuid%2Fbadges%2F1_badge.webp?alt=media'),
    true
  );
  assert.equal(
    isSafeBadgeMediaUrl('https://firebasestorage.googleapis.com/v0/b/thothv0001-4.appspot.com/o/users%2Fuid%2Fbadges%2F1_loop.mp4?alt=media'),
    true
  );
});

test('Badge E2E — Admin é reconhecido de forma case-insensitive ("admin" e "Admin") em useBadgeCreator', () => {
  assert.equal(isUserAdmin({ role: 'admin' }), true);
  assert.equal(isUserAdmin({ role: 'Admin' }), true);
  assert.equal(isUserAdmin({ role: 'ADMIN' }), true);
  assert.equal(isUserAdmin({ role: 'Estudante' }), false);

  const hookSrc = readRepoFile('hooks/useBadgeCreator.ts');
  assert.ok(hookSrc.includes('isUserAdmin(userProfile)'), 'useBadgeCreator deve usar isUserAdmin(userProfile) (case-insensitive)');
  assert.ok(!hookSrc.includes("userProfile?.role === 'Admin'"), 'Não deve comparar role com "Admin" case-sensitive');
});

test('Badge E2E — imagens recortadas vão para Firebase Storage via getCroppedBlob (sem estouro de 1MB no Firestore)', () => {
  const canvasSrc = readRepoFile('utils/canvasUtils.ts');
  assert.ok(canvasSrc.includes('export async function getCroppedBlob'), 'canvasUtils deve exportar getCroppedBlob');
  assert.ok(canvasSrc.includes('MAX_BADGE_OUTPUT_DIM = 1024'), 'canvasUtils deve redimensionar saída para no máximo 1024px');
  assert.ok(canvasSrc.includes('pixelCrop && pixelCrop.width > 0 && pixelCrop.height > 0'), 'canvasUtils deve ser seguro quando pixelCrop for nulo');

  const hookSrc = readRepoFile('hooks/useBadgeCreator.ts');
  assert.ok(hookSrc.includes('getCroppedBlob('), 'useBadgeCreator deve gerar Blob otimizado para imagens');
  assert.ok(hookSrc.includes('StorageService.uploadFile('), 'useBadgeCreator deve subir imagem recortada no Firebase Storage');
  assert.ok(hookSrc.includes('findFirstFreeBadgeSlot('), 'useBadgeCreator deve posicionar emblema em vaga livre');
  assert.ok(hookSrc.includes("isPublic: visibility === 'Público'"), 'useBadgeCreator deve salvar isPublic compatível com DiscoverBadgesTab');

  const serviceSrc = readRepoFile('modules/badges/badge.service.ts');
  assert.ok(serviceSrc.includes('isSafeBadgeMediaUrl(data.imageUrl)'), 'BadgeService deve validar mídia segura antes de gravar no Firestore');
});

test('Badge E2E — fluxo de interface (BadgesPage, BadgeCreator, CreateBadgeTab, BadgeEditModal) e regras Firebase', () => {
  const badgesPageSrc = readRepoFile('pages/Badges/BadgesPage.tsx');
  assert.ok(badgesPageSrc.includes("navigate('/badges/create')"), 'BadgesPage deve oferecer botão direto para criar emblema');

  const editModalSrc = readRepoFile('pages/Badges/components/BadgeEditModal.tsx');
  assert.ok(editModalSrc.includes('isVideoUrl(badge.imageUrl)'), 'BadgeEditModal deve suportar prévia de emblemas em vídeo');

  const firestoreRules = readRepoFile('firestore.rules');
  assert.ok(firestoreRules.includes('match /badges/{badgeId}'), 'firestore.rules deve ter regra explícita para /badges');
  assert.ok(
    firestoreRules.includes('allow create: if isAuthenticated() && request.resource.data.creatorId == request.auth.uid;'),
    'firestore.rules deve permitir criação de emblema pelo próprio usuário autenticado'
  );

  const storageRules = readRepoFile('storage.rules');
  assert.ok(storageRules.includes('match /users/{userId}/{allPaths=**}'));
  assert.ok(storageRules.includes('match /badges/{userId}/{allPaths=**}'));
});
