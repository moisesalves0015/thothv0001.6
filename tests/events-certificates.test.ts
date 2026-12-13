import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  resolveCertificateName,
  buildCertificateVerificationCode,
  sanitizeCertificateText,
  validateEventAssetFile,
  validateEventForm,
  getEventRegistrationState,
  canManageEvent,
} from '../modules/events/event-certificate.utils.ts';
import { computeAdaptiveThreshold } from '../modules/events/signature-processor.ts';

const ROOT = process.cwd();
const readSrc = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('Certificados: resolveCertificateName prioriza certificateName do onboarding com fallback explícito', () => {
  const fromOnboarding = resolveCertificateName({
    uid: 'u1',
    certificateName: 'Maria Clara Souza',
    fullName: 'Maria Souza',
  });
  assert.equal(fromOnboarding.printedName, 'Maria Clara Souza');
  assert.equal(fromOnboarding.source, 'certificateName');
  assert.equal(fromOnboarding.needsReview, false);

  const fallbackFull = resolveCertificateName({
    uid: 'u2',
    fullName: 'João Pedro Lima',
  });
  assert.equal(fallbackFull.printedName, 'João Pedro Lima');
  assert.equal(fallbackFull.source, 'fullName');
  assert.equal(fallbackFull.needsReview, true);

  const fallbackEmpty = resolveCertificateName({ uid: 'u3' });
  assert.equal(fallbackEmpty.source, 'fallback');
  assert.equal(fallbackEmpty.needsReview, true);
});

test('Certificados: código de verificação único e sanitização anti-XSS', () => {
  const code = buildCertificateVerificationCode('evt123456', 'usr987654');
  assert.ok(code.startsWith('THOTH-EVT123-USR987-'));

  const clean = sanitizeCertificateText('<script>alert(1)</script>Simpósio de IA');
  assert.equal(clean.includes('<script>'), false);
  assert.ok(clean.includes('Simpósio de IA'));
});

test('Eventos: validação de capa (MIME/tamanho) e formulário de criação/edição', () => {
  assert.equal(validateEventAssetFile({ type: 'image/png', size: 1024, name: 'capa.png' }), null);
  assert.ok(validateEventAssetFile({ type: 'application/x-msdownload', size: 1024, name: 'a.exe' }));
  assert.ok(validateEventAssetFile({ type: 'image/jpeg', size: 8 * 1024 * 1024, name: 'big.jpg' }));

  const errs = validateEventForm({
    title: 'A',
    date: '',
    time: '',
    modality: 'presencial',
    location: '',
    accessLink: 'javascript:alert(1)',
    maxParticipants: '0',
  });
  assert.ok(errs.title);
  assert.ok(errs.date);
  assert.ok(errs.time);
  assert.ok(errs.location);

  const okErrs = validateEventForm({
    title: 'Workshop de Engenharia',
    date: '2026-12-20',
    time: '14:00',
    modality: 'hibrido',
    location: 'Auditório Central',
    accessLink: 'https://meet.google.com/abc-defg-hij',
    maxParticipants: '100',
    workloadHours: 6,
  });
  assert.equal(Object.keys(okErrs).length, 0);
});

test('Eventos: estados de inscrição (lotado, cancelado, inscrito, aberto) e permissões de gestão', () => {
  assert.equal(
    getEventRegistrationState({ participants: ['u1'], maxParticipants: 1, userId: 'u2' }),
    'full'
  );
  assert.equal(
    getEventRegistrationState({ participants: ['u1'], maxParticipants: 10, userId: 'u1' }),
    'enrolled'
  );
  assert.equal(
    getEventRegistrationState({ participants: [], status: 'cancelled', userId: 'u2' }),
    'cancelled'
  );
  assert.equal(
    getEventRegistrationState({ participants: ['u1'], maxParticipants: 10, userId: 'u2' }),
    'open'
  );

  assert.equal(canManageEvent({ creatorId: 'c1', collaborators: ['c2'] }, 'c1'), true);
  assert.equal(canManageEvent({ creatorId: 'c1', collaborators: ['c2'] }, 'c2'), true);
  assert.equal(canManageEvent({ creatorId: 'c1' }, 'u9', 'Admin'), true);
  assert.equal(canManageEvent({ creatorId: 'c1' }, 'u9', 'Estudante'), false);
});

test('Eventos & Certificados: padrão visual Home, PDF real, editor visual e regras Firestore endurecidas', () => {
  const eventosSrc = readSrc('pages/Eventos/Eventos.tsx');
  assert.ok(eventosSrc.includes('liquid-glass rounded-[24px]'));
  assert.ok(eventosSrc.includes('placement="events_inline"'));
  assert.ok(eventosSrc.includes('certificateVerifications'));

  const issuerSrc = readSrc('pages/Eventos/components/CertificateIssuer.tsx');
  assert.ok(issuerSrc.includes('generateCertificatePdfBlob'));
  assert.ok(issuerSrc.includes('resolveCertificateName'));
  assert.ok(issuerSrc.includes('Editor Visual do Modelo'));
  assert.ok(issuerSrc.includes('handleRevokeCertificate'));

  const rulesSrc = readSrc('firestore.rules');
  assert.ok(rulesSrc.includes('match /certificateVerifications/{code}'));
  assert.ok(rulesSrc.includes('resource.data.creatorId == request.auth.uid'));
});

test('Assinatura por foto (computeAdaptiveThreshold), carrossel de destaques e remoção de Sparkles', () => {
  // Papel claro (~240) + traço escuro (~30) -> limiar deve ficar entre 95 e 225
  const sample = new Uint8Array([240, 242, 238, 245, 241, 30, 35, 28, 240, 244]);
  const threshold = computeAdaptiveThreshold(sample);
  assert.ok(threshold >= 95 && threshold <= 225);

  const eventosSrc = readSrc('pages/Eventos/Eventos.tsx');
  assert.ok(eventosSrc.includes('featuredEvents'));
  assert.ok(eventosSrc.includes('role="tablist"'));
  assert.ok(!eventosSrc.includes('Sparkles'));

  const createSrc = readSrc('pages/Eventos/components/CreateEventModal.tsx');
  assert.ok(createSrc.includes('handleSearchThothUsers'));
  assert.ok(createSrc.includes('organizersList'));
  assert.ok(createSrc.includes('speakersList'));
  assert.ok(!createSrc.includes('Sparkles'));

  const issuerSrc = readSrc('pages/Eventos/components/CertificateIssuer.tsx');
  assert.ok(issuerSrc.includes('processSignatureImageFile'));
  assert.ok(issuerSrc.includes('handleSignaturePhotoUpload'));
  assert.ok(issuerSrc.includes('signatories'));
});

test('Centralização global de pop-ups com Sidebar, abas em CreateEventModal e certificado vibrante 3D', () => {
  const sidebarSrc = readSrc('components/layout/Sidebar.tsx');
  assert.ok(sidebarSrc.includes('--active-sidebar-offset'));

  const cssSrc = readSrc('index.css');
  assert.ok(cssSrc.includes('--active-sidebar-offset'));
  assert.ok(cssSrc.includes('.fixed.inset-0.flex.justify-center'));

  const createSrc = readSrc('pages/Eventos/components/CreateEventModal.tsx');
  assert.ok(createSrc.includes('1. Capa & Identidade'));
  assert.ok(createSrc.includes('2. Modalidade & Local'));
  assert.ok(createSrc.includes('3. Programação & Equipe'));
  assert.ok(createSrc.includes('4. Certificado'));

  const pdfSrc = readSrc('modules/events/certificate.pdf.ts');
  assert.ok(pdfSrc.includes('thoth_vibrant'));
  assert.ok(pdfSrc.includes('textWithLink'));

  const issuerSrc = readSrc('pages/Eventos/components/CertificateIssuer.tsx');
  assert.ok(issuerSrc.includes('showMemberPhotos'));
  assert.ok(issuerSrc.includes('showPlatformLink'));
});
