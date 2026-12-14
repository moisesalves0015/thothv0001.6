/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, precacheAndRoute, createHandlerBoundToURL } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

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

function sanitizePushRoute(rawRoute: unknown): string {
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

// ============================================================================
// 1. LISTENERS DE PUSH REGISTRADOS SINCRONAMENTE NO TOP-LEVEL (OBRIGATÓRIO!)
// ============================================================================
self.addEventListener('push', (event: PushEvent) => {
  if (!event.data) return;

  let payload: any = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { data: { title: 'THOTH', body: event.data.text() } };
  }

  const data = payload?.data || {};
  const title = data.title || payload?.notification?.title || 'THOTH';
  const body = data.body || payload?.notification?.body || 'Você recebeu uma nova atualização.';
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

  const options: NotificationOptions & {
    renotify?: boolean;
    vibrate?: number[];
    image?: string;
    actions?: Array<{ action: string; title: string }>;
  } = {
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
        if (!forceSystemNotification) {
          return;
        }
      }

      return self.registration.showNotification(title, options);
    })
  );
});

self.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close();
  const safeRoute = sanitizePushRoute((event.notification.data as any)?.route);
  const targetUrl = `${self.location.origin}/#${safeRoute}`;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          return client.focus().then(() => {
            client.postMessage({
              type: 'THOTH_PUSH_NAVIGATE',
              route: safeRoute,
              notificationId: (event.notification.data as any)?.notificationId || '',
            });
            if ('navigate' in client) {
              return client.navigate(targetUrl).catch(() => undefined);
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

// ============================================================================
// 2. WORKBOX PWA PRECACHING, AUTO-UPDATE E CACHE OFFLINE
// ============================================================================
self.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')));

registerRoute(
  /^https:\/\/fonts\.googleapis\.com\/.*/i,
  new CacheFirst({
    cacheName: 'google-fonts-cache',
    plugins: [
      new ExpirationPlugin({ maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  }),
  'GET'
);

registerRoute(
  /^https:\/\/fonts\.gstatic\.com\/.*/i,
  new CacheFirst({
    cacheName: 'gstatic-fonts-cache',
    plugins: [
      new ExpirationPlugin({ maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  }),
  'GET'
);
