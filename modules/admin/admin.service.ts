import {
  collection,
  doc,
  getDoc,
  setDoc,
  addDoc,
  query,
  where,
  limit,
  getDocs,
  getCountFromServer,
  QueryConstraint,
} from 'firebase/firestore';
import { db } from '../../firebase';
import type { UserDeletionImpact } from './admin.utils';
import { isUserAdmin } from './admin.utils';

export interface PlatformSystemConfig {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  announcement: {
    enabled: boolean;
    type: 'info' | 'warning' | 'maintenance';
    title: string;
    message: string;
  };
  featureFlags: {
    allowNewSignups: boolean;
    enableFeedPosting: boolean;
    enablePrintOrders: boolean;
    enablePublicPrintShops: boolean;
    enableEventsCreation: boolean;
    enableResearches: boolean;
    enableDirectChat: boolean;
  };
  limits: {
    maxUploadMb: number;
    maxDailyPrintOrdersPerUser: number;
    defaultCommissionRate: number;
    maxPostsPerHour: number;
    autoHideReportThreshold: number;
  };
  moderation: {
    requireEmailVerification: boolean;
    allowedEmailDomains: string[];
    blockedKeywords: string[];
  };
  branding: {
    supportEmail: string;
    supportWhatsapp?: string;
    termsUrl: string;
    privacyUrl: string;
  };
  disciplinesConfig: {
    enableAutoReminders: boolean;
    defaultReminderLeadHours: number;
    enableDisciplineAnnouncements: boolean;
    globalDisciplineNotice: string;
  };
  updatedAt?: number;
  updatedBy?: string;
}

export const DEFAULT_PLATFORM_CONFIG: PlatformSystemConfig = {
  maintenanceMode: false,
  maintenanceMessage:
    'Estamos realizando uma manutenção programada para melhorar a estabilidade do Thoth. Voltamos em breve.',
  announcement: {
    enabled: false,
    type: 'info',
    title: '',
    message: '',
  },
  featureFlags: {
    allowNewSignups: true,
    enableFeedPosting: true,
    enablePrintOrders: true,
    enablePublicPrintShops: true,
    enableEventsCreation: true,
    enableResearches: true,
    enableDirectChat: true,
  },
  limits: {
    maxUploadMb: 25,
    maxDailyPrintOrdersPerUser: 20,
    defaultCommissionRate: 10,
    maxPostsPerHour: 15,
    autoHideReportThreshold: 5,
  },
  moderation: {
    requireEmailVerification: false,
    allowedEmailDomains: [],
    blockedKeywords: [],
  },
  branding: {
    supportEmail: 'suporte@plataformathoth.com.br',
    supportWhatsapp: '5521999999999',
    termsUrl: 'https://plataformathoth.com.br/termos',
    privacyUrl: 'https://plataformathoth.com.br/privacidade',
  },
  disciplinesConfig: {
    enableAutoReminders: true,
    defaultReminderLeadHours: 24,
    enableDisciplineAnnouncements: true,
    globalDisciplineNotice: '',
  },
};

export interface GlobalLookupResult {
  collection: string;
  id: string;
  label: string;
  subtitle: string;
  data: Record<string, any>;
}

export class AdminService {
  /**
   * Contagem server-side escalável (1 leitura agregada mesmo com milhões de documentos).
   */
  static async getCount(
    collectionName: string,
    constraints: QueryConstraint[] = []
  ): Promise<number> {
    try {
      const q =
        constraints.length > 0
          ? query(collection(db, collectionName), ...constraints)
          : collection(db, collectionName);
      const snap = await getCountFromServer(q);
      return snap.data().count;
    } catch {
      return 0;
    }
  }

  /**
   * Registra ação administrativa na trilha de auditoria imutável.
   */
  static async logAction(payload: {
    action: string;
    targetCollection: string;
    targetId: string;
    summary: string;
    adminUid?: string;
    adminEmail?: string;
  }): Promise<void> {
    try {
      await addDoc(collection(db, 'adminAuditLogs'), {
        ...payload,
        timestamp: Date.now(),
      });
    } catch (error) {
      console.warn('[AdminService] Falha ao gravar audit log:', error);
    }
  }

  /**
   * Carrega configurações globais e feature flags da plataforma.
   */
  static async getPlatformConfig(): Promise<PlatformSystemConfig> {
    try {
      const snap = await getDoc(doc(db, 'systemConfig', 'platform'));
      if (!snap.exists()) return DEFAULT_PLATFORM_CONFIG;
      const data = snap.data() as Partial<PlatformSystemConfig>;
      return {
        ...DEFAULT_PLATFORM_CONFIG,
        ...data,
        announcement: {
          ...DEFAULT_PLATFORM_CONFIG.announcement,
          ...(data.announcement || {}),
        },
        featureFlags: {
          ...DEFAULT_PLATFORM_CONFIG.featureFlags,
          ...(data.featureFlags || {}),
        },
        limits: {
          ...DEFAULT_PLATFORM_CONFIG.limits,
          ...(data.limits || {}),
        },
        moderation: {
          ...DEFAULT_PLATFORM_CONFIG.moderation,
          ...(data.moderation || {}),
        },
        branding: {
          ...DEFAULT_PLATFORM_CONFIG.branding,
          ...(data.branding || {}),
        },
        disciplinesConfig: {
          ...DEFAULT_PLATFORM_CONFIG.disciplinesConfig,
          ...(data.disciplinesConfig || {}),
        },
      };
    } catch {
      return DEFAULT_PLATFORM_CONFIG;
    }
  }

  /**
   * Salva configurações globais e feature flags em `systemConfig/platform`.
   */
  static async savePlatformConfig(
    config: PlatformSystemConfig,
    admin?: { uid?: string; email?: string | null }
  ): Promise<void> {
    const next: PlatformSystemConfig = {
      ...config,
      updatedAt: Date.now(),
      updatedBy: admin?.email || admin?.uid || 'admin',
    };
    await setDoc(doc(db, 'systemConfig', 'platform'), next, { merge: true });
    await this.logAction({
      action: 'UPDATE_SYSTEM_CONFIG',
      targetCollection: 'systemConfig',
      targetId: 'platform',
      summary: `Configurações globais atualizadas (Manutenção: ${next.maintenanceMode ? 'ON' : 'OFF'})`,
      adminUid: admin?.uid,
      adminEmail: admin?.email || undefined,
    });
  }

  /**
   * Analisa vínculos de uma conta em toda a plataforma antes de permitir exclusão (O(1) server-side counts).
   */
  static async analyzeUserDeletionImpact(target: {
    id: string;
    email?: string;
    role?: string;
  }): Promise<UserDeletionImpact> {
    const emailLower = (target.email || '').trim().toLowerCase();
    const [
      stationsSnap,
      printRequests,
      posts,
      disciplines,
      eventsByAuthor,
      researches,
      badges,
    ] = await Promise.all([
      emailLower ? getDocs(collection(db, 'printerStations')).catch(() => null) : Promise.resolve(null),
      this.getCount('printRequests', [where('customerId', '==', target.id)]),
      this.getCount('posts', [where('author.id', '==', target.id)]),
      this.getCount('disciplines', [where('teacherId', '==', target.id)]),
      this.getCount('events', [where('author.id', '==', target.id)]),
      this.getCount('researches', [where('authorId', '==', target.id)]),
      this.getCount('badges', [where('creatorId', '==', target.id)]),
    ]);

    const linkedStationNames: string[] = [];
    if (stationsSnap && emailLower) {
      stationsSnap.forEach((d) => {
        const data = d.data();
        const owner = String(data.ownerEmail || '').trim().toLowerCase();
        if (owner && owner === emailLower) {
          linkedStationNames.push(`${data.name || 'Gráfica'} (${data.stationId || d.id})`);
        }
      });
    }

    return {
      printerStations: linkedStationNames.length,
      linkedStationNames,
      printRequests,
      posts,
      disciplines,
      events: eventsByAuthor,
      researches,
      badges,
      isAdminAccount: isUserAdmin(target),
    };
  }

  /**
   * Busca direta escalável (Meta-style lookup) por ID exato, @username, e-mail ou stationId.
   * Nunca faz full-collection scan.
   */
  static async directLookup(rawInput: string): Promise<GlobalLookupResult[]> {
    const input = rawInput.trim();
    if (!input) return [];

    const results: GlobalLookupResult[] = [];
    const normalizedHandle = input.replace(/^@/, '').toLowerCase();

    const lookups: Array<Promise<void>> = [];

    // 1. E-mail exato em users
    if (input.includes('@') && input.includes('.')) {
      lookups.push(
        getDocs(query(collection(db, 'users'), where('email', '==', input), limit(5)))
          .then((snap) => {
            snap.forEach((d) => {
              const data = d.data();
              results.push({
                collection: 'users',
                id: d.id,
                label: data.fullName || data.name || data.email || d.id,
                subtitle: `Usuário · ${data.email || ''} · ${data.role || 'Estudante'}`,
                data: { id: d.id, ...data },
              });
            });
          })
          .catch(() => {})
      );
    }

    // 2. Username exato em users
    lookups.push(
      getDocs(query(collection(db, 'users'), where('username', '==', normalizedHandle), limit(5)))
        .then((snap) => {
          snap.forEach((d) => {
            if (results.some((r) => r.collection === 'users' && r.id === d.id)) return;
            const data = d.data();
            results.push({
              collection: 'users',
              id: d.id,
              label: data.fullName || data.name || `@${normalizedHandle}`,
              subtitle: `Usuário · @${data.username || normalizedHandle} · ${data.role || 'Estudante'}`,
              data: { id: d.id, ...data },
            });
          });
        })
        .catch(() => {})
    );

    // 3. stationId exato em printerStations
    lookups.push(
      getDocs(query(collection(db, 'printerStations'), where('stationId', '==', input), limit(5)))
        .then((snap) => {
          snap.forEach((d) => {
            const data = d.data();
            results.push({
              collection: 'printerStations',
              id: d.id,
              label: data.name || input,
              subtitle: `Gráfica · Estação ${data.stationId} · ${data.status || 'active'}`,
              data: { id: d.id, ...data },
            });
          });
        })
        .catch(() => {})
    );

    // 4. Direct Document ID getDoc nas coleções principais (custo O(1))
    const directCollections: Array<{ col: string; labelFn: (d: any) => string; tag: string }> = [
      { col: 'users', labelFn: (d) => d.fullName || d.name || d.email || input, tag: 'Usuário' },
      { col: 'posts', labelFn: (d) => (d.content || 'Publicação').slice(0, 70), tag: 'Post' },
      { col: 'disciplines', labelFn: (d) => d.name || d.title || 'Disciplina', tag: 'Disciplina' },
      { col: 'events', labelFn: (d) => d.title || d.name || 'Evento', tag: 'Evento' },
      { col: 'researches', labelFn: (d) => d.title || 'Pesquisa', tag: 'Pesquisa' },
      { col: 'badges', labelFn: (d) => d.name || d.title || 'Emblema', tag: 'Emblema' },
      { col: 'printRequests', labelFn: (d) => d.fileName || 'Pedido', tag: 'Pedido' },
    ];

    for (const item of directCollections) {
      lookups.push(
        getDoc(doc(db, item.col, input))
          .then((snap) => {
            if (!snap.exists()) return;
            if (results.some((r) => r.collection === item.col && r.id === snap.id)) return;
            const data = snap.data();
            results.push({
              collection: item.col,
              id: snap.id,
              label: item.labelFn(data),
              subtitle: `${item.tag} · ID ${snap.id}`,
              data: { id: snap.id, ...data },
            });
          })
          .catch(() => {})
      );
    }

    await Promise.all(lookups);
    return results;
  }
}
