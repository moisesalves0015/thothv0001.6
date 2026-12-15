import { db } from "../../firebase";
import {
    collection,
    query,
    where,
    getDocs,
    addDoc,
    updateDoc,
    doc,
    onSnapshot,
    orderBy,
    serverTimestamp,
    setDoc,
    getDoc,
    arrayUnion,
    arrayRemove,
    deleteDoc,
    increment
} from "firebase/firestore";
import { ChatMessage, ChatGroup, Author, SharedChatItem, Discipline } from "../../types";
import { StorageService } from "../storage/storage.service";
import { buildInitialsAvatarUrl, resolveUserAvatar } from "../user/avatar.utils";

function stripUndefined<T extends Record<string, any>>(obj: T): T {
    const clean: Record<string, any> = {};
    for (const [key, value] of Object.entries(obj)) {
        if (value === undefined) continue;
        if (value !== null && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date)) {
            if ('_methodName' in value || typeof (value as any).toMillis === 'function') {
                clean[key] = value;
            } else {
                clean[key] = stripUndefined(value);
            }
        } else {
            clean[key] = value;
        }
    }
    return clean as T;
}

export class ChatService {
    private static profileCache = new Map<string, Author>();
    private static disciplineSyncPromises = new Map<string, Promise<Map<string, Discipline>>>();
    private static cleanedDuplicateChatIds = new Set<string>();

    /**
     * Busca perfil de um usuário com cache
     */
    static async getUserProfile(userId: string): Promise<Author | null> {
        if (!userId || userId === 'system') return null;
        const cached = ChatService.profileCache.get(userId);
        if (cached) return cached;

        try {
            const userDocRef = doc(db, "users", userId);
            const userSnap = await getDoc(userDocRef);
            if (userSnap.exists()) {
                const userData = userSnap.data() as any;
                const hasIdentity = Boolean(
                    userData?.email || userData?.fullName || userData?.name || userData?.username || userData?.createdAt
                );
                const isDeleted = !hasIdentity || userData.deleted === true || userData.status === 'deleted';
                const isSuspended = !isDeleted && userData.suspended === true;
                const resolvedName = isDeleted
                    ? 'Usuário Excluído'
                    : (userData.fullName || userData.name || userData.displayName || userData.username || 'Estudante');
                const resolvedAvatar = isDeleted
                    ? buildInitialsAvatarUrl('EX', 'deleted')
                    : resolveUserAvatar(userData.photoURL, resolvedName, userData.avatar);
                const profile: Author = {
                    id: userSnap.id,
                    name: resolvedName,
                    fullName: isDeleted ? 'Usuário Excluído' : (userData.fullName || resolvedName),
                    username: isDeleted ? '' : (userData.username || ''),
                    avatar: resolvedAvatar,
                    university: isDeleted ? undefined : userData.university,
                    course: isDeleted ? undefined : userData.course,
                    verified: isDeleted ? false : userData.verified,
                    deleted: isDeleted,
                    suspended: isSuspended,
                    status: isDeleted ? 'deleted' : (isSuspended ? 'suspended' : 'active'),
                };
                ChatService.profileCache.set(userId, profile);
                return profile;
            }
            // Documento não existe mais (conta excluída anteriormente): exibe como Usuário Excluído
            const deletedFallback: Author = {
                id: userId,
                name: 'Usuário Excluído',
                fullName: 'Usuário Excluído',
                username: '',
                avatar: buildInitialsAvatarUrl('EX', 'deleted'),
                verified: false,
                deleted: true,
                suspended: false,
                status: 'deleted',
            };
            ChatService.profileCache.set(userId, deletedFallback);
            return deletedFallback;
        } catch (e) {
            console.error("[ChatService] Error fetching user profile:", e);
        }
        return null;
    }

    /**
     * Busca vários perfis em paralelo (útil para membros de grupo)
     */
    static async getUsersByIds(userIds: string[]): Promise<Record<string, Author>> {
        const uniqueIds = Array.from(new Set(userIds.filter(id => id && id !== 'system')));
        const entries = await Promise.all(
            uniqueIds.map(async (id) => {
                const profile = await ChatService.getUserProfile(id);
                return profile ? [id, profile] as const : null;
            })
        );
        const result: Record<string, Author> = {};
        entries.forEach((entry) => {
            if (entry) result[entry[0]] = entry[1];
        });
        return result;
    }

    /**
     * Cria um novo grupo de chat
     */
    static async createGroup(groupData: Omit<ChatGroup, 'id'>): Promise<string> {
        const groupRef = collection(db, "chats");
        const docRef = await addDoc(groupRef, stripUndefined({
            ...groupData,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            lastMessage: null,
            unreadCount: 0,
            unreadBy: {},
            pinnedBy: [],
            mutedBy: [],
            messageReactions: {},
            pinnedMessageIds: [],
        }));
        return docRef.id;
    }

    /**
     * Faz upload de anexo de chat para Firebase Storage
     * Usa o caminho /users/{userId}/chat-attachments/... que já é autorizado nas regras de Storage
     */
    static async uploadAttachment(chatId: string, userId: string, file: File): Promise<{
        url: string;
        name: string;
        type: string;
        size: string;
    }> {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const path = `users/${userId}/chat-attachments/${chatId}/${Date.now()}_${safeName}`;
        const url = await StorageService.uploadFile(path, file);
        const sizeLabel = file.size < 1024 * 1024
            ? `${Math.max(1, Math.round(file.size / 1024))} KB`
            : `${(file.size / (1024 * 1024)).toFixed(1)} MB`;
        return {
            url,
            name: file.name,
            type: file.type || 'application/octet-stream',
            size: sizeLabel,
        };
    }

    /**
     * Envia uma mensagem para um chat (atualizando contagem não lida apenas para outros membros)
     */
    static async sendMessage(
        chatId: string,
        message: Omit<ChatMessage, 'id' | 'timestamp'>,
        chatMembers?: string[]
    ): Promise<void> {
        const cleanMessage = stripUndefined(message as Record<string, any>);
        const chatRef = doc(db, "chats", chatId);
        let members = chatMembers;
        let chatType: string | undefined;
        try {
            const snap = await getDoc(chatRef);
            const chatData = snap.data();
            if (!members) members = (chatData?.members as string[]) || [];
            chatType = chatData?.type;
        } catch {
            if (!members) members = [];
        }

        // Bloqueia envio de mensagens em chats diretos com contas excluídas ou suspensas
        if (cleanMessage.senderId && cleanMessage.senderId !== 'system' && chatType === 'direct' && members && members.length > 0) {
            const peerUid = members.find((m) => m !== cleanMessage.senderId);
            if (peerUid) {
                ChatService.profileCache.delete(peerUid);
                const peerProfile = await ChatService.getUserProfile(peerUid);
                if (peerProfile?.deleted || peerProfile?.status === 'deleted') {
                    throw new Error('Não é possível enviar mensagens: esta conta foi excluída.');
                }
                if (peerProfile?.suspended || peerProfile?.status === 'suspended') {
                    throw new Error('Não é possível enviar mensagens: esta conta está temporariamente suspensa.');
                }
            }
        }

        const messagesRef = collection(db, "chats", chatId, "messages");

        await addDoc(messagesRef, {
            ...cleanMessage,
            timestamp: serverTimestamp()
        });

        const previewText =
            cleanMessage.text?.trim() ||
            (cleanMessage.sharedItem
                ? `${ChatService.getSharedPrefix(cleanMessage.sharedItem.kind)} ${cleanMessage.sharedItem.title}`
                : cleanMessage.attachments?.length
                    ? `Anexo: ${cleanMessage.attachments[0].name}`
                    : 'Nova mensagem');

        const updatePayload: Record<string, any> = {
            lastMessage: stripUndefined({
                ...cleanMessage,
                text: previewText,
                timestamp: Date.now()
            }),
            updatedAt: serverTimestamp(),
        };

        if (members && members.length > 0 && cleanMessage.senderId !== 'system') {
            members.forEach((memberId) => {
                if (memberId !== cleanMessage.senderId) {
                    updatePayload[`unreadBy.${memberId}`] = increment(1);
                }
            });
        }

        await updateDoc(chatRef, updatePayload);
    }

    private static getSharedPrefix(kind: SharedChatItem['kind']): string {
        switch (kind) {
            case 'post': return 'Post:';
            case 'event': return 'Evento:';
            case 'profile': return 'Perfil:';
            case 'reminder': return 'Lembrete:';
            case 'badge': return 'Emblema:';
        }
    }

    /**
     * Envia um item compartilhado (post, evento, perfil, lembrete ou emblema) diretamente para um chat
     */
    static async sendSharedItem(
        chatId: string,
        sender: { id: string; name?: string; avatar?: string },
        sharedItem: SharedChatItem,
        comment?: string,
        chatMembers?: string[]
    ): Promise<void> {
        await ChatService.sendMessage(
            chatId,
            {
                senderId: sender.id,
                senderName: sender.name,
                senderAvatar: sender.avatar,
                text: comment?.trim() || '',
                status: 'sent',
                type: 'shared_item',
                sharedItem,
            },
            chatMembers
        );
    }

    /**
     * Edita uma mensagem existente
     */
    static async editMessage(chatId: string, messageId: string, newText: string): Promise<void> {
        const messageRef = doc(db, "chats", chatId, "messages", messageId);
        await updateDoc(messageRef, {
            text: newText,
            edited: true
        });
    }

    /**
     * Fixa ou desfixa uma mensagem (com fallback resiliente no documento do chat)
     */
    static async togglePinMessage(chatId: string, messageId: string, isPinned: boolean): Promise<void> {
        const messageRef = doc(db, "chats", chatId, "messages", messageId);
        const chatRef = doc(db, "chats", chatId);

        let messageUpdated = false;
        try {
            await updateDoc(messageRef, { pinned: isPinned });
            messageUpdated = true;
        } catch (err) {
            console.warn("[ChatService] Fallback pin on parent chat doc:", err);
        }

        try {
            await updateDoc(chatRef, {
                pinnedMessageIds: isPinned ? arrayUnion(messageId) : arrayRemove(messageId)
            });
        } catch (err) {
            if (!messageUpdated) throw err;
        }
    }

    /**
     * Fixa ou desfixa uma conversa para o usuário atual
     */
    static async togglePinChat(chatId: string, userId: string, currentlyPinned: boolean): Promise<void> {
        const chatRef = doc(db, "chats", chatId);
        await updateDoc(chatRef, {
            pinnedBy: currentlyPinned ? arrayRemove(userId) : arrayUnion(userId)
        });
    }

    /**
     * Silencia ou ativa notificações de uma conversa para o usuário atual
     */
    static async toggleMuteChat(chatId: string, userId: string, currentlyMuted: boolean): Promise<void> {
        const chatRef = doc(db, "chats", chatId);
        await updateDoc(chatRef, {
            mutedBy: currentlyMuted ? arrayRemove(userId) : arrayUnion(userId)
        });
    }

    /**
     * Arquiva ou restaura uma conversa para o usuário atual
     */
    static async toggleArchiveChat(chatId: string, userId: string, currentlyArchived: boolean): Promise<void> {
        const chatRef = doc(db, "chats", chatId);
        await updateDoc(chatRef, {
            archivedBy: currentlyArchived ? arrayRemove(userId) : arrayUnion(userId)
        });
    }

    /**
     * Marca uma conversa como não lida para o usuário atual
     */
    static async markAsUnread(chatId: string, userId: string): Promise<void> {
        const chatRef = doc(db, "chats", chatId);
        await updateDoc(chatRef, {
            [`unreadBy.${userId}`]: 1
        });
    }

    /**
     * Exclui uma mensagem
     */
    static async deleteMessage(chatId: string, messageId: string): Promise<void> {
        const messageRef = doc(db, "chats", chatId, "messages", messageId);
        await deleteDoc(messageRef);
    }

    /**
     * Calcula próximo estado das reações (usado também para update otimista na UI)
     */
    static computeNextReactions(
        reactionId: string,
        userId: string,
        reactions: { emoji: string; userIds: string[] }[] = []
    ): { emoji: string; userIds: string[] }[] {
        const newReactions = reactions.map(r => ({ ...r, userIds: [...r.userIds] }));
        const existingReactionIndex = newReactions.findIndex(r => r.emoji === reactionId);

        if (existingReactionIndex >= 0) {
            const reaction = newReactions[existingReactionIndex];
            if (reaction.userIds.includes(userId)) {
                const newUserIds = reaction.userIds.filter(id => id !== userId);
                if (newUserIds.length === 0) {
                    newReactions.splice(existingReactionIndex, 1);
                } else {
                    newReactions[existingReactionIndex] = { ...reaction, userIds: newUserIds };
                }
            } else {
                newReactions[existingReactionIndex] = {
                    ...reaction,
                    userIds: [...reaction.userIds, userId]
                };
            }
        } else {
            newReactions.push({ emoji: reactionId, userIds: [userId] });
        }

        return newReactions;
    }

    /**
     * Adiciona ou remove uma reação acadêmica em uma mensagem.
     * Salva na mensagem E espelha no documento do chat como fallback resiliente para regras antigas.
     */
    static async addReaction(
        chatId: string,
        messageId: string,
        reactionId: string,
        userId: string,
        reactions: { emoji: string; userIds: string[] }[] = []
    ): Promise<{ emoji: string; userIds: string[] }[]> {
        const newReactions = ChatService.computeNextReactions(reactionId, userId, reactions);
        const messageRef = doc(db, "chats", chatId, "messages", messageId);
        const chatRef = doc(db, "chats", chatId);

        let savedOnMessage = false;
        try {
            await updateDoc(messageRef, { reactions: newReactions });
            savedOnMessage = true;
        } catch (err) {
            console.warn("[ChatService] Reaction fallback to parent chat doc:", err);
        }

        try {
            await updateDoc(chatRef, {
                [`messageReactions.${messageId}`]: newReactions
            });
        } catch (err) {
            if (!savedOnMessage) throw err;
        }

        return newReactions;
    }

    /**
     * Garante que uma disciplina tenha exatamente UM chat associado (ID determinístico)
     * e que o usuário seja membro dele — nunca cria duplicatas em chamadas concorrentes.
     */
    static async ensureUserInDisciplineChat(discipline: Discipline, userId: string): Promise<string | null> {
        try {
            const allMembers = Array.from(
                new Set([userId, discipline.teacherId, ...(discipline.members || [])].filter(Boolean))
            );

            // 1. Se a disciplina já tem chatId oficial e ele existe, apenas garante membership
            if (discipline.chatId) {
                const chatRef = doc(db, "chats", discipline.chatId);
                const chatSnap = await getDoc(chatRef);
                if (chatSnap.exists()) {
                    const data = chatSnap.data() as ChatGroup;
                    if (!data.members?.includes(userId)) {
                        try {
                            await updateDoc(chatRef, {
                                members: arrayUnion(userId),
                                updatedAt: serverTimestamp(),
                            });
                        } catch (e) {
                            console.debug("[ChatService] Could not auto-join existing discipline chat:", e);
                        }
                    }
                    return discipline.chatId;
                }
            }

            // 2. Fallback com ID DETERMINÍSTICO (nunca usa addDoc aleatório para evitar triplicação!)
            const deterministicChatId = `disc_${discipline.id}`;
            const deterministicRef = doc(db, "chats", deterministicChatId);
            const existingDetSnap = await getDoc(deterministicRef);

            if (existingDetSnap.exists()) {
                const data = existingDetSnap.data() as ChatGroup;
                if (!data.members?.includes(userId)) {
                    try {
                        await updateDoc(deterministicRef, {
                            members: arrayUnion(userId),
                            updatedAt: serverTimestamp(),
                        });
                    } catch (e) {
                        console.debug("[ChatService] Could not auto-join deterministic discipline chat:", e);
                    }
                }
            } else {
                await setDoc(deterministicRef, stripUndefined({
                    name: discipline.name,
                    description: discipline.code
                        ? `${discipline.code}${discipline.semester ? ` · ${discipline.semester}` : ''}`
                        : 'Grupo da Disciplina',
                    avatar: discipline.bannerImage || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(discipline.name)}`,
                    type: 'study',
                    members: allMembers,
                    adminId: discipline.teacherId || userId,
                    course: discipline.code,
                    subject: discipline.name,
                    disciplineId: discipline.id,
                    tags: ['disciplina', ...(discipline.code ? [discipline.code] : [])],
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                    lastMessage: null,
                    unreadCount: 0,
                    unreadBy: {},
                    pinnedBy: [],
                    mutedBy: [],
                    messageReactions: {},
                    pinnedMessageIds: [],
                }));
            }

            if (discipline.chatId !== deterministicChatId) {
                try {
                    await updateDoc(doc(db, "disciplines", discipline.id), {
                        chatId: deterministicChatId,
                        updatedAt: serverTimestamp(),
                    });
                } catch (e) {
                    console.debug("[ChatService] Could not persist chatId on discipline:", e);
                }
            }

            return deterministicChatId;
        } catch (error) {
            console.error("[ChatService] ensureUserInDisciplineChat error:", error);
            return null;
        }
    }

    /**
     * Busca disciplinas do usuário (como aluno ou professor) com lock de concorrência
     * para evitar execuções duplicadas simultâneas (ex: UtilityHeader + Mensagens + StrictMode).
     */
    static async getUserDisciplineChats(userId: string): Promise<Map<string, Discipline>> {
        const existingPromise = ChatService.disciplineSyncPromises.get(userId);
        if (existingPromise) return existingPromise;

        const syncPromise = (async () => {
            const disciplineByChatId = new Map<string, Discipline>();
            try {
                const disciplinesRef = collection(db, "disciplines");
                const [memberSnap, teacherSnap] = await Promise.all([
                    getDocs(query(disciplinesRef, where("members", "array-contains", userId))).catch(() => null),
                    getDocs(query(disciplinesRef, where("teacherId", "==", userId))).catch(() => null),
                ]);

                const uniqueDisciplines = new Map<string, Discipline>();
                memberSnap?.docs.forEach((d) => {
                    const data = { id: d.id, ...d.data() } as Discipline;
                    if (data.status !== 'archived') uniqueDisciplines.set(d.id, data);
                });
                teacherSnap?.docs.forEach((d) => {
                    const data = { id: d.id, ...d.data() } as Discipline;
                    if (data.status !== 'archived') uniqueDisciplines.set(d.id, data);
                });

                await Promise.all(
                    Array.from(uniqueDisciplines.values()).map(async (disc) => {
                        const chatId = await ChatService.ensureUserInDisciplineChat(disc, userId);
                        if (chatId) {
                            disciplineByChatId.set(chatId, { ...disc, chatId });
                        }
                    })
                );
            } catch (error) {
                console.error("[ChatService] getUserDisciplineChats error:", error);
            }
            return disciplineByChatId;
        })();

        ChatService.disciplineSyncPromises.set(userId, syncPromise);
        // Libera o cache após 15s para permitir detectar novas disciplinas criadas/matriculadas na sessão
        syncPromise.finally(() => {
            window.setTimeout(() => {
                if (ChatService.disciplineSyncPromises.get(userId) === syncPromise) {
                    ChatService.disciplineSyncPromises.delete(userId);
                }
            }, 15000);
        });

        return syncPromise;
    }

    /**
     * Inscreve-se para receber atualizações de mensagens de um chat
     */
    static subscribeToMessages(chatId: string, callback: (messages: ChatMessage[]) => void) {
        const messagesRef = collection(db, "chats", chatId, "messages");
        const q = query(messagesRef, orderBy("timestamp", "asc"));

        return onSnapshot(q, (snapshot) => {
            const messages = snapshot.docs.map(docSnap => {
                const data = docSnap.data();
                const timestamp = data.timestamp?.toMillis ? data.timestamp.toMillis() : (typeof data.timestamp === 'number' ? data.timestamp : Date.now());
                const dateObj = new Date(timestamp);

                return {
                    id: docSnap.id,
                    ...data,
                    timestamp,
                    time: dateObj.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
                    date: dateObj.toISOString().split('T')[0]
                } as ChatMessage;
            });
            callback(messages);
        });
    }

    /**
     * Inscreve-se para receber lista de chats do usuário com metadados enriquecidos
     * + sincronização automática de todos os grupos de disciplinas do usuário
     */
    static subscribeToUserChats(userId: string, callback: (chats: ChatGroup[]) => void, onError?: (error: any) => void) {
        const chatsRef = collection(db, "chats");
        const q = query(chatsRef, where("members", "array-contains", userId));

        let disciplineMap = new Map<string, Discipline>();
        let latestRawDocs: any[] = [];
        let isDisposed = false;

        const enrichAndEmit = async () => {
            if (isDisposed) return;

            const chatMap = new Map<string, ChatGroup>();

            await Promise.all(latestRawDocs.map(async (chatDoc) => {
                const data = chatDoc.data() as ChatGroup;
                const disc = disciplineMap.get(chatDoc.id);
                let finalName = disc?.name || data.name;
                let finalAvatar = disc?.bannerImage || data.avatar;
                let peerUsername: string | undefined;
                let peerId: string | undefined;
                let peerDeleted = false;
                let peerSuspended = false;
                let peerStatus: 'active' | 'suspended' | 'deleted' = 'active';

                if (data.type === 'direct' && data.members) {
                    const otherUserId = data.members.find(m => m !== userId);
                    if (otherUserId) {
                        peerId = otherUserId;
                        const userProfile = await ChatService.getUserProfile(otherUserId);
                        if (userProfile) {
                            finalName = userProfile.name;
                            finalAvatar = userProfile.avatar;
                            peerUsername = userProfile.username;
                            peerDeleted = Boolean(userProfile.deleted || userProfile.status === 'deleted');
                            peerSuspended = !peerDeleted && Boolean(userProfile.suspended || userProfile.status === 'suspended');
                            peerStatus = peerDeleted ? 'deleted' : (peerSuspended ? 'suspended' : 'active');
                        }
                    }
                }

                const perUserUnread = data.unreadBy?.[userId];
                const resolvedUnread = typeof perUserUnread === 'number'
                    ? perUserUnread
                    : (data.lastMessage?.senderId && data.lastMessage.senderId !== userId ? (data.unreadCount || 0) : 0);

                const isDisciplineChat = Boolean(
                    disc ||
                    data.disciplineId ||
                    data.tags?.includes('disciplina')
                );

                chatMap.set(chatDoc.id, {
                    ...data,
                    id: chatDoc.id,
                    type: isDisciplineChat ? 'study' : data.type,
                    name: finalName || 'Conversa',
                    description:
                        data.description ||
                        (disc
                            ? `${disc.code}${disc.semester ? ` · ${disc.semester}` : ''}`
                            : data.course || undefined),
                    avatar: finalAvatar || `https://api.dicebear.com/7.x/shapes/svg?seed=${chatDoc.id}`,
                    course: disc?.code || data.course,
                    subject: disc?.name || data.subject,
                    disciplineId: disc?.id || data.disciplineId,
                    tags: isDisciplineChat
                        ? Array.from(new Set(['disciplina', ...(data.tags || [])]))
                        : data.tags,
                    peerUsername,
                    peerId,
                    peerDeleted,
                    peerSuspended,
                    peerStatus,
                    pinned: data.pinnedBy ? data.pinnedBy.includes(userId) : Boolean(data.pinned),
                    muted: data.mutedBy ? data.mutedBy.includes(userId) : Boolean(data.muted),
                    archived: data.archivedBy ? data.archivedBy.includes(userId) : Boolean(data.archived),
                    unreadCount: resolvedUnread,
                } as ChatGroup);
            }));

            // Garante que chats de disciplinas que ainda não vieram no snapshot (ex: permissão pendente no members) apareçam!
            await Promise.all(
                Array.from(disciplineMap.entries()).map(async ([chatId, disc]) => {
                    if (chatMap.has(chatId)) return;
                    try {
                        const snap = await getDoc(doc(db, "chats", chatId));
                        if (snap.exists()) {
                            const data = snap.data() as ChatGroup;
                            chatMap.set(chatId, {
                                ...data,
                                id: chatId,
                                type: 'study',
                                name: disc.name || data.name || 'Disciplina',
                                description: `${disc.code}${disc.semester ? ` · ${disc.semester}` : ''}`,
                                avatar: disc.bannerImage || data.avatar || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(disc.name)}`,
                                course: disc.code,
                                subject: disc.name,
                                disciplineId: disc.id,
                                tags: Array.from(new Set(['disciplina', ...(data.tags || [])])),
                                members: data.members || disc.members || [userId],
                                pinned: data.pinnedBy ? data.pinnedBy.includes(userId) : false,
                                muted: data.mutedBy ? data.mutedBy.includes(userId) : false,
                                archived: data.archivedBy ? data.archivedBy.includes(userId) : false,
                                unreadCount: data.unreadBy?.[userId] || 0,
                            });
                        }
                    } catch {
                        // ignore
                    }
                })
            );

            const rawChats = Array.from(chatMap.values());

            // Deduplicação de grupos de disciplina (caso existam clones criados anteriormente)
            const officialDisciplineChatIds = new Set(disciplineMap.keys());
            const disciplineIdByMetaKey = new Map<string, string>();
            disciplineMap.forEach((disc) => {
                const metaKey = `${(disc.code || '').trim().toLowerCase()}::${(disc.name || '').trim().toLowerCase()}`;
                disciplineIdByMetaKey.set(metaKey, disc.id);
                const nameOnlyKey = `::${(disc.name || '').trim().toLowerCase()}`;
                if (!disciplineIdByMetaKey.has(nameOnlyKey)) {
                    disciplineIdByMetaKey.set(nameOnlyKey, disc.id);
                }
            });

            const disciplineBuckets = new Map<string, ChatGroup[]>();
            const nonDisciplineChats: ChatGroup[] = [];

            rawChats.forEach((chat) => {
                const metaKey = `${(chat.course || '').trim().toLowerCase()}::${(chat.subject || chat.name || '').trim().toLowerCase()}`;
                const nameOnlyKey = `::${(chat.subject || chat.name || '').trim().toLowerCase()}`;
                const matchedDiscId =
                    chat.disciplineId ||
                    (chat.tags?.includes('disciplina') ? (disciplineIdByMetaKey.get(metaKey) || disciplineIdByMetaKey.get(nameOnlyKey)) : undefined);

                const isDisc = Boolean(
                    officialDisciplineChatIds.has(chat.id) ||
                    matchedDiscId ||
                    chat.tags?.includes('disciplina')
                );
                if (!isDisc) {
                    nonDisciplineChats.push(chat);
                    return;
                }
                const key = matchedDiscId ? `discId:${matchedDiscId}` : `discMeta:${metaKey}`;
                const bucket = disciplineBuckets.get(key) || [];
                bucket.push(matchedDiscId ? { ...chat, disciplineId: matchedDiscId, type: 'study' } : chat);
                disciplineBuckets.set(key, bucket);
            });

            const dedupedDisciplineChats: ChatGroup[] = [];
            disciplineBuckets.forEach((bucket) => {
                if (bucket.length === 1) {
                    dedupedDisciplineChats.push(bucket[0]);
                    return;
                }
                // Prioridade: 1) chatId oficial da disciplina, 2) tem última mensagem, 3) ID determinístico disc_..., 4) mais recente
                const sorted = [...bucket].sort((a, b) => {
                    const aOfficial = officialDisciplineChatIds.has(a.id) ? 1 : 0;
                    const bOfficial = officialDisciplineChatIds.has(b.id) ? 1 : 0;
                    if (aOfficial !== bOfficial) return bOfficial - aOfficial;

                    const aHasMsg = a.lastMessage ? 1 : 0;
                    const bHasMsg = b.lastMessage ? 1 : 0;
                    if (aHasMsg !== bHasMsg) return bHasMsg - aHasMsg;

                    const aDet = a.id.startsWith('disc_') ? 1 : 0;
                    const bDet = b.id.startsWith('disc_') ? 1 : 0;
                    if (aDet !== bDet) return bDet - aDet;

                    const timeA = a.updatedAt?.toMillis ? a.updatedAt.toMillis() : 0;
                    const timeB = b.updatedAt?.toMillis ? b.updatedAt.toMillis() : 0;
                    return timeB - timeA;
                });

                const winner = sorted[0];
                dedupedDisciplineChats.push(winner);

                // Limpeza segura: remove o usuário de clones VAZIOS (sem mensagens e não oficiais)
                sorted.slice(1).forEach((dup) => {
                    if (
                        !dup.lastMessage &&
                        !officialDisciplineChatIds.has(dup.id) &&
                        !ChatService.cleanedDuplicateChatIds.has(dup.id)
                    ) {
                        ChatService.cleanedDuplicateChatIds.add(dup.id);
                        updateDoc(doc(db, "chats", dup.id), {
                            members: arrayRemove(userId),
                        }).catch(() => {});
                    }
                });
            });

            const chats = [...nonDisciplineChats, ...dedupedDisciplineChats];
            chats.sort((a, b) => {
                if (Boolean(a.pinned) !== Boolean(b.pinned)) {
                    return a.pinned ? -1 : 1;
                }
                const timeA = a.updatedAt?.toMillis ? a.updatedAt.toMillis() : (a.lastMessage?.timestamp || 0);
                const timeB = b.updatedAt?.toMillis ? b.updatedAt.toMillis() : (b.lastMessage?.timestamp || 0);
                return timeB - timeA;
            });

            if (!isDisposed) callback(chats);
        };

        // Sincroniza chats das disciplinas em paralelo
        ChatService.getUserDisciplineChats(userId).then((map) => {
            disciplineMap = map;
            enrichAndEmit();
        });

        const unsub = onSnapshot(q, (snapshot) => {
            latestRawDocs = snapshot.docs;
            enrichAndEmit();
        }, (error) => {
            console.error("Error subscribing to chats:", error);
            if (onError) onError(error);
        });

        return () => {
            isDisposed = true;
            unsub();
        };
    }

    /**
     * Busca conexões do usuário (enriquecidas com perfil real se necessário)
     */
    static async getUserConnections(userId: string): Promise<Author[]> {
        try {
            const connectionsRef = collection(db, "connections");
            const q = query(connectionsRef, where("users", "array-contains", userId), where("status", "==", "accepted"));
            const snapshot = await getDocs(q);

            const resolved = await Promise.all(
                snapshot.docs.map(async (docSnap) => {
                    const data = docSnap.data();
                    const otherUserId = data.users.find((id: string) => id !== userId);
                    if (!otherUserId) return null;
                    const otherUserData = data[otherUserId] || {};
                    const liveProfile = await ChatService.getUserProfile(otherUserId);

                    return {
                        id: otherUserId,
                        name: liveProfile?.name || otherUserData.fullName || otherUserData.name || 'Estudante',
                        fullName: liveProfile?.fullName || otherUserData.fullName || otherUserData.name,
                        username: liveProfile?.username || otherUserData.username || '',
                        avatar: liveProfile?.avatar || otherUserData.photoURL || otherUserData.avatar || `https://api.dicebear.com/7.x/initials/svg?seed=${otherUserData.name || otherUserId}`,
                        university: liveProfile?.university || otherUserData.university,
                        course: liveProfile?.course || otherUserData.course,
                    } as Author;
                })
            );

            return resolved.filter(Boolean) as Author[];
        } catch (error) {
            console.error("Error fetching connections:", error);
            return [];
        }
    }

    /**
     * Cria ou retorna ID de chat direto entre dois usuários
     */
    static async getOrCreateDirectChat(currentUserId: string, targetUserId: string, targetUser?: Author): Promise<string> {
        const ids = [currentUserId, targetUserId].sort();
        const chatId = `dm_${ids[0]}_${ids[1]}`;

        const chatRef = doc(db, "chats", chatId);
        const chatSnap = await getDoc(chatRef);

        if (!chatSnap.exists()) {
            await setDoc(chatRef, {
                type: 'direct',
                name: targetUser?.name || 'Chat',
                avatar: targetUser?.avatar || `https://api.dicebear.com/7.x/initials/svg?seed=${targetUser?.name || targetUserId}`,
                members: [currentUserId, targetUserId],
                adminId: currentUserId,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
                lastMessage: null,
                unreadCount: 0,
                unreadBy: {},
                pinnedBy: [],
                mutedBy: [],
                messageReactions: {},
                pinnedMessageIds: [],
                users: ids
            });
        }
        return chatId;
    }

    /**
     * Marca o chat como lido para o usuário atual
     */
    static async markAsRead(chatId: string, userId?: string): Promise<void> {
        try {
            const chatRef = doc(db, "chats", chatId);
            const payload: Record<string, any> = { unreadCount: 0 };
            if (userId) {
                payload[`unreadBy.${userId}`] = 0;
            }
            await updateDoc(chatRef, payload);
        } catch (error) {
            console.debug("[ChatService] markAsRead skipped:", error);
        }
    }

    /**
     * Retorna contagem total de não lidas do usuário
     */
    static subscribeToUnreadCount(userId: string, callback: (count: number) => void) {
        return this.subscribeToUserChats(userId, (chats) => {
            const total = chats.reduce((acc, chat) => acc + (chat.muted || chat.archived ? 0 : (chat.unreadCount || 0)), 0);
            callback(total);
        });
    }
}
