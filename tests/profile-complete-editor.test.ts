import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_PROFILE_PRIVACY,
  canViewerAccessProfile,
  canViewerSeeProfileSection,
  resolveProfilePrivacy,
  resolvePublicProfileRole,
  sanitizeExternalUrl,
} from '../modules/user/profile.utils.ts';

const root = process.cwd();
const readRepoFile = (relPath: string) => fs.readFileSync(path.join(root, relPath), 'utf8');

test('Perfil Privacidade: aplica corretamente Público, Somente Conexões e Privado', () => {
  const pub = resolveProfilePrivacy({ privacySettings: { visibility: 'public' } });
  assert.equal(canViewerAccessProfile(pub, false, false), true);
  assert.equal(canViewerAccessProfile(pub, false, true), true);

  const connOnly = resolveProfilePrivacy({ privacySettings: { visibility: 'connections' } });
  assert.equal(canViewerAccessProfile(connOnly, false, false), false);
  assert.equal(canViewerAccessProfile(connOnly, false, true), true);
  assert.equal(canViewerAccessProfile(connOnly, true, false), true);

  const priv = resolveProfilePrivacy({ privacySettings: { visibility: 'private' } });
  assert.equal(canViewerAccessProfile(priv, false, false), false);
  assert.equal(canViewerAccessProfile(priv, false, true), false);
  assert.equal(canViewerAccessProfile(priv, true, false), true);
});

test('Perfil Privacidade: controla visibilidade granular por seção e protege URLs externas', () => {
  const custom = resolveProfilePrivacy({
    privacySettings: {
      visibility: 'public',
      showProjects: false,
      showActivities: true,
      showBadgesWall: false,
    },
  });
  assert.equal(canViewerSeeProfileSection(custom, false, false, 'projects'), false);
  assert.equal(canViewerSeeProfileSection(custom, false, false, 'activities'), true);
  assert.equal(canViewerSeeProfileSection(custom, false, false, 'badgesWall'), false);
  // Dono sempre vê todas as próprias seções
  assert.equal(canViewerSeeProfileSection(custom, true, false, 'projects'), true);
  assert.equal(canViewerSeeProfileSection(custom, true, false, 'badgesWall'), true);

  assert.equal(resolveProfilePrivacy(null).visibility, DEFAULT_PROFILE_PRIVACY.visibility);
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeExternalUrl('meuportfolio.com'), 'https://meuportfolio.com');
  assert.equal(sanitizeExternalUrl('https://github.com/thoth'), 'https://github.com/thoth');
});

test('Perfil Mobile + Desktop: botões Editar e Compartilhar no topo, caixas na ordem Home e modal com padding', () => {
  const sidebarSrc = readRepoFile('pages/Profile/ProfileSidebar.tsx');
  assert.ok(!sidebarSrc.includes('Editar Perfil'), 'Botões Editar/Compartilhar ficam no topo da página e não dentro do cartão do perfil');

  const profileSrc = readRepoFile('pages/Profile/Profile.tsx');
  assert.ok(profileSrc.includes('Editar Perfil'), 'Botão Editar Perfil deve aparecer no topo (mobile e desktop)');
  assert.ok(profileSrc.includes('title="Compartilhar perfil"'), 'Ícone Compartilhar deve aparecer no topo ao lado de Editar Perfil');
  assert.ok(!profileSrc.includes('hidden lg:flex'), 'Barra de ações do topo não deve ficar oculta no celular');
  assert.ok(profileSrc.includes('ProfileEditModal'), 'Profile deve usar ProfileEditModal completo');
  assert.ok(!profileSrc.includes('ProfileTabs'), 'Página de Perfil deve ser organizada em caixas empilhadas no padrão Home');
  assert.ok(!profileSrc.includes('Esta seção está em desenvolvimento'), 'Não deve manter abas vazias "Em breve"');
  assert.ok(profileSrc.includes('Perfil restrito às conexões'), 'Deve exibir bloqueio elegante para perfil restrito às conexões');

  // Ordem das caixas: Sobre Mim -> Timeline -> Projetos -> Atividades -> Certificados
  const idxAbout = profileSrc.indexOf('CAIXA 1: SOBRE MIM');
  const idxTimeline = profileSrc.indexOf('CAIXA 2: TIMELINE');
  const idxProjects = profileSrc.indexOf('CAIXA 3: PROJETOS');
  const idxActivities = profileSrc.indexOf('CAIXA 4: ATIVIDADES');
  const idxCerts = profileSrc.indexOf('CAIXA 5: CERTIFICADOS');
  assert.ok(
    idxAbout > 0 &&
      idxTimeline > idxAbout &&
      idxProjects > idxTimeline &&
      idxActivities > idxProjects &&
      idxCerts > idxActivities,
    'Ordem das caixas deve ser Sobre Mim -> Timeline -> Projetos -> Atividades -> Certificados'
  );
  assert.ok(profileSrc.includes('CertificatePreviewCard'), 'Caixa de Certificados deve exibir o preview gerado em código');
  assert.ok(profileSrc.includes('Formação Acadêmica'), 'Sobre Mim deve suportar múltiplas formações acadêmicas estilo Lattes');
  assert.ok(profileSrc.includes('Lattes'), 'Sobre Mim deve suportar botão para Currículo Lattes');
  assert.ok(profileSrc.includes("canViewerSeeProfileSection(privacy, isOwner, isConnected, 'certificates')"), 'Certificados devem respeitar a privacidade showCertificates');

  const certCardSrc = readRepoFile('components/shared/CertificatePreviewCard.tsx');
  assert.ok(certCardSrc.includes('aspect-[297/210]'), 'Preview do certificado deve manter proporção A4 fiel');
  assert.ok(certCardSrc.includes('generateCertificatePdfBlob'), 'Card de certificado deve permitir baixar PDF oficial');

  const rulesSrc = readRepoFile('firestore.rules');
  assert.ok(rulesSrc.includes("isAuthenticated() && resource.data.status == 'valid'"), 'Firestore Rules devem permitir leitura de certificados válidos em perfis de terceiros');

  const modalSrc = readRepoFile('pages/Profile/components/ProfileEditModal.tsx');
  assert.ok(modalSrc.includes('ThothModalShell'), 'Editor de perfil deve usar ThothModalShell centralizado');
  assert.ok(modalSrc.includes('px-4 py-5 sm:px-6 sm:py-6'), 'Conteúdo do modal de edição deve ter padding interno adequado');
  assert.ok(modalSrc.includes('Voltar às Iniciais'), 'Deve permitir remover foto e voltar às iniciais');
  assert.ok(modalSrc.includes('Somente Conexões'), 'Deve permitir configurar privacidade Somente Conexões');
  assert.ok(modalSrc.includes('Novo Projeto'), 'Deve permitir criar/editar projetos');
  assert.ok(modalSrc.includes('Nova Atividade'), 'Deve permitir criar/editar atividades');

  assert.ok(profileSrc.includes('autoPlay={false}'), 'Timeline do perfil não deve passar automaticamente');

  const overlaySrc = readRepoFile('components/shared/BoxOverlayAd.tsx');
  assert.ok(overlaySrc.includes('REVEAL_DELAY_MS = 2000'), 'BoxOverlayAd deve aguardar 2s após scroll antes de surgir');
  assert.ok(overlaySrc.includes('DEFAULT_COUNTDOWN_SECONDS = 10'), 'BoxOverlayAd deve usar contagem de 10 segundos');
  assert.ok(overlaySrc.includes('scale: 0.06'), 'BoxOverlayAd deve surgir crescendo lentamente a partir do centro');
  assert.ok(overlaySrc.includes("transformOrigin: '50% 50%'"), 'BoxOverlayAd deve expandir a partir do ponto central da caixa');
});

test('Certificados em terceiros, status público de Admin e AppLoadingPage orbital minimalista', () => {
  // 1. Admin nunca exibe "admin" no perfil público e pode escolher displayRole
  assert.equal(resolvePublicProfileRole({ role: 'admin' }), 'Estudante');
  assert.equal(resolvePublicProfileRole({ role: 'moderator' }), 'Estudante');
  assert.equal(resolvePublicProfileRole({ role: 'admin', displayRole: 'Professor' }), 'Professor');
  assert.equal(resolvePublicProfileRole({ role: 'admin', displayRole: 'Entidade' }), 'Entidade');
  assert.equal(resolvePublicProfileRole({ role: 'Estudante' }), 'Estudante');

  const sidebarSrc = readRepoFile('pages/Profile/ProfileSidebar.tsx');
  assert.ok(sidebarSrc.includes('resolvePublicProfileRole'), 'ProfileSidebar deve usar resolvePublicProfileRole');

  const modalSrc = readRepoFile('pages/Profile/components/ProfileEditModal.tsx');
  assert.ok(modalSrc.includes('Status Público no Perfil'), 'ProfileEditModal deve permitir escolher Status Público no Perfil');
  assert.ok(modalSrc.includes('displayRole'), 'ProfileEditModal deve persistir displayRole sem alterar permissões admin');

  // 2. Certificados de terceiros devem filtrar status == valid na query do Firestore
  const profileSrc = readRepoFile('pages/Profile/Profile.tsx');
  assert.ok(
    profileSrc.includes("where('status', '==', 'valid')"),
    'Listener de certificados no Profile deve filtrar status == valid para não ser bloqueado pelas Firestore Rules em perfis de terceiros'
  );

  // 3. AppLoadingPage multi-orbital com mini cards limpos só de foto real (sem iniciais e sem texto/botões), elementos abstratos e logo sem fundo
  const loadingSrc = readRepoFile('components/AppLoadingPage.tsx');
  assert.ok(loadingSrc.includes('readOrbitPeopleCache'), 'AppLoadingPage deve ler cache instantâneo de pessoas para órbita');
  assert.ok(loadingSrc.includes('MiniOrbitPhotoCard'), 'AppLoadingPage deve renderizar mini cards limpos apenas com a foto');
  assert.ok(!loadingSrc.includes('buildInitialsAvatarUrl'), 'AppLoadingPage não deve exibir avatares de iniciais antes/no lugar das fotos');
  assert.ok(loadingSrc.includes('thoth-logo-breathe'), 'AppLoadingPage deve pulsar a logo no centro');
  assert.ok(loadingSrc.includes('thoth-orbit-spin-inner') && loadingSrc.includes('thoth-orbit-spin-mid') && loadingSrc.includes('thoth-orbit-spin'), 'AppLoadingPage deve possuir múltiplas órbitas concêntricas');
  assert.ok(loadingSrc.includes('--orbit-r3'), 'AppLoadingPage deve ter raios concêntricos ampliados');
  assert.ok(!loadingSrc.includes('rounded-[26px] bg-white/85'), 'Logo central não deve ter caixa de background');
  assert.ok(!loadingSrc.includes('Thoth University • 2024'), 'AppLoadingPage não deve manter rodapé antigo pesado');

  const orbitCacheSrc = readRepoFile('modules/connection/orbit-cache.utils.ts');
  assert.ok(orbitCacheSrc.includes('isRealOrbitPhotoUrl'), 'Cache orbital deve aceitar apenas fotos reais e ignorar iniciais');

  const suggestionsHookSrc = readRepoFile('hooks/useConnectionSuggestions.ts');
  assert.ok(suggestionsHookSrc.includes('saveOrbitPeopleCache'), 'useConnectionSuggestions deve alimentar o cache orbital com sugestões');
});
