import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  onSnapshot,
  query,
  where,
  Timestamp,
  increment,
  arrayUnion,
} from 'firebase/firestore';
import { db } from '../../firebase';
import { Research, ResearchResponse, ResearchQuestion, ResearchSettings, ResearchStatus } from '../../types';

const RESEARCHES_COLLECTION = 'researches';

export const ACADEMIC_AREAS = [
  'Ciências Exatas e Computação',
  'Ciências da Saúde',
  'Ciências Humanas',
  'Ciências Sociais Aplicadas',
  'Engenharias',
  'Ciências Biológicas',
  'Educação e Pedagogia',
  'Linguística, Letras e Artes',
  'Meio Ambiente e Sustentabilidade',
  'Interdisciplinar',
] as const;

const stripUndefined = (value: any): any => {
  if (Array.isArray(value)) {
    return value.map(stripUndefined);
  }
  if (value !== null && typeof value === 'object' && !(value instanceof Timestamp) && !(value instanceof Date)) {
    const clean: Record<string, any> = {};
    Object.entries(value).forEach(([k, v]) => {
      if (v !== undefined) {
        clean[k] = stripUndefined(v);
      }
    });
    return clean;
  }
  return value;
};

const toMillis = (ts: any): number => {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts?.toMillis === 'function') return ts.toMillis();
  if (typeof ts?.seconds === 'number') return ts.seconds * 1000;
  const parsed = Date.parse(ts);
  return Number.isNaN(parsed) ? 0 : parsed;
};

export interface ResearchPayload {
  title: string;
  description: string;
  area: string;
  tags: string[];
  status: ResearchStatus;
  authorId: string;
  authorName: string;
  authorUsername?: string;
  authorAvatar?: string;
  authorUniversity?: string;
  authorCourse?: string;
  questions: ResearchQuestion[];
  settings: ResearchSettings;
}

export const ResearchService = {
  /**
   * Inscreve-se em tempo real em todas as pesquisas publicadas (Explorar Pesquisas).
   * Evita índice composto ordenando no cliente por publishedAt/createdAt desc.
   */
  subscribeToPublishedResearches(callback: (researches: Research[]) => void): () => void {
    const q = query(
      collection(db, RESEARCHES_COLLECTION),
      where('status', '==', 'published')
    );

    return onSnapshot(
      q,
      (snapshot) => {
        const list: Research[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              ...data,
              tags: Array.isArray(data.tags) ? data.tags : [],
              questions: Array.isArray(data.questions) ? data.questions : [],
              respondentIds: Array.isArray(data.respondentIds) ? data.respondentIds : [],
              responseCount: typeof data.responseCount === 'number' ? data.responseCount : 0,
            } as Research;
          })
          .sort((a, b) => toMillis(b.publishedAt || b.createdAt) - toMillis(a.publishedAt || a.createdAt));

        callback(list);
      },
      (error) => {
        console.error('[ResearchService] Error subscribing to published researches:', error);
        callback([]);
      }
    );
  },

  /**
   * Inscreve-se em tempo real nas pesquisas criadas pelo usuário atual (rascunhos, publicadas e encerradas).
   */
  subscribeToMyResearches(userId: string, callback: (researches: Research[]) => void): () => void {
    const q = query(
      collection(db, RESEARCHES_COLLECTION),
      where('authorId', '==', userId)
    );

    return onSnapshot(
      q,
      (snapshot) => {
        const list: Research[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              ...data,
              tags: Array.isArray(data.tags) ? data.tags : [],
              questions: Array.isArray(data.questions) ? data.questions : [],
              respondentIds: Array.isArray(data.respondentIds) ? data.respondentIds : [],
              responseCount: typeof data.responseCount === 'number' ? data.responseCount : 0,
            } as Research;
          })
          .sort((a, b) => toMillis(b.updatedAt || b.createdAt) - toMillis(a.updatedAt || a.createdAt));

        callback(list);
      },
      (error) => {
        console.error('[ResearchService] Error subscribing to user researches:', error);
        callback([]);
      }
    );
  },

  /**
   * Cria uma nova pesquisa (como rascunho ou já publicada).
   */
  async createResearch(payload: ResearchPayload): Promise<string> {
    const now = Timestamp.now();
    const docData = stripUndefined({
      ...payload,
      responseCount: 0,
      respondentIds: [],
      createdAt: now,
      updatedAt: now,
      publishedAt: payload.status === 'published' ? now : null,
    });

    const ref = await addDoc(collection(db, RESEARCHES_COLLECTION), docData);
    return ref.id;
  },

  /**
   * Atualiza uma pesquisa existente.
   */
  async updateResearch(
    researchId: string,
    payload: Partial<ResearchPayload> & { status?: ResearchStatus },
    wasAlreadyPublished = false
  ): Promise<void> {
    const now = Timestamp.now();
    const updateData: Record<string, any> = stripUndefined({
      ...payload,
      updatedAt: now,
    });

    if (payload.status === 'published' && !wasAlreadyPublished) {
      updateData.publishedAt = now;
    }

    await updateDoc(doc(db, RESEARCHES_COLLECTION, researchId), updateData);
  },

  /**
   * Altera status (publicar, encerrar ou reabrir).
   */
  async updateStatus(researchId: string, status: ResearchStatus): Promise<void> {
    const now = Timestamp.now();
    const data: Record<string, any> = {
      status,
      updatedAt: now,
    };
    if (status === 'published') {
      data.publishedAt = now;
    }
    await updateDoc(doc(db, RESEARCHES_COLLECTION, researchId), data);
  },

  /**
   * Exclui uma pesquisa (e suas respostas).
   */
  async deleteResearch(researchId: string): Promise<void> {
    try {
      const respSnap = await getDocs(collection(db, RESEARCHES_COLLECTION, researchId, 'responses'));
      await Promise.all(respSnap.docs.map((d) => deleteDoc(d.ref)));
    } catch (err) {
      console.warn('[ResearchService] Could not clear subcollection responses before delete:', err);
    }
    await deleteDoc(doc(db, RESEARCHES_COLLECTION, researchId));
  },

  /**
   * Envia a resposta de um participante para uma pesquisa publicada.
   */
  async submitResponse(
    research: Research,
    userId: string,
    respondentInfo: { name?: string; university?: string; course?: string },
    answers: Record<string, string | string[] | number>
  ): Promise<string> {
    if (research.settings.oneResponsePerUser && research.respondentIds?.includes(userId)) {
      throw new Error('Você já respondeu a esta pesquisa.');
    }

    const isAnonymous = Boolean(research.settings.anonymous);
    const now = Timestamp.now();

    const responseDoc = stripUndefined({
      researchId: research.id,
      respondentId: isAnonymous ? null : userId,
      respondentName: isAnonymous ? 'Participante anônimo' : (respondentInfo.name || 'Estudante'),
      respondentUniversity: isAnonymous ? null : (respondentInfo.university || ''),
      respondentCourse: isAnonymous ? null : (respondentInfo.course || ''),
      answers,
      submittedAt: now,
    });

    const respRef = await addDoc(
      collection(db, RESEARCHES_COLLECTION, research.id, 'responses'),
      responseDoc
    );

    await updateDoc(doc(db, RESEARCHES_COLLECTION, research.id), {
      responseCount: increment(1),
      respondentIds: arrayUnion(userId),
      updatedAt: now,
    });

    return respRef.id;
  },

  /**
   * Busca todas as respostas coletadas de uma pesquisa (para o autor analisar ou exportar CSV).
   */
  async getResponses(researchId: string): Promise<ResearchResponse[]> {
    const snap = await getDocs(collection(db, RESEARCHES_COLLECTION, researchId, 'responses'));
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() } as ResearchResponse))
      .sort((a, b) => toMillis(b.submittedAt) - toMillis(a.submittedAt));
  },
};
