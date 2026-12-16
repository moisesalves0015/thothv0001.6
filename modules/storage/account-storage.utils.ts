/**
 * Utilitários puros de análise, categorização e cálculo de cota (SaaS-ready)
 * para o painel "Armazenamento da Conta" em Configurações.
 */

export type StorageCategoryId =
  | 'posts_media'
  | 'files_docs'
  | 'chats'
  | 'badges_bg'
  | 'profile';

export type StoragePlanId = 'free' | 'plus' | 'pro';

export interface StoragePlanConfig {
  id: StoragePlanId;
  label: string;
  quotaBytes: number;
  description: string;
}

export const STORAGE_PLANS: Record<StoragePlanId, StoragePlanConfig> = {
  free: {
    id: 'free',
    label: 'Plano Gratuito',
    quotaBytes: 500 * 1024 * 1024, // 500 MB
    description: 'Ideal para uso acadêmico diário',
  },
  plus: {
    id: 'plus',
    label: 'Thoth Plus',
    quotaBytes: 5 * 1024 * 1024 * 1024, // 5 GB
    description: 'Mais espaço para arquivos, vídeos e mídias',
  },
  pro: {
    id: 'pro',
    label: 'Thoth Pro',
    quotaBytes: 25 * 1024 * 1024 * 1024, // 25 GB
    description: 'Armazenamento expandido para criadores e grupos',
  },
};

export interface StorageCategoryMeta {
  id: StorageCategoryId;
  label: string;
  shortLabel: string;
  description: string;
  colorClass: string;
  dotClass: string;
  hex: string;
}

export const STORAGE_CATEGORY_META: Record<StorageCategoryId, StorageCategoryMeta> = {
  posts_media: {
    id: 'posts_media',
    label: 'Fotos e Publicações',
    shortLabel: 'Publicações',
    description: 'Imagens e vídeos publicados no feed',
    colorClass: 'bg-[#006c55]',
    dotClass: 'bg-[#006c55]',
    hex: '#006c55',
  },
  files_docs: {
    id: 'files_docs',
    label: 'Arquivos e Documentos',
    shortLabel: 'Arquivos',
    description: 'PDFs, planilhas, slides e anexos',
    colorClass: 'bg-blue-500',
    dotClass: 'bg-blue-500',
    hex: '#3b82f6',
  },
  chats: {
    id: 'chats',
    label: 'Conversas',
    shortLabel: 'Conversas',
    description: 'Mídias e anexos enviados no chat',
    colorClass: 'bg-violet-500',
    dotClass: 'bg-violet-500',
    hex: '#8b5cf6',
  },
  badges_bg: {
    id: 'badges_bg',
    label: 'Emblemas e Plano de Fundo',
    shortLabel: 'Emblemas/Fundo',
    description: 'Ativos do mural, GIFs e papéis de parede',
    colorClass: 'bg-amber-500',
    dotClass: 'bg-amber-500',
    hex: '#f59e0b',
  },
  profile: {
    id: 'profile',
    label: 'Foto de Perfil',
    shortLabel: 'Perfil',
    description: 'Avatares enviados na conta',
    colorClass: 'bg-slate-400',
    dotClass: 'bg-slate-400',
    hex: '#94a3b8',
  },
};

export const STORAGE_CATEGORY_ORDER: StorageCategoryId[] = [
  'posts_media',
  'files_docs',
  'chats',
  'badges_bg',
  'profile',
];

export interface AccountStorageItem {
  fullPath: string;
  name: string;
  sizeBytes: number;
  contentType: string;
  updatedAt?: string;
  downloadUrl?: string;
  category: StorageCategoryId;
  chatId?: string;
  isActiveAsset?: boolean;
}

export interface ChatStorageGroup {
  chatId: string;
  chatName: string;
  chatAvatar?: string;
  chatType?: string;
  totalBytes: number;
  itemCount: number;
  items: AccountStorageItem[];
}

export interface StorageCategorySummary {
  id: StorageCategoryId;
  meta: StorageCategoryMeta;
  totalBytes: number;
  itemCount: number;
  percentOfQuota: number;
  percentOfUsed: number;
}

export interface AccountStorageSummary {
  totalBytes: number;
  totalItems: number;
  quotaBytes: number;
  remainingBytes: number;
  usagePercent: number;
  status: 'healthy' | 'warning' | 'critical';
  plan: StoragePlanConfig;
  categories: StorageCategorySummary[];
  chatGroups: ChatStorageGroup[];
  largestItems: AccountStorageItem[];
  unusedBackgrounds: AccountStorageItem[];
  unusedAvatars: AccountStorageItem[];
}

export function resolveUserStoragePlan(profile?: {
  storagePlan?: string;
  storageQuotaBytes?: number;
} | null): StoragePlanConfig {
  const rawPlan = String(profile?.storagePlan || 'free').toLowerCase() as StoragePlanId;
  const base = STORAGE_PLANS[rawPlan] || STORAGE_PLANS.free;
  if (typeof profile?.storageQuotaBytes === 'number' && profile.storageQuotaBytes > 0) {
    return { ...base, quotaBytes: profile.storageQuotaBytes };
  }
  return base;
}

export function extractChatIdFromStoragePath(fullPath: string): string | undefined {
  const normalized = String(fullPath || '').replace(/^\/+/, '');
  const match = normalized.match(/^users\/[^/]+\/chat-attachments\/([^/]+)\//i);
  return match ? match[1] : undefined;
}

const MEDIA_MIME_RE = /^(image|video|audio)\//i;
const MEDIA_EXT_RE = /\.(png|jpe?g|webp|gif|avif|heic|mp4|webm|mov|m4v|mp3|wav|ogg)$/i;

export function classifyStorageItem(fullPath: string, contentType = ''): StorageCategoryId {
  const normalized = String(fullPath || '').replace(/^\/+/, '').toLowerCase();

  if (normalized.includes('/chat-attachments/') || normalized.startsWith('chats/')) {
    return 'chats';
  }
  if (normalized.startsWith('avatars/')) {
    return 'profile';
  }
  if (
    normalized.startsWith('badges/') ||
    normalized.includes('/badges/') ||
    normalized.includes('/backgrounds/')
  ) {
    return 'badges_bg';
  }

  const isMedia = MEDIA_MIME_RE.test(contentType) || MEDIA_EXT_RE.test(normalized);
  if (normalized.startsWith('posts/')) {
    return isMedia ? 'posts_media' : 'files_docs';
  }

  return isMedia ? 'posts_media' : 'files_docs';
}

export function formatBytes(bytes: number): string {
  const safe = Math.max(0, Number(bytes) || 0);
  if (safe < 1024) return `${Math.round(safe)} B`;
  const kb = safe / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1).replace('.', ',')} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb >= 100 ? 0 : 1).replace('.', ',')} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2).replace('.', ',')} GB`;
}

export function computeStorageSummary(
  items: AccountStorageItem[],
  plan: StoragePlanConfig = STORAGE_PLANS.free,
  chatMetaMap: Record<string, { name: string; avatar?: string; type?: string }> = {}
): AccountStorageSummary {
  const quotaBytes = Math.max(1, plan.quotaBytes);
  const totalBytes = items.reduce((acc, item) => acc + Math.max(0, item.sizeBytes || 0), 0);
  const remainingBytes = Math.max(0, quotaBytes - totalBytes);
  const usagePercent = Math.min(100, Number(((totalBytes / quotaBytes) * 100).toFixed(1)));

  const status: 'healthy' | 'warning' | 'critical' =
    usagePercent >= 90 ? 'critical' : usagePercent >= 70 ? 'warning' : 'healthy';

  const catTotals: Record<StorageCategoryId, { bytes: number; count: number }> = {
    posts_media: { bytes: 0, count: 0 },
    files_docs: { bytes: 0, count: 0 },
    chats: { bytes: 0, count: 0 },
    badges_bg: { bytes: 0, count: 0 },
    profile: { bytes: 0, count: 0 },
  };

  const chatMap = new Map<string, AccountStorageItem[]>();

  for (const item of items) {
    const bucket = catTotals[item.category] || catTotals.files_docs;
    bucket.bytes += Math.max(0, item.sizeBytes || 0);
    bucket.count += 1;

    if (item.category === 'chats') {
      const cid = item.chatId || extractChatIdFromStoragePath(item.fullPath) || 'outros';
      const list = chatMap.get(cid) || [];
      list.push(item);
      chatMap.set(cid, list);
    }
  }

  const categories: StorageCategorySummary[] = STORAGE_CATEGORY_ORDER.map((id) => {
    const { bytes, count } = catTotals[id];
    return {
      id,
      meta: STORAGE_CATEGORY_META[id],
      totalBytes: bytes,
      itemCount: count,
      percentOfQuota: Number(((bytes / quotaBytes) * 100).toFixed(2)),
      percentOfUsed: totalBytes > 0 ? Number(((bytes / totalBytes) * 100).toFixed(1)) : 0,
    };
  });

  const chatGroups: ChatStorageGroup[] = Array.from(chatMap.entries())
    .map(([chatId, groupItems]) => {
      const sortedItems = [...groupItems].sort((a, b) => b.sizeBytes - a.sizeBytes);
      const groupBytes = sortedItems.reduce((sum, i) => sum + i.sizeBytes, 0);
      const meta = chatMetaMap[chatId];
      return {
        chatId,
        chatName: meta?.name || `Conversa ${chatId.slice(0, 6)}`,
        chatAvatar: meta?.avatar,
        chatType: meta?.type,
        totalBytes: groupBytes,
        itemCount: sortedItems.length,
        items: sortedItems,
      };
    })
    .sort((a, b) => b.totalBytes - a.totalBytes);

  const largestItems = [...items]
    .sort((a, b) => b.sizeBytes - a.sizeBytes)
    .slice(0, 20);

  const unusedBackgrounds = items
    .filter((i) => i.fullPath.toLowerCase().includes('/backgrounds/') && !i.isActiveAsset)
    .sort((a, b) => b.sizeBytes - a.sizeBytes);

  const unusedAvatars = items
    .filter((i) => i.category === 'profile' && !i.isActiveAsset)
    .sort((a, b) => b.sizeBytes - a.sizeBytes);

  return {
    totalBytes,
    totalItems: items.length,
    quotaBytes,
    remainingBytes,
    usagePercent,
    status,
    plan,
    categories,
    chatGroups,
    largestItems,
    unusedBackgrounds,
    unusedAvatars,
  };
}
