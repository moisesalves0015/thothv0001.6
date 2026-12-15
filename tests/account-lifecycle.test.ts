import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const readSrc = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('Cadastro (Signup): checkUsernameAvailability não consulta coleção users quando usuário ainda não está autenticado', () => {
  const userSvc = readSrc('modules/user/user.service.ts');
  assert.ok(userSvc.includes('const isAuthed = Boolean(auth.currentUser)'));
  assert.ok(userSvc.includes('if (!isAuthed) {\n            return true;\n        }') || userSvc.includes('if (!isAuthed)'));
  assert.ok(userSvc.includes("status: 'active'"));
  assert.ok(userSvc.includes('deleted: false'));

  const rules = readSrc('firestore.rules');
  assert.ok(rules.includes('function isUserDocDeleted(uid)'));
  assert.ok(rules.includes('function isActiveAccount()'));
  assert.ok(rules.includes('allow create: if isActiveAccount()'));
  assert.ok(rules.includes("'deleted', 'deletedAt', 'deletedReason', 'deletedBy', 'status'"));
});

test('Exclusão de Usuário: exige justificativa, aplica soft-delete persistente e exibe tela de bloqueio com WhatsApp', () => {
  const usersAdmin = readSrc('pages/Admin/UsersAdmin.tsx');
  assert.ok(usersAdmin.includes('deleteReason'));
  assert.ok(usersAdmin.includes('Justificativa da Exclusão'));
  assert.ok(usersAdmin.includes("status: 'deleted'"));
  assert.ok(usersAdmin.includes('deletedReason: trimmedReason'));
  assert.ok(usersAdmin.includes('deleted: true'));

  const guards = readSrc('components/shared/SystemGuards.tsx');
  assert.ok(guards.includes('Esta conta foi excluída'));
  assert.ok(guards.includes('Justificativa da Exclusão'));
  assert.ok(guards.includes('Entrar em contato no WhatsApp'));
  assert.ok(guards.includes('https://wa.me/'));
  assert.ok(guards.includes('isLegacyDeletedAccount'));

  const sysCfg = readSrc('pages/Admin/SystemConfigAdmin.tsx');
  assert.ok(sysCfg.includes('supportWhatsapp'));
});

test('Selos Excluído/Suspenso e bloqueio de envio de mensagens no Chat e Perfil', () => {
  const badgeSrc = readSrc('components/shared/AccountStatusBadge.tsx');
  assert.ok(badgeSrc.includes('getAccountStatus'));
  assert.ok(badgeSrc.includes('Excluído'));
  assert.ok(badgeSrc.includes('Suspenso'));

  const chatSvc = readSrc('modules/chat/chat.service.ts');
  assert.ok(chatSvc.includes("name: 'Usuário Excluído'"));
  assert.ok(chatSvc.includes('peerDeleted'));
  assert.ok(chatSvc.includes('peerSuspended'));
  assert.ok(chatSvc.includes('Não é possível enviar mensagens: esta conta foi excluída.'));
  assert.ok(chatSvc.includes('Não é possível enviar mensagens: esta conta está temporariamente suspensa.'));

  const mensagens = readSrc('pages/Mensagens/Mensagens.tsx');
  assert.ok(mensagens.includes('AccountStatusBadge'));
  assert.ok(mensagens.includes('isActiveChatBlocked'));
  assert.ok(mensagens.includes('Esta conta foi excluída. Não é possível enviar novas mensagens nesta conversa.'));

  const preview = readSrc('components/shared/ProfilePreviewModal.tsx');
  assert.ok(preview.includes('AccountStatusBadge'));
  assert.ok(preview.includes('isTargetRestricted'));
});

test('Botões de Sair/Voltar responsivos (sem <a href="#"> nem trava no unlinkCurrentDevice) e carregamento progressivo', () => {
  const utilityHeader = readSrc('components/layout/UtilityHeader.tsx');
  assert.equal(utilityHeader.includes('<a href="#" onClick={handleLogout}'), false);
  assert.ok(utilityHeader.includes('Promise.race'));
  assert.ok(utilityHeader.includes('handleGoBack'));

  const topbar = readSrc('components/layout/Topbar.tsx');
  assert.equal(topbar.includes('href="#"'), false);
  assert.ok(topbar.includes('Promise.race'));

  const guards = readSrc('components/shared/SystemGuards.tsx');
  assert.ok(guards.includes('if (user && !profileChecked && !isSignupOrOnboardingRoute)'));
  assert.ok(guards.includes('if (user && (isExplicitlyDeleted || isLegacyDeletedAccount))'));

  const postSvc = readSrc('modules/post/post.service.ts');
  assert.ok(postSvc.includes('const FEED_LIMIT = 12'));

  const progHook = readSrc('hooks/useProgressiveList.ts');
  assert.ok(progHook.includes('IntersectionObserver'));
  assert.ok(readSrc('pages/Eventos/Eventos.tsx').includes('useProgressiveList'));
  assert.ok(readSrc('pages/Conexoes/Conexoes.tsx').includes('useProgressiveList'));
  assert.ok(readSrc('pages/Home/components/RemindersBox.tsx').includes('useProgressiveList'));
  assert.ok(readSrc('pages/Home/components/ConnectionSuggestions.tsx').includes('useProgressiveList'));
  assert.ok(readSrc('pages/Notificacoes/Notificacoes.tsx').includes('useProgressiveList'));
  assert.ok(readSrc('pages/Pesquisas/components/ExploreResearchTab.tsx').includes('useProgressiveList'));
});

test('Contas excluídas legadas + gestão no CRM, pausa do carrossel fora da tela e Mural de Emblemas no Home', () => {
  const guards = readSrc('components/shared/SystemGuards.tsx');
  assert.ok(guards.includes('isOlderThanNewSignupWindow'));
  assert.ok(guards.includes('!isSignupOrOnboardingRoute || isOlderThanNewSignupWindow'));

  const usersAdmin = readSrc('pages/Admin/UsersAdmin.tsx');
  assert.ok(usersAdmin.includes('statusFilter'));
  assert.ok(usersAdmin.includes('handleRestoreDeletedUser'));
  assert.ok(usersAdmin.includes('RESTORE_USER_ACCOUNT'));

  const feed = readSrc('components/shared/SidebarFeed.tsx');
  assert.ok(feed.includes('isFeedVisible'));
  assert.ok(feed.includes('IntersectionObserver'));
  assert.ok(feed.includes('visibilitychange'));

  const home = readSrc('pages/Home/Home.tsx');
  assert.ok(home.includes('HomeBadgeWallBox'));

  const badgeWall = readSrc('pages/Home/components/HomeBadgeWallBox.tsx');
  assert.ok(badgeWall.includes('IntersectionObserver'));
  assert.ok(badgeWall.includes('BadgeSystemBox'));
  assert.ok(badgeWall.includes('Meu Mural'));
});

test('Documentos fantasmas de contas excluídas (fcmTokens sem identidade) nunca são recriados e são bloqueados em todo o app', () => {
  const pushSvc = readSrc('modules/notification/push.service.ts');
  assert.ok(pushSvc.includes('updateDoc(userDocRef'));
  assert.equal(pushSvc.includes("setDoc(\n        doc(db, 'users', userId)"), false);

  const guards = readSrc('components/shared/SystemGuards.tsx');
  assert.ok(guards.includes('isGhostProfile'));
  assert.ok(guards.includes('hasRealIdentityFields'));

  const connSvc = readSrc('modules/connection/connection.service.ts');
  assert.ok(connSvc.includes("getDoc(doc(db, \"users\", otherUid))"));
  assert.ok(connSvc.includes("name: 'Usuário Excluído'"));

  const usersAdmin = readSrc('pages/Admin/UsersAdmin.tsx');
  assert.ok(usersAdmin.includes('Usuário Excluído (Legado)'));
});

test('Avatar unificado (apenas foto enviada ou iniciais), exclusão reversível sem apagar dados e prévia de perfil em vidro claro', async () => {
  const { resolveUserAvatar, isAutoGeneratedAvatar, extractUserInitials } = await import(
    '../modules/user/avatar.utils.ts'
  );

  assert.equal(extractUserInitials('Moisés Alves'), 'MA');
  assert.equal(isAutoGeneratedAvatar('https://api.dicebear.com/7.x/avataaars/svg?seed=abc'), true);
  assert.equal(isAutoGeneratedAvatar('https://i.pravatar.cc/100?img=32'), true);
  assert.equal(isAutoGeneratedAvatar('https://firebasestorage.googleapis.com/v0/b/app/o/foto.jpg'), false);

  // Sem foto -> iniciais no estilo DiceBear Initials (quadrado + fundo variando)
  assert.ok(resolveUserAvatar('', 'Moisés Alves').startsWith('https://api.dicebear.com/7.x/initials/svg?seed='));
  // Com foto aleatória legada -> substitui por iniciais
  assert.ok(resolveUserAvatar('https://api.dicebear.com/7.x/avataaars/svg?seed=x', 'Ana Lima').startsWith('https://api.dicebear.com/7.x/initials/svg?seed='));
  // Com foto real -> preserva foto real
  assert.equal(
    resolveUserAvatar('https://firebasestorage.googleapis.com/v0/b/app/o/foto.jpg', 'Moisés Alves'),
    'https://firebasestorage.googleapis.com/v0/b/app/o/foto.jpg'
  );

  // Cadastro não gera mais avataaars
  const userSvc = readSrc('modules/user/user.service.ts');
  assert.equal(userSvc.includes('avataaars'), false);

  // Topbar não usa mais pravatar nem avataaars
  const topbar = readSrc('components/layout/Topbar.tsx');
  assert.equal(topbar.includes('pravatar'), false);
  assert.equal(topbar.includes('avataaars'), false);

  // Exclusão reversível preserva os dados originais (não sobrescreve fullName/photoURL)
  const usersAdmin = readSrc('pages/Admin/UsersAdmin.tsx');
  assert.equal(usersAdmin.includes("photoURL: '',"), false);

  // Prévia de perfil embaça sem escurecer o fundo
  const preview = readSrc('components/shared/ProfilePreviewModal.tsx');
  assert.equal(preview.includes('bg-slate-950/50'), false);
  assert.ok(preview.includes('backdrop-blur-xl saturate-150'));
});
