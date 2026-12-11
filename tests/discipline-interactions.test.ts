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
