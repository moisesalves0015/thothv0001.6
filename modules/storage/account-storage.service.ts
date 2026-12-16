import { db, storage } from '../../firebase';
import {
  ref,
  listAll,
  getMetadata,
  getDownloadURL,
  deleteObject,
  StorageReference,
} from 'firebase/storage';
import { doc, getDoc } from 'firebase/firestore';
import { ChatService } from '../chat/chat.service';
import {
  AccountStorageItem,
  AccountStorageSummary,
  classifyStorageItem,
  computeStorageSummary,
  extractChatIdFromStoragePath,
  resolveUserStoragePlan,
} from './account-storage.utils';

async function listFolderRecursively(folderRef: StorageReference, maxDepth = 4): Promise<StorageReference[]> {
  if (maxDepth < 0) return [];
  try {
    const result = await listAll(folderRef);
    const nested = await Promise.all(
      result.prefixes.map((subRef) => listFolderRecursively(subRef, maxDepth - 1))
    );
    return [...result.items, ...nested.flat()];
  } catch {
    // Pasta pode ainda não existir ou não ter arquivos
    return [];
  }
}

async function resolveChatMetadata(
  chatIds: string[],
  currentUid: string
): Promise<Record<string, { name: string; avatar?: string; type?: string }>> {
  const uniqueIds = Array.from(new Set(chatIds.filter((id) => id && id !== 'outros')));
  const metaMap: Record<string, { name: string; avatar?: string; type?: string }> = {};

  await Promise.all(
    uniqueIds.map(async (chatId) => {
      try {
        const snap = await getDoc(doc(db, 'chats', chatId));
        if (!snap.exists()) {
          metaMap[chatId] = { name: 'Conversa arquivada', type: 'direct' };
          return;
        }
        const data = snap.data() as any;
        if (data.type === 'direct' && Array.isArray(data.members)) {
          const otherUid = data.members.find((m: string) => m !== currentUid);
          if (otherUid) {
            const otherProfile = await ChatService.getUserProfile(otherUid);
            if (otherProfile) {
              metaMap[chatId] = {
                name: otherProfile.fullName || otherProfile.name || 'Contato',
                avatar: otherProfile.avatar,
                type: 'direct',
              };
              return;
            }
          }
        }
        metaMap[chatId] = {
          name: data.name || 'Grupo de Conversa',
          avatar: data.avatar,
          type: data.type || 'group',
        };
      } catch {
        metaMap[chatId] = { name: `Conversa ${chatId.slice(0, 6)}`, type: 'direct' };
      }
    })
  );

  return metaMap;
}

export class AccountStorageService {
  /**
   * Varre todas as pastas do usuário no Firebase Storage e gera o relatório completo
   * estilo armazenamento nativo (iOS/Android), agrupando por categoria e conversa por conversa.
   */
  static async scanAccountStorage(
    uid: string,
    options?: {
      activeAvatarUrl?: string | null;
      activeBackgroundUrl?: string | null;
      userProfile?: { storagePlan?: string; storageQuotaBytes?: number } | null;
    }
  ): Promise<AccountStorageSummary> {
    const roots = [
      ref(storage, `posts/${uid}`),
      ref(storage, `users/${uid}`),
      ref(storage, `badges/${uid}`),
      ref(storage, `avatars/${uid}`),
    ];

    const allRefsNested = await Promise.all(roots.map((r) => listFolderRecursively(r)));
    const allRefs = allRefsNested.flat();

    // Também checa avatar legado diretamente em avatars/{uid} (arquivo único)
    try {
      const legacyAvatarRef = ref(storage, `avatars/${uid}`);
      await getMetadata(legacyAvatarRef);
      allRefs.push(legacyAvatarRef);
    } catch {
      // Sem arquivo legado direto
    }

    const activeAvatar = options?.activeAvatarUrl || '';
    const activeBg = options?.activeBackgroundUrl || '';

    const rawItems = await Promise.all(
      allRefs.map(async (itemRef): Promise<AccountStorageItem | null> => {
        try {
          const meta = await getMetadata(itemRef);
          const fullPath = meta.fullPath || itemRef.fullPath;
          const contentType = meta.contentType || '';
          const category = classifyStorageItem(fullPath, contentType);
          const chatId = category === 'chats' ? extractChatIdFromStoragePath(fullPath) : undefined;
          const encodedPath = encodeURIComponent(fullPath);

          const isActiveAsset =
            (category === 'profile' && Boolean(activeAvatar) && (activeAvatar.includes(encodedPath) || activeAvatar.includes(itemRef.name))) ||
            (fullPath.toLowerCase().includes('/backgrounds/') && Boolean(activeBg) && (activeBg.includes(encodedPath) || activeBg.includes(itemRef.name)));

          return {
            fullPath,
            name: meta.name || itemRef.name,
            sizeBytes: Number(meta.size) || 0,
            contentType,
            updatedAt: meta.updated || meta.timeCreated,
            category,
            chatId,
            isActiveAsset,
          };
        } catch {
          return null;
        }
      })
    );

    const items = rawItems.filter((item): item is AccountStorageItem => item !== null);
    const chatIds = items.filter((i) => i.chatId).map((i) => i.chatId as string);
    const chatMetaMap = await resolveChatMetadata(chatIds, uid);
    const plan = resolveUserStoragePlan(options?.userProfile);

    return computeStorageSummary(items, plan, chatMetaMap);
  }

  /**
   * Obtém a URL de download sob demanda para pré-visualização ou abertura do arquivo.
   */
  static async getItemDownloadUrl(fullPath: string): Promise<string> {
    return getDownloadURL(ref(storage, fullPath));
  }

  /**
   * Remove um arquivo específico do Storage do usuário.
   */
  static async deleteItem(fullPath: string): Promise<void> {
    await deleteObject(ref(storage, fullPath));
  }

  /**
   * Remove múltiplos arquivos em lote (ex: limpar mídia de uma conversa ou fundos antigos).
   */
  static async deleteItems(
    items: Pick<AccountStorageItem, 'fullPath' | 'sizeBytes'>[]
  ): Promise<{ deletedCount: number; freedBytes: number; failedCount: number }> {
    let deletedCount = 0;
    let freedBytes = 0;
    let failedCount = 0;

    await Promise.all(
      items.map(async (item) => {
        try {
          await deleteObject(ref(storage, item.fullPath));
          deletedCount += 1;
          freedBytes += Math.max(0, item.sizeBytes || 0);
        } catch {
          failedCount += 1;
        }
      })
    );

    return { deletedCount, freedBytes, failedCount };
  }

  /**
   * Limpa caches temporários locais do navegador sem encerrar a sessão do usuário.
   */
  static async clearLocalBrowserCache(): Promise<{ clearedKeys: number; clearedCaches: number }> {
    let clearedKeys = 0;
    let clearedCaches = 0;

    try {
      const removablePrefixes = ['thoth_ads_', 'thoth_cache_', 'thoth_feed_', 'thoth_preview_'];
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && removablePrefixes.some((p) => key.startsWith(p))) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => {
        localStorage.removeItem(k);
        clearedKeys += 1;
      });
    } catch {
      // Ignora restrições de storage
    }

    try {
      if (typeof window !== 'undefined' && 'caches' in window) {
        const names = await window.caches.keys();
        await Promise.all(
          names.map(async (name) => {
            if (!name.includes('workbox-precache')) {
              const ok = await window.caches.delete(name);
              if (ok) clearedCaches += 1;
            }
          })
        );
      }
    } catch {
      // Ignora em ambientes sem Cache API
    }

    return { clearedKeys, clearedCaches };
  }
}
