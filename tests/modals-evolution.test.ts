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
} from '../modules/admin/marketing.utils.ts';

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
