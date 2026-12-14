/**
 * THOTH Push Handler — importado diretamente pelo Service Worker único do PWA (sw.js via Workbox importScripts).
 * - Sem credenciais hardcoded
 * - Trabalha com payloads FCM data-only para impedir notificações duplicadas
 * - Sanitiza rotas internas (bloqueia URLs externas arbitrárias e esquemas perigosos)
 * - Respeita HashRouter do THOTH (/#/<rota>) ao clicar na notificação
 */

const ALLOWED_ROUTE_PREFIXES = [
  '/home',
  '/mensagens',
  '/notificacoes',
  '/eventos',
  '/disciplinas',
  '/conexoes',
  '/calendario',
  '/perfil',
  '/pesquisas',
  '/comunidades',
  '/configuracoes',
  '/badges',
];

function sanitizePushRoute(rawRoute) {
  const val = String(rawRoute || '').trim();
  if (!val) return '/notificacoes';
  if (/^(javascript|data|vbscript|http|https):/i.test(val)) return '/notificacoes';
  if (val.startsWith('//') || val.includes('\\')) return '/notificacoes';
  const normalized = val.startsWith('/#/')
    ? val.slice(2)
    : val.startsWith('#/')
    ? val.slice(1)
    : val;
  if (!normalized.startsWith('/')) return '/notificacoes';
  const ok = ALLOWED_ROUTE_PREFIXES.some(
    (p) => normalized === p || normalized.startsWith(`${p}/`) || normalized.startsWith(`${p}?`)
  );
  return ok ? normalized : '/notificacoes';
}

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { data: { title: 'THOTH', body: event.data.text() } };
  }

  // Se o servidor enviou bloco `notification` nativo do FCM, evitamos duplicar quando não há controle manual;
  // o backend THOTH envia mensagens data-only para controle total sem duplicidade.
  const data = payload.data || {};
  const title = data.title || payload.notification?.title || 'THOTH';
  const body = data.body || payload.notification?.body || 'Você recebeu uma nova atualização.';
  const route = sanitizePushRoute(data.route || data.url || '/notificacoes');
  const tag = data.tag || data.idempotencyKey || data.category || 'thoth-general';

  const icon =
    data.iconUrl && /^https?:\/\//i.test(String(data.iconUrl))
      ? String(data.iconUrl)
      : '/pwa-192x192.png';

  const category = String(data.category || 'notice');
  const actions =
    category === 'chat'
      ? [{ action: 'open', title: '💬 Responder' }]
      : category === 'connection'
      ? [{ action: 'open', title: '🤝 Ver pedido' }]
      : category === 'event'
      ? [{ action: 'open', title: '🎓 Ver evento' }]
      : [{ action: 'open', title: 'Abrir' }];

  const options = {
    body,
    icon,
    badge: '/pwa-192x192.png',
    tag,
    renotify: true,
    vibrate: [100, 40, 100],
    actions,
    ...(data.imageUrl && /^https?:\/\//i.test(String(data.imageUrl))
      ? { image: String(data.imageUrl) }
      : {}),
    data: {
      route,
      category,
      notificationId: data.notificationId || '',
      correlationId: data.correlationId || '',
    },
  };

  const forceSystemNotification =
    data.forceSystemNotification === 'true' ||
    String(tag).startsWith('thoth-test') ||
    String(tag).startsWith('thoth-admin-test');

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      const focusedClients = windowClients.filter(
        (c) => c.visibilityState === 'visible' && c.focused
      );

      // Encaminha sempre para abas focadas exibirem o alerta in-app em primeiro plano
      if (focusedClients.length > 0) {
        for (const client of focusedClients) {
          client.postMessage({
            type: 'THOTH_PUSH_FOREGROUND',
            payload: {
              title,
              body,
              route,
              category: data.category || 'notice',
              notificationId: data.notificationId || '',
              correlationId: data.correlationId || '',
              idempotencyKey: data.idempotencyKey || '',
            },
          });
        }
        // Em background (ou quando for push de teste explícito), exibe também a notificação nativa do SO
        if (!forceSystemNotification) {
          return;
        }
      }

      return self.registration.showNotification(title, options);
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const safeRoute = sanitizePushRoute(event.notification.data?.route);
  const targetUrl = `${self.location.origin}/#${safeRoute}`;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          return client.focus().then(() => {
            client.postMessage({
              type: 'THOTH_PUSH_NAVIGATE',
              route: safeRoute,
              notificationId: event.notification.data?.notificationId || '',
            });
            if ('navigate' in client) {
              return client.navigate(targetUrl).catch(() => {});
            }
          });
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
