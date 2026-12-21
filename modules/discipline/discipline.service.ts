import { db } from "../../firebase";
import {
    collection,
    query,
    where,
    getDocs,
    addDoc,
    updateDoc,
    deleteDoc,
    doc,
    onSnapshot,
    orderBy,
    serverTimestamp,
    arrayUnion,
    arrayRemove,
    getDoc,
    setDoc,
    limit
} from "firebase/firestore";
import {
    Discipline,
    Author,
    DisciplineLesson,
    DisciplineMaterial,
    DisciplineFAQ,
    DisciplineEvaluation,
    DisciplineAutoReminder,
    DisciplineAnnouncement,
} from "../../types";
import { ChatService } from "../chat/chat.service";
import { NotificationService } from "../notification/notification.service";
import { resolveUserAvatar } from "../user/avatar.utils";
import { normalizeCodeToken, normalizeSearchText } from "../search/search.service";

export class DisciplineService {
    private static COLLECTION = "disciplines";

    /**
     * Cria uma nova disciplina
     */
    static async createDiscipline(disciplineData: Omit<Discipline, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
        const disciplineRef = collection(db, this.COLLECTION);
        
        const initialMembers = Array.from(
            new Set([disciplineData.teacherId, ...(disciplineData.members || [])].filter(Boolean))
        );

        const docRef = await addDoc(disciplineRef, {
            ...disciplineData,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            members: initialMembers
        });

        // Cria o grupo único determinístico (disc_{disciplineId}) para a disciplina
        const chatId = await ChatService.ensureUserInDisciplineChat(
            {
                ...(disciplineData as any),
                id: docRef.id,
                members: initialMembers,
            },
            disciplineData.teacherId
        );

        if (chatId) {
            await updateDoc(docRef, { chatId });
        }
        return docRef.id;
    }

    /**
     * Inscreve um usuário em uma disciplina
     */
    static async enrollInDiscipline(disciplineId: string, userId: string): Promise<void> {
        const disciplineRef = doc(db, this.COLLECTION, disciplineId);
        await updateDoc(disciplineRef, {
            members: arrayUnion(userId),
            updatedAt: serverTimestamp()
        });

        // Sincroniza o usuário no grupo de chat da disciplina
        const disc = await this.getDiscipline(disciplineId);
        if (disc) {
            await ChatService.ensureUserInDisciplineChat(disc, userId);
        }
    }

    /**
     * Busca disciplinas ativas por nome, código (ex: HBR-254 ou hbr254), código de acesso (joinCode) ou professor.
     * Normaliza acentos, espaços e pontuação e prioriza correspondências exatas de código.
     */
    static async searchDisciplines(searchTerm: string): Promise<Discipline[]> {
        const raw = searchTerm.trim();
        if (!raw) return [];

        const disciplinesRef = collection(db, this.COLLECTION);
        const normalizedTerm = normalizeSearchText(raw);
        const compactToken = normalizeCodeToken(raw);

        const snapshot = await getDocs(query(disciplinesRef, limit(200)));

        const matches = snapshot.docs
            .map((docSnap) => ({ id: docSnap.id, ...docSnap.data() } as Discipline))
            .filter((d) => d.status !== "archived")
            .filter((d) => {
                const nameNorm = normalizeSearchText(d.name || "");
                const codeNorm = normalizeSearchText(d.code || "");
                const codeCompact = normalizeCodeToken(d.code || "");
                const joinCodeCompact = normalizeCodeToken(d.joinCode || "");
                const teacherNorm = normalizeSearchText(d.teacherName || "");
                const semesterNorm = normalizeSearchText(d.semester || "");

                return (
                    nameNorm.includes(normalizedTerm) ||
                    codeNorm.includes(normalizedTerm) ||
                    (compactToken.length >= 2 && codeCompact.includes(compactToken)) ||
                    (compactToken.length >= 3 && joinCodeCompact === compactToken) ||
                    teacherNorm.includes(normalizedTerm) ||
                    semesterNorm.includes(normalizedTerm)
                );
            });

        matches.sort((a, b) => {
            const score = (d: Discipline) => {
                const codeCompact = normalizeCodeToken(d.code || "");
                const joinCompact = normalizeCodeToken(d.joinCode || "");
                const nameNorm = normalizeSearchText(d.name || "");
                if (compactToken && (codeCompact === compactToken || joinCompact === compactToken)) return 0;
                if (compactToken && codeCompact.startsWith(compactToken)) return 1;
                if (nameNorm.startsWith(normalizedTerm)) return 2;
                return 3;
            };
            const diff = score(a) - score(b);
            if (diff !== 0) return diff;
            return (a.name || "").localeCompare(b.name || "", "pt-BR");
        });

        return matches.slice(0, 30);
    }

    /**
     * Lista disciplinas ativas recentes para descoberta imediata (ex: antes de digitar na busca).
     */
    static async listDiscoverableDisciplines(maxResults = 15): Promise<Discipline[]> {
        const disciplinesRef = collection(db, this.COLLECTION);
        const snapshot = await getDocs(query(disciplinesRef, limit(60)));
        return snapshot.docs
            .map((docSnap) => ({ id: docSnap.id, ...docSnap.data() } as Discipline))
            .filter((d) => d.status !== "archived")
            .slice(0, maxResults);
    }

    /**
     * Busca uma disciplina específica pelo joinCode
     */
    static async getDisciplineByJoinCode(joinCode: string): Promise<Discipline | null> {
        const disciplinesRef = collection(db, this.COLLECTION);
        const q = query(disciplinesRef, where("joinCode", "==", joinCode), limit(1));
        const snapshot = await getDocs(q);

        if (snapshot.empty) return null;
        return { id: snapshot.docs[0].id, ...snapshot.docs[0].data() } as Discipline;
    }

    /**
     * Inscreve-se para as disciplinas que o usuário participa ou criou
     */
    static subscribeToUserDisciplines(userId: string, callback: (disciplines: Discipline[]) => void) {
        const disciplinesRef = collection(db, this.COLLECTION);
        
        // We can't easily do (members contains userId OR teacherId == userId) in one query without a composite index
        // but maybe we can just query members contains userId since the teacher is also a member usually.
        const q = query(disciplinesRef, where("members", "array-contains", userId), where("status", "==", "active"));

        return onSnapshot(q, (snapshot) => {
            const disciplines = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            } as Discipline));
            
            callback(disciplines);
        }, (error) => {
            console.error("Error subscribing to disciplines:", error);
        });
    }

    /**
     * Busca uma única vez todas as disciplinas ativas em que o usuário participa
     */
    static async getUserDisciplines(userId: string): Promise<Discipline[]> {
        if (!userId) return [];
        const disciplinesRef = collection(db, this.COLLECTION);
        const q = query(disciplinesRef, where("members", "array-contains", userId));
        const snapshot = await getDocs(q);
        return snapshot.docs
            .map((d) => ({ id: d.id, ...d.data() } as Discipline))
            .filter((d) => d.status !== "archived");
    }

    private static disciplineCache = new Map<string, { data: Discipline | null; ts: number }>();
    private static disciplineInFlight = new Map<string, Promise<Discipline | null>>();

    static invalidateDisciplineCache(disciplineId?: string): void {
        if (disciplineId) {
            this.disciplineCache.delete(disciplineId);
            this.disciplineInFlight.delete(disciplineId);
        } else {
            this.disciplineCache.clear();
            this.disciplineInFlight.clear();
        }
    }

    /**
     * Busca detalhes de uma disciplina (com deduplicação em voo e cache curto de 15s)
     */
    static async getDiscipline(disciplineId: string, forceRefresh = false): Promise<Discipline | null> {
        if (!disciplineId) return null;

        const now = Date.now();
        if (!forceRefresh) {
            const cached = this.disciplineCache.get(disciplineId);
            if (cached && now - cached.ts < 15000) {
                return cached.data;
            }
            const pending = this.disciplineInFlight.get(disciplineId);
            if (pending) return pending;
        }

        const promise = (async () => {
            const docRef = doc(db, this.COLLECTION, disciplineId);
            try {
                const docSnap = await getDoc(docRef);
                const result = docSnap.exists()
                    ? ({ id: docSnap.id, ...docSnap.data() } as Discipline)
                    : null;
                this.disciplineCache.set(disciplineId, { data: result, ts: Date.now() });
                return result;
            } catch (error) {
                console.error(`DisciplineService: ERROR fetching ${disciplineId}:`, error);
                return null;
            } finally {
                this.disciplineInFlight.delete(disciplineId);
            }
        })();

        this.disciplineInFlight.set(disciplineId, promise);
        return promise;
    }

    /**
     * Busca as aulas de uma disciplina
     */
    static async getLessons(disciplineId: string): Promise<DisciplineLesson[]> {
        const lessonsRef = collection(db, this.COLLECTION, disciplineId, "lessons");
        const q = query(lessonsRef, orderBy("order", "asc"));
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DisciplineLesson));
    }

    /**
     * Busca os materiais de uma disciplina
     */
    static async getMaterials(disciplineId: string): Promise<DisciplineMaterial[]> {
        const materialsRef = collection(db, this.COLLECTION, disciplineId, "materials");
        const q = query(materialsRef, orderBy("date", "desc"));
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DisciplineMaterial));
    }

    /**
     * Busca as entregas de trabalho de uma disciplina
     */
    static async getAssignments(disciplineId: string): Promise<any[]> {
        const assignmentsRef = collection(db, this.COLLECTION, disciplineId, "assignments");
        const q = query(assignmentsRef, orderBy("dueDate", "asc"));
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    }

    /**
     * Busca as FAQs de uma disciplina
     */
    static async getFAQs(disciplineId: string): Promise<DisciplineFAQ[]> {
        const faqRef = collection(db, this.COLLECTION, disciplineId, "faqs");
        const snapshot = await getDocs(faqRef);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DisciplineFAQ));
    }

    /**
     * Busca as avaliações de uma disciplina
     */
    static async getEvaluations(disciplineId: string): Promise<DisciplineEvaluation[]> {
        const evalRef = collection(db, this.COLLECTION, disciplineId, "evaluations");
        const q = query(evalRef, orderBy("date", "asc"));
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DisciplineEvaluation));
    }

    /**
     * Registra um lembrete automático de alteração dentro da disciplina
     */
    static async addAutoReminder(
        disciplineId: string,
        data: Omit<DisciplineAutoReminder, 'id' | 'disciplineId' | 'disciplineName' | 'disciplineCode' | 'createdAt'> & {
            disciplineName?: string;
            disciplineCode?: string;
        }
    ): Promise<void> {
        try {
            let disciplineName = data.disciplineName;
            let disciplineCode = data.disciplineCode;
            if (!disciplineName) {
                const disc = await this.getDiscipline(disciplineId);
                disciplineName = disc?.name || 'Disciplina';
                disciplineCode = disc?.code;
            }
            const ref = collection(db, this.COLLECTION, disciplineId, "autoReminders");
            await addDoc(ref, {
                disciplineId,
                disciplineName,
                disciplineCode: disciplineCode || '',
                category: data.category,
                title: data.title,
                message: data.message,
                createdAt: serverTimestamp(),
            });
        } catch (error) {
            console.warn("[DisciplineService] Could not log autoReminder:", error);
        }
    }

    /**
     * Busca lembretes automáticos de uma disciplina (com derivação inteligente caso ainda não haja logs explícitos)
     */
    static async getAutoReminders(discipline: Discipline): Promise<DisciplineAutoReminder[]> {
        const items: DisciplineAutoReminder[] = [];
        const extractTs = (val: any): number => {
            if (!val) return Date.now();
            if (typeof val === 'number') return val;
            if (typeof val?.toMillis === 'function') return val.toMillis();
            if (typeof val?.seconds === 'number') return val.seconds * 1000;
            const parsed = new Date(val).getTime();
            return isNaN(parsed) ? Date.now() : parsed;
        };

        try {
            const ref = collection(db, this.COLLECTION, discipline.id, "autoReminders");
            const snap = await getDocs(query(ref, limit(25)));
            snap.docs.forEach((d) => {
                const raw = d.data() as any;
                items.push({
                    id: d.id,
                    disciplineId: discipline.id,
                    disciplineName: raw.disciplineName || discipline.name,
                    disciplineCode: raw.disciplineCode || discipline.code,
                    category: raw.category || 'update',
                    title: raw.title || discipline.name,
                    message: raw.message || '',
                    createdAt: extractTs(raw.createdAt),
                });
            });
        } catch (err) {
            console.debug("[DisciplineService] autoReminders fetch skipped:", err);
        }

        // Se ainda não houver logs explícitos, deriva automaticamente das últimas atividades cadastradas
        if (items.length === 0) {
            const [assignments, evaluations, materials, lessons] = await Promise.all([
                this.getAssignments(discipline.id).catch(() => []),
                this.getEvaluations(discipline.id).catch(() => []),
                this.getMaterials(discipline.id).catch(() => []),
                this.getLessons(discipline.id).catch(() => []),
            ]);

            assignments.slice(0, 3).forEach((a: any) => {
                const due = a.dueDate ? a.dueDate.split('-').reverse().join('/') : '';
                items.push({
                    id: `derived-assign-${a.id}`,
                    disciplineId: discipline.id,
                    disciplineName: discipline.name,
                    disciplineCode: discipline.code,
                    category: 'assignment',
                    title: a.title || 'Entrega de trabalho',
                    message: `Entrega "${a.title}"${due ? ` agendada para ${due}${a.dueTime ? ` às ${a.dueTime}` : ''}` : ''}. Verifique as instruções na disciplina.`,
                    createdAt: extractTs(a.createdAt || a.dueDate),
                });
            });

            evaluations.slice(0, 2).forEach((ev: any) => {
                items.push({
                    id: `derived-eval-${ev.id}`,
                    disciplineId: discipline.id,
                    disciplineName: discipline.name,
                    disciplineCode: discipline.code,
                    category: 'evaluation',
                    title: ev.title || 'Avaliação',
                    message: `Avaliação "${ev.title}" marcada para ${ev.date || 'em breve'} (${ev.status || 'Agendada'}).`,
                    createdAt: extractTs(ev.createdAt || ev.date),
                });
            });

            materials.slice(0, 2).forEach((m: any) => {
                items.push({
                    id: `derived-mat-${m.id}`,
                    disciplineId: discipline.id,
                    disciplineName: discipline.name,
                    disciplineCode: discipline.code,
                    category: 'material',
                    title: m.name || 'Novo material',
                    message: `Novo material (${m.type || 'Arquivo'}) disponível: "${m.name}".`,
                    createdAt: extractTs(m.createdAt || m.date),
                });
            });

            lessons.slice(-2).forEach((l: any) => {
                items.push({
                    id: `derived-lesson-${l.id}`,
                    disciplineId: discipline.id,
                    disciplineName: discipline.name,
                    disciplineCode: discipline.code,
                    category: 'lesson',
                    title: l.title || 'Aula registrada',
                    message: `Aula adicionada ao roteiro: "${l.title}"${l.date ? ` (${l.date})` : ''}.`,
                    createdAt: extractTs(l.createdAt || l.date),
                });
            });
        }

        items.sort((a, b) => b.createdAt - a.createdAt);
        return items;
    }

    /**
     * Reúne todos os lembretes automáticos de múltiplas disciplinas (página geral)
     */
    static async getAggregatedAutoReminders(disciplines: Discipline[]): Promise<DisciplineAutoReminder[]> {
        if (!disciplines.length) return [];
        const batches = await Promise.all(disciplines.map((d) => this.getAutoReminders(d)));
        return batches.flat().sort((a, b) => b.createdAt - a.createdAt);
    }

    /**
     * Busca avisos de uma disciplina
     */
    static async getAnnouncements(discipline: Discipline): Promise<DisciplineAnnouncement[]> {
        const extractTs = (val: any): number => {
            if (!val) return Date.now();
            if (typeof val === 'number') return val;
            if (typeof val?.toMillis === 'function') return val.toMillis();
            if (typeof val?.seconds === 'number') return val.seconds * 1000;
            const parsed = new Date(val).getTime();
            return isNaN(parsed) ? Date.now() : parsed;
        };

        try {
            const ref = collection(db, this.COLLECTION, discipline.id, "announcements");
            const snap = await getDocs(query(ref, limit(25)));
            const list = snap.docs.map((d) => {
                const raw = d.data() as any;
                return {
                    id: d.id,
                    disciplineId: discipline.id,
                    disciplineName: raw.disciplineName || discipline.name,
                    disciplineCode: raw.disciplineCode || discipline.code,
                    authorId: raw.authorId || discipline.teacherId,
                    authorName: raw.authorName || discipline.teacherName || 'Professor(a)',
                    authorRole: raw.authorRole || 'Responsável',
                    authorAvatar: raw.authorAvatar || discipline.teacherAvatar,
                    title: raw.title,
                    content: raw.content || '',
                    priority: raw.priority || 'normal',
                    createdAt: extractTs(raw.createdAt),
                } as DisciplineAnnouncement;
            });
            return list.sort((a, b) => b.createdAt - a.createdAt);
        } catch (err) {
            console.debug("[DisciplineService] announcements fetch skipped:", err);
            return [];
        }
    }

    /**
     * Reúne todos os avisos de múltiplas disciplinas (página geral)
     */
    static async getAggregatedAnnouncements(disciplines: Discipline[]): Promise<DisciplineAnnouncement[]> {
        if (!disciplines.length) return [];
        const batches = await Promise.all(disciplines.map((d) => this.getAnnouncements(d)));
        return batches.flat().sort((a, b) => b.createdAt - a.createdAt);
    }

    /**
     * Publica um novo aviso na disciplina (e dispara lembrete automático)
     */
    static async addAnnouncement(
        discipline: Discipline,
        data: {
            authorId: string;
            authorName: string;
            authorAvatar?: string;
            authorRole?: string;
            title?: string;
            content: string;
            priority?: 'normal' | 'important';
        }
    ): Promise<DisciplineAnnouncement> {
        const ref = collection(db, this.COLLECTION, discipline.id, "announcements");
        const docRef = await addDoc(ref, {
            disciplineId: discipline.id,
            disciplineName: discipline.name,
            disciplineCode: discipline.code || '',
            authorId: data.authorId,
            authorName: data.authorName,
            authorAvatar: data.authorAvatar || discipline.teacherAvatar || '',
            authorRole: data.authorRole || 'Docente',
            title: data.title || '',
            content: data.content,
            priority: data.priority || 'normal',
            createdAt: serverTimestamp(),
        });

        await this.addAutoReminder(discipline.id, {
            disciplineName: discipline.name,
            disciplineCode: discipline.code,
            category: 'update',
            title: data.title || 'Novo aviso publicado',
            message: `${data.authorName} publicou um aviso: "${data.content.slice(0, 110)}${data.content.length > 110 ? '...' : ''}"`,
        });

        return {
            id: docRef.id,
            disciplineId: discipline.id,
            disciplineName: discipline.name,
            disciplineCode: discipline.code,
            authorId: data.authorId,
            authorName: data.authorName,
            authorAvatar: data.authorAvatar || discipline.teacherAvatar,
            authorRole: data.authorRole || 'Docente',
            title: data.title,
            content: data.content,
            priority: data.priority || 'normal',
            createdAt: Date.now(),
        };
    }

    /**
     * Remove um aviso da disciplina
     */
    static async deleteAnnouncement(disciplineId: string, announcementId: string): Promise<void> {
        await deleteDoc(doc(db, this.COLLECTION, disciplineId, "announcements", announcementId));
    }

    /**
     * Adiciona uma aula a uma disciplina
     */
    static async addLesson(disciplineId: string, lessonData: Omit<DisciplineLesson, 'id'>): Promise<string> {
        const lessonsRef = collection(db, this.COLLECTION, disciplineId, "lessons");
        const docRef = await addDoc(lessonsRef, {
            ...lessonData,
            createdAt: serverTimestamp()
        });
        await this.addAutoReminder(disciplineId, {
            category: 'lesson',
            title: `Nova aula: ${lessonData.title}`,
            message: `Aula "${lessonData.title}" adicionada ao roteiro${lessonData.date ? ` para ${lessonData.date}` : ''}.`,
        });
        return docRef.id;
    }

    /**
     * Adiciona um material a uma disciplina
     */
    static async addMaterial(disciplineId: string, materialData: Omit<DisciplineMaterial, 'id'>): Promise<string> {
        const materialsRef = collection(db, this.COLLECTION, disciplineId, "materials");
        const docRef = await addDoc(materialsRef, {
            ...materialData,
            createdAt: serverTimestamp()
        });
        await this.addAutoReminder(disciplineId, {
            category: 'material',
            title: `Novo material: ${materialData.name}`,
            message: `Novo arquivo (${materialData.type}) disponível na biblioteca da disciplina: "${materialData.name}".`,
        });
        return docRef.id;
    }

    /**
     * Adiciona uma avaliação a uma disciplina
     */
    static async addEvaluation(disciplineId: string, evalData: Omit<DisciplineEvaluation, 'id'>): Promise<string> {
        const evalRef = collection(db, this.COLLECTION, disciplineId, "evaluations");
        const docRef = await addDoc(evalRef, {
            ...evalData,
            createdAt: serverTimestamp()
        });
        await this.addAutoReminder(disciplineId, {
            category: 'evaluation',
            title: `Nova avaliação: ${evalData.title}`,
            message: `Avaliação "${evalData.title}" marcada para ${evalData.date} (${evalData.status}).`,
        });
        return docRef.id;
    }

    /**
     * Adiciona uma entrega de trabalho a uma disciplina
     */
    static async addAssignment(disciplineId: string, assignmentData: any): Promise<string> {
        const assignmentsRef = collection(db, this.COLLECTION, disciplineId, "assignments");
        const docRef = await addDoc(assignmentsRef, {
            ...assignmentData,
            createdAt: serverTimestamp()
        });
        const due = assignmentData.dueDate ? assignmentData.dueDate.split('-').reverse().join('/') : '';
        await this.addAutoReminder(disciplineId, {
            category: 'assignment',
            title: `Novo trabalho: ${assignmentData.title}`,
            message: `Entrega "${assignmentData.title}" publicada${due ? ` com prazo em ${due}${assignmentData.dueTime ? ` às ${assignmentData.dueTime}` : ''}` : ''}.`,
        });
        return docRef.id;
    }

    /**
     * Adiciona uma FAQ a uma disciplina
     */
    static async addFAQ(disciplineId: string, faqData: Omit<DisciplineFAQ, 'id'>): Promise<string> {
        const faqsRef = collection(db, this.COLLECTION, disciplineId, "faqs");
        const docRef = await addDoc(faqsRef, {
            ...faqData,
            createdAt: serverTimestamp()
        });
        await this.addAutoReminder(disciplineId, {
            category: 'faq',
            title: 'Dúvida adicionada ao FAQ',
            message: `Nova resposta publicada: "${faqData.question}".`,
        });
        return docRef.id;
    }

    /**
     * Convida múltiplos alunos para a disciplina (o aluno precisa aceitar o convite para entrar).
     * Registra em invitedMembers e dispara notificação com ação de Aceitar/Recusar.
     */
    static async inviteMembers(
        disciplineId: string,
        userIds: string[],
        inviter?: { uid: string; name?: string; avatar?: string }
    ): Promise<number> {
        const uniqueIds = Array.from(new Set(userIds.map((id) => id.trim()).filter(Boolean)));
        if (uniqueIds.length === 0) return 0;

        const disc = await this.getDiscipline(disciplineId);
        if (!disc) return 0;

        const existingMembers = new Set<string>(disc.members || []);
        const alreadyInvited = new Set<string>(((disc as any).invitedMembers || []) as string[]);
        const toInvite = uniqueIds.filter((uid) => !existingMembers.has(uid) && !alreadyInvited.has(uid));

        if (toInvite.length === 0) return 0;

        const disciplineRef = doc(db, this.COLLECTION, disciplineId);
        await updateDoc(disciplineRef, {
            invitedMembers: arrayUnion(...toInvite),
            updatedAt: serverTimestamp(),
        });

        const inviterName = inviter?.name || disc.teacherName || "Professor";
        const inviterAvatar = resolveUserAvatar(inviter?.avatar || disc.teacherAvatar, inviterName);

        await Promise.all(
            toInvite.map((targetUid) =>
                NotificationService.createNotification({
                    userId: targetUid,
                    type: "academic",
                    title: "Convite para disciplina",
                    desc: `${inviterName} convidou você para participar de "${disc.name}"${disc.code ? ` (${disc.code})` : ""}.`,
                    avatar: inviterAvatar,
                    metadata: {
                        kind: "discipline_invite",
                        disciplineId,
                        disciplineName: disc.name,
                        disciplineCode: disc.code || "",
                        invitedBy: inviter?.uid || disc.teacherId,
                    },
                }).catch((err) => console.warn("[DisciplineService] Could not send invite notification:", err))
            )
        );

        return toInvite.length;
    }

    /**
     * Aceita um convite de disciplina: move o usuário de invitedMembers para members e sincroniza o chat.
     */
    static async acceptDisciplineInvite(disciplineId: string, userId: string): Promise<void> {
        const disciplineRef = doc(db, this.COLLECTION, disciplineId);
        await updateDoc(disciplineRef, {
            members: arrayUnion(userId),
            invitedMembers: arrayRemove(userId),
            updatedAt: serverTimestamp(),
        });

        const disc = await this.getDiscipline(disciplineId);
        if (disc) {
            await ChatService.ensureUserInDisciplineChat(disc, userId).catch(() => {});
        }
    }

    /**
     * Recusa ou cancela um convite pendente de disciplina.
     */
    static async declineDisciplineInvite(disciplineId: string, userId: string): Promise<void> {
        const disciplineRef = doc(db, this.COLLECTION, disciplineId);
        await updateDoc(disciplineRef, {
            invitedMembers: arrayRemove(userId),
            updatedAt: serverTimestamp(),
        });
    }

    /**
     * Convida ou adiciona um membro pelo ID
     */
    static async addMember(disciplineId: string, userId: string): Promise<void> {
        await this.addMembers(disciplineId, [userId]);
    }

    /**
     * Convida ou matricula múltiplos membros de uma só vez e sincroniza o chat da turma
     */
    static async addMembers(disciplineId: string, userIds: string[]): Promise<number> {
        const uniqueIds = Array.from(new Set(userIds.map((id) => id.trim()).filter(Boolean)));
        if (uniqueIds.length === 0) return 0;

        const disciplineRef = doc(db, this.COLLECTION, disciplineId);
        await updateDoc(disciplineRef, {
            members: arrayUnion(...uniqueIds),
            updatedAt: serverTimestamp(),
        });

        const disc = await this.getDiscipline(disciplineId);
        if (disc) {
            await Promise.all(
                uniqueIds.map((uid) => ChatService.ensureUserInDisciplineChat(disc, uid).catch(() => {}))
            );
        }

        return uniqueIds.length;
    }

    /**
     * Busca os perfis dos membros de uma disciplina (com avatar unificado e dados para ConnectionCard)
     */
    static async getDisciplineMembers(memberIds: string[]): Promise<Author[]> {
        if (!memberIds || memberIds.length === 0) return [];
        
        const members: Author[] = [];
        for (const uid of memberIds) {
            const userRef = doc(db, "users", uid);
            const userSnap = await getDoc(userRef);
            if (userSnap.exists()) {
                const data = userSnap.data();
                if (data.deleted === true || data.status === 'deleted') continue;
                const displayName = data.fullName || data.name || 'Estudante';
                members.push({
                    id: userSnap.id,
                    name: displayName,
                    username: data.username || '',
                    avatar: resolveUserAvatar(data.photoURL || data.avatar, displayName),
                    course: data.course || '',
                    university: data.university || '',
                    verified: Boolean(data.verified),
                } as Author);
            }
        }
        return members;
    }

    /**
     * Termômetro Semanal em 3 etapas: registra/atualiza humor, principal motivo e necessidade do aluno
     */
    static async submitMoodVote(
        disciplineId: string,
        userId: string,
        mood: 'happy' | 'neutral' | 'unmotivated' | 'frustrated',
        details?: { reason?: string; actionNeed?: string }
    ): Promise<void> {
        const voteRef = doc(db, this.COLLECTION, disciplineId, 'moodVotes', userId);
        await setDoc(voteRef, {
            userId,
            mood,
            ...(details?.reason ? { reason: details.reason } : {}),
            ...(details?.actionNeed ? { actionNeed: details.actionNeed } : {}),
            updatedAt: Date.now(),
        }, { merge: true });
    }

    /**
     * Termômetro Semanal: retorna todos os votos da disciplina para o painel do professor
     */
    static async getMoodVotes(
        disciplineId: string
    ): Promise<Array<{ userId: string; mood: 'happy' | 'neutral' | 'unmotivated' | 'frustrated'; reason?: string; actionNeed?: string; updatedAt?: number }>> {
        const snap = await getDocs(collection(db, this.COLLECTION, disciplineId, 'moodVotes'));
        return snap.docs.map((d) => ({
            userId: d.id,
            ...(d.data() as any),
        }));
    }

    /**
     * FAQ Interativo: aluno envia uma nova dúvida (fica pendente até o professor responder e decidir visibilidade)
     */
    static async askStudentFAQ(
        disciplineId: string,
        question: string,
        user: { uid: string; name: string }
    ): Promise<string> {
        const faqsRef = collection(db, this.COLLECTION, disciplineId, 'faqs');
        const docRef = await addDoc(faqsRef, {
            question: question.trim(),
            answer: '',
            status: 'pending',
            isPublic: false,
            askedByUid: user.uid,
            askedByName: user.name,
            createdAt: serverTimestamp(),
        });
        return docRef.id;
    }

    /**
     * FAQ Interativo: professor responde uma dúvida e decide se ela fica pública para todos ou privada
     */
    static async answerFAQ(
        disciplineId: string,
        faqId: string,
        answer: string,
        isPublic: boolean
    ): Promise<void> {
        const faqRef = doc(db, this.COLLECTION, disciplineId, 'faqs', faqId);
        await updateDoc(faqRef, {
            answer: answer.trim(),
            isPublic,
            status: 'answered',
            answeredAt: Date.now(),
        });
    }

    /**
     * Comentários públicos em Aulas, Materiais e Avisos da disciplina
     */
    static async getItemComments(
        disciplineId: string,
        itemId: string
    ): Promise<Array<{ id: string; itemId: string; itemType: string; authorId: string; authorName: string; authorRole?: string; text: string; createdAt: number; upvotes?: string[]; downvotes?: string[] }>> {
        const q = query(
            collection(db, this.COLLECTION, disciplineId, 'itemComments'),
            where('itemId', '==', itemId)
        );
        const snap = await getDocs(q);
        return snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as any) }))
            .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    }

    static async addItemComment(
        disciplineId: string,
        payload: {
            itemId: string;
            itemType: 'material' | 'lesson' | 'announcement' | 'assignment' | 'evaluation' | 'faq' | 'reminder';
            authorId: string;
            authorName: string;
            authorRole?: string;
            text: string;
        }
    ): Promise<{ id: string; itemId: string; itemType: string; authorId: string; authorName: string; authorRole?: string; text: string; createdAt: number; upvotes: string[]; downvotes: string[] }> {
        const now = Date.now();
        const ref = await addDoc(collection(db, this.COLLECTION, disciplineId, 'itemComments'), {
            ...payload,
            text: payload.text.trim(),
            createdAt: now,
            upvotes: [],
            downvotes: [],
        });
        return { id: ref.id, ...payload, text: payload.text.trim(), createdAt: now, upvotes: [], downvotes: [] };
    }

    /**
     * Votação de relevância (↑ subir / ↓ descer) em comentários da disciplina
     */
    static async voteItemComment(
        disciplineId: string,
        commentId: string,
        userId: string,
        direction: 'up' | 'down'
    ): Promise<{ upvotes: string[]; downvotes: string[] }> {
        const ref = doc(db, this.COLLECTION, disciplineId, 'itemComments', commentId);
        const snap = await getDoc(ref);
        const data = (snap.exists() ? snap.data() : {}) as any;
        const prevUp: string[] = Array.isArray(data.upvotes) ? data.upvotes : [];
        const prevDown: string[] = Array.isArray(data.downvotes) ? data.downvotes : [];

        let nextUp = prevUp.filter((id) => id !== userId);
        let nextDown = prevDown.filter((id) => id !== userId);

        if (direction === 'up' && !prevUp.includes(userId)) {
            nextUp = [...nextUp, userId];
        } else if (direction === 'down' && !prevDown.includes(userId)) {
            nextDown = [...nextDown, userId];
        }

        await updateDoc(ref, { upvotes: nextUp, downvotes: nextDown });
        return { upvotes: nextUp, downvotes: nextDown };
    }

    /**
     * Permite ao autor editar um comentário já publicado
     */
    static async updateItemComment(
        disciplineId: string,
        commentId: string,
        text: string
    ): Promise<{ text: string; editedAt: number }> {
        const trimmed = text.trim();
        const editedAt = Date.now();
        const ref = doc(db, this.COLLECTION, disciplineId, 'itemComments', commentId);
        await updateDoc(ref, { text: trimmed, editedAt });
        return { text: trimmed, editedAt };
    }

    /**
     * Permite ao autor excluir um comentário publicado
     */
    static async deleteItemComment(disciplineId: string, commentId: string): Promise<void> {
        const ref = doc(db, this.COLLECTION, disciplineId, 'itemComments', commentId);
        await deleteDoc(ref);
    }

    /**
     * Conta comentários por itemId na disciplina (para exibir contadores nos cards sociais)
     */
    static async getItemCommentCounts(disciplineId: string): Promise<Record<string, number>> {
        try {
            const snap = await getDocs(collection(db, this.COLLECTION, disciplineId, 'itemComments'));
            const counts: Record<string, number> = {};
            snap.docs.forEach((d) => {
                const itemId = (d.data() as any)?.itemId;
                if (itemId) counts[itemId] = (counts[itemId] || 0) + 1;
            });
            return counts;
        } catch {
            return {};
        }
    }

    /**
     * Reações sociais (curtir, ciente, útil, dúvida) para qualquer item da disciplina
     */
    static async getAllItemReactions(
        disciplineId: string
    ): Promise<Record<string, Record<string, string[]>>> {
        try {
            const snap = await getDocs(collection(db, this.COLLECTION, disciplineId, 'itemReactions'));
            const map: Record<string, Record<string, string[]>> = {};
            snap.docs.forEach((d) => {
                map[d.id] = (d.data() as any)?.reactions || {};
            });
            return map;
        } catch {
            return {};
        }
    }

    static async toggleItemReaction(
        disciplineId: string,
        itemId: string,
        userId: string,
        reactionKey: 'like' | 'acknowledged' | 'useful' | 'question'
    ): Promise<Record<string, string[]>> {
        const ref = doc(db, this.COLLECTION, disciplineId, 'itemReactions', itemId);
        const snap = await getDoc(ref);
        const current = (snap.exists() ? (snap.data() as any).reactions : {}) || {};
        const list: string[] = Array.isArray(current[reactionKey]) ? current[reactionKey] : [];
        const exists = list.includes(userId);
        const updatedList = exists ? list.filter((id) => id !== userId) : [...list, userId];
        const nextReactions = { ...current, [reactionKey]: updatedList };
        await setDoc(ref, { reactions: nextReactions, updatedAt: Date.now() }, { merge: true });
        return nextReactions;
    }

    /**
     * Nota pessoal privada do aluno em qualquer item da disciplina (fichamento/resumo + status de estudo)
     */
    static async getPersonalNote(
        disciplineId: string,
        userId: string,
        itemId: string
    ): Promise<string> {
        const noteRef = doc(db, this.COLLECTION, disciplineId, 'personalNotes', `${userId}_${itemId}`);
        const snap = await getDoc(noteRef);
        return snap.exists() ? String((snap.data() as any).content || '') : '';
    }

    static async getPersonalNoteRecord(
        disciplineId: string,
        userId: string,
        itemId: string
    ): Promise<{
        content: string;
        studyStatus?: 'to_study' | 'reviewing' | 'mastered';
        updatedAt?: number;
    }> {
        const noteRef = doc(db, this.COLLECTION, disciplineId, 'personalNotes', `${userId}_${itemId}`);
        const snap = await getDoc(noteRef);
        if (!snap.exists()) return { content: '' };
        const data = snap.data() as any;
        return {
            content: String(data.content || ''),
            studyStatus: data.studyStatus,
            updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : undefined,
        };
    }

    static async getAllPersonalNotesForUser(
        disciplineId: string,
        userId: string
    ): Promise<
        Record<
            string,
            {
                content: string;
                hasNote: boolean;
                studyStatus?: 'to_study' | 'reviewing' | 'mastered';
                updatedAt?: number;
            }
        >
    > {
        const result: Record<
            string,
            {
                content: string;
                hasNote: boolean;
                studyStatus?: 'to_study' | 'reviewing' | 'mastered';
                updatedAt?: number;
            }
        > = {};

        try {
            const q = query(
                collection(db, this.COLLECTION, disciplineId, 'personalNotes'),
                where('userId', '==', userId)
            );
            const snap = await getDocs(q);
            snap.docs.forEach((d) => {
                const data = d.data() as any;
                const itemId = String(data.itemId || '');
                if (!itemId) return;
                const content = String(data.content || '');
                result[itemId] = {
                    itemId,
                    itemType: data.itemType,
                    title: typeof data.title === 'string' ? data.title : undefined,
                    content,
                    hasNote: content.trim().length > 0,
                    studyStatus: data.studyStatus,
                    priority: data.priority === 'high' ? 'high' : 'normal',
                    pinned: Boolean(data.pinned),
                    order: typeof data.order === 'number' ? data.order : undefined,
                    parentNoteId: typeof data.parentNoteId === 'string' ? data.parentNoteId : undefined,
                    updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : undefined,
                };
            });
        } catch {
            // Fallback silencioso para localStorage quando offline
        }

        // Mescla registros legados de status salvos apenas no localStorage
        if (typeof window !== 'undefined' && window.localStorage) {
            const prefix = `thoth_study_status_${disciplineId}_${userId}_`;
            for (let i = 0; i < window.localStorage.length; i++) {
                const key = window.localStorage.key(i);
                if (!key || !key.startsWith(prefix)) continue;
                const itemId = key.slice(prefix.length);
                const val = window.localStorage.getItem(key) as
                    | 'to_study'
                    | 'reviewing'
                    | 'mastered'
                    | null;
                if (!val) continue;
                if (!result[itemId]) {
                    result[itemId] = { itemId, content: '', hasNote: false, studyStatus: val };
                } else if (!result[itemId].studyStatus) {
                    result[itemId].studyStatus = val;
                }
            }
        }

        return result;
    }

    static async savePersonalNote(
        disciplineId: string,
        userId: string,
        itemId: string,
        itemType: 'material' | 'lesson' | 'announcement' | 'assignment' | 'evaluation' | 'faq' | 'reminder' | 'custom',
        content: string,
        studyStatus?: 'to_study' | 'reviewing' | 'mastered',
        meta?: {
            title?: string;
            priority?: 'normal' | 'high';
            pinned?: boolean;
            order?: number;
            parentNoteId?: string;
        }
    ): Promise<number> {
        const now = Date.now();
        const noteRef = doc(db, this.COLLECTION, disciplineId, 'personalNotes', `${userId}_${itemId}`);
        const payload: Record<string, any> = {
            userId,
            itemId,
            itemType,
            content: content.trim(),
            updatedAt: now,
        };
        if (studyStatus) payload.studyStatus = studyStatus;
        if (meta?.title !== undefined) payload.title = meta.title.trim();
        if (meta?.priority !== undefined) payload.priority = meta.priority;
        if (meta?.pinned !== undefined) payload.pinned = meta.pinned;
        if (typeof meta?.order === 'number') payload.order = meta.order;
        if (meta?.parentNoteId !== undefined) payload.parentNoteId = meta.parentNoteId;
        await setDoc(noteRef, payload, { merge: true });
        return now;
    }

    static async deletePersonalNote(
        disciplineId: string,
        userId: string,
        itemId: string
    ): Promise<void> {
        const noteRef = doc(db, this.COLLECTION, disciplineId, 'personalNotes', `${userId}_${itemId}`);
        await deleteDoc(noteRef);
    }

    static async savePersonalNotesOrder(
        disciplineId: string,
        userId: string,
        orderedIds: string[]
    ): Promise<void> {
        await Promise.all(
            orderedIds.map((itemId, index) => {
                const noteRef = doc(db, this.COLLECTION, disciplineId, 'personalNotes', `${userId}_${itemId}`);
                return setDoc(noteRef, { userId, itemId, order: index }, { merge: true });
            })
        );
    }

    /**
     * Atualiza metadados gerais da disciplina (nome, descrição, sala, semestre, cor tema, status)
     */
    static async updateDisciplineInfo(
        disciplineId: string,
        updates: Partial<Pick<Discipline, 'name' | 'code' | 'description' | 'room' | 'semester' | 'themeColor' | 'status' | 'schedule'>>
    ): Promise<void> {
        const ref = doc(db, this.COLLECTION, disciplineId);
        await updateDoc(ref, {
            ...updates,
            updatedAt: serverTimestamp(),
        });
    }

    /**
     * Remove um item de uma subcoleção da disciplina (aulas, trabalhos, avaliações, materiais, FAQs)
     */
    static async deleteSubItem(
        disciplineId: string,
        subcollection: 'lessons' | 'assignments' | 'evaluations' | 'materials' | 'faqs',
        itemId: string
    ): Promise<void> {
        await deleteDoc(doc(db, this.COLLECTION, disciplineId, subcollection, itemId));
    }

    /**
     * Remove um membro da disciplina
     */
    static async removeMember(disciplineId: string, userId: string): Promise<void> {
        const ref = doc(db, this.COLLECTION, disciplineId);
        await updateDoc(ref, {
            members: arrayRemove(userId),
            updatedAt: serverTimestamp(),
        });
    }

    /**
     * Reações rápidas em avisos da disciplina (mantém compatibilidade com registros legados understood/important/question + like)
     */
    static async toggleAnnouncementReaction(
        disciplineId: string,
        announcementId: string,
        userId: string,
        reactionKey: 'like' | 'understood' | 'important' | 'question'
    ): Promise<Record<string, string[]>> {
        const annRef = doc(db, this.COLLECTION, disciplineId, 'announcements', announcementId);
        const snap = await getDoc(annRef);
        const current = (snap.exists() ? (snap.data() as any).reactions : {}) || {};
        const list: string[] = Array.isArray(current[reactionKey]) ? current[reactionKey] : [];
        const exists = list.includes(userId);
        const updatedList = exists ? list.filter((id) => id !== userId) : [...list, userId];
        const nextReactions = { ...current, [reactionKey]: updatedList };
        await updateDoc(annRef, { reactions: nextReactions });
        return nextReactions;
    }
}
