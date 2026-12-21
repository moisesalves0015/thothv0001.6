import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../../firebase';
import {
  DisciplineMaterial,
  StudyAnnotationColor,
  StudyAnnotationKind,
  StudyDocumentAnnotation,
  StudyDocumentProgress,
  StudyReadingPreferences,
  StudyReviewState,
  StudySession,
} from '../../types';

const OFFLINE_QUEUE_KEY = 'thoth_study_offline_queue_v1';
const CACHE_PREFIX = 'thoth_study_cache_v1_';

interface OfflineQueueItem {
  id: string;
  op: 'progress' | 'annotation_upsert' | 'annotation_delete' | 'preferences' | 'session_finish';
  userId: string;
  payload: any;
  updatedAt: number;
}

export interface StudyAnnotationFilters {
  kind?: StudyAnnotationKind;
  pageNumber?: number;
  color?: StudyAnnotationColor;
  tag?: string;
  reviewState?: StudyReviewState;
}

export interface MaterialPrivateStudySummary {
  materialId: string;
  highlightsCount: number;
  notesCount: number;
  doubtsCount: number;
  bookmarksCount: number;
  reviewCardsCount: number;
}

export const DEFAULT_READING_PREFERENCES: StudyReadingPreferences = {
  uiFontScale: 'md',
  defaultFitMode: 'width',
  viewMode: 'single',
  contrastMode: 'normal',
  reducedMotion: false,
  lastOpenRailTab: null,
};

/**
 * Valida URLs de materiais contra XSS/protocolos inseguros.
 */
export function sanitizeStudyMaterialUrl(rawUrl?: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return '';
  } catch {
    return '';
  }
}

export function buildProgressDocId(disciplineId: string, materialId: string): string {
  return `${disciplineId}__${materialId}`;
}

export function computeStudyProgressPercent(
  currentPage: number,
  totalPages?: number,
  previousPercent = 0
): number {
  if (!totalPages || totalPages <= 0) return Math.max(0, Math.min(100, previousPercent));
  const raw = Math.round((Math.max(1, currentPage) / totalPages) * 100);
  return Math.max(0, Math.min(100, Math.max(raw, previousPercent)));
}

function assertCurrentUser(userId: string): void {
  const currentUid = auth.currentUser?.uid;
  if (!userId || (currentUid && currentUid !== userId)) {
    throw new Error('STUDY_ACCESS_DENIED');
  }
}

function readLocalCache<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${key}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeLocalCache<T>(key: string, value: T): void {
  try {
    localStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // ignore storage quota
  }
}

function readOfflineQueue(): OfflineQueueItem[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    return raw ? (JSON.parse(raw) as OfflineQueueItem[]) : [];
  } catch {
    return [];
  }
}

function writeOfflineQueue(items: OfflineQueueItem[]): void {
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

function enqueueOfflineOp(item: OfflineQueueItem): void {
  const queue = readOfflineQueue();
  const filtered = queue.filter((q) => !(q.op === item.op && q.id === item.id));
  filtered.push(item);
  writeOfflineQueue(filtered);
}

export class StudyPreviewService {
  static getPendingSyncCount(userId?: string): number {
    const queue = readOfflineQueue();
    if (!userId) return queue.length;
    return queue.filter((item) => item.userId === userId).length;
  }

  /**
   * Busca um material específico dentro da disciplina e valida a URL.
   * Inclui fallback seguro para anexos de aulas e abas em cache local para evitar falsos "Material não encontrado".
   */
  static async getStudyMaterial(
    disciplineId: string,
    materialId: string
  ): Promise<DisciplineMaterial | null> {
    if (!disciplineId || !materialId) return null;
    try {
      const ref = doc(db, 'disciplines', disciplineId, 'materials', materialId);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const data = snap.data() as any;
        return {
          id: snap.id,
          name: String(data.name || 'Material sem título'),
          type: data.type || 'PDF',
          date: String(data.date || ''),
          url: sanitizeStudyMaterialUrl(data.url),
          coverUrl: data.coverUrl ? sanitizeStudyMaterialUrl(data.coverUrl) : undefined,
          section: data.section || undefined,
          pageCount: typeof data.pageCount === 'number' ? data.pageCount : undefined,
          mimeType: data.mimeType || undefined,
          sizeBytes: typeof data.sizeBytes === 'number' ? data.sizeBytes : undefined,
          description: data.description || undefined,
        };
      }

      // Fallback 1: procura na lista completa de materiais (caso o ID tenha sido normalizado)
      const allMats = await this.listStudyMaterials(disciplineId);
      const byId = allMats.find((m) => m.id === materialId);
      if (byId) return byId;

      // Fallback 2: procura anexos vinculados às aulas da disciplina
      const lessonsSnap = await getDocs(collection(db, 'disciplines', disciplineId, 'lessons'));
      for (const lDoc of lessonsSnap.docs) {
        const lData = lDoc.data() as any;
        const atts = Array.isArray(lData.attachments) ? lData.attachments : [];
        for (let idx = 0; idx < atts.length; idx++) {
          const att = atts[idx];
          const syntheticId = att.id || `lesson_${lDoc.id}_att_${idx}`;
          if (syntheticId === materialId || att.materialId === materialId) {
            return {
              id: materialId,
              name: String(att.name || lData.title || 'Anexo da aula'),
              type: att.type || 'PDF',
              date: String(lData.date || ''),
              url: sanitizeStudyMaterialUrl(att.url),
              section: lData.title ? `Aula: ${lData.title}` : 'Roteiro de aulas',
            };
          }
        }
      }

      return null;
    } catch {
      return null;
    }
  }

  /**
   * Lista todos os materiais disponíveis de uma disciplina (para abrir novas abas no Study Preview).
   */
  static async listStudyMaterials(disciplineId: string): Promise<DisciplineMaterial[]> {
    if (!disciplineId) return [];
    try {
      const colRef = collection(db, 'disciplines', disciplineId, 'materials');
      const snap = await getDocs(colRef);
      return snap.docs.map((d) => {
        const data = d.data() as any;
        return {
          id: d.id,
          name: String(data.name || 'Material sem título'),
          type: data.type || 'PDF',
          date: String(data.date || ''),
          url: sanitizeStudyMaterialUrl(data.url),
          coverUrl: data.coverUrl ? sanitizeStudyMaterialUrl(data.coverUrl) : undefined,
          section: data.section || undefined,
          pageCount: typeof data.pageCount === 'number' ? data.pageCount : undefined,
          mimeType: data.mimeType || undefined,
          sizeBytes: typeof data.sizeBytes === 'number' ? data.sizeBytes : undefined,
          description: data.description || undefined,
        };
      });
    } catch {
      return [];
    }
  }

  /**
   * Lê progresso privado de leitura do aluno (resolve conflito por updatedAt com cache local).
   */
  static async getDocumentProgress(
    userId: string,
    disciplineId: string,
    materialId: string
  ): Promise<StudyDocumentProgress | null> {
    assertCurrentUser(userId);
    const docId = buildProgressDocId(disciplineId, materialId);
    const cacheKey = `progress_${userId}_${docId}`;
    const cached = readLocalCache<StudyDocumentProgress>(cacheKey);

    try {
      const ref = doc(db, 'users', userId, 'studyProgress', docId);
      const snap = await getDoc(ref);
      if (!snap.exists()) return cached;
      const remote = { id: snap.id, ...(snap.data() as Omit<StudyDocumentProgress, 'id'>) };
      if (cached && (cached.updatedAt || 0) > (remote.updatedAt || 0)) {
        return cached;
      }
      writeLocalCache(cacheKey, remote);
      return remote;
    } catch {
      return cached;
    }
  }

  /**
   * Lista todo o progresso de materiais de uma disciplina para exibir nos cards (100% privado).
   */
  static async listDisciplineProgress(
    userId: string,
    disciplineId: string
  ): Promise<Record<string, StudyDocumentProgress>> {
    assertCurrentUser(userId);
    const map: Record<string, StudyDocumentProgress> = {};
    try {
      const colRef = collection(db, 'users', userId, 'studyProgress');
      const q = query(colRef, where('disciplineId', '==', disciplineId));
      const snap = await getDocs(q);
      snap.forEach((d) => {
        const item = { id: d.id, ...(d.data() as Omit<StudyDocumentProgress, 'id'>) };
        map[item.materialId] = item;
      });
    } catch {
      // fallback silencioso se offline
    }
    return map;
  }

  /**
   * Lista todo o progresso de leitura do aluno em TODAS as disciplinas (para o Assistente de Estudos).
   */
  static async listAllUserProgress(userId: string): Promise<StudyDocumentProgress[]> {
    assertCurrentUser(userId);
    const cacheKey = `all_progress_${userId}`;
    const cached = readLocalCache<StudyDocumentProgress[]>(cacheKey) || [];
    try {
      const colRef = collection(db, 'users', userId, 'studyProgress');
      const snap = await getDocs(colRef);
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<StudyDocumentProgress, 'id'>) }))
        .sort((a, b) => (b.lastOpenedAt || b.updatedAt || 0) - (a.lastOpenedAt || a.updatedAt || 0));
      writeLocalCache(cacheKey, list);
      return list;
    } catch {
      return cached;
    }
  }

  /**
   * Lista todas as anotações de documentos do aluno em TODAS as disciplinas (para o Assistente e Minhas Notas).
   */
  static async listAllUserAnnotations(userId: string): Promise<StudyDocumentAnnotation[]> {
    assertCurrentUser(userId);
    const cacheKey = `all_annotations_${userId}`;
    const cached = readLocalCache<StudyDocumentAnnotation[]>(cacheKey) || [];
    try {
      const colRef = collection(db, 'users', userId, 'studyAnnotations');
      const snap = await getDocs(colRef);
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<StudyDocumentAnnotation, 'id'>) }))
        .filter((a) => !a.archived)
        .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
      writeLocalCache(cacheKey, list);
      return list;
    } catch {
      return cached;
    }
  }

  /**
   * Lista sessões de estudo reais registradas pelo aluno (ordenadas da mais recente para a mais antiga).
   */
  static async listRecentStudySessions(userId: string, maxItems = 30): Promise<StudySession[]> {
    assertCurrentUser(userId);
    const cacheKey = `sessions_${userId}`;
    const cached = readLocalCache<StudySession[]>(cacheKey) || [];
    try {
      const colRef = collection(db, 'users', userId, 'studySessions');
      const snap = await getDocs(colRef);
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<StudySession, 'id'>) }))
        .sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0))
        .slice(0, maxItems);
      writeLocalCache(cacheKey, list);
      return list;
    } catch {
      return cached.slice(0, maxItems);
    }
  }

  /**
   * Migração gradual e não-destrutiva de status legados salvos apenas em localStorage (`thoth_study_status_*`).
   * Executa somente quando o usuário está autenticado e não sobrescreve progresso mais recente do Firestore.
   */
  static async migrateLegacyStudyStatusFromLocalStorage(userId: string): Promise<number> {
    assertCurrentUser(userId);
    if (typeof localStorage === 'undefined') return 0;
    const prefix = 'thoth_study_status_';
    let migrated = 0;

    try {
      const keys: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(prefix) && k.includes(`_${userId}_`)) {
          keys.push(k);
        }
      }

      for (const key of keys) {
        const rawStatus = localStorage.getItem(key);
        if (!rawStatus) continue;
        const remainder = key.slice(prefix.length);
        const marker = `_${userId}_`;
        const idx = remainder.indexOf(marker);
        if (idx <= 0) continue;
        const disciplineId = remainder.slice(0, idx);
        const materialId = remainder.slice(idx + marker.length);
        if (!disciplineId || !materialId) continue;

        const existing = await this.getDocumentProgress(userId, disciplineId, materialId);
        if (existing) continue;

        // Só migra para studyProgress se o ID corresponder de fato a um material existente
        // (evita migrar status de aulas, avisos ou lembretes e gerar links quebrados no Preview)
        const realMaterial = await this.getStudyMaterial(disciplineId, materialId);
        if (!realMaterial) continue;

        const mappedStatus =
          rawStatus === 'mastered'
            ? 'completed'
            : rawStatus === 'reviewing'
            ? 'review'
            : 'in_progress';

        await this.saveDocumentProgress({
          userId,
          disciplineId,
          materialId,
          materialName: realMaterial.name,
          lastPage: 1,
          progressPercent: mappedStatus === 'completed' ? 100 : 0,
          status: mappedStatus,
          manualOverride: true,
          lastOpenedAt: Date.now(),
          updatedAt: Date.now(),
        });
        migrated++;
      }
    } catch {
      // migração best-effort sem quebrar a tela
    }

    return migrated;
  }

  /**
   * Salva progresso de forma idempotente (com fallback em fila offline se a rede oscilar).
   */
  static async saveDocumentProgress(
    progress: Omit<StudyDocumentProgress, 'id'> & { id?: string }
  ): Promise<{ synced: boolean; progress: StudyDocumentProgress }> {
    assertCurrentUser(progress.userId);
    const docId = progress.id || buildProgressDocId(progress.disciplineId, progress.materialId);
    const normalized: StudyDocumentProgress = {
      ...progress,
      id: docId,
      lastPage: Math.max(1, progress.lastPage || 1),
      progressPercent: Math.max(0, Math.min(100, Math.round(progress.progressPercent || 0))),
      updatedAt: progress.updatedAt || Date.now(),
      lastOpenedAt: progress.lastOpenedAt || Date.now(),
    };

    const cacheKey = `progress_${normalized.userId}_${docId}`;
    writeLocalCache(cacheKey, normalized);

    try {
      const ref = doc(db, 'users', normalized.userId, 'studyProgress', docId);
      await setDoc(ref, normalized, { merge: true });
      return { synced: true, progress: normalized };
    } catch {
      enqueueOfflineOp({
        id: docId,
        op: 'progress',
        userId: normalized.userId,
        payload: normalized,
        updatedAt: normalized.updatedAt,
      });
      return { synced: false, progress: normalized };
    }
  }

  /**
   * Sessões de estudo focado.
   */
  static async createStudySession(
    session: Omit<StudySession, 'id'>
  ): Promise<StudySession> {
    assertCurrentUser(session.userId);
    const id = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const full: StudySession = { ...session, id };
    try {
      await setDoc(doc(db, 'users', session.userId, 'studySessions', id), full, { merge: true });
    } catch {
      // sessão continua em memória e será consolidada no finishStudySession
    }
    return full;
  }

  static async finishStudySession(
    userId: string,
    sessionId: string,
    data: Partial<StudySession>
  ): Promise<boolean> {
    assertCurrentUser(userId);
    const payload = {
      ...data,
      endedAt: data.endedAt || Date.now(),
    };
    try {
      await setDoc(doc(db, 'users', userId, 'studySessions', sessionId), payload, { merge: true });
      return true;
    } catch {
      enqueueOfflineOp({
        id: sessionId,
        op: 'session_finish',
        userId,
        payload,
        updatedAt: Date.now(),
      });
      return false;
    }
  }

  /**
   * Lista anotações privadas (highlights, notas, marcadores, dúvidas, conceitos, cartões de revisão).
   */
  static async listAnnotations(
    userId: string,
    materialId: string,
    filters?: StudyAnnotationFilters
  ): Promise<StudyDocumentAnnotation[]> {
    assertCurrentUser(userId);
    const cacheKey = `annotations_${userId}_${materialId}`;
    let list: StudyDocumentAnnotation[] = readLocalCache<StudyDocumentAnnotation[]>(cacheKey) || [];

    try {
      const colRef = collection(db, 'users', userId, 'studyAnnotations');
      const q = query(colRef, where('materialId', '==', materialId));
      const snap = await getDocs(q);
      const remoteList: StudyDocumentAnnotation[] = [];
      snap.forEach((d) => {
        remoteList.push({
          id: d.id,
          ...(d.data() as Omit<StudyDocumentAnnotation, 'id'>),
        });
      });

      // Mescla por updatedAt mantendo alterações locais mais novas caso haja fila offline
      const merged = new Map<string, StudyDocumentAnnotation>();
      for (const r of remoteList) merged.set(r.id, r);
      for (const local of list) {
        const existing = merged.get(local.id);
        if (!existing || (local.updatedAt || 0) > (existing.updatedAt || 0)) {
          merged.set(local.id, local);
        }
      }
      list = Array.from(merged.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      writeLocalCache(cacheKey, list);
    } catch {
      // permanece no cache local
    }

    if (!filters) return list;
    return list.filter((item) => {
      if (filters.kind && item.kind !== filters.kind) return false;
      if (typeof filters.pageNumber === 'number' && item.pageNumber !== filters.pageNumber) return false;
      if (filters.color && item.color !== filters.color) return false;
      if (filters.reviewState && item.reviewState !== filters.reviewState) return false;
      if (filters.tag && !(item.tags || []).includes(filters.tag)) return false;
      return true;
    });
  }

  /**
   * Resumo numérico privado por material para os cards da disciplina (nunca expõe texto).
   */
  static async listDisciplineAnnotationSummary(
    userId: string,
    disciplineId: string
  ): Promise<Record<string, MaterialPrivateStudySummary>> {
    assertCurrentUser(userId);
    const result: Record<string, MaterialPrivateStudySummary> = {};
    try {
      const colRef = collection(db, 'users', userId, 'studyAnnotations');
      const q = query(colRef, where('disciplineId', '==', disciplineId));
      const snap = await getDocs(q);
      snap.forEach((d) => {
        const data = d.data() as StudyDocumentAnnotation;
        const mid = data.materialId;
        if (!mid) return;
        if (!result[mid]) {
          result[mid] = {
            materialId: mid,
            highlightsCount: 0,
            notesCount: 0,
            doubtsCount: 0,
            bookmarksCount: 0,
            reviewCardsCount: 0,
          };
        }
        if (data.kind === 'highlight') {
          result[mid].highlightsCount += 1;
          if (data.color === 'rose') result[mid].doubtsCount += 1;
        } else if (data.kind === 'note') {
          result[mid].notesCount += 1;
        } else if (data.kind === 'bookmark') {
          result[mid].bookmarksCount += 1;
          if (data.bookmarkTag === 'doubt') result[mid].doubtsCount += 1;
        } else if (data.kind === 'question' || data.kind === 'review') {
          result[mid].reviewCardsCount += 1;
        }
      });
    } catch {
      // silencioso
    }
    return result;
  }

  static async createAnnotation(
    annotation: Omit<StudyDocumentAnnotation, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<{ synced: boolean; annotation: StudyDocumentAnnotation }> {
    assertCurrentUser(annotation.userId);
    const now = Date.now();
    const id = annotation.id || `ann_${now}_${Math.random().toString(36).slice(2, 7)}`;
    const full: StudyDocumentAnnotation = {
      ...annotation,
      id,
      createdAt: now,
      updatedAt: now,
    };

    const cacheKey = `annotations_${full.userId}_${full.materialId}`;
    const current = readLocalCache<StudyDocumentAnnotation[]>(cacheKey) || [];
    writeLocalCache(cacheKey, [full, ...current.filter((x) => x.id !== id)]);

    try {
      await setDoc(doc(db, 'users', full.userId, 'studyAnnotations', id), full, { merge: true });
      return { synced: true, annotation: full };
    } catch {
      enqueueOfflineOp({
        id,
        op: 'annotation_upsert',
        userId: full.userId,
        payload: full,
        updatedAt: now,
      });
      return { synced: false, annotation: full };
    }
  }

  static async updateAnnotation(
    userId: string,
    materialId: string,
    annotationId: string,
    updates: Partial<StudyDocumentAnnotation>
  ): Promise<{ synced: boolean; updatedAt: number }> {
    assertCurrentUser(userId);
    const updatedAt = Date.now();
    const payload = { ...updates, updatedAt };

    const cacheKey = `annotations_${userId}_${materialId}`;
    const current = readLocalCache<StudyDocumentAnnotation[]>(cacheKey) || [];
    const nextList = current.map((item) =>
      item.id === annotationId ? { ...item, ...payload } : item
    );
    writeLocalCache(cacheKey, nextList);

    try {
      await setDoc(doc(db, 'users', userId, 'studyAnnotations', annotationId), payload, {
        merge: true,
      });
      return { synced: true, updatedAt };
    } catch {
      const mergedItem = nextList.find((x) => x.id === annotationId);
      enqueueOfflineOp({
        id: annotationId,
        op: 'annotation_upsert',
        userId,
        payload: mergedItem || { id: annotationId, ...payload },
        updatedAt,
      });
      return { synced: false, updatedAt };
    }
  }

  static async deleteAnnotation(
    userId: string,
    materialId: string,
    annotationId: string
  ): Promise<boolean> {
    assertCurrentUser(userId);
    const cacheKey = `annotations_${userId}_${materialId}`;
    const current = readLocalCache<StudyDocumentAnnotation[]>(cacheKey) || [];
    writeLocalCache(
      cacheKey,
      current.filter((item) => item.id !== annotationId)
    );

    try {
      await deleteDoc(doc(db, 'users', userId, 'studyAnnotations', annotationId));
      return true;
    } catch {
      enqueueOfflineOp({
        id: annotationId,
        op: 'annotation_delete',
        userId,
        payload: { id: annotationId },
        updatedAt: Date.now(),
      });
      return false;
    }
  }

  static async listReviewCards(
    userId: string,
    materialId: string
  ): Promise<StudyDocumentAnnotation[]> {
    const all = await this.listAnnotations(userId, materialId);
    return all.filter((a) => a.kind === 'review' || a.kind === 'question');
  }

  static async upsertReviewCard(
    card: Omit<StudyDocumentAnnotation, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<{ synced: boolean; annotation: StudyDocumentAnnotation }> {
    return this.createAnnotation({
      ...card,
      kind: card.kind === 'question' ? 'question' : 'review',
      reviewState: card.reviewState || 'new',
    });
  }

  static async getReadingPreferences(userId: string): Promise<StudyReadingPreferences> {
    assertCurrentUser(userId);
    const cacheKey = `prefs_${userId}`;
    const cached = readLocalCache<StudyReadingPreferences>(cacheKey);
    try {
      const snap = await getDoc(doc(db, 'users', userId, 'studyPreferences', 'default'));
      if (!snap.exists()) return { ...DEFAULT_READING_PREFERENCES, ...(cached || {}) };
      const remote = snap.data() as StudyReadingPreferences;
      const merged = { ...DEFAULT_READING_PREFERENCES, ...remote };
      writeLocalCache(cacheKey, merged);
      return merged;
    } catch {
      return { ...DEFAULT_READING_PREFERENCES, ...(cached || {}) };
    }
  }

  static async saveReadingPreference(
    userId: string,
    preferences: Partial<StudyReadingPreferences>
  ): Promise<boolean> {
    assertCurrentUser(userId);
    const cacheKey = `prefs_${userId}`;
    const prev = readLocalCache<StudyReadingPreferences>(cacheKey) || DEFAULT_READING_PREFERENCES;
    const merged: StudyReadingPreferences = {
      ...prev,
      ...preferences,
      updatedAt: Date.now(),
    };
    writeLocalCache(cacheKey, merged);

    try {
      await setDoc(doc(db, 'users', userId, 'studyPreferences', 'default'), merged, { merge: true });
      return true;
    } catch {
      enqueueOfflineOp({
        id: 'default',
        op: 'preferences',
        userId,
        payload: merged,
        updatedAt: merged.updatedAt || Date.now(),
      });
      return false;
    }
  }

  /**
   * Tenta drenar a fila offline quando a conexão retorna.
   */
  static async flushOfflineQueue(userId: string): Promise<number> {
    assertCurrentUser(userId);
    const queue = readOfflineQueue();
    if (queue.length === 0) return 0;

    const remaining: OfflineQueueItem[] = [];
    let syncedCount = 0;

    for (const item of queue) {
      if (item.userId !== userId) {
        remaining.push(item);
        continue;
      }
      try {
        if (item.op === 'progress') {
          await setDoc(doc(db, 'users', userId, 'studyProgress', item.id), item.payload, { merge: true });
        } else if (item.op === 'annotation_upsert') {
          await setDoc(doc(db, 'users', userId, 'studyAnnotations', item.id), item.payload, { merge: true });
        } else if (item.op === 'annotation_delete') {
          await deleteDoc(doc(db, 'users', userId, 'studyAnnotations', item.id));
        } else if (item.op === 'preferences') {
          await setDoc(doc(db, 'users', userId, 'studyPreferences', 'default'), item.payload, { merge: true });
        } else if (item.op === 'session_finish') {
          await setDoc(doc(db, 'users', userId, 'studySessions', item.id), item.payload, { merge: true });
        }
        syncedCount += 1;
      } catch {
        remaining.push(item);
      }
    }

    writeOfflineQueue(remaining);
    return syncedCount;
  }
}
