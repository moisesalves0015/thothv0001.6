import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_ACADEMIC_CATALOG,
  getActiveCourses,
  getActiveUniversities,
  getInterestsForCourse,
  normalizeAcademicCatalog,
  slugifyAcademicId,
} from '../modules/academic/academic-catalog.utils.ts';

const root = process.cwd();
const readRepoFile = (relPath: string) => fs.readFileSync(path.join(root, relPath), 'utf8');

test('Catálogo Acadêmico: UERJ ativa por padrão, lista inicial de cursos e interesses específicos por curso', () => {
  const activeUnivs = getActiveUniversities(DEFAULT_ACADEMIC_CATALOG);
  assert.equal(activeUnivs.length, 1);
  assert.equal(activeUnivs[0].acronym, 'UERJ');

  const activeCourses = getActiveCourses(DEFAULT_ACADEMIC_CATALOG);
  assert.ok(activeCourses.length >= 20, 'Deve conter lista inicial rica de cursos da UERJ');

  const medInterests = getInterestsForCourse(DEFAULT_ACADEMIC_CATALOG, 'Medicina');
  const compInterests = getInterestsForCourse(DEFAULT_ACADEMIC_CATALOG, 'Ciência da Computação');
  assert.ok(medInterests.includes('Clínica Médica'));
  assert.ok(!medInterests.includes('Desenvolvimento Web'), 'Medicina não deve mostrar interesses de Computação');
  assert.ok(compInterests.includes('Inteligência Artificial'));
  assert.ok(!compInterests.includes('Clínica Médica'), 'Computação não deve mostrar interesses de Medicina');

  assert.equal(slugifyAcademicId('Ciências Biológicas'), 'ciencias-biologicas');
  const normalized = normalizeAcademicCatalog({ universities: [], courses: [] });
  assert.equal(normalized.universities[0].acronym, 'UERJ');
});

test('Auth & Onboarding modernizados: Login com Esqueci Senha, Signup com UERJ do catálogo e Onboarding com interesses por curso + novos interesses', () => {
  const loginSrc = readRepoFile('pages/Auth/Login.tsx');
  assert.ok(loginSrc.includes('sendPasswordResetEmail'), 'Login deve incluir fluxo real de Esqueci minha senha');
  assert.ok(loginSrc.includes('Esqueci minha senha'));
  assert.ok(loginSrc.includes('text-[16px]'));

  const signupSrc = readRepoFile('pages/Auth/Signup.tsx');
  assert.ok(signupSrc.includes('AcademicCatalogService'), 'Signup deve ler universidades do Catálogo Acadêmico no Firestore');
  assert.ok(signupSrc.includes('text-[16px]'));

  const onboardingSrc = readRepoFile('pages/Auth/Onboarding.tsx');
  assert.ok(onboardingSrc.includes('AcademicCatalogService'), 'Onboarding deve ler cursos e interesses do Catálogo Acadêmico');
  assert.ok(onboardingSrc.includes('getInterestsForCourse'), 'Onboarding deve exibir apenas interesses do curso selecionado');
  assert.ok(onboardingSrc.includes('handleAddCustomInterest'), 'Onboarding deve permitir digitar e adicionar novos interesses');
  assert.ok(onboardingSrc.includes('text-[16px]'));
});

test('CRM Catálogo Acadêmico, seed @moises, caixas do Perfil sem divisórias e inputs >= 16px globais', () => {
  const adminPortalSrc = readRepoFile('pages/Admin/AdminPortal.tsx');
  assert.ok(adminPortalSrc.includes('catalogo-academico'), 'AdminPortal deve expor rota catalogo-academico');
  assert.ok(adminPortalSrc.includes('AcademicCatalogAdmin'));

  const catalogAdminSrc = readRepoFile('pages/Admin/AcademicCatalogAdmin.tsx');
  assert.ok(catalogAdminSrc.includes('Injetar Catálogo UERJ'));
  assert.ok(catalogAdminSrc.includes('MOISES_DEMO_PROFILE_PAYLOAD'));
  assert.ok(catalogAdminSrc.includes('Popular @moises'));

  const profileSrc = readRepoFile('pages/Profile/Profile.tsx');
  assert.ok(!profileSrc.includes('border-b border-slate-200/60'), 'Cabeçalhos das caixas do Perfil não devem ter linha divisória');

  const badgeBoxSrc = readRepoFile('components/shared/BadgeSystemBox.tsx');
  assert.ok(!badgeBoxSrc.includes('border-b border-slate-200/60'), 'Mural de Emblemas não deve ter linha divisória no cabeçalho');
  assert.ok(!badgeBoxSrc.includes('Mural de Ativos'), 'Não deve exibir termo "Mural de Ativos"');
  assert.ok(badgeBoxSrc.includes('isMobile && isOwner && Boolean(draggingId)'), 'Linha "Limite de Quadro" só deve aparecer durante o arraste no mobile');

  const homeBadgeSrc = readRepoFile('pages/Home/components/HomeBadgeWallBox.tsx');
  assert.ok(!homeBadgeSrc.includes('Mural de Ativos'), 'HomeBadgeWallBox deve usar "Emblemas" em vez de "Mural de Ativos"');

  const creatorSrc = readRepoFile('pages/Badges/BadgeCreator.tsx');
  assert.ok(creatorSrc.includes('Fábrica de Emblemas'), 'BadgeCreator deve usar "Fábrica de Emblemas"');
  assert.ok(!creatorSrc.includes('Fábrica de Ativos'), 'BadgeCreator não deve usar "Fábrica de Ativos"');

  const onboardingSrc = readRepoFile('pages/Auth/Onboarding.tsx');
  assert.ok(onboardingSrc.includes('bg-transparent'), 'Onboarding não deve ter fundo sólido');
  assert.ok(onboardingSrc.includes('PointingHandCue'), 'Onboarding deve incluir tutorial animado com mãozinha apontando');

  const cssSrc = readRepoFile('index.css');
  assert.ok(cssSrc.includes('font-size: 16px !important;'), 'Todos os inputs/textareas/selects devem ter mínimo de 16px');
});
