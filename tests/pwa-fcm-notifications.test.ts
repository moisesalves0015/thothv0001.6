import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { NotificationCategory } from '../modules/notification/push.utils.ts';
import {
  DEFAULT_GLOBAL_PUSH_CONFIG,
  DEFAULT_NOTIFICATION_PREFERENCES,
  NOTIFICATION_CATEGORY_META,
  buildChatPushBody,
  buildPushIdempotencyKey,
  detectPushEnvironment,
  maskFcmToken,
  normalizeNotificationPreferences,
  renderSafePushTemplate,
  sanitizeInternalRoute,
  shouldSendPushToUser,
} from '../modules/notification/push.utils.ts';
import vm from 'node:vm';

const ROOT = process.cwd();
const readSrc = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('FCM & PWA: detecção de suporte, iOS fora do PWA, contexto inseguro e estados de permissão', () => {
  const ok = detectPushEnvironment({
    hasWindow: true,
    hasNotification: true,
    hasServiceWorker: true,
    hasPushManager: true,
    isSecureContext: true,
    userAgent: 'Mozilla/5.0 Chrome/126.0',
    isStandalone: false,
    permission: 'default',
    vapidKey: 'BPubKey123',
  });
  assert.equal(ok.supported, true);
  assert.equal(ok.permission, 'default');
  assert.equal(ok.vapidConfigured, true);

  const iosBrowser = detectPushEnvironment({
    hasWindow: true,
    isSecureContext: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
    isStandalone: false,
  });
  assert.equal(iosBrowser.supported, false);
  assert.equal(iosBrowser.reason, 'ios_needs_pwa_install');

  const insecure = detectPushEnvironment({
    hasWindow: true,
    isSecureContext: false,
  });
  assert.equal(insecure.supported, false);
  assert.equal(insecure.reason, 'insecure_context');
});

test('Segurança Deep-Link: sanitizeInternalRoute aceita rotas internas e bloqueia URLs externas / XSS', () => {
  assert.equal(sanitizeInternalRoute('/mensagens'), '/mensagens');
  assert.equal(sanitizeInternalRoute('/eventos/evt123'), '/eventos/evt123');
  assert.equal(sanitizeInternalRoute('/#/notificacoes'), '/notificacoes');
  assert.equal(sanitizeInternalRoute('https://evil.com/phish'), '/notificacoes');
  assert.equal(sanitizeInternalRoute('javascript:alert(1)'), '/notificacoes');
  assert.equal(sanitizeInternalRoute('//evil.com/x'), '/notificacoes');
  assert.equal(sanitizeInternalRoute('/rota-desconhecida'), '/notificacoes');
});

test('Privacidade e Preferências: mascara token, protege prévia sensível por padrão e respeita silenciamento', () => {
  const masked = maskFcmToken('fcm_abcdef1234567890xyz');
  assert.equal(masked.includes('1234567890'), false);
  assert.ok(masked.startsWith('fcm_') && masked.endsWith('0xyz'));

  // Padrão privado (showSensitivePreview: false)
  assert.equal(
    buildChatPushBody('Nota da prova: 9,5', false),
    DEFAULT_GLOBAL_PUSH_CONFIG.templates.chatPrivateBody
  );
  assert.equal(buildChatPushBody('<b>Oi turma</b>', true), 'Oi turma');

  const prefs = normalizeNotificationPreferences({
    pushEnabled: true,
    categories: { ...DEFAULT_NOTIFICATION_PREFERENCES.categories, reminder: false },
    mutedChats: ['chat_silenciado'],
  });

  assert.equal(
    shouldSendPushToUser({
      globalConfig: DEFAULT_GLOBAL_PUSH_CONFIG,
      userPrefs: prefs,
      category: 'chat',
      chatId: 'chat_silenciado',
    }).allowed,
    false
  );
  assert.equal(
    shouldSendPushToUser({
      globalConfig: DEFAULT_GLOBAL_PUSH_CONFIG,
      userPrefs: prefs,
      category: 'reminder',
    }).allowed,
    false
  );
  assert.equal(
    shouldSendPushToUser({
      globalConfig: DEFAULT_GLOBAL_PUSH_CONFIG,
      userPrefs: prefs,
      category: 'event',
    }).allowed,
    true
  );
});

test('Idempotência e Templates Seguros: gera chaves determinísticas e sanitiza HTML sem executar código', () => {
  const k1 = buildPushIdempotencyKey('chat', 'msg_123', 'user_abc');
  const k2 = buildPushIdempotencyKey('chat', 'msg_123', 'user_abc');
  assert.equal(k1, k2);
  assert.equal(k1, 'chat_msg_123_user_abc');

  const rendered = renderSafePushTemplate('Nova mensagem de {sender}', {
    sender: '<script>x</script>Ana',
  });
  assert.equal(rendered, 'Nova mensagem de xAna');
});

test('Service Worker Único do PWA (injectManifest síncrono), Foreground sem permissão automática e Desvinculação no Logout', () => {
  const viteSrc = readSrc('vite.config.ts');
  assert.ok(viteSrc.includes("strategies: 'injectManifest'"));
  assert.ok(viteSrc.includes("filename: 'sw.ts'"));

  const swTsSrc = readSrc('sw.ts');
  assert.ok(swTsSrc.includes("self.addEventListener('push'"));
  assert.ok(swTsSrc.includes("self.addEventListener('notificationclick'"));
  assert.ok(swTsSrc.includes('precacheAndRoute'));
  assert.ok(swTsSrc.includes('THOTH_PUSH_FOREGROUND'));

  const swSrc = readSrc('public/thoth-push-sw.js');
  assert.ok(swSrc.includes('sanitizePushRoute'));
  assert.ok(swSrc.includes('focusedClients'));
  assert.ok(swSrc.includes('THOTH_PUSH_FOREGROUND'));
  assert.equal(swSrc.includes('AIzaSy'), false);

  const legacySwSrc = readSrc('public/firebase-messaging-sw.js');
  assert.equal(legacySwSrc.includes('AIzaSy'), false);

  const appSrc = readSrc('App.tsx');
  assert.ok(appSrc.includes('syncTokenSilently'));
  assert.equal(appSrc.includes('requestPermissionAndGetToken'), false);

  assert.ok(readSrc('components/layout/UtilityHeader.tsx').includes('unlinkCurrentDevice'));
  assert.ok(readSrc('components/layout/Topbar.tsx').includes('unlinkCurrentDevice'));
});

test('Backend confiável (Cloud Functions), CRM de Testes e Regras Firestore', () => {
  const fnSrc = readSrc('functions/src/index.ts');
  assert.ok(fnSrc.includes('onNotificationCreated'));
  assert.ok(fnSrc.includes('onChatMessageCreated'));
  assert.ok(fnSrc.includes('processDueReminders'));
  assert.ok(fnSrc.includes('sendAdminTestPush'));
  assert.ok(fnSrc.includes('getPushSystemDiagnostics'));
  assert.ok(fnSrc.includes('sendEachForMulticast'));
  assert.ok(fnSrc.includes('isCallerAdmin'));

  const crmSrc = readSrc('pages/Admin/NotificationsAdmin.tsx');
  assert.ok(crmSrc.includes('Configuração & Diagnóstico FCM'));
  assert.ok(crmSrc.includes('Central de Testes (Push)'));
  assert.ok(crmSrc.includes('sendAdminTestPush'));
  assert.ok(crmSrc.includes('Simular / Diagnosticar'));

  const settingsSrc = readSrc('pages/Settings/Settings.tsx');
  assert.ok(settingsSrc.includes('enablePushOnThisDevice'));
  assert.ok(settingsSrc.includes('showSensitivePreview'));
  assert.ok(settingsSrc.includes('Instalações Notificáveis'));
  assert.ok(settingsSrc.includes('linkWithCredential'));
  assert.ok(settingsSrc.includes('verifyBeforeUpdateEmail'));

  const rulesSrc = readSrc('firestore.rules');
  assert.ok(rulesSrc.includes('match /pushDevices/{deviceId}'));
  assert.ok(rulesSrc.includes('match /pushDeliveries/{deliveryId}'));
  assert.ok(rulesSrc.includes('match /pushTestLogs/{logId}'));
});

test('Teste completo das 6 categorias (chat, notice, reminder, event, connection, academic) + execução real do Service Worker em sandbox', async () => {
  const categories = Object.keys(NOTIFICATION_CATEGORY_META) as NotificationCategory[];
  assert.deepEqual(categories.sort(), ['academic', 'chat', 'connection', 'event', 'notice', 'reminder']);

  // 1. Valida roteamento, idempotência e decisão de envio para todas as 6 categorias
  for (const cat of categories) {
    const meta = NOTIFICATION_CATEGORY_META[cat];
    assert.equal(sanitizeInternalRoute(meta.defaultRoute), meta.defaultRoute);
    const key = buildPushIdempotencyKey(cat, `evt_${cat}_1`, 'uid_teste');
    assert.ok(key.startsWith(`${cat}_`));

    const allowed = shouldSendPushToUser({
      globalConfig: DEFAULT_GLOBAL_PUSH_CONFIG,
      userPrefs: { ...DEFAULT_NOTIFICATION_PREFERENCES, pushEnabled: true },
      category: cat,
    });
    assert.equal(allowed.allowed, true, `Categoria ${cat} deveria ser permitida`);

    const blocked = shouldSendPushToUser({
      globalConfig: {
        ...DEFAULT_GLOBAL_PUSH_CONFIG,
        categories: { ...DEFAULT_GLOBAL_PUSH_CONFIG.categories, [cat]: false },
      },
      userPrefs: { ...DEFAULT_NOTIFICATION_PREFERENCES, pushEnabled: true },
      category: cat,
    });
    assert.equal(blocked.allowed, false, `Categoria ${cat} deveria ser bloqueada quando desativada no CRM`);
  }

  // 2. Executa o script real public/thoth-push-sw.js em sandbox isolado para testar background, foreground (sem duplicar) e clique
  const swCode = readSrc('public/thoth-push-sw.js');
  const listeners: Record<string, (e: any) => void> = {};
  const shownNotifications: Array<{ title: string; options: any }> = [];
  const navigatedUrls: string[] = [];
  let mockFocused = false;

  const sandbox: any = {
    self: {
      location: { origin: 'https://thothv0001-6.vercel.app' },
      addEventListener: (name: string, fn: (e: any) => void) => {
        listeners[name] = fn;
      },
      registration: {
        showNotification: async (title: string, options: any) => {
          shownNotifications.push({ title, options });
        },
      },
      clients: {
        matchAll: async () => [
          {
            url: 'https://thothv0001-6.vercel.app/#/home',
            visibilityState: mockFocused ? 'visible' : 'hidden',
            focused: mockFocused,
            focus: async () => {},
            postMessage: () => {},
            navigate: async (u: string) => {
              navigatedUrls.push(u);
            },
          },
        ],
        openWindow: async (u: string) => {
          navigatedUrls.push(u);
        },
      },
    },
  };
  vm.runInNewContext(swCode, sandbox);
  assert.ok(typeof listeners.push === 'function');
  assert.ok(typeof listeners.notificationclick === 'function');

  // Dispara push em background para todas as 6 categorias
  for (const cat of categories) {
    const meta = NOTIFICATION_CATEGORY_META[cat];
    let pending: Promise<any> = Promise.resolve();
    listeners.push({
      data: {
        json: () => ({
          data: {
            title: `[TESTE] ${meta.label}`,
            body: `Corpo da categoria ${cat}`,
            route: meta.defaultRoute,
            category: cat,
            tag: `test_${cat}`,
          },
        }),
      },
      waitUntil: (p: Promise<any>) => {
        pending = p;
      },
    });
    await pending;
  }
  assert.equal(shownNotifications.length, 6, 'Todas as 6 categorias devem exibir notificação em background');

  // Em foreground (janela focada), SW NÃO deve exibir notificação duplicada
  mockFocused = true;
  let fgPending: Promise<any> = Promise.resolve();
  listeners.push({
    data: {
      json: () => ({
        data: { title: 'Chat em foreground', body: 'Oi', route: '/mensagens', category: 'chat' },
      }),
    },
    waitUntil: (p: Promise<any>) => {
      fgPending = p;
    },
  });
  await fgPending;
  assert.equal(shownNotifications.length, 6, 'Não deve duplicar notificação quando a aba já está focada');

  // Testa clique com rota segura e com tentativa de URL maliciosa externa
  let clickPending: Promise<any> = Promise.resolve();
  listeners.notificationclick({
    notification: { close: () => {}, data: { route: '/eventos/ev1' } },
    waitUntil: (p: Promise<any>) => {
      clickPending = p;
    },
  });
  await clickPending;
  assert.equal(navigatedUrls[0], 'https://thothv0001-6.vercel.app/#/eventos/ev1');

  let evilClickPending: Promise<any> = Promise.resolve();
  listeners.notificationclick({
    notification: { close: () => {}, data: { route: 'https://malicioso.com/phish' } },
    waitUntil: (p: Promise<any>) => {
      evilClickPending = p;
    },
  });
  await evilClickPending;
  assert.equal(navigatedUrls[1], 'https://thothv0001-6.vercel.app/#/notificacoes');

  // 3. Confirma que o artefato compilado das Cloud Functions (functions/lib/index.js) existe
  const compiledFnPath = path.join(ROOT, 'functions/lib/index.js');
  assert.equal(fs.existsSync(compiledFnPath), true);
  const compiledSrc = fs.readFileSync(compiledFnPath, 'utf8');
  assert.ok(compiledSrc.includes('exports.onNotificationCreated'));
  assert.ok(compiledSrc.includes('exports.onChatMessageCreated'));
  assert.ok(compiledSrc.includes('exports.processDueReminders'));
  assert.ok(compiledSrc.includes('exports.sendAdminTestPush'));
  assert.ok(compiledSrc.includes('exports.getPushSystemDiagnostics'));
});

test('Avatar do remetente nas notificações push e prevenção de auto-zoom (16px) no chat mobile iOS', () => {
  const fnSrc = readSrc('functions/src/index.ts');
  assert.ok(fnSrc.includes('resolveUserAvatarUrl'));
  assert.ok(fnSrc.includes('iconUrl: resolvedIconUrl'));
  assert.ok(fnSrc.includes('iconUrl: callerAvatar'));
  assert.ok(fnSrc.includes('iconUrl: senderAvatar'));

  const chatSrc = readSrc('pages/Mensagens/Mensagens.tsx');
  assert.ok(
    chatSrc.includes('text-[16px] md:text-[13.5px]'),
    'Textarea do chat deve usar 16px no mobile para evitar auto-zoom no Safari iOS'
  );
  assert.ok(
    chatSrc.includes('text-[16px] md:text-[12.5px]'),
    'Campos de busca e criação no chat devem usar 16px no mobile'
  );

  const shareModalSrc = readSrc('pages/Mensagens/components/ChatSharePickerModal.tsx');
  assert.ok(shareModalSrc.includes('text-[16px] md:text-[12.5px]'));
});
