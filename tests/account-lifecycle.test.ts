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
  assert.ok(usersAdmin.includes("fullName: 'Usuário Excluído'"));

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
