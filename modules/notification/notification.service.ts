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
    deleteDoc,
    limit
} from "firebase/firestore";

export interface ThothNotification {
    id?: string;
    userId: string;
    type: 'like' | 'comment' | 'connection' | 'badge' | 'academic' | 'event' | 'reminder';
    title: string;
    desc: string;
    isRead: boolean;
    acknowledged?: boolean;
    acknowledgedAt?: number;
    avatar?: string;
    actionDone?: boolean;
    timestamp: any;
    metadata?: any;
}

function toTimestampMillis(ts: any): number {
    if (!ts) return 0;
    if (typeof ts === 'number') return ts;
    if (typeof ts?.toMillis === 'function') return ts.toMillis();
    if (typeof ts?.seconds === 'number') return ts.seconds * 1000;
    if (ts instanceof Date) return ts.getTime();
    const parsed = Date.parse(String(ts));
    return Number.isNaN(parsed) ? 0 : parsed;
}

function sortNotificationsDesc(list: ThothNotification[]): ThothNotification[] {
    return [...list].sort((a, b) => toTimestampMillis(b.timestamp) - toTimestampMillis(a.timestamp));
}

export class NotificationService {
    /**
     * Busca notificações de um usuário (sem exigir índice composto userId+timestamp no Firestore)
     */
    static async getNotifications(userId: string): Promise<ThothNotification[]> {
        if (!userId) return [];
        const ref = collection(db, "notifications");
        const q = query(
            ref,
            where("userId", "==", userId),
            limit(80)
        );
        const snap = await getDocs(q);

        const list = snap.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        } as ThothNotification));

        return sortNotificationsDesc(list).slice(0, 50);
    }

    /**
     * Cria uma nova notificação
     */
    static async createNotification(data: Omit<ThothNotification, 'id' | 'timestamp' | 'isRead'>): Promise<string> {
        const ref = collection(db, "notifications");
        const docRef = await addDoc(ref, {
            ...data,
            isRead: false,
            timestamp: serverTimestamp()
        });
        return docRef.id;
    }

    /**
     * Marca notificação como lida
     */
    static async markAsRead(userId: string, notificationId: string): Promise<void> {
        const ref = doc(db, "notifications", notificationId);
        await updateDoc(ref, { isRead: true });
    }

    /**
     * Marca notificação como ciente (sincronizado entre Notificações gerais, Push e Disciplina)
     */
    static async acknowledgeNotification(notificationId: string, acknowledged = true): Promise<void> {
        const ref = doc(db, "notifications", notificationId);
        await updateDoc(ref, {
            acknowledged,
            acknowledgedAt: acknowledged ? Date.now() : null,
            isRead: true
        });
    }

    /**
     * Busca notificações gerais/push pertencentes a uma disciplina específica
     */
    static async getDisciplineNotifications(userId: string, disciplineId: string): Promise<ThothNotification[]> {
        if (!userId || !disciplineId) return [];
        const all = await this.getNotifications(userId);
        return all.filter((n) => {
            const meta = n.metadata || {};
            const route = String(meta.route || meta.url || '');
            return (
                meta.disciplineId === disciplineId ||
                route.includes(`/disciplinas/${disciplineId}`)
            );
        });
    }

    /**
     * Marca notificação como ação concluída (já visto)
     */
    static async markActionDone(notificationId: string): Promise<void> {
        const ref = doc(db, "notifications", notificationId);
        await updateDoc(ref, {
            isRead: true,
            actionDone: true
        });
    }

    /**
     * Remove uma notificação
     */
    static async deleteNotification(userId: string, notificationId: string): Promise<void> {
        const ref = doc(db, "notifications", notificationId);
        await deleteDoc(ref);
    }

    /**
     * Inscreve-se para contagem de notificações não lidas
     */
    static subscribeToUnreadCount(userId: string, callback: (count: number) => void) {
        const ref = collection(db, "notifications");
        const q = query(ref, where("userId", "==", userId), where("isRead", "==", false));

        return onSnapshot(q, (snapshot) => {
            callback(snapshot.size);
        });
    }

    /**
     * Inscreve-se para a lista de notificações (ordena no cliente para evitar erro de índice composto)
     */
    static subscribeToNotifications(userId: string, callback: (notifications: ThothNotification[]) => void) {
        if (!userId) {
            callback([]);
            return () => {};
        }
        const ref = collection(db, "notifications");
        const q = query(ref, where("userId", "==", userId), limit(80));

        return onSnapshot(
            q,
            (snapshot) => {
                const notifs = snapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data()
                } as ThothNotification));
                callback(sortNotificationsDesc(notifs).slice(0, 50));
            },
            (err) => {
                console.warn("NotificationService: erro ao assinar notificações:", err?.code || err?.message);
                callback([]);
            }
        );
    }
}
