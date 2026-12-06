import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { db } from '../../firebase';
import { Badge, Post, Reminder, SharedChatItem, SharedItemKind, ThothEvent } from '../../types';
import { ReminderService } from '../reminder/reminder.service';
import { ChatService } from './chat.service';

function extractMillis(val: any): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  const parsed = new Date(val).getTime();
  return isNaN(parsed) ? 0 : parsed;
}

export class ChatShareService {
  static formatSharedPreviewLabel(item: SharedChatItem): string {
    switch (item.kind) {
      case 'post':
        return `Publicação: ${item.title}`;
      case 'event':
        return `Evento: ${item.title}`;
      case 'profile':
        return `Perfil: ${item.title}`;
      case 'reminder':
        return `Lembrete: ${item.title}`;
      case 'badge':
        return `Emblema: ${item.title}`;
      default:
        return item.title;
    }
  }

  static fromPost(post: Post, currentUserId?: string): SharedChatItem {
    const isRepost = Boolean(
      post.originalPostId ||
      (currentUserId && post.author?.id !== currentUserId && post.repostedBy?.some((r) => r.uid === currentUserId))
    );
    const displayAuthor = post.originalAuthor || post.author;
    const snippet = (post.content || '').trim();
    const authorName = displayAuthor?.name || 'Estudante';

    return {
      kind: 'post',
      id: post.id,
      title: isRepost ? `Repost · ${authorName}` : `Post de ${authorName}`,
      subtitle: displayAuthor?.username ? `@${displayAuthor.username}` : undefined,
      description:
        snippet ||
        (post.images?.length
          ? `${post.images.length} imagem(ns) anexada(s)`
          : post.attachmentFile?.name
            ? `Arquivo: ${post.attachmentFile.name}`
            : 'Compartilhado da rede Thoth'),
      imageUrl: post.images?.[0],
      route: displayAuthor?.username ? `/${displayAuthor.username}` : '/home',
      meta: {
        authorName,
        authorUsername: displayAuthor?.username,
        authorAvatar: displayAuthor?.avatar,
        postType: post.postType,
        isRepost,
        repostedByLabel: isRepost ? 'Repostado por você' : 'Meu post',
      },
    };
  }

  static fromEvent(ev: Partial<ThothEvent> & { id: string; title: string }): SharedChatItem {
    let dateStr = '';
    try {
      const raw = ev.date?.toDate ? ev.date.toDate() : ev.date ? new Date(ev.date) : null;
      if (raw && !isNaN(raw.getTime())) {
        dateStr = raw.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
      }
    } catch {
      dateStr = '';
    }
    return {
      kind: 'event',
      id: ev.id,
      title: ev.title,
      subtitle: ev.location || 'Evento Acadêmico',
      description: ev.description || undefined,
      imageUrl: ev.coverImage,
      route: `/eventos/${ev.id}`,
      meta: {
        date: dateStr,
        location: ev.location,
      },
    };
  }

  static fromProfile(profile: {
    id: string;
    name?: string;
    fullName?: string;
    displayName?: string;
    username?: string;
    avatar?: string;
    photoURL?: string;
    course?: string;
    university?: string;
    bio?: string;
  }): SharedChatItem {
    const displayName = profile.fullName || profile.name || profile.displayName || 'Estudante';
    const handle = profile.username || profile.id;
    return {
      kind: 'profile',
      id: profile.id,
      title: displayName,
      subtitle: profile.username ? `@${profile.username}` : undefined,
      description: [profile.course, profile.university].filter(Boolean).join(' · ') || profile.bio || 'Perfil na Thoth',
      imageUrl: profile.photoURL || profile.avatar || `https://api.dicebear.com/7.x/initials/svg?seed=${displayName}`,
      route: `/${handle}`,
      meta: {
        authorUsername: profile.username,
        course: profile.course,
        university: profile.university,
      },
    };
  }

  static fromReminder(reminder: Reminder): SharedChatItem {
    const formattedDate = reminder.date ? reminder.date.split('-').reverse().join('/') : undefined;
    return {
      kind: 'reminder',
      id: reminder.id,
      title: reminder.title,
      subtitle: [formattedDate, reminder.time].filter(Boolean).join(' às ') || 'Lembrete',
      description: reminder.text || undefined,
      route: '/home',
      meta: {
        date: reminder.date,
        time: reminder.time,
        reminderType: reminder.type,
      },
    };
  }

  static fromBadge(badge: Badge): SharedChatItem {
    return {
      kind: 'badge',
      id: badge.id,
      title: badge.name,
      subtitle: badge.creatorName ? `por ${badge.creatorName}` : 'Emblema Thoth',
      description: `Formato ${badge.width}x${badge.height}`,
      imageUrl: badge.imageUrl,
      route: '/badges',
      meta: {
        authorName: badge.creatorName,
        badgeSize: `${badge.width}x${badge.height}`,
      },
    };
  }

  /**
   * Carrega especificamente os posts do usuário (próprios + reposts) e também os do feed geral
   */
  static async loadUserAndFeedPosts(userId: string): Promise<{
    mineAndReposts: SharedChatItem[];
    feed: SharedChatItem[];
  }> {
    const mineDocs = new Map<string, { raw: Post; ts: number }>();
    const feedDocs = new Map<string, { raw: Post; ts: number }>();

    // 1. Meus posts e reposts (PostService.repost salva author.id === userId com originalPostId)
    try {
      const ownSnap = await getDocs(
        query(collection(db, 'posts'), where('author.id', '==', userId))
      );
      ownSnap.docs.forEach((d) => {
        const data = d.data() as any;
        const post = {
          id: d.id,
          ...data,
          timestamp: data.createdAt || data.timestamp,
        } as Post;
        const ts = extractMillis(data.createdAt || data.timestamp);
        mineDocs.set(d.id, { raw: post, ts });
        feedDocs.set(d.id, { raw: post, ts });
      });
    } catch (e) {
      console.error('[ChatShareService] Error loading user posts:', e);
    }

    // 2. Posts recentes do feed (ordenados por createdAt) + captura qualquer repost referenciado em repostedBy
    try {
      const feedSnap = await getDocs(
        query(collection(db, 'posts'), orderBy('createdAt', 'desc'), limit(40))
      );
      feedSnap.docs.forEach((d) => {
        const data = d.data() as any;
        const post = {
          id: d.id,
          ...data,
          timestamp: data.createdAt || data.timestamp,
        } as Post;
        const ts = extractMillis(data.createdAt || data.timestamp);

        if (!feedDocs.has(d.id)) {
          feedDocs.set(d.id, { raw: post, ts });
        }

        const userInRepostedBy = Array.isArray(data.repostedBy)
          && data.repostedBy.some((r: any) => r?.uid === userId);
        // Evita duplicar se já existe o documento de repost criado pelo usuário apontando para este original
        const alreadyHaveRepostDoc = Array.from(mineDocs.values()).some(
          (entry) => entry.raw.originalPostId === d.id
        );
        if (userInRepostedBy && !mineDocs.has(d.id) && !alreadyHaveRepostDoc) {
          mineDocs.set(d.id, { raw: post, ts });
        }
      });
    } catch (e) {
      // Fallback sem orderBy se houver docs sem createdAt
      try {
        const fallbackSnap = await getDocs(query(collection(db, 'posts'), limit(40)));
        fallbackSnap.docs.forEach((d) => {
          const data = d.data() as any;
          const post = {
            id: d.id,
            ...data,
            timestamp: data.createdAt || data.timestamp,
          } as Post;
          const ts = extractMillis(data.createdAt || data.timestamp);
          if (!feedDocs.has(d.id)) feedDocs.set(d.id, { raw: post, ts });
        });
      } catch {
        // ignore
      }
      console.debug('[ChatShareService] Feed posts fallback:', e);
    }

    const sortNewest = (arr: { raw: Post; ts: number }[]) =>
      arr
        .sort((a, b) => b.ts - a.ts)
        .map((entry) => ChatShareService.fromPost(entry.raw, userId));

    return {
      mineAndReposts: sortNewest(Array.from(mineDocs.values())),
      feed: sortNewest(Array.from(feedDocs.values())),
    };
  }

  static async loadShareableItems(userId: string, kind: SharedItemKind): Promise<SharedChatItem[]> {
    try {
      switch (kind) {
        case 'post': {
          const { mineAndReposts } = await ChatShareService.loadUserAndFeedPosts(userId);
          return mineAndReposts;
        }

        case 'event': {
          const snap = await getDocs(query(collection(db, 'events'), limit(40)));
          const entries = snap.docs.map((d) => {
            const data = d.data() as any;
            return {
              item: ChatShareService.fromEvent({ id: d.id, ...data }),
              ts: extractMillis(data.date || data.createdAt),
            };
          });
          entries.sort((a, b) => b.ts - a.ts);
          return entries.map((e) => e.item);
        }

        case 'profile': {
          const connections = await ChatService.getUserConnections(userId);
          const map = new Map<string, SharedChatItem>();
          connections.forEach((c) => {
            map.set(c.id, ChatShareService.fromProfile(c));
          });
          if (map.size < 12) {
            const usersSnap = await getDocs(query(collection(db, 'users'), limit(20)));
            usersSnap.docs.forEach((d) => {
              if (!map.has(d.id)) {
                map.set(d.id, ChatShareService.fromProfile({ id: d.id, ...(d.data() as any) }));
              }
            });
          }
          return Array.from(map.values());
        }

        case 'reminder': {
          const reminders = await ReminderService.getReminders(userId);
          return reminders.map((r) => ChatShareService.fromReminder(r));
        }

        case 'badge': {
          const collected = new Map<string, SharedChatItem>();
          try {
            const ownSnap = await getDocs(
              query(collection(db, 'badges'), where('creatorId', '==', userId), limit(20))
            );
            ownSnap.docs.forEach((d) => {
              collected.set(d.id, ChatShareService.fromBadge({ id: d.id, ...(d.data() as any) }));
            });
          } catch {
            // ignore
          }
          try {
            const savedSnap = await getDocs(collection(db, 'users', userId, 'savedBadges'));
            savedSnap.docs.forEach((d) => {
              const bd = d.data()?.badgeData;
              if (bd && !collected.has(d.id)) {
                collected.set(d.id, ChatShareService.fromBadge({ id: d.id, ...bd }));
              }
            });
          } catch {
            // ignore
          }
          try {
            const pubSnap = await getDocs(
              query(collection(db, 'badges'), where('isPublic', '==', true), limit(20))
            );
            pubSnap.docs.forEach((d) => {
              if (!collected.has(d.id)) {
                collected.set(d.id, ChatShareService.fromBadge({ id: d.id, ...(d.data() as any) }));
              }
            });
          } catch {
            // ignore
          }
          return Array.from(collected.values());
        }
      }
    } catch (error) {
      console.error(`[ChatShareService] Error loading ${kind}:`, error);
      return [];
    }
  }
}
