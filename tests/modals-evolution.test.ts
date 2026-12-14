import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  AD_SURFACES,
  resolvePlacementFromSurface,
  resolveSurfaceFromPlacement,
  validateCampaignPayload,
  getCampaignQualityWarnings,
  shouldDisplayCampaignNow,
  describeDeliveryAlgorithm,
  isCampaignEligible,
} from '../modules/admin/marketing.utils.ts';
import {
  resolveAuthProviderLabel,
  buildActorMetadata,
  computeFieldDiffs,
  createChangeHistoryEntry,
  appendChangeHistory,
} from '../modules/audit/change-history.utils.ts';

const ROOT = process.cwd();
const readSrc = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('ThothModalShell: abas acessíveis sem scroll vertical no desktop, rodapé fixo e aviso de alterações', () => {
  const src = readSrc('components/shared/ThothModalShell.tsx');
  assert.ok(src.includes('role="tablist"'));
  assert.ok(src.includes('role="tab"'));
  assert.ok(src.includes('aria-selected={isSelected}'));
  assert.ok(src.includes('overflow-y-hidden'));
  assert.ok(src.includes('sm:overflow-visible'));
  assert.ok(src.includes('Alterações não salvas'));
  assert.ok(src.includes('Descartar alterações'));
  assert.ok(src.includes('ArrowRight') && src.includes('ArrowLeft'));
});

test('Anúncios: separação entre Área (Superfície) e Apresentação (Padrão vs Overlay) com compatibilidade legada', () => {
  assert.equal(resolvePlacementFromSurface('home_feed', false), 'feed_sponsored');
  assert.equal(resolvePlacementFromSurface('home_feed', true), 'box_overlay_feed');
  assert.equal(resolvePlacementFromSurface('events_page', false), 'events_inline');
  assert.equal(resolvePlacementFromSurface('events_page', true), 'box_overlay_events');
  assert.equal(resolvePlacementFromSurface('disciplines_page', true), 'box_overlay_disciplines');

  assert.deepEqual(resolveSurfaceFromPlacement('box_overlay_feed'), {
    surfaceId: 'home_feed',
    isOverlay: true,
  });
  assert.deepEqual(resolveSurfaceFromPlacement('feed_sponsored'), {
    surfaceId: 'home_feed',
    isOverlay: false,
  });
  assert.ok(Object.keys(AD_SURFACES).length >= 12);
});

test('Anúncios: conteúdo criativo totalmente opcional (só imagem, só texto, sem CTA/selo, rascunho) + avisos não bloqueantes', () => {
  // Só imagem sem título nem descrição nem CTA -> 0 erros bloqueantes
  const imageOnlyErrors = validateCampaignPayload({
    name: 'Banner Só Imagem',
    headline: '',
    description: '',
    ctaLabel: '',
    destinationUrl: '',
    imageUrl: 'https://cdn.thoth.edu/banner.png',
    placement: 'home_banner',
    format: 'hero_banner',
    showHeadline: false,
    showDescription: false,
    showCta: false,
    showImage: true,
  });
  assert.equal(imageOnlyErrors.length, 0);

  // Rascunho vazio (apenas nome) -> 0 erros bloqueantes, mas gera aviso não bloqueante
  const draftErrors = validateCampaignPayload({
    name: 'Rascunho Inicial',
    placement: 'home_banner',
    format: 'hero_banner',
    status: 'draft',
  });
  assert.equal(draftErrors.length, 0);

  const warnings = getCampaignQualityWarnings({
    headline: '',
    description: '',
    imageUrl: '',
    showHeadline: true,
    showDescription: true,
    showImage: true,
    showCta: true,
  });
  assert.ok(warnings.length >= 2);
});

test('Anúncios: MarketingAdmin, PlatformAdSlot e BoxOverlayAd respeitam toggles opcionais e casca unificada', () => {
  const mktSrc = readSrc('pages/Admin/MarketingAdmin.tsx');
  assert.ok(mktSrc.includes('ThothModalShell'));
  assert.ok(mktSrc.includes('Salvar Rascunho'));
  assert.ok(mktSrc.includes('resolveSurfaceFromPlacement'));
  assert.ok(mktSrc.includes('showHeadline'));
  assert.ok(mktSrc.includes('showDescription'));
  assert.ok(mktSrc.includes('showCta'));
  assert.ok(mktSrc.includes('showImage'));

  const slotSrc = readSrc('components/shared/PlatformAdSlot.tsx');
  assert.ok(slotSrc.includes('showHeadline'));
  assert.ok(slotSrc.includes('showCta'));

  const overlaySrc = readSrc('components/shared/BoxOverlayAd.tsx');
  assert.ok(overlaySrc.includes('showHeadline'));
  assert.ok(overlaySrc.includes('showCta'));
});

test('Eventos: CreateEventModal usa ThothModalShell, suporta rascunho e alerta para evento publicado com inscritos', () => {
  const src = readSrc('pages/Eventos/components/CreateEventModal.tsx');
  assert.ok(src.includes('ThothModalShell'));
  assert.ok(src.includes('Salvar Rascunho'));
  assert.ok(src.includes('isEditingPublishedWithEnrollees'));
  assert.ok(src.includes('isDirty={isDirty}'));
});

test('Certificados: gestão de logos, nome/foto do participante opcionais, prévia A4 exata (297/210) e margem segura no PDF', () => {
  const issuerSrc = readSrc('pages/Eventos/components/CertificateIssuer.tsx');
  assert.ok(issuerSrc.includes('ThothModalShell'));
  assert.ok(issuerSrc.includes('handleLogoUpload'));
  assert.ok(issuerSrc.includes('handleMoveLogo'));
  assert.ok(issuerSrc.includes('showParticipantName'));
  assert.ok(issuerSrc.includes('showParticipantPhoto'));
  assert.ok(issuerSrc.includes('aspect-[297/210]'));
  assert.ok(issuerSrc.includes('aspect-[210/297]'));
  assert.ok(issuerSrc.includes('Guias de margem'));

  const pdfSrc = readSrc('modules/events/certificate.pdf.ts');
  assert.ok(pdfSrc.includes('visibleLogos'));
  assert.ok(pdfSrc.includes('showParticipantPhoto'));
  assert.ok(pdfSrc.includes('showParticipantName'));
  assert.ok(pdfSrc.includes('marginMm'));
});

test('Performance: cache compartilhado de anúncios impede bloqueio/concorrência no carregamento das caixas', () => {
  const cacheSrc = readSrc('modules/admin/ad-campaigns.cache.ts');
  assert.ok(cacheSrc.includes('getActiveAdCampaignsCached'));
  assert.ok(cacheSrc.includes('inFlightPromise'));

  const overlaySrc = readSrc('components/shared/BoxOverlayAd.tsx');
  assert.ok(overlaySrc.includes('getActiveAdCampaignsCached'));
  assert.ok(!overlaySrc.includes("filter: 'blur("));

  const slotSrc = readSrc('components/shared/PlatformAdSlot.tsx');
  assert.ok(slotSrc.includes('getActiveAdCampaignsCached'));

  const connHookSrc = readSrc('hooks/useConnectionSuggestions.ts');
  assert.ok(connHookSrc.includes('Promise.all'));
});

test('PostCard: selo de verificado aparece apenas no nome e não sobre a foto de perfil', () => {
  const postSrc = readSrc('components/shared/PostCard.tsx');
  assert.ok(postSrc.includes('BadgeCheck'));
  assert.equal(postSrc.includes('<CheckCircle size={8}'), false);
});

test('Revogação de certificado: suporta certificados legados (setDoc merge) e regras Firestore permitem criador/colaborador', () => {
  const issuerSrc = readSrc('pages/Eventos/components/CertificateIssuer.tsx');
  assert.ok(issuerSrc.includes("doc(db, 'certificateVerifications', p.existingCert.verificationCode)"));
  assert.ok(issuerSrc.includes('{ merge: true }'));
  assert.ok(issuerSrc.includes('ChangeHistoryPanel'));

  const rulesSrc = readSrc('firestore.rules');
  assert.ok(rulesSrc.includes('allow update: if isAdmin() || ('));
});

test('Histórico de alterações: registra autor, cargo/papel, tipo de login, ação e diffs em Eventos e Marketing', () => {
  assert.equal(resolveAuthProviderLabel([{ providerId: 'google.com' }]), 'Google');
  assert.equal(resolveAuthProviderLabel([{ providerId: 'password' }]), 'E-mail e Senha');

  const actor = buildActorMetadata(
    { uid: 'u1', email: 'admin@thoth.edu', providerData: [{ providerId: 'google.com' }] },
    { fullName: 'Moisés Alves', role: 'admin' }
  );
  assert.equal(actor.actorName, 'Moisés Alves');
  assert.equal(actor.actorRole, 'Administrador');
  assert.equal(actor.authProvider, 'Google');

  const diffs = computeFieldDiffs(
    { title: 'Evento A', status: 'draft' },
    { title: 'Evento B', status: 'published' },
    { title: 'Título', status: 'Status' }
  );
  assert.equal(diffs.length, 2);
  assert.equal(diffs[0].before, 'Evento A');
  assert.equal(diffs[0].after, 'Evento B');

  const entry = createChangeHistoryEntry({
    authUser: { uid: 'u1', displayName: 'Moisés', providerData: [{ providerId: 'password' }] },
    userProfile: { role: 'Professor' },
    action: 'Editou evento',
    summary: 'Atualizou título',
    changes: diffs,
  });
  const list = appendChangeHistory([], entry);
  assert.equal(list.length, 1);
  assert.equal(list[0].authProvider, 'E-mail e Senha');

  assert.ok(readSrc('pages/Eventos/components/CreateEventModal.tsx').includes('ChangeHistoryPanel'));
  assert.ok(readSrc('pages/Admin/MarketingAdmin.tsx').includes('ChangeHistoryPanel'));
});

test('Algoritmo de frequência de anúncios: sempre, cooldown, a cada N carregamentos, 1x/sessão, 1x/dia, até Xx/dia', () => {
  const now = new Date('2026-12-13T15:00:00Z').getTime();
  const todayKey = '2026-12-13';

  // always: sempre exibe mesmo após fechar
  assert.equal(
    shouldDisplayCampaignNow({ deliveryFrequency: 'always' }, { sessionDismissed: true, viewsToday: 10 }, now),
    true
  );

  // cooldown_minutes: bloqueia antes do intervalo e libera depois
  assert.equal(
    shouldDisplayCampaignNow(
      { deliveryFrequency: 'cooldown_minutes', cooldownMinutes: 15 },
      { lastDismissedAt: now - 5 * 60 * 1000 },
      now
    ),
    false
  );
  assert.equal(
    shouldDisplayCampaignNow(
      { deliveryFrequency: 'cooldown_minutes', cooldownMinutes: 15 },
      { lastDismissedAt: now - 16 * 60 * 1000 },
      now
    ),
    true
  );

  // every_n_loads: exibe no 1º (0) e 3º (2), pula 2º (1)
  assert.equal(shouldDisplayCampaignNow({ deliveryFrequency: 'every_n_loads', everyNLoads: 2 }, { loadCount: 0 }, now), true);
  assert.equal(shouldDisplayCampaignNow({ deliveryFrequency: 'every_n_loads', everyNLoads: 2 }, { loadCount: 1 }, now), false);
  assert.equal(shouldDisplayCampaignNow({ deliveryFrequency: 'every_n_loads', everyNLoads: 2 }, { loadCount: 2 }, now), true);

  // once_per_day e max_per_day
  assert.equal(
    shouldDisplayCampaignNow({ deliveryFrequency: 'once_per_day' }, { todayDateKey: todayKey, viewsToday: 1 }, now),
    false
  );
  assert.equal(
    shouldDisplayCampaignNow({ deliveryFrequency: 'once_per_day' }, { todayDateKey: '2026-12-12', viewsToday: 1 }, now),
    true
  );
  assert.equal(
    shouldDisplayCampaignNow({ deliveryFrequency: 'max_per_day', maxViewsPerDay: 3 }, { todayDateKey: todayKey, viewsToday: 2 }, now),
    true
  );
  assert.equal(
    shouldDisplayCampaignNow({ deliveryFrequency: 'max_per_day', maxViewsPerDay: 3 }, { todayDateKey: todayKey, viewsToday: 3 }, now),
    false
  );

  // Segmentação por usuário específico e exclusão
  const camp: any = {
    id: 'c1',
    status: 'active',
    placement: 'home_banner',
    priority: 8,
    targeting: { roles: ['all'], universities: [], courses: [], specificUsers: ['moises'], excludedUsers: ['bloqueado'] },
    schedule: {},
    budget: { totalBRL: 0 },
    impressions: 0,
    clicks: 0,
    createdAt: now,
  };
  assert.equal(isCampaignEligible(camp, 'home_banner', { username: '@moises' }, now), true);
  assert.equal(isCampaignEligible(camp, 'home_banner', { username: 'outro' }, now), false);
  assert.ok(describeDeliveryAlgorithm({ deliveryFrequency: 'cooldown_minutes', cooldownMinutes: 20, priority: 7, displayOrder: 1 }).includes('20 minuto'));
});

test('Unicidade e auto-reparo de @username: fallback em users, bloqueio de duplicatas e limpeza ao excluir conta', () => {
  const userSvcSrc = readSrc('modules/user/user.service.ts');
  assert.ok(userSvcSrc.includes('normalizeUsername'));
  assert.ok(userSvcSrc.includes('releaseUserIdentifiers'));
  assert.ok(userSvcSrc.includes('repairedAt'));
  assert.ok(userSvcSrc.includes('fallbackQueries'));

  const usersAdminSrc = readSrc('pages/Admin/UsersAdmin.tsx');
  assert.ok(usersAdminSrc.includes('UserService.releaseUserIdentifiers'));

  const rulesSrc = readSrc('firestore.rules');
  assert.ok(rulesSrc.includes('!exists(/databases/$(database)/documents/users/$(resource.data.uid))'));
});

test('Sidebar limpa (logo + nav + anúncio) e Modo Escuro/Área Gráfica/Painel Admin no menu do avatar + countdown por viewport', () => {
  const sidebarSrc = readSrc('components/layout/Sidebar.tsx');
  assert.ok(sidebarSrc.includes('placement="sidebar_card"'));
  assert.equal(sidebarSrc.includes('Painel Admin'), false);
  assert.equal(sidebarSrc.includes('Área Gráfica'), false);
  assert.equal(sidebarSrc.includes('Modo Escuro'), false);

  const headerSrc = readSrc('components/layout/UtilityHeader.tsx');
  assert.ok(headerSrc.includes('Modo Escuro'));
  assert.ok(headerSrc.includes('Área Gráfica'));
  assert.ok(headerSrc.includes('Painel Admin'));

  const topbarSrc = readSrc('components/layout/Topbar.tsx');
  assert.ok(topbarSrc.includes('showPrinterAccess'));
  assert.ok(topbarSrc.includes('showAdminAccess'));

  const overlaySrc = readSrc('components/shared/BoxOverlayAd.tsx');
  assert.ok(overlaySrc.includes('IntersectionObserver'));
  assert.ok(overlaySrc.includes('hasEnteredViewport'));
});
