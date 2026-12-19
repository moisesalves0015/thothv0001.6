import { db } from "../../firebase";
import {
    collection,
    query,
    where,
    getDocs,
    orderBy,
    startAt,
    endAt,
    limit,
} from "firebase/firestore";
import { Author } from "../../types";
import { resolveUserAvatar } from "../user/avatar.utils";

/**
 * Normaliza texto para comparação insensível a maiúsculas, acentos e arroba.
 */
export function normalizeSearchText(value: string): string {
    return (value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

export function normalizeCodeToken(value: string): string {
    return normalizeSearchText(value).replace(/[^a-z0-9]/g, "");
}

function isAccountHidden(data: any): boolean {
    return Boolean(
        data?.deleted === true ||
        data?.suspended === true ||
        data?.status === "deleted" ||
        data?.status === "suspended"
    );
}

function mapDocToAuthor(id: string, data: any): Author {
    const displayName = data.fullName || data.name || data.displayName || "Usuário";
    const cleanUsername = String(data.username || data.handle || "").replace(/^@/, "");
    return {
        id,
        name: displayName,
        username: cleanUsername || "usuario",
        avatar: resolveUserAvatar(data.photoURL || data.avatar, displayName),
        university: data.university || "",
        course: data.course || "",
        verified: Boolean(data.verified),
        stats: data.stats,
    };
}

export class SearchService {
    /**
     * Busca usuários ativos em tempo real por nome, nome completo, @username ou universidade.
     * Suporta digitação parcial (a partir de 1 caractere quando minLength=1), sem sensibilidade
     * a maiúsculas/minúsculas ou acentos, e exclui contas excluídas/suspensas.
     */
    static async searchUsers(
        searchQuery: string,
        options?: { minLength?: number; maxResults?: number; excludeIds?: string[] }
    ): Promise<Author[]> {
        const minLength = options?.minLength ?? 2;
        const maxResults = options?.maxResults ?? 20;
        const excludeSet = new Set(options?.excludeIds || []);

        const raw = searchQuery.trim();
        const normalized = normalizeSearchText(raw.replace(/^@/, ""));
        if (!normalized || normalized.length < minLength) return [];

        const usersRef = collection(db, "users");
        const results: Author[] = [];
        const seenIds = new Set<string>(excludeSet);

        const pushIfMatch = (docId: string, data: any, requireFilter: boolean) => {
            if (seenIds.has(docId) || isAccountHidden(data)) return;
            const author = mapDocToAuthor(docId, data);

            if (requireFilter) {
                const haystack = [
                    normalizeSearchText(author.name),
                    normalizeSearchText(data.name || ""),
                    normalizeSearchText(data.fullName || ""),
                    normalizeSearchText(author.username),
                    normalizeSearchText(author.university || ""),
                    normalizeSearchText(data.course || ""),
                ];
                const matches = haystack.some((field) => field.includes(normalized));
                if (!matches) return;
            }

            seenIds.add(docId);
            results.push(author);
        };

        // Estratégia 1: Prefixos rápidos em username e name (exato como digitado e minúsculo)
        const prefixQueries = [
            query(usersRef, orderBy("username"), startAt(normalized), endAt(normalized + "\uf8ff"), limit(15)),
            query(usersRef, orderBy("name"), startAt(raw), endAt(raw + "\uf8ff"), limit(15)),
        ];

        await Promise.all(
            prefixQueries.map(async (q) => {
                try {
                    const snap = await getDocs(q);
                    snap.forEach((docSnap) => pushIfMatch(docSnap.id, docSnap.data(), false));
                } catch {
                    // fallback abaixo cobre quando índice/campo variar
                }
            })
        );

        // Estratégia 2: Busca ampla normalizada (cobre acentos, maiúsculas, sobrenome e fullName)
        if (results.length < maxResults) {
            try {
                const snapAll = await getDocs(query(usersRef, limit(160)));
                snapAll.forEach((docSnap) => {
                    if (results.length >= maxResults) return;
                    pushIfMatch(docSnap.id, docSnap.data(), true);
                });
            } catch (e) {
                console.warn("Fallback user scan failed:", e);
            }
        }

        // Ordena priorizando quem começa com o termo digitado
        results.sort((a, b) => {
            const aStarts =
                normalizeSearchText(a.name).startsWith(normalized) ||
                normalizeSearchText(a.username).startsWith(normalized)
                    ? 0
                    : 1;
            const bStarts =
                normalizeSearchText(b.name).startsWith(normalized) ||
                normalizeSearchText(b.username).startsWith(normalized)
                    ? 0
                    : 1;
            if (aStarts !== bStarts) return aStarts - bStarts;
            return a.name.localeCompare(b.name, "pt-BR");
        });

        return results.slice(0, maxResults);
    }

    /**
     * Lista sugestões iniciais de usuários ativos (usado no seletor de convite antes da digitação).
     */
    static async getSuggestedUsers(options?: { maxResults?: number; excludeIds?: string[] }): Promise<Author[]> {
        const maxResults = options?.maxResults ?? 20;
        const excludeSet = new Set(options?.excludeIds || []);
        try {
            const snap = await getDocs(query(collection(db, "users"), limit(60)));
            const results: Author[] = [];
            snap.forEach((docSnap) => {
                if (results.length >= maxResults) return;
                if (excludeSet.has(docSnap.id)) return;
                const data = docSnap.data();
                if (isAccountHidden(data)) return;
                results.push(mapDocToAuthor(docSnap.id, data));
            });
            return results.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
        } catch (e) {
            console.warn("Could not load suggested users:", e);
            return [];
        }
    }

    /**
     * Busca publicações pelo conteúdo ou hashtag.
     */
    static async searchPosts(searchQuery: string): Promise<any[]> {
        const term = searchQuery.trim().toLowerCase();
        const rawTerm = searchQuery.trim();
        if (!term || term.length < 2) return [];

        const postsRef = collection(db, "posts");
        const results: any[] = [];
        const seenIds = new Set();

        const processPostSnap = (snap: any) => {
            snap.forEach((docSnap: any) => {
                if (!seenIds.has(docSnap.id)) {
                    const data = docSnap.data();
                    seenIds.add(docSnap.id);
                    results.push({
                        id: docSnap.id,
                        ...data,
                        timestamp: data.createdAt ? "Postado em " + data.createdAt.toDate().toLocaleDateString() : "agora",
                    });
                }
            });
        };

        if (rawTerm.startsWith("#")) {
            const hashtag = rawTerm.substring(1);
            try {
                const q = query(postsRef, where("tags", "array-contains", hashtag), limit(20));
                const snap = await getDocs(q);
                processPostSnap(snap);
            } catch (e) {
                console.error("Hashtag search failed", e);
            }
        } else {
            try {
                const q = query(postsRef, where("tags", "array-contains", term), limit(20));
                const snap = await getDocs(q);
                processPostSnap(snap);
            } catch {
                // fallback
            }

            if (results.length === 0) {
                try {
                    const qType = query(postsRef, where("postType", "==", term), limit(10));
                    const snap = await getDocs(qType);
                    processPostSnap(snap);
                } catch {
                    // ignore
                }
            }
        }

        return results;
    }
}
