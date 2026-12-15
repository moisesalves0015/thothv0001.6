import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  AD_PLACEMENTS_CONFIG,
  AD_FORMATS_CONFIG,
  isValidPlacement,
  isFormatCompatibleWithPlacement,
  resolveAdFormat,
  validateAdUrl,
  validateCampaignPayload,
} from '../modules/admin/marketing.utils.ts';

const ROOT = process.cwd();
const readSrc = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('Ads Studio: placements centralizados e compatibilidade placement x formato', () => {
  assert.equal(isValidPlacement('home_banner'), true);
  assert.equal(isValidPlacement('feed_sponsored'), true);
  assert.equal(isValidPlacement('connections_inline'), true);
  assert.equal(isValidPlacement('placement_inexistente'), false);

  assert.equal(isFormatCompatibleWithPlacement('feed_sponsored', 'native_feed'), true);
  assert.equal(isFormatCompatibleWithPlacement('sidebar_card', 'native_feed'), false);
  assert.equal(isFormatCompatibleWithPlacement('global_bar', 'video_card'), false);
  assert.ok(Object.keys(AD_PLACEMENTS_CONFIG).length >= 10);
  assert.ok(Object.keys(AD_FORMATS_CONFIG).length >= 9);
});

test('Ads Studio: fallback seguro para campanhas legadas sem campo format', () => {
  assert.equal(resolveAdFormat({ placement: 'home_banner' }), 'hero_banner');
  assert.equal(resolveAdFormat({ placement: 'feed_sponsored' }), 'native_feed');
  assert.equal(resolveAdFormat({ placement: 'sidebar_card' }), 'sidebar_card');
  assert.equal(
    resolveAdFormat({ placement: 'feed_sponsored', videoUrl: 'https://cdn.thoth.edu/ad.mp4' }),
    'video_card'
  );
  // Formato incompatível cai no default do placement
  assert.equal(
    resolveAdFormat({ placement: 'global_bar', format: 'video_card' }),
    'compact_banner'
  );
});

test('Ads Studio: validação de URLs bloqueia XSS (javascript:, data:, vbscript:)', () => {
  assert.equal(validateAdUrl('https://thoth.edu/curso'), true);
  assert.equal(validateAdUrl('/disciplinas'), true);
  assert.equal(validateAdUrl('javascript:alert(1)'), false);
  assert.equal(validateAdUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(validateAdUrl('vbscript:msgbox(1)'), false);
});

test('Ads Studio: validateCampaignPayload detecta erros de conteúdo, formato, vídeo e agenda', () => {
  const errors = validateCampaignPayload({
    name: '',
    headline: '',
    destinationUrl: 'javascript:alert(1)',
    placement: 'global_bar',
    format: 'video_card',
    videoUrl: 'https://cdn.thoth.edu/v.mp4',
    startAt: 2000,
    endAt: 1000,
  });
  assert.ok(errors.length >= 4);

  const valid = validateCampaignPayload({
    name: 'Campanha Simpósio 2026',
    headline: 'Inscreva-se no Simpósio Acadêmico',
    description: 'Participe das palestras e garanta certificado.',
    destinationUrl: '/eventos',
    placement: 'feed_sponsored',
    format: 'native_feed',
    startAt: 1000,
    endAt: 5000,
  });
  assert.equal(valid.length, 0);
});

test('FeedNativeAdCard e PlatformAdSlot: nativo no feed, vídeo silencioso, pausa fora da tela e dispensa', () => {
  const nativeSrc = readSrc('components/shared/FeedNativeAdCard.tsx');
  assert.ok(nativeSrc.includes('Patrocinado'));
  assert.ok(nativeSrc.includes('IntersectionObserver'));
  assert.ok(nativeSrc.includes('prefers-reduced-motion'));
  assert.ok(nativeSrc.includes('muted={muted}'));

  const slotSrc = readSrc('components/shared/PlatformAdSlot.tsx');
  assert.ok(slotSrc.includes('FeedNativeAdCard'));
  assert.ok(slotSrc.includes('resolveAdFormat'));
  assert.ok(slotSrc.includes('dismissals'));
});

test('Conexões: 3 caixas horizontais no padrão Home (sem botões duplicados fora do card, sem excluídos/suspensos) + anúncios', () => {
  const src = readSrc('pages/Conexoes/Conexoes.tsx');
  assert.ok(src.includes('Solicitações Recebidas'));
  assert.ok(src.includes('Minhas Conexões'));
  assert.ok(src.includes('Sugestões'));
  assert.ok(src.includes('Convites Enviados'));
  assert.ok(src.includes('overflow-x-auto'));
  assert.ok(src.includes('isActiveAccountAuthor'));
  assert.ok(src.includes('initialCount: 4'));
  assert.equal(src.includes('FilterBar'), false, 'Busca interna removida — busca fica no UtilityHeader');
  assert.equal(src.includes('Cancelar convite'), false, 'Sem botões duplicados fora do ConnectionCard');
  assert.ok(src.includes('placement="connections_inline"'));
  assert.ok(src.includes('box_overlay_connections'));
});

test('Notificações: lista única de alertas com skeleton, filtros e marcar todas como lidas', () => {
  const src = readSrc('pages/Notificacoes/Notificacoes.tsx');
  assert.ok(src.includes('handleMarkAllRead'));
  assert.ok(src.includes('Marcar todas como lidas'));
  assert.ok(src.includes('animate-pulse'));
  assert.ok(src.includes('filteredNotifs'));
});

test('Ads Studio: upload do dispositivo, ordem, modo imagem pura e slots montados na Sidebar, Home e Disciplinas', () => {
  const mktSrc = readSrc('pages/Admin/MarketingAdmin.tsx');
  assert.ok(mktSrc.includes('handleImageUpload'));
  assert.ok(mktSrc.includes('displayOrder'));
  assert.ok(mktSrc.includes('imageOnly'));

  const sidebarSrc = readSrc('components/layout/Sidebar.tsx');
  assert.ok(sidebarSrc.includes('placement="sidebar_card"'));

  const homeSrc = readSrc('pages/Home/Home.tsx');
  assert.ok(homeSrc.includes('placement="home_banner"'));
  assert.ok(homeSrc.includes('placement="home_between_feed_suggestions"'));
  assert.ok(homeSrc.includes('placement="home_between_suggestions_events"'));

  const discSrc = readSrc('pages/Disciplinas/Disciplinas.tsx');
  assert.ok(discSrc.includes('placement="discipline_inline"'));
  assert.ok(discSrc.includes('placement="box_overlay_disciplines"'));
});

test('BoxOverlayAd (Takeover de Caixa com contagem -> X), controle de bordas/margens e Firestore rules dismissals', () => {
  assert.equal(isValidPlacement('box_overlay_feed'), true);
  assert.equal(isValidPlacement('box_overlay_events'), true);
  assert.equal(isFormatCompatibleWithPlacement('box_overlay_feed', 'box_takeover'), true);

  const overlaySrc = readSrc('components/shared/BoxOverlayAd.tsx');
  assert.ok(overlaySrc.includes('countdownSeconds'));
  assert.ok(overlaySrc.includes('canCloseNow'));
  assert.ok(overlaySrc.includes('strokeDashoffset'));

  const slotSrc = readSrc('components/shared/PlatformAdSlot.tsx');
  assert.ok(slotSrc.includes("effBorderRadius === 'none'"));
  assert.ok(slotSrc.includes('campaign.mobileStyle'));
  assert.ok(slotSrc.includes('campaign.desktopStyle'));
  assert.ok(slotSrc.includes('marginYClass'));
  assert.ok(slotSrc.includes('fullBleedClass'));

  const mktSrc = readSrc('pages/Admin/MarketingAdmin.tsx');
  assert.ok(mktSrc.includes('3. Estilo (PC / Celular)'));
  assert.ok(mktSrc.includes('PC (Desktop)'));
  assert.ok(mktSrc.includes('Celular (Mobile)'));

  const feedSrc = readSrc('components/shared/SidebarFeed.tsx');
  assert.ok(feedSrc.includes('placement="box_overlay_feed"'));

  const rulesSrc = readSrc('firestore.rules');
  assert.ok(rulesSrc.includes("hasOnly(['impressions', 'clicks', 'dismissals'])"));
});
