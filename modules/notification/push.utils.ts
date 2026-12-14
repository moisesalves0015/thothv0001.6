export type NotificationCategory =
  | 'chat'
  | 'notice'
  | 'reminder'
  | 'event'
  | 'connection'
  | 'academic';

export type PushDeliveryStatus =
  | 'queued'
  | 'accepted_by_fcm'
  | 'failed'
  | 'skipped_by_preference'
  | 'no_active_devices'
  | 'simulated';

export interface NotificationPreferences {
  pushEnabled: boolean;
  showSensitivePreview: boolean; // padrão false para proteger conteúdo na tela bloqueada
  categories: Record<NotificationCategory, boolean>;
  mutedChats: string[];
  timezone: string;
}

export interface PushDeviceRecord {
  deviceId: string;
  label: string;
  platform: string;
  isStandalonePwa: boolean;
  tokenFingerprint: string; // apenas hash/sufixo mascarado para exibição segura
  active: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface GlobalPushConfig {
  enabled: boolean;
  categories: Record<NotificationCategory, boolean>;
  maxTestPushesPerHour: number;
  templates: {
    chatTitle: string;
    chatPrivateBody: string;
    noticeTitle: string;
    reminderTitle: string;
    eventTitle: string;
  };
  updatedAt?: number;
  updatedBy?: string;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  pushEnabled: false,
  showSensitivePreview: true,
  categories: {
    chat: true,
    notice: true,
    reminder: true,
    event: true,
    connection: true,
    academic: true,
  },
  mutedChats: [],
  timezone:
    typeof Intl !== 'undefined' && Intl.DateTimeFormat
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo'
      : 'America/Sao_Paulo',
};

export const DEFAULT_GLOBAL_PUSH_CONFIG: GlobalPushConfig = {
  enabled: true,
  categories: {
    chat: true,
    notice: true,
    reminder: true,
    event: true,
    connection: true,
    academic: true,
  },
  maxTestPushesPerHour: 15,
  templates: {
    chatTitle: 'Nova mensagem de {sender}',
    chatPrivateBody: 'Você recebeu uma nova mensagem no THOTH.',
    noticeTitle: 'Novo aviso: {title}',
    reminderTitle: 'Lembrete: {title}',
    eventTitle: 'Atualização de evento: {title}',
  },
};

export const NOTIFICATION_CATEGORY_META: Record<
  NotificationCategory,
  { label: string; description: string; defaultRoute: string }
> = {
  chat: {
    label: 'Mensagens no Chat',
    description: 'Novas mensagens diretas e em grupos que você participa.',
    defaultRoute: '/mensagens',
  },
  notice: {
    label: 'Avisos Oficiais',
    description: 'Comunicados de disciplinas, professores e administração.',
    defaultRoute: '/notificacoes',
  },
  reminder: {
    label: 'Lembretes Agendados',
    description: 'Prazos, provas, entregas e lembretes pessoais configurados.',
    defaultRoute: '/home',
  },
  event: {
    label: 'Eventos & Certificados',
    description: 'Inscrições, alterações de programação e emissão de certificados.',
    defaultRoute: '/eventos',
  },
  connection: {
    label: 'Conexões Acadêmicas',
    description: 'Solicitações e confirmações de novas conexões na rede.',
    defaultRoute: '/conexoes',
  },
  academic: {
    label: 'Atividades Acadêmicas',
    description: 'Novos materiais, avaliações e emblemas da plataforma.',
    defaultRoute: '/disciplinas',
  },
};

const ALLOWED_INTERNAL_PREFIXES = [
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

/**
 * Valida e sanitiza rotas internas de deep-link vindas de payloads push.
 * Rejeita URLs externas arbitrárias, esquemas javascript:/data:/vbscript: e protocol-relative (//).
 */
export function sanitizeInternalRoute(
  rawUrl?: string | null,
  fallback = '/notificacoes'
): string {
  const val = String(rawUrl || '').trim();
  if (!val) return fallback;
  if (/^(javascript|data|vbscript|http|https):/i.test(val)) return fallback;
  if (val.startsWith('//') || val.includes('\\')) return fallback;

  // Normaliza rotas que venham com prefixo /#/...
  const normalized = val.startsWith('/#/') ? val.slice(2) : val.startsWith('#/') ? val.slice(1) : val;
  if (!normalized.startsWith('/')) return fallback;

  const isAllowed = ALLOWED_INTERNAL_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`) || normalized.startsWith(`${prefix}?`)
  );
  return isAllowed ? normalized : fallback;
}

/**
 * Mascara um token FCM para exibição/diagnóstico sem nunca expor o valor real.
 */
export function maskFcmToken(token: string): string {
  const clean = String(token || '').trim();
  if (clean.length <= 10) return '••••••••';
  return `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
}

/**
 * Gera chave determinística de idempotência para evitar pushes duplicados do mesmo evento.
 */
export function buildPushIdempotencyKey(
  category: NotificationCategory,
  eventId: string,
  recipientUid: string
): string {
  const safe = (v: string) => String(v || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  return `${safe(category)}_${safe(eventId)}_${safe(recipientUid)}`;
}

/**
 * Interpola placeholders simples de template sem executar código.
 */
export function renderSafePushTemplate(
  template: string,
  variables: Record<string, string | undefined>
): string {
  return String(template || '')
    .replace(/\{([a-zA-Z0-9_]+)\}/g, (_, key) => {
      const raw = variables[key] ?? '';
      return String(raw).replace(/<[^>]*>/g, '').trim().slice(0, 140);
    })
    .trim()
    .slice(0, 220);
}

/**
 * Mescla preferências salvas no Firestore com padrões seguros.
 */
export function normalizeNotificationPreferences(
  raw?: Partial<NotificationPreferences> | null
): NotificationPreferences {
  return {
    pushEnabled: Boolean(raw?.pushEnabled),
    showSensitivePreview: raw?.showSensitivePreview !== false,
    categories: {
      ...DEFAULT_NOTIFICATION_PREFERENCES.categories,
      ...(raw?.categories || {}),
    },
    mutedChats: Array.isArray(raw?.mutedChats) ? raw!.mutedChats.filter(Boolean) : [],
    timezone: raw?.timezone || DEFAULT_NOTIFICATION_PREFERENCES.timezone,
  };
}

/**
 * Decide se um push deve ser enviado para um usuário, respeitando configuração global,
 * preferências pessoais, categoria e silenciamento de conversa.
 */
export function shouldSendPushToUser(params: {
  globalConfig: GlobalPushConfig;
  userPrefs: NotificationPreferences;
  category: NotificationCategory;
  chatId?: string;
}): { allowed: boolean; reason?: string } {
  if (!params.globalConfig.enabled) {
    return { allowed: false, reason: 'global_push_disabled' };
  }
  if (params.globalConfig.categories[params.category] === false) {
    return { allowed: false, reason: 'global_category_disabled' };
  }
  if (!params.userPrefs.pushEnabled) {
    return { allowed: false, reason: 'user_push_disabled' };
  }
  if (params.userPrefs.categories[params.category] === false) {
    return { allowed: false, reason: 'user_category_disabled' };
  }
  if (
    params.category === 'chat' &&
    params.chatId &&
    params.userPrefs.mutedChats.includes(params.chatId)
  ) {
    return { allowed: false, reason: 'chat_muted' };
  }
  return { allowed: true };
}

/**
 * Constrói o corpo de notificação de chat respeitando a preferência de privacidade na tela bloqueada.
 */
export function buildChatPushBody(
  rawText: string,
  showSensitivePreview: boolean,
  privateFallback = DEFAULT_GLOBAL_PUSH_CONFIG.templates.chatPrivateBody
): string {
  if (!showSensitivePreview) return privateFallback;
  const clean = String(rawText || '').replace(/<[^>]*>/g, '').trim();
  if (!clean) return privateFallback;
  return clean.length > 120 ? `${clean.slice(0, 117)}...` : clean;
}

export interface PushEnvironmentStatus {
  supported: boolean;
  reason: 'supported' | 'unsupported_browser' | 'ios_needs_pwa_install' | 'insecure_context';
  permission: NotificationPermission | 'unsupported';
  isStandalonePwa: boolean;
  isIos: boolean;
  vapidConfigured: boolean;
}

/**
 * Detecta suporte real a Web Push em tempo de execução, diferenciando iOS fora do modo PWA instalado.
 */
export function detectPushEnvironment(env?: {
  hasWindow?: boolean;
  hasNotification?: boolean;
  hasServiceWorker?: boolean;
  hasPushManager?: boolean;
  isSecureContext?: boolean;
  userAgent?: string;
  isStandalone?: boolean;
  permission?: NotificationPermission;
  vapidKey?: string;
}): PushEnvironmentStatus {
  const hasWindow = env?.hasWindow ?? typeof window !== 'undefined';
  const userAgent = env?.userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  const isIos = /iPad|iPhone|iPod/i.test(userAgent);
  const hasRealWindow = typeof window !== 'undefined';
  const isStandalonePwa =
    env?.isStandalone ??
    (hasRealWindow &&
      (window.matchMedia?.('(display-mode: standalone)').matches ||
        Boolean((window.navigator as any)?.standalone)));
  const vapidConfigured = Boolean(
    (env?.vapidKey ?? (typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_FIREBASE_VAPID_KEY : ''))?.trim()
  );

  if (!hasWindow) {
    return {
      supported: false,
      reason: 'unsupported_browser',
      permission: 'unsupported',
      isStandalonePwa: false,
      isIos: false,
      vapidConfigured,
    };
  }

  const isSecure = env?.isSecureContext ?? (window.isSecureContext !== false);
  if (!isSecure) {
    return {
      supported: false,
      reason: 'insecure_context',
      permission: 'unsupported',
      isStandalonePwa,
      isIos,
      vapidConfigured,
    };
  }

  if (isIos && !isStandalonePwa) {
    return {
      supported: false,
      reason: 'ios_needs_pwa_install',
      permission: 'unsupported',
      isStandalonePwa,
      isIos,
      vapidConfigured,
    };
  }

  const hasNotif = env?.hasNotification ?? 'Notification' in window;
  const hasSw = env?.hasServiceWorker ?? 'serviceWorker' in navigator;
  const hasPush = env?.hasPushManager ?? 'PushManager' in window;

  if (!hasNotif || !hasSw || !hasPush) {
    return {
      supported: false,
      reason: 'unsupported_browser',
      permission: 'unsupported',
      isStandalonePwa,
      isIos,
      vapidConfigured,
    };
  }

  const permission = env?.permission ?? Notification.permission;
  return {
    supported: true,
    reason: 'supported',
    permission,
    isStandalonePwa,
    isIos,
    vapidConfigured,
  };
}
