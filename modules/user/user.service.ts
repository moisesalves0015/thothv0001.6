import { auth, db } from "../../firebase";
import {
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    limit,
    query,
    serverTimestamp,
    setDoc,
    where,
    writeBatch
} from "firebase/firestore";

interface CreateProfileData {
    uid: string;
    email: string;
    fullName: string;
    username: string;
    university: string;
    phoneNumber: string;
    role?: string;
    course?: string;
    interests?: string[];
    onboardingComplete?: boolean;
    joinedAt?: string;
}

export class UserService {
    /**
     * Normaliza um @username removendo '@' inicial, espaços e convertendo para minúsculas.
     */
    static normalizeUsername(username: string): string {
        return String(username || '').trim().replace(/^@+/, '').toLowerCase();
    }

    /**
     * Verifica se o nome de usuário já está em uso por alguma conta ATIVA.
     * Checa tanto a coleção de índice 'usernames' (ignorando ponteiros órfãos de contas já excluídas)
     * quanto a coleção 'users' para impedir qualquer duplicação de @username.
     */
    static async checkUsernameAvailability(username: string, excludeUid?: string): Promise<boolean> {
        const usernameLower = this.normalizeUsername(username);
        if (usernameLower.length < 3) return false;
        if (!/^[a-z0-9_.]+$/.test(usernameLower)) return false;

        const isAuthed = Boolean(auth.currentUser);

        // 1. Checa índice rápido 'usernames' (permitido publicamente via allow get: if true)
        const usernameRef = doc(db, "usernames", usernameLower);
        const snap = await getDoc(usernameRef);
        if (snap.exists()) {
            const indexedUid = snap.data()?.uid as string | undefined;
            if (indexedUid && indexedUid !== excludeUid) {
                if (!isAuthed) {
                    return false;
                }
                // Quando autenticado, verifica se o perfil referenciado ainda está ativo (ignora contas excluídas)
                const ownerSnap = await getDoc(doc(db, "users", indexedUid));
                const ownerData = ownerSnap.data();
                if (ownerSnap.exists() && ownerData?.deleted !== true && ownerData?.status !== 'deleted') {
                    return false;
                }
            }
        }

        // 2. Coleção 'users' exige autenticação nas regras do Firestore;
        //    só consulta quando o usuário já está autenticado (ex: createCompleteProfile / updateProfile).
        if (!isAuthed) {
            return true;
        }

        const candidates = [
            query(collection(db, "users"), where("username_lower", "==", usernameLower), limit(2)),
            query(collection(db, "users"), where("username", "==", usernameLower), limit(2)),
            query(collection(db, "users"), where("username", "==", `@${usernameLower}`), limit(2)),
        ];
        for (const q of candidates) {
            const res = await getDocs(q);
            const conflict = res.docs.find((d) => {
                if (d.id === excludeUid) return false;
                const data = d.data();
                return data?.deleted !== true && data?.status !== 'deleted';
            });
            if (conflict) return false;
        }

        return true;
    }

    /**
     * Verifica se o email já está cadastrado no sistema (Firestore + Auth fallback).
     * Utiliza uma coleção de índice 'emails' para verificação rápida antes de criar o Auth.
     */
    static async checkEmailAvailability(email: string): Promise<boolean> {
        if (!email || !email.includes('@')) return false;

        // 1. Check UX Index (Firestore)
        const emailRef = doc(db, "emails", email.trim().toLowerCase());
        const snap = await getDoc(emailRef);
        if (snap.exists()) return false;

        // 2. Check Auth (Legacy / Fallback)
        // Isso ajuda a pegar usuários antigos que não estão no index do Firestore ainda.
        // Se a "proteção de enumeração" estiver ativada no console, isso retornará sempre true (disponível),
        // mas é a melhor tentativa que podemos fazer sem backend admin.
        try {
            // Import dinâmico ou uso direto da auth importada
            // Precisamos importar auth e fetchSignInMethodsForEmail aqui ou no topo
            const { auth } = await import('../../firebase');
            const { fetchSignInMethodsForEmail } = await import('firebase/auth');
            const methods = await fetchSignInMethodsForEmail(auth, email);
            return methods.length === 0;
        } catch (error) {
            // Se der erro, assumimos disponível para não bloquear, 
            // mas o erro final de 'email-already-in-use' pegará no submit.
            return true;
        }
    }

    /**
     * Verifica se o telefone já está cadastrado no sistema (Firestore).
     * Checa a coleção 'phones'.
     */
    static async checkPhoneAvailability(phone: string): Promise<boolean> {
        const cleanPhone = phone.replace(/\D/g, '');
        if (cleanPhone.length < 10) return false;

        const phoneRef = doc(db, "phones", cleanPhone);
        const snap = await getDoc(phoneRef);
        return !snap.exists();
    }

    /**
     * Cria o perfil completo do usuário e reserva o username/email.
     * Utiliza BATCH WRITE para garantir atomicidade: ou salva tudo (usuário + índices) ou nada.
     * Isso evita dados órfãos se a criação falhar no meio.
     */
    static async createCompleteProfile(data: CreateProfileData): Promise<void> {
        const batch = writeBatch(db);
        const usernameLower = this.normalizeUsername(data.username);
        const emailLower = data.email.trim().toLowerCase();
        const phoneClean = data.phoneNumber.replace(/\D/g, '');

        const isAvailable = await this.checkUsernameAvailability(usernameLower, data.uid);
        if (!isAvailable) {
            throw new Error(`O nome de usuário @${usernameLower} já está em uso por outra conta.`);
        }

        // 1. Criar documento do usuário
        const userRef = doc(db, "users", data.uid);
        batch.set(userRef, {
            uid: data.uid,
            name: data.fullName, // Mapeando fullName para name para compatibilidade
            fullName: data.fullName,
            username: data.username,
            username_lower: usernameLower,
            email: data.email,
            phoneNumber: data.phoneNumber,
            university: data.university,
            photoURL: data.role === 'Professor'
                ? `https://api.dicebear.com/7.x/avataaars/svg?seed=${data.uid}&mood[]=happy`
                : `https://api.dicebear.com/7.x/initials/svg?seed=${data.fullName}`,
            role: data.role || 'Estudante',
            status: 'active',
            deleted: false,
            suspended: false,
            createdAt: serverTimestamp(),
            stats: {
                followers: 0,
                following: 0,
                projects: 0
            }
        });

        // 2. Reservar username (Indice de unicidade)
        const usernameRef = doc(db, "usernames", usernameLower);
        batch.set(usernameRef, {
            uid: data.uid,
            reservedAt: serverTimestamp()
        });

        // 3. Reservar email (Indice de unicidade para UX)
        const emailRef = doc(db, "emails", emailLower);
        batch.set(emailRef, {
            uid: data.uid,
            reservedAt: serverTimestamp()
        });

        // 4. Reservar telefone (Indice de unicidade)
        const phoneRef = doc(db, "phones", phoneClean);
        batch.set(phoneRef, {
            uid: data.uid,
            reservedAt: serverTimestamp()
        });
        await batch.commit();
    }

    /**
     * Atualiza dados parciais do perfil do usuário.
     * Se o username for alterado, garante unicidade e sincroniza a coleção de índice 'usernames'.
     */
    static async updateProfile(uid: string, data: Partial<CreateProfileData & {
        photoURL: string;
        bio: string;
        interests?: any[];
        skills?: any[];
        trajectory?: any[];
        location?: string;
        website?: string;
        period?: string;
    }>): Promise<void> {
        const userRef = doc(db, "users", uid);
        const payload: Record<string, any> = {
            ...data,
            updatedAt: serverTimestamp()
        };

        if (typeof data.username === 'string' && data.username.trim()) {
            const nextLower = this.normalizeUsername(data.username);
            const available = await this.checkUsernameAvailability(nextLower, uid);
            if (!available) {
                throw new Error(`O nome de usuário @${nextLower} já está em uso por outra conta.`);
            }
            const currentSnap = await getDoc(userRef);
            const prevLower = currentSnap.exists()
                ? this.normalizeUsername(currentSnap.data()?.username_lower || currentSnap.data()?.username || '')
                : '';

            payload.username = nextLower;
            payload.username_lower = nextLower;

            await setDoc(userRef, payload, { merge: true });
            await setDoc(doc(db, "usernames", nextLower), {
                uid,
                reservedAt: serverTimestamp(),
            }, { merge: true });

            if (prevLower && prevLower !== nextLower) {
                await deleteDoc(doc(db, "usernames", prevLower)).catch(() => {});
            }
            return;
        }

        await setDoc(userRef, payload, { merge: true });
    }

    /**
     * Remove os índices de unicidade (usernames/emails/phones) quando uma conta é excluída,
     * impedindo ponteiros órfãos que quebram o redirecionamento de @username.
     */
    static async releaseUserIdentifiers(userData: {
        username?: string;
        username_lower?: string;
        email?: string;
        phoneNumber?: string;
    }): Promise<void> {
        const uLower = this.normalizeUsername(userData.username_lower || userData.username || '');
        if (uLower) {
            await deleteDoc(doc(db, "usernames", uLower)).catch(() => {});
        }
        const eLower = (userData.email || '').trim().toLowerCase();
        if (eLower) {
            await deleteDoc(doc(db, "emails", eLower)).catch(() => {});
        }
        const pClean = (userData.phoneNumber || '').replace(/\D/g, '');
        if (pClean.length >= 10) {
            await deleteDoc(doc(db, "phones", pClean)).catch(() => {});
        }
    }

    /**
     * Busca o perfil completo de um usuário pelo UID.
     */
    static async getUserProfile(uid: string) {
        const userRef = doc(db, "users", uid);
        const snap = await getDoc(userRef);
        return snap.exists() ? { ...snap.data(), uid: snap.id } : null;
    }

    /**
     * Busca o perfil completo de um usuário pelo Username (@username ou username).
     * 1) Tenta resolver rapidamente via coleção 'usernames/{usernameLower}'
     * 2) Se o índice não existir OU apontar para uma conta já excluída (órfão),
     *    faz fallback na coleção 'users' e auto-repara o índice 'usernames/{usernameLower}'.
     */
    static async getUserByUsername(username: string) {
        const usernameLower = this.normalizeUsername(username);
        if (!usernameLower) return null;

        const usernameRef = doc(db, "usernames", usernameLower);
        const usernameSnap = await getDoc(usernameRef);

        if (usernameSnap.exists()) {
            const uid = usernameSnap.data()?.uid as string | undefined;
            if (uid) {
                const profile: any = await this.getUserProfile(uid);
                if (profile && profile.deleted !== true && profile.status !== 'deleted') return profile;
            }
        }

        // Fallback resiliente na coleção 'users' (corrige índices órfãos ou contas legadas sem índice)
        const fallbackQueries = [
            query(collection(db, "users"), where("username_lower", "==", usernameLower), limit(3)),
            query(collection(db, "users"), where("username", "==", usernameLower), limit(3)),
            query(collection(db, "users"), where("username", "==", `@${usernameLower}`), limit(3)),
        ];

        for (const q of fallbackQueries) {
            const snap = await getDocs(q);
            const activeDoc = snap.docs.find((d) => {
                const data = d.data();
                return data?.deleted !== true && data?.status !== 'deleted';
            });
            if (activeDoc) {
                const foundData = { ...activeDoc.data(), uid: activeDoc.id };
                // Auto-repara o índice 'usernames/{usernameLower}' para a conta real ativa
                setDoc(
                    usernameRef,
                    {
                        uid: activeDoc.id,
                        repairedAt: serverTimestamp(),
                    },
                    { merge: true }
                ).catch(() => {});
                return foundData;
            }
        }

        return null;
    }
}
