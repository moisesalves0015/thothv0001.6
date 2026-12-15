import { getMessaging, getToken, deleteToken, onMessage, Messaging } from 'firebase/messaging';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  arrayUnion,
  arrayRemove,
} from 'firebase/firestore';
import { db } from '../../firebase';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  NotificationPreferences,
  PushDeviceRecord,
  detectPushEnvironment,
  maskFcmToken,
  normalizeNotificationPreferences,
} from './push.utils';

const DEVICE_ID_STORAGE_KEY = 'thoth_push_device_id_v1';
const LAST_TOKEN_FINGERPRINT_KEY = 'thoth_push_token_fp_v1';

function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'server';
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `dev_${Date.now()}`;
  }
}

function describeCurrentDevice(): { label: string; platform: string; isStandalonePwa: boolean } {
  if (typeof navigator === 'undefined') {
    return { label: 'Dispositivo Web', platform: 'Web', isStandalonePwa: false };
  }
  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/i.test(ua);
  const isAndroid = /Android/i.test(ua);
  const isEdge = /Edg\//i.test(ua);
  const isChrome = /Chrome\//i.test(ua) && !isEdge;
  const isFirefox = /Firefox\//i.test(ua);
  const isSafari = /Safari\//i.test(ua) && !isChrome && !isEdge;

  const browser = isEdge
    ? 'Edge'
    : isChrome
    ? 'Chrome'
    : isFirefox
    ? 'Firefox'
    : isSafari
    ? 'Safari'
    : 'Navegador';
  const os = isIos
    ? 'iOS'
    : isAndroid
    ? 'Android'
    : /Windows/i.test(ua)
    ? 'Windows'
    : /Mac OS/i.test(ua)
    ? 'macOS'
    : /Linux/i.test(ua)
    ? 'Linux'
    : 'Web';
  const isStandalonePwa = Boolean(
    typeof window !== 'undefined' &&
      (window.matchMedia?.('(display-mode: standalone)').matches ||
        (window.navigator as any)?.standalone)
  );

  return {
    label: `${browser} em ${os}${isStandalonePwa ? ' (PWA)' : ''}`,
    platform: os,
    isStandalonePwa,
  };
}

export interface EnablePushResult {
  ok: boolean;
  status:
    | 'registered'
    | 'permission_denied'
    | 'permission_dismissed'
    | 'unsupported'
    | 'missing_vapid'
    | 'sw_unavailable'
    | 'error';
  deviceId?: string;
  message: string;
}

export class PushNotificationService {
  private static messaging: Messaging | null = null;
  private static currentTokenCache: string | null = null;

  static initialize(): Messaging | null {
    if (this.messaging) return this.messaging;
    try {
      this.messaging = getMessaging();
      return this.messaging;
    } catch {
      return null;
    }
  }

  static getEnvironmentStatus() {
    return detectPushEnvironment();
  }

  static isSupported(): boolean {
    return detectPushEnvironment().supported;
  }

  static getPermissionStatus(): NotificationPermission | 'unsupported' {
    return detectPushEnvironment().permission;
  }

  static getCurrentDeviceId(): string {
    return getOrCreateDeviceId();
  }

  /**
   * Obtém o registro do Service Worker único do PWA (ou registra /thoth-push-sw.js em modo dev).
   */
  private static async getActiveServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
    try {
      const existingRegs = await navigator.serviceWorker.getRegistrations();
      if (existingRegs.length > 0) {
        const active = existingRegs.find((r) => r.active) || existingRegs[0];
        return active;
      }
      // Fallback para ambiente de desenvolvimento (vite dev sem sw.js gerado)
      const registered = await navigator.serviceWorker.register('/thoth-push-sw.js', { scope: '/' });
      const ready = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<ServiceWorkerRegistration>((resolve) => window.setTimeout(() => resolve(registered), 3000)),
      ]);
      return ready || registered;
    } catch {
      return null;
    }
  }

  /**
   * Solicita permissão explicitamente (somente após ação do usuário), registra token no FCM
   * vinculado ao SW único do PWA e persiste o dispositivo em users/{uid}/pushDevices/{deviceId}.
   * Nunca registra o token bruto em logs ou na UI.
   */
  static async enablePushOnThisDevice(userId: string): Promise<EnablePushResult> {
    const env = detectPushEnvironment();
    if (!env.supported) {
      return {
        ok: false,
        status: 'unsupported',
        message:
          env.reason === 'ios_needs_pwa_install'
            ? 'No iOS, instale o THOTH na Tela de Início (Compartilhar → Adicionar à Tela de Início) para ativar notificações push.'
            : 'Este navegador não suporta notificações Web Push. A central in-app continua funcionando normalmente.',
      };
    }

    const vapidKey = (import.meta.env.VITE_FIREBASE_VAPID_KEY || '').trim();
    if (!vapidKey) {
      return {
        ok: false,
        status: 'missing_vapid',
        message:
          'Chave pública VAPID (VITE_FIREBASE_VAPID_KEY) não configurada neste ambiente.',
      };
    }

    try {
      const permission =
        Notification.permission === 'granted'
          ? 'granted'
          : await Notification.requestPermission();

      if (permission === 'denied') {
        return {
          ok: false,
          status: 'permission_denied',
          message:
            'Permissão negada no navegador. Reative nas configurações do site (ícone de cadeado na barra de endereço).',
        };
      }
      if (permission !== 'granted') {
        return {
          ok: false,
          status: 'permission_dismissed',
          message: 'Você pode ativar as notificações quando quiser nas Configurações.',
        };
      }

      return await this.syncTokenSilently(userId);
    } catch {
      return {
        ok: false,
        status: 'error',
        message: 'Não foi possível concluir o registro de notificações neste dispositivo.',
      };
    }
  }

  /**
   * Sincroniza o token FCM silenciosamente APENAS quando a permissão já foi concedida anteriormente.
   * Nunca abre prompt de permissão sozinho.
   */
  static async syncTokenSilently(userId: string): Promise<EnablePushResult> {
    const env = detectPushEnvironment();
    if (!env.supported || env.permission !== 'granted') {
      return {
        ok: false,
        status: env.permission === 'denied' ? 'permission_denied' : 'unsupported',
        message: 'Permissão de push ainda não concedida.',
      };
    }

    const vapidKey = (import.meta.env.VITE_FIREBASE_VAPID_KEY || '').trim();
    if (!vapidKey) {
      return {
        ok: false,
        status: 'missing_vapid',
        message: 'Chave pública VAPID não configurada.',
      };
    }

    const messaging = this.initialize();
    if (!messaging) {
      return {
        ok: false,
        status: 'error',
        message: 'Serviço Firebase Messaging indisponível neste navegador.',
      };
    }

    const swReg = await this.getActiveServiceWorkerRegistration();
    if (!swReg) {
      return {
        ok: false,
        status: 'sw_unavailable',
        message: 'Service Worker do PWA ainda não está ativo. Recarregue a página e tente novamente.',
      };
    }

    try {
      const token = await getToken(messaging, {
        vapidKey,
        serviceWorkerRegistration: swReg,
      });
      if (!token) {
        return {
          ok: false,
          status: 'error',
          message: 'O navegador não retornou um token de push válido.',
        };
      }

      this.currentTokenCache = token;
      const deviceId = getOrCreateDeviceId();
      const meta = describeCurrentDevice();
      const now = Date.now();
      const fingerprint = maskFcmToken(token);

      // Persiste instalação na subcoleção privada do usuário (inclui token para o backend Admin SDK)
      await setDoc(
        doc(db, 'users', userId, 'pushDevices', deviceId),
        {
          deviceId,
          token,
          tokenFingerprint: fingerprint,
          label: meta.label,
          platform: meta.platform,
          isStandalonePwa: meta.isStandalonePwa,
          active: true,
          updatedAt: now,
          createdAt: now,
        },
        { merge: true }
      );

      // Mantém compatibilidade com array fcmTokens APENAS se o perfil existir e não estiver excluído
      // (nunca usa setDoc merge para não recriar documento fantasma de conta excluída!)
      const userDocRef = doc(db, 'users', userId);
      const userSnap = await getDoc(userDocRef);
      const userData = userSnap.data();
      if (
        userSnap.exists() &&
        userData?.deleted !== true &&
        userData?.status !== 'deleted' &&
        (userData?.email || userData?.fullName || userData?.name || userData?.username)
      ) {
        await updateDoc(userDocRef, {
          fcmTokens: arrayUnion(token),
          lastTokenUpdate: new Date(now).toISOString(),
          'notificationPreferences.pushEnabled': true,
          'notificationPreferences.timezone': DEFAULT_NOTIFICATION_PREFERENCES.timezone,
        }).catch(() => {});
      }

      try {
        window.localStorage.setItem(LAST_TOKEN_FINGERPRINT_KEY, fingerprint);
      } catch {
        // silencioso
      }

      return {
        ok: true,
        status: 'registered',
        deviceId,
        message: `Notificações push ativadas para ${meta.label}.`,
      };
    } catch {
      return {
        ok: false,
        status: 'error',
        message: 'Falha ao obter/registrar token push no Firebase.',
      };
    }
  }

  /**
   * Desativa e desvincula o dispositivo atual (usado nas Configurações e no Logout).
   */
  static async unlinkCurrentDevice(userId: string): Promise<void> {
    const deviceId = getOrCreateDeviceId();
    try {
      const deviceRef = doc(db, 'users', userId, 'pushDevices', deviceId);
      const snap = await getDoc(deviceRef);
      const storedToken = snap.exists() ? (snap.data()?.token as string | undefined) : this.currentTokenCache || undefined;

      if (snap.exists()) {
        await deleteDoc(deviceRef);
      }
      if (storedToken) {
        await updateDoc(doc(db, 'users', userId), {
          fcmTokens: arrayRemove(storedToken),
        }).catch(() => {});
      }
      if (this.messaging) {
        await deleteToken(this.messaging).catch(() => {});
      }
      this.currentTokenCache = null;
    } catch {
      // nunca bloqueia logout ou interface
    }
  }

  /**
   * Lista as instalações notificáveis do usuário sem expor o token bruto.
   */
  static async listUserDevices(userId: string): Promise<PushDeviceRecord[]> {
    const snap = await getDocs(collection(db, 'users', userId, 'pushDevices'));
    return snap.docs
      .map((d) => {
        const data = d.data() as any;
        return {
          deviceId: data.deviceId || d.id,
          label: data.label || 'Dispositivo Web',
          platform: data.platform || 'Web',
          isStandalonePwa: Boolean(data.isStandalonePwa),
          tokenFingerprint: data.tokenFingerprint || maskFcmToken(data.token || ''),
          active: data.active !== false,
          createdAt: Number(data.createdAt) || 0,
          updatedAt: Number(data.updatedAt) || 0,
        };
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  /**
   * Remove uma instalação específica do usuário (revoga push naquele dispositivo).
   */
  static async removeUserDevice(userId: string, deviceId: string): Promise<void> {
    const deviceRef = doc(db, 'users', userId, 'pushDevices', deviceId);
    const snap = await getDoc(deviceRef);
    const storedToken = snap.exists() ? (snap.data()?.token as string | undefined) : undefined;
    await deleteDoc(deviceRef);
    if (storedToken) {
      await updateDoc(doc(db, 'users', userId), {
        fcmTokens: arrayRemove(storedToken),
      }).catch(() => {});
    }
  }

  /**
   * Lê preferências de notificação do usuário no Firestore.
   */
  static async getUserPreferences(userId: string): Promise<NotificationPreferences> {
    const snap = await getDoc(doc(db, 'users', userId));
    const raw = snap.exists() ? snap.data()?.notificationPreferences : null;
    return normalizeNotificationPreferences(raw);
  }

  /**
   * Salva preferências de notificação do usuário no Firestore.
   */
  static async saveUserPreferences(
    userId: string,
    prefs: NotificationPreferences
  ): Promise<void> {
    await updateDoc(doc(db, 'users', userId), {
      notificationPreferences: normalizeNotificationPreferences(prefs),
      updatedAt: new Date().toISOString(),
    });
  }

  /**
   * Escuta mensagens FCM em primeiro plano (foreground).
   */
  static onForegroundMessage(callback: (payload: any) => void): () => void {
    const messaging = this.initialize();
    if (!messaging) return () => {};
    return onMessage(messaging, (payload) => {
      callback(payload);
    });
  }
}
