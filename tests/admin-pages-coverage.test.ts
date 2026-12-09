import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const readPage = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('Página AdminPortal: roteamento aninhado real + proteção RBAC Admin/Moderador', () => {
  const src = readPage('pages/Admin/AdminPortal.tsx');
  for (const slug of [
    'monitoramento',
    'moderacao',
    'usuarios',
    'notificacoes',
    'posts',
    'disciplinas',
    'eventos',
    'pesquisas',
    'emblemas',
    'graficas',
    'marketing',
    'configuracoes',
    'governanca',
    'auditoria',
  ]) {
    assert.ok(src.includes(`'${slug}'`), `AdminPortal deve rotear sub-rota ${slug}`);
  }
  assert.ok(src.includes('<Routes>'));
  assert.ok(src.includes("allowedRoles={['admin']}"));
  assert.ok(src.includes('NotificationsAdmin'));
  assert.ok(src.includes('signOut'));
  assert.ok(src.includes('toggleTheme'));
});

test('Página UsersAdmin: padronização CRM + ações verificar, suspender, editar, excluir e CSV', () => {
  const src = readPage('pages/Admin/UsersAdmin.tsx');
  assert.ok(src.includes('handleToggleUserFlag'));
  assert.ok(src.includes('handleEditUser'));
  assert.ok(src.includes('handleSaveEdit'));
  assert.ok(src.includes('handleDeleteUser'));
  assert.ok(src.includes('handleExportUsersCsv'));
  assert.equal(src.includes('rounded-[40px]'), false, 'Modais antigos rounded-[40px] removidos');
});

test('Página PrinterStationsAdmin: padronização CRM + CRUD, segurança, status e CSV', () => {
  const src = readPage('pages/Admin/PrinterStationsAdmin.tsx');
  assert.ok(src.includes('handleSaveShop'));
  assert.ok(src.includes('handleDeleteShop'));
  assert.ok(src.includes('handleToggleStatus'));
  assert.ok(src.includes('handleRegenerateCode'));
  assert.ok(src.includes('handleExportStationsCsv'));
  assert.equal(src.includes('border-b-4'), false, 'Cards antigos border-b-4 removidos');
});

test('Página OrdersAdmin: KPIs, filtro, atualização de status, arquivamento, CSV e código mascarado', () => {
  const src = readPage('pages/Admin/OrdersAdmin.tsx');
  assert.ok(src.includes('handleStatusChange'));
  assert.ok(src.includes('handleToggleArchive'));
  assert.ok(src.includes('handleExportCsv'));
  assert.ok(src.includes('maskPickupCode'));
});

test('Página ModerationAdmin: fila de denúncias + moderação direta por ID + audit log', () => {
  const src = readPage('pages/Admin/ModerationAdmin.tsx');
  assert.ok(src.includes('loadReports'));
  assert.ok(src.includes('handleResolveReport'));
  assert.ok(src.includes('handleDirectLookup'));
  assert.ok(src.includes('handleToggleUserFlag'));
  assert.ok(src.includes('handleDeleteDirectTarget'));
  assert.ok(src.includes('AdminService.logAction'));
});

test('Página SystemConfigAdmin: manutenção, broadcast, feature flags, anti-spam e branding', () => {
  const src = readPage('pages/Admin/SystemConfigAdmin.tsx');
  assert.ok(src.includes('maintenanceMode'));
  assert.ok(src.includes('announcement'));
  assert.ok(src.includes('featureFlags'));
  assert.ok(src.includes('maxPostsPerHour'));
  assert.ok(src.includes('autoHideReportThreshold'));
  assert.ok(src.includes('allowedEmailDomains'));
  assert.ok(src.includes('blockedKeywords'));
  assert.ok(src.includes('supportEmail'));
  assert.ok(src.includes('AdminService.savePlatformConfig'));
});

test('Página MarketingAdmin: CRUD, prévia ao vivo, duplicação, play/pause, targeting e CSV', () => {
  const src = readPage('pages/Admin/MarketingAdmin.tsx');
  assert.ok(src.includes('handleSaveCampaign'));
  assert.ok(src.includes('handleTogglePlayPause'));
  assert.ok(src.includes('handleDuplicate'));
  assert.ok(src.includes('handleDelete'));
  assert.ok(src.includes('handleExportCsv'));
  assert.ok(src.includes('Prévia ao Vivo'));
  assert.ok(src.includes('home_banner'));
  assert.ok(src.includes('feed_sponsored'));
});

test('Página GovernanceAdmin: matriz RBAC, fluxo de auditoria, diagnóstico e CSV', () => {
  const src = readPage('pages/Admin/GovernanceAdmin.tsx');
  assert.ok(src.includes('handleExportAuditCsv'));
  assert.ok(src.includes('SuperDiagnostic'));
  assert.ok(src.includes('Matriz de Permissões'));
});

test('Integração Usuário Final: Modo Manutenção, Aviso Global, Conta Suspensa, Selo Verificado e Flags de Cadastro', () => {
  const appSrc = readPage('App.tsx');
  assert.ok(appSrc.includes('SystemConfigProvider'));
  assert.ok(appSrc.includes('SystemAccessGuard'));
  assert.ok(appSrc.includes('GlobalAnnouncementBanner'));

  const guardsSrc = readPage('components/shared/SystemGuards.tsx');
  assert.ok(guardsSrc.includes('config.maintenanceMode'));
  assert.ok(guardsSrc.includes('userProfile?.suspended === true'));
  assert.ok(guardsSrc.includes('config.announcement.enabled'));

  const profileSidebarSrc = readPage('pages/Profile/ProfileSidebar.tsx');
  assert.ok(profileSidebarSrc.includes('BadgeCheck'));
  assert.ok(profileSidebarSrc.includes('profileData.verified'));

  const postCardSrc = readPage('components/shared/PostCard.tsx');
  assert.ok(postCardSrc.includes('BadgeCheck'));

  const signupSrc = readPage('pages/Auth/Signup.tsx');
  assert.ok(signupSrc.includes('allowNewSignups'));
  assert.ok(signupSrc.includes('allowedEmailDomains'));
});
