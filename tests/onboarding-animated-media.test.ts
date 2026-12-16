import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ACCEPTED_ANIMATED_MEDIA_ATTR,
  MAX_ANIMATED_MEDIA_MB,
  MAX_SHORT_VIDEO_SECONDS,
  detectMediaTypeFromFile,
  isGifUrl,
  isVideoUrl,
  validateAnimatedMediaFile,
} from '../modules/media/media.utils.ts';

const root = process.cwd();
const readRepoFile = (relPath: string) => fs.readFileSync(path.join(root, relPath), 'utf8');

test('Onboarding: permite salvar papel acadêmico seguro nas Firestore Rules e bloqueia escalação admin', () => {
  const rules = readRepoFile('firestore.rules');
  assert.ok(
    rules.includes("request.resource.data.role in ['Estudante', 'Professor', 'Entidade', 'Outro']"),
    'Firestore rules devem permitir atualizar role para papéis acadêmicos seguros no Onboarding'
  );
  assert.ok(
    rules.includes("affectedKeys().hasAny(['isAdmin', 'verified', 'suspended', 'deleted', 'deletedAt', 'deletedReason', 'deletedBy', 'status'])"),
    'Campos privilegiados devem continuar bloqueados para auto-edição'
  );
});

test('Onboarding: salva foto com caminho único, contentType e atualiza perfil antes de refreshUser', () => {
  const onboarding = readRepoFile('pages/Auth/Onboarding.tsx');
  assert.ok(onboarding.includes('avatars/${user.uid}/profile_${Date.now()}'), 'Avatar deve usar caminho com timestamp para evitar cache');
  assert.ok(onboarding.includes('await UserService.updateProfile(user.uid,'), 'Deve persistir photoURL e dados via UserService.updateProfile');
  assert.ok(
    onboarding.indexOf('UserService.updateProfile(user.uid,') < onboarding.indexOf('await refreshUser()'),
    'Deve salvar no Firestore antes de chamar refreshUser()'
  );
  assert.ok(!onboarding.includes("photoURL: finalPhotoURL.startsWith('blob:')"), 'Não deve salvar blob URL no perfil');

  const storageService = readRepoFile('modules/storage/storage.service.ts');
  assert.ok(storageService.includes('contentType: file.type'), 'StorageService deve enviar contentType no uploadBytes');
});

test('Storage Rules: permite upload de mídia animada em users e badges com limite de 20MB', () => {
  const storageRules = readRepoFile('storage.rules');
  assert.ok(storageRules.includes('match /badges/{userId}/{allPaths=**}'), 'Storage rules devem cobrir /badges/{userId}');
  assert.ok(storageRules.includes('20 * 1024 * 1024'), 'Storage rules devem suportar vídeos curtos e GIFs até 20MB');
});

test('media.utils: detecta vídeos, GIFs e valida arquivos animados corretamente', () => {
  assert.equal(isVideoUrl('https://firebasestorage.googleapis.com/v0/b/x/o/users%2F1%2Fbackgrounds%2F123_loop.mp4?alt=media'), true);
  assert.equal(isVideoUrl('https://cdn.example.com/clip.webm'), true);
  assert.equal(isVideoUrl('https://cdn.example.com/clip.mov?token=abc'), true);
  assert.equal(isVideoUrl('https://cdn.example.com/photo.jpg'), false);
  assert.equal(isVideoUrl('https://cdn.example.com/anim.gif'), false);

  assert.equal(isGifUrl('https://cdn.example.com/anim.gif?alt=media'), true);
  assert.equal(isGifUrl('https://cdn.example.com/photo.png'), false);

  assert.equal(detectMediaTypeFromFile({ name: 'bg.mp4', type: 'video/mp4' } as File), 'video');
  assert.equal(detectMediaTypeFromFile({ name: 'badge.gif', type: 'image/gif' } as File), 'gif');
  assert.equal(detectMediaTypeFromFile({ name: 'badge.png', type: 'image/png' } as File), 'image');

  const okVideo = validateAnimatedMediaFile({ name: 'ok.mp4', type: 'video/mp4', size: 2 * 1024 * 1024 } as File);
  assert.equal(okVideo.ok, true);
  assert.equal(okVideo.ok && okVideo.mediaType, 'video');

  const okGif = validateAnimatedMediaFile({ name: 'ok.gif', type: 'image/gif', size: 1 * 1024 * 1024 } as File);
  assert.equal(okGif.ok, true);
  assert.equal(okGif.ok && okGif.mediaType, 'gif');

  const badType = validateAnimatedMediaFile({ name: 'bad.pdf', type: 'application/pdf', size: 1000 } as File);
  assert.equal(badType.ok, false);

  const hugeVideo = validateAnimatedMediaFile({
    name: 'huge.mp4',
    type: 'video/mp4',
    size: (MAX_ANIMATED_MEDIA_MB + 2) * 1024 * 1024,
  } as File);
  assert.equal(hugeVideo.ok, false);
  assert.ok(ACCEPTED_ANIMATED_MEDIA_ATTR.includes('video/mp4'));
  assert.ok(ACCEPTED_ANIMATED_MEDIA_ATTR.includes('video/webm'));
  assert.equal(MAX_SHORT_VIDEO_SECONDS, 15);
});

test('Background animado: ThemeContext usa LoopingVideo em loop contínuo e Settings aceita vídeos curtos e GIFs', () => {
  const loopingSrc = readRepoFile('components/shared/LoopingVideo.tsx');
  assert.ok(loopingSrc.includes("addEventListener('ended'"));
  assert.ok(loopingSrc.includes("addEventListener('pause'"));
  assert.ok(loopingSrc.includes("addEventListener('visibilitychange'"));
  assert.ok(loopingSrc.includes('video.currentTime = 0'));
  assert.ok(loopingSrc.includes('controls={false}'));
  assert.ok(loopingSrc.includes('playsInline'));

  const themeSrc = readRepoFile('contexts/ThemeContext.tsx');
  assert.ok(themeSrc.includes('isVideoUrl'));
  assert.ok(themeSrc.includes('<LoopingVideo'));
  assert.ok(themeSrc.includes("root.style.setProperty('--bg-image', 'none')"));

  const settingsSrc = readRepoFile('pages/Settings/Settings.tsx');
  assert.ok(settingsSrc.includes('ACCEPTED_ANIMATED_MEDIA_ATTR'));
  assert.ok(settingsSrc.includes('validateAnimatedMediaFile'));
  assert.ok(settingsSrc.includes('validateShortVideoDuration'));
  assert.ok(settingsSrc.includes('isVideoUrl(backgroundImage)'));
  assert.ok(settingsSrc.includes('<LoopingVideo'));
});

test('Mural de Emblemas e Criadores: suportam vídeos curtos e GIFs com LoopingVideo preservando animação', () => {
  const badgeBoxSrc = readRepoFile('components/shared/BadgeSystemBox.tsx');
  assert.ok(badgeBoxSrc.includes('isVideoUrl'));
  assert.ok(badgeBoxSrc.includes('<LoopingVideo'));

  const creatorHookSrc = readRepoFile('hooks/useBadgeCreator.ts');
  assert.ok(creatorHookSrc.includes('validateAnimatedMediaFile'));
  assert.ok(creatorHookSrc.includes('validateShortVideoDuration'));
  assert.ok(creatorHookSrc.includes("mediaType === 'video' || mediaType === 'gif'"));
  assert.ok(creatorHookSrc.includes('StorageService.uploadFile'));

  const creatorPageSrc = readRepoFile('pages/Badges/BadgeCreator.tsx');
  assert.ok(creatorPageSrc.includes('ACCEPTED_ANIMATED_MEDIA_ATTR'));
  assert.ok(creatorPageSrc.includes('<LoopingVideo'));

  const createTabSrc = readRepoFile('pages/Badges/components/CreateBadgeTab.tsx');
  assert.ok(createTabSrc.includes('ACCEPTED_ANIMATED_MEDIA_ATTR'));
  assert.ok(createTabSrc.includes('validateAnimatedMediaFile'));
  assert.ok(createTabSrc.includes('validateShortVideoDuration'));
  assert.ok(createTabSrc.includes('<LoopingVideo'));

  const myBadgesSrc = readRepoFile('pages/Badges/components/MyBadgesTab.tsx');
  assert.ok(myBadgesSrc.includes('isVideoUrl'));
  assert.ok(myBadgesSrc.includes('<LoopingVideo'));

  const discoverSrc = readRepoFile('pages/Badges/components/DiscoverBadgesTab.tsx');
  assert.ok(discoverSrc.includes('isVideoUrl'));
  assert.ok(discoverSrc.includes('<LoopingVideo'));
});
