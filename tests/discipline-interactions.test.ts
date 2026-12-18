import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  calculateMoodDistribution,
  filterVisibleFaqs,
} from '../modules/discipline/discipline-interaction.utils.ts';

const ROOT = process.cwd();
const readSrc = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('Termômetro Semanal: calculateMoodDistribution calcula porcentagens e total corretamente', () => {
  const empty = calculateMoodDistribution([]);
  assert.equal(empty.total, 0);
  assert.equal(empty.items.happy.percentage, 0);

  const dist = calculateMoodDistribution([
    { userId: 'u1', mood: 'happy' },
    { userId: 'u2', mood: 'happy' },
    { userId: 'u3', mood: 'neutral' },
    { userId: 'u4', mood: 'frustrated' },
  ]);
  assert.equal(dist.total, 4);
  assert.equal(dist.items.happy.count, 2);
  assert.equal(dist.items.happy.percentage, 50);
  assert.equal(dist.items.neutral.percentage, 25);
  assert.equal(dist.items.unmotivated.percentage, 0);
  assert.equal(dist.items.frustrated.percentage, 25);
});

test('FAQ Interativo: filterVisibleFaqs respeita visibilidade pública, privada e pendente por papel', () => {
  const faqs = [
    { id: '1', question: 'Legada?', answer: 'Sim' },
    { id: '2', question: 'Pública?', answer: 'Sim', isPublic: true, status: 'answered' as const },
    { id: '3', question: 'Privada u1?', answer: 'Só u1', isPublic: false, status: 'answered' as const, askedByUid: 'u1' },
    { id: '4', question: 'Pendente u2?', answer: '', isPublic: false, status: 'pending' as const, askedByUid: 'u2' },
  ];

  // Professor vê todas
  assert.equal(filterVisibleFaqs(faqs, 'prof', true).length, 4);

  // Aluno u1 vê legada + pública + sua privada (3)
  const u1Ids = filterVisibleFaqs(faqs, 'u1', false).map((f) => f.id);
  assert.deepEqual(u1Ids, ['1', '2', '3']);

  // Aluno u3 vê apenas legada + pública (2)
  const u3Ids = filterVisibleFaqs(faqs, 'u3', false).map((f) => f.id);
  assert.deepEqual(u3Ids, ['1', '2']);
});

test('SubjectDetail e DisciplineAnnouncementsBox: notas privadas, comentários, reações, termômetro prof e FAQ', () => {
  const subjectSrc = readSrc('pages/Disciplinas/SubjectDetail.tsx');
  assert.ok(subjectSrc.includes('calculateMoodDistribution'));
  assert.ok(subjectSrc.includes('filterVisibleFaqs'));
  assert.ok(subjectSrc.includes('Visível para todos'));
  assert.ok(subjectSrc.includes('ItemInteractionDrawer'));

  const annSrc = readSrc('pages/Disciplinas/components/DisciplineAnnouncementsBox.tsx');
  assert.ok(annSrc.includes('toggleAnnouncementReaction'));
  assert.ok(annSrc.includes('Responder / Nota'));
  assert.ok(annSrc.includes('Compartilhar'));
});

test('SidebarFeed e PostCard: carrossel automático sincronizado com deslize manual, barra dentro do card e abertura de fotos', () => {
  const feedSrc = readSrc('components/shared/SidebarFeed.tsx');
  assert.ok(!feedSrc.includes('triggerPeek'), 'Efeito espiadinha deve ser removido');
  assert.ok(feedSrc.includes('autoPlayProgress'));
  assert.ok(feedSrc.includes('handleManualScroll'));
  assert.ok(feedSrc.includes('onPointerDown'));

  const postCardSrc = readSrc('components/shared/PostCard.tsx');
  assert.ok(postCardSrc.includes('showAutoPlayBar'));
  assert.ok(postCardSrc.includes('h-[3.5px]'));
  assert.ok(postCardSrc.includes('cursor-zoom-in'));
});

test('ItemInteractionDrawer e SubjectDetail: organização secundária rica do aluno', () => {
  const drawerSrc = readSrc('pages/Disciplinas/components/ItemInteractionDrawer.tsx');
  assert.ok(drawerSrc.includes('Para a Turma'));
  assert.ok(drawerSrc.includes('Só para mim'));
  assert.ok(drawerSrc.includes('STUDY_STATUS_OPTIONS'));
  assert.ok(drawerSrc.includes('QUICK_TAGS'));

  const subjectSrc = readSrc('pages/Disciplinas/SubjectDetail.tsx');
  assert.ok(subjectSrc.includes('DisciplineSocialCard'));
  assert.ok(subjectSrc.toLowerCase().includes('fichamento'));
});

test('UnifiedScheduler: carrossel de dias centralizado em hoje no mobile e grid preservado no desktop', () => {
  const src = readSrc('pages/Disciplinas/components/UnifiedScheduler.tsx');
  assert.ok(src.includes('WEEKDAY_SHORT'));
  assert.ok(src.includes('mobileCarouselRef'));
  assert.ok(src.includes('md:hidden flex items-center'));
  assert.ok(src.includes('hidden md:grid grid-cols-7'));
});

test('Ads Studio e PlatformAdSlot: suporte a fullBleed sem bordas, dismissible opcional, showBadge e imageHeight', () => {
  const slotSrc = readSrc('components/shared/PlatformAdSlot.tsx');
  assert.ok(slotSrc.includes('campaign.fullBleed'));
  assert.ok(slotSrc.includes('campaign.dismissible !== false'));
  assert.ok(slotSrc.includes('campaign.showBadge !== false'));

  const mktSrc = readSrc('pages/Admin/MarketingAdmin.tsx');
  assert.ok(mktSrc.includes('fullBleed'));
  assert.ok(mktSrc.includes('dismissible'));
  assert.ok(mktSrc.includes('imageHeight'));
});
