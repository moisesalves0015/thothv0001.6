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
  StudyNote,
  StudyNoteColor,
  StudyNoteGroup,
  StudyNoteSourceType,
  StudyNoteStatus,
} from '../../types';
import { DisciplineService } from '../discipline/discipline.service';

const NOTES_CACHE_PREFIX = 'thoth_study_notes_v1_';
const NOTES_OFFLINE_QUEUE_KEY = 'thoth_study_notes_queue_v1';

interface NotesQueueOp {
  id: string;
  op: 'note_upsert' | 'note_delete' | 'group_upsert' | 'group_delete';
  userId: string;
  payload: any;
  updatedAt: number;
}

export interface StudyNotesFilter {
  status?: StudyNoteStatus;
  color?: StudyNoteColor;
  groupId?: string;
  sourceType?: StudyNoteSourceType;
  tag?: string;
  onlyDoubts?: boolean;
  onlyDueReview?: boolean;
  onlyUngrouped?: boolean;
  includeArchived?: boolean;
  search?: string;
}

function assertOwnerUid(userId: string): void {
  const current = auth.currentUser?.uid;
  if (!userId || (current && current !== userId)) {
    throw new Error('STUDY_NOTES_ACCESS_DENIED');
  }
}

function readCache<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(`${NOTES_CACHE_PREFIX}${key}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeCache<T>(key: string, value: T): void {
  try {
    localStorage.setItem(`${NOTES_CACHE_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // ignore quota
  }
}

function readQueue(): NotesQueueOp[] {
  try {
    const raw = localStorage.getItem(NOTES_OFFLINE_QUEUE_KEY);
    return raw ? (JSON.parse(raw) as NotesQueueOp[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(items: NotesQueueOp[]): void {
  try {
    localStorage.setItem(NOTES_OFFLINE_QUEUE_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

function enqueue(op: NotesQueueOp): void {
  const queue = readQueue().filter((q) => !(q.op === op.op && q.id === op.id));
  queue.push(op);
  writeQueue(queue);
}

export function buildLegacyNoteId(disciplineId: string, itemId: string): string {
  return `legacy_${disciplineId}_${itemId}`;
}

export function mapLegacyStatus(legacy?: string): StudyNoteStatus {
  if (legacy === 'mastered') return 'mastered';
  if (legacy === 'reviewing') return 'reviewing';
  if (legacy === 'in_progress') return 'in_progress';
  if (legacy === 'paused') return 'paused';
  return 'to_study';
}

export function mapToLegacyStatus(
  status: StudyNoteStatus
): 'to_study' | 'reviewing' | 'mastered' {
  if (status === 'mastered') return 'mastered';
  if (status === 'reviewing') return 'reviewing';
  return 'to_study';
}

export function sanitizeNoteText(text: string): string {
  return String(text || '')
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/\u0000/g, '');
}

export function filterStudyNotes(notes: StudyNote[], filters?: StudyNotesFilter): StudyNote[] {
  if (!filters) return notes.filter((n) => !n.isArchived);
  const now = Date.now();
  const q = (filters.search || '').trim().toLowerCase();

  return notes.filter((n) => {
    if (!filters.includeArchived && n.isArchived) return false;
    if (filters.status && n.status !== filters.status) return false;
    if (filters.color && n.color !== filters.color) return false;
    if (filters.groupId && n.groupId !== filters.groupId) return false;
    if (filters.onlyUngrouped && n.groupId) return false;
    if (filters.sourceType && n.source?.itemType !== filters.sourceType) return false;
    if (filters.tag && !(n.tags || []).some((t) => t.toLowerCase() === filters.tag!.toLowerCase())) {
      return false;
    }
    if (filters.onlyDoubts) {
      const isDoubt =
        n.color === 'rose' ||
        (n.tags || []).some((t) => t.toLowerCase().includes('dúvida') || t.toLowerCase().includes('duvida'));
      if (!isDoubt) return false;
    }
    if (filters.onlyDueReview) {
      const isDue =
        (typeof n.reviewAt === 'number' && n.reviewAt <= now + 24 * 3600 * 1000) ||
        n.status === 'reviewing';
      if (!isDue) return false;
    }
    if (q) {
      const haystack = [
        n.title,
        n.content,
        ...(n.tags || []),
        n.source?.itemTitle || '',
        n.source?.selectedText || '',
        n.disciplineName || '',
        n.status,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

export function exportNoteAsMarkdown(note: StudyNote): string {
  const lines: string[] = [];
  lines.push(`# ${note.title || 'Nota sem título'}`);
  if (note.source?.itemTitle) {
    lines.push(
      `> Origem: ${note.source.itemTitle}${
        note.source.pageNumber ? ` · Página ${note.source.pageNumber}` : ''
      }`
    );
  }
  if (note.tags?.length) {
    lines.push(`Tags: ${note.tags.map((t) => (t.startsWith('#') ? t : `#${t}`)).join(' ')}`);
  }
  lines.push(`Status: ${note.status}`);
  lines.push('');
  if (note.source?.selectedText) {
    lines.push(`> "${note.source.selectedText}"`);
    lines.push('');
  }
  lines.push(note.content || '');
  return lines.join('\n');
}

export function exportDisciplineNotesAsMarkdown(disciplineName: string, notes: StudyNote[]): string {
  const header = `# Minhas notas — ${disciplineName}\nExportado em ${new Date().toLocaleDateString('pt-BR')}\n\n---\n\n`;
  return header + notes.map(exportNoteAsMarkdown).join('\n\n---\n\n');
}

export class StudyNotesService {
  static async listDisciplineNotes(
    disciplineId: string,
    userId: string,
    filters?: StudyNotesFilter
  ): Promise<StudyNote[]> {
    assertOwnerUid(userId);
    const cacheKey = `disc_${userId}_${disciplineId}`;
    let list: StudyNote[] = readCache<StudyNote[]>(cacheKey) || [];

    try {
      const colRef = collection(db, 'users', userId, 'studyNotes');
      const q = query(colRef, where('disciplineId', '==', disciplineId));
      const snap = await getDocs(q);
      const remote: StudyNote[] = [];
      snap.forEach((d) => remote.push({ id: d.id, ...(d.data() as Omit<StudyNote, 'id'>) }));

      const merged = new Map<string, StudyNote>();
      for (const r of remote) merged.set(r.id, r);
      for (const l of list) {
        const existing = merged.get(l.id);
        if (!existing || (l.updatedAt || 0) > (existing.updatedAt || 0)) {
          merged.set(l.id, l);
        }
      }

      list = Array.from(merged.values()).sort((a, b) => {
        if (Boolean(a.isPinned) !== Boolean(b.isPinned)) return a.isPinned ? -1 : 1;
        return (b.updatedAt || 0) - (a.updatedAt || 0);
      });
      writeCache(cacheKey, list);
    } catch {
      // mantém cache local em modo offline
    }

    return filterStudyNotes(list, filters);
  }

  static async listAllUserNotes(userId: string, filters?: StudyNotesFilter): Promise<StudyNote[]> {
    assertOwnerUid(userId);
    const cacheKey = `all_${userId}`;
    let list: StudyNote[] = readCache<StudyNote[]>(cacheKey) || [];
    try {
      const snap = await getDocs(collection(db, 'users', userId, 'studyNotes'));
      const remote: StudyNote[] = [];
      snap.forEach((d) => remote.push({ id: d.id, ...(d.data() as Omit<StudyNote, 'id'>) }));
      list = remote.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      writeCache(cacheKey, list);
    } catch {
      // offline fallback
    }
    return filterStudyNotes(list, filters);
  }

  static async getNote(noteId: string, userId: string): Promise<StudyNote | null> {
    assertOwnerUid(userId);
    try {
      const snap = await getDoc(doc(db, 'users', userId, 'studyNotes', noteId));
      if (!snap.exists()) return null;
      return { id: snap.id, ...(snap.data() as Omit<StudyNote, 'id'>) };
    } catch {
      return null;
    }
  }

  static async createNote(
    note: Omit<StudyNote, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<{ synced: boolean; note: StudyNote }> {
    assertOwnerUid(note.userId);
    const now = Date.now();
    const id = note.id || `note_${now}_${Math.random().toString(36).slice(2, 7)}`;
    const normalized: StudyNote = {
      ...note,
      id,
      title: sanitizeNoteText(note.title || 'Nova nota'),
      content: sanitizeNoteText(note.content || ''),
      contentFormat: note.contentFormat || 'markdown',
      status: note.status || 'to_study',
      color: note.color || 'cream',
      tags: Array.isArray(note.tags) ? note.tags : [],
      createdAt: now,
      updatedAt: now,
    };

    const cacheKey = `disc_${normalized.userId}_${normalized.disciplineId}`;
    const cached = readCache<StudyNote[]>(cacheKey) || [];
    writeCache(cacheKey, [normalized, ...cached.filter((x) => x.id !== id)]);

    try {
      await setDoc(doc(db, 'users', normalized.userId, 'studyNotes', id), normalized, {
        merge: true,
      });
      // Espelho compatível com personalNotes legados quando ligado a um item
      if (normalized.source?.itemId && normalized.source?.itemType && normalized.source.itemType !== 'discipline') {
        DisciplineService.savePersonalNote(
          normalized.disciplineId,
          normalized.userId,
          normalized.source.itemId,
          normalized.source.itemType as any,
          normalized.content,
          mapToLegacyStatus(normalized.status),
          { title: normalized.title }
        ).catch(() => {});
      }
      return { synced: true, note: normalized };
    } catch {
      enqueue({
        id,
        op: 'note_upsert',
        userId: normalized.userId,
        payload: normalized,
        updatedAt: now,
      });
      return { synced: false, note: normalized };
    }
  }

  static async updateNote(
    userId: string,
    disciplineId: string,
    noteId: string,
    updates: Partial<StudyNote>
  ): Promise<{ synced: boolean; updatedAt: number }> {
    assertOwnerUid(userId);
    const updatedAt = Date.now();
    const cleanUpdates: Partial<StudyNote> = {
      ...updates,
      ...(typeof updates.title === 'string' ? { title: sanitizeNoteText(updates.title) } : {}),
      ...(typeof updates.content === 'string' ? { content: sanitizeNoteText(updates.content) } : {}),
      updatedAt,
    };

    const cacheKey = `disc_${userId}_${disciplineId}`;
    const cached = readCache<StudyNote[]>(cacheKey) || [];
    const nextList = cached.map((n) => (n.id === noteId ? { ...n, ...cleanUpdates } : n));
    writeCache(cacheKey, nextList);
    const mergedNote = nextList.find((n) => n.id === noteId);

    try {
      await setDoc(doc(db, 'users', userId, 'studyNotes', noteId), cleanUpdates, { merge: true });
      if (mergedNote?.source?.itemId && mergedNote.source.itemType && mergedNote.source.itemType !== 'discipline') {
        DisciplineService.savePersonalNote(
          disciplineId,
          userId,
          mergedNote.source.itemId,
          mergedNote.source.itemType as any,
          mergedNote.content,
          mapToLegacyStatus(mergedNote.status),
          { title: mergedNote.title }
        ).catch(() => {});
      }
      return { synced: true, updatedAt };
    } catch {
      enqueue({
        id: noteId,
        op: 'note_upsert',
        userId,
        payload: mergedNote || { id: noteId, ...cleanUpdates },
        updatedAt,
      });
      return { synced: false, updatedAt };
    }
  }

  static async deleteNote(noteId: string, userId: string, disciplineId?: string): Promise<boolean> {
    assertOwnerUid(userId);
    if (disciplineId) {
      const cacheKey = `disc_${userId}_${disciplineId}`;
      const cached = readCache<StudyNote[]>(cacheKey) || [];
      writeCache(
        cacheKey,
        cached.filter((n) => n.id !== noteId)
      );
    }
    try {
      await deleteDoc(doc(db, 'users', userId, 'studyNotes', noteId));
      return true;
    } catch {
      enqueue({
        id: noteId,
        op: 'note_delete',
        userId,
        payload: { id: noteId },
        updatedAt: Date.now(),
      });
      return false;
    }
  }

  static async archiveNote(
    noteId: string,
    userId: string,
    disciplineId: string,
    archived = true
  ): Promise<{ synced: boolean; updatedAt: number }> {
    return this.updateNote(userId, disciplineId, noteId, { isArchived: archived });
  }

  static async duplicateNote(
    original: StudyNote
  ): Promise<{ synced: boolean; note: StudyNote }> {
    return this.createNote({
      userId: original.userId,
      disciplineId: original.disciplineId,
      disciplineName: original.disciplineName,
      title: `${original.title} (cópia)`,
      content: original.content,
      contentFormat: original.contentFormat,
      source: original.source,
      status: original.status,
      color: original.color,
      tags: [...(original.tags || [])],
      groupId: original.groupId,
      importance: original.importance,
      isPinned: false,
      isArchived: false,
    });
  }

  static async updateNotePosition(
    userId: string,
    disciplineId: string,
    noteId: string,
    groupId: string | undefined,
    position: number
  ) {
    return this.updateNote(userId, disciplineId, noteId, {
      groupId: groupId || '',
      position,
    });
  }

  static async updateStudyStatus(
    userId: string,
    disciplineId: string,
    noteId: string,
    status: StudyNoteStatus
  ) {
    return this.updateNote(userId, disciplineId, noteId, { status });
  }

  static async scheduleNoteReview(
    userId: string,
    disciplineId: string,
    noteId: string,
    reviewAt?: number
  ) {
    return this.updateNote(userId, disciplineId, noteId, {
      reviewAt,
      ...(reviewAt ? { status: 'reviewing' as StudyNoteStatus } : {}),
    });
  }

  static async listReviewNotes(disciplineId: string, userId: string): Promise<StudyNote[]> {
    return this.listDisciplineNotes(disciplineId, userId, { onlyDueReview: true });
  }

  static async searchNotes(
    disciplineId: string,
    userId: string,
    searchQuery: string
  ): Promise<StudyNote[]> {
    return this.listDisciplineNotes(disciplineId, userId, { search: searchQuery });
  }

  // Grupos personalizados do Canvas
  static async listNoteGroups(disciplineId: string, userId: string): Promise<StudyNoteGroup[]> {
    assertOwnerUid(userId);
    const cacheKey = `groups_${userId}_${disciplineId}`;
    let list = readCache<StudyNoteGroup[]>(cacheKey) || [];
    try {
      const q = query(
        collection(db, 'users', userId, 'studyNoteGroups'),
        where('disciplineId', '==', disciplineId)
      );
      const snap = await getDocs(q);
      const remote: StudyNoteGroup[] = [];
      snap.forEach((d) => remote.push({ id: d.id, ...(d.data() as Omit<StudyNoteGroup, 'id'>) }));
      list = remote.sort((a, b) => (a.position || 0) - (b.position || 0));
      writeCache(cacheKey, list);
    } catch {
      // offline fallback
    }
    return list;
  }

  static async createNoteGroup(
    group: Omit<StudyNoteGroup, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<{ synced: boolean; group: StudyNoteGroup }> {
    assertOwnerUid(group.userId);
    const now = Date.now();
    const id = group.id || `grp_${now}_${Math.random().toString(36).slice(2, 6)}`;
    const full: StudyNoteGroup = {
      ...group,
      id,
      title: sanitizeNoteText(group.title || 'Novo grupo'),
      createdAt: now,
      updatedAt: now,
    };

    const cacheKey = `groups_${full.userId}_${full.disciplineId}`;
    const cached = readCache<StudyNoteGroup[]>(cacheKey) || [];
    writeCache(cacheKey, [...cached.filter((g) => g.id !== id), full]);

    try {
      await setDoc(doc(db, 'users', full.userId, 'studyNoteGroups', id), full, { merge: true });
      return { synced: true, group: full };
    } catch {
      enqueue({ id, op: 'group_upsert', userId: full.userId, payload: full, updatedAt: now });
      return { synced: false, group: full };
    }
  }

  static async updateNoteGroup(
    userId: string,
    disciplineId: string,
    groupId: string,
    updates: Partial<StudyNoteGroup>
  ): Promise<boolean> {
    assertOwnerUid(userId);
    const payload = { ...updates, updatedAt: Date.now() };
    const cacheKey = `groups_${userId}_${disciplineId}`;
    const cached = readCache<StudyNoteGroup[]>(cacheKey) || [];
    writeCache(
      cacheKey,
      cached.map((g) => (g.id === groupId ? { ...g, ...payload } : g))
    );
    try {
      await setDoc(doc(db, 'users', userId, 'studyNoteGroups', groupId), payload, { merge: true });
      return true;
    } catch {
      enqueue({
        id: groupId,
        op: 'group_upsert',
        userId,
        payload: { id: groupId, ...payload },
        updatedAt: payload.updatedAt,
      });
      return false;
    }
  }

  static async deleteNoteGroup(
    userId: string,
    disciplineId: string,
    groupId: string
  ): Promise<boolean> {
    assertOwnerUid(userId);
    const cacheKey = `groups_${userId}_${disciplineId}`;
    const cached = readCache<StudyNoteGroup[]>(cacheKey) || [];
    writeCache(
      cacheKey,
      cached.filter((g) => g.id !== groupId)
    );
    try {
      await deleteDoc(doc(db, 'users', userId, 'studyNoteGroups', groupId));
      return true;
    } catch {
      enqueue({
        id: groupId,
        op: 'group_delete',
        userId,
        payload: { id: groupId },
        updatedAt: Date.now(),
      });
      return false;
    }
  }

  /**
   * Migração compatível e idempotente de uma nota legada (`personalNotes/${userId}_${itemId}`)
   * para `StudyNote` sem apagar o documento antigo.
   */
  static async migrateLegacyPersonalNote(
    disciplineId: string,
    userId: string,
    itemId: string,
    disciplineName?: string
  ): Promise<StudyNote | null> {
    assertOwnerUid(userId);
    const legacy = await DisciplineService.getPersonalNote(disciplineId, userId, itemId).catch(
      () => null
    );
    if (!legacy || (!legacy.content?.trim() && !legacy.studyStatus)) return null;

    const deterministicId = buildLegacyNoteId(disciplineId, itemId);
    const existing = await this.getNote(deterministicId, userId);
    if (existing) return existing;

    const res = await this.createNote({
      id: deterministicId,
      userId,
      disciplineId,
      disciplineName,
      title: (legacy as any).title || 'Anotação de estudo',
      content: legacy.content || '',
      contentFormat: 'markdown',
      source: {
        itemId,
        itemType: ((legacy as any).itemType as StudyNoteSourceType) || 'lesson',
        itemTitle: (legacy as any).title || undefined,
        ...(legacy.itemType === 'material' ? { materialId: itemId } : {}),
      },
      status: mapLegacyStatus(legacy.studyStatus),
      color: 'cream',
      tags: [],
      isPinned: Boolean((legacy as any).pinned),
    });
    return res.note;
  }

  /**
   * Sincroniza automaticamente todas as notas legadas de uma disciplina sem duplicar
   * e sem apagar os documentos originais em `personalNotes`.
   */
  static async syncLegacyPersonalNotes(
    disciplineId: string,
    userId: string,
    disciplineName?: string
  ): Promise<StudyNote[]> {
    assertOwnerUid(userId);
    const [existingNotes, legacyMap] = await Promise.all([
      this.listDisciplineNotes(disciplineId, userId, { includeArchived: true }),
      DisciplineService.getAllPersonalNotesForUser(disciplineId, userId).catch(
        () => ({} as Record<string, any>)
      ),
    ]);

    const existingIds = new Set(existingNotes.map((n) => n.id));
    const existingSourceItems = new Set(
      existingNotes.map((n) => n.source?.itemId).filter(Boolean)
    );
    const created: StudyNote[] = [];

    for (const [itemId, legacy] of Object.entries(legacyMap || {})) {
      if (!legacy || (!legacy.content?.trim() && !legacy.studyStatus)) continue;
      const deterministicId = buildLegacyNoteId(disciplineId, itemId);
      if (existingIds.has(deterministicId) || existingSourceItems.has(itemId)) continue;

      const res = await this.createNote({
        id: deterministicId,
        userId,
        disciplineId,
        disciplineName,
        title: legacy.title || 'Anotação de estudo',
        content: legacy.content || '',
        contentFormat: 'markdown',
        source: {
          itemId,
          itemType: (legacy.itemType as StudyNoteSourceType) || 'lesson',
          itemTitle: legacy.title || undefined,
          ...(legacy.itemType === 'material' ? { materialId: itemId } : {}),
        },
        status: mapLegacyStatus(legacy.studyStatus),
        color: 'cream',
        tags: [],
        isPinned: Boolean(legacy.pinned),
      });
      created.push(res.note);
    }

    return [...created, ...existingNotes];
  }

  static async flushOfflineQueue(userId: string): Promise<number> {
    assertOwnerUid(userId);
    const queue = readQueue();
    if (queue.length === 0) return 0;

    const remaining: NotesQueueOp[] = [];
    let synced = 0;

    for (const item of queue) {
      if (item.userId !== userId) {
        remaining.push(item);
        continue;
      }
      try {
        if (item.op === 'note_upsert') {
          await setDoc(doc(db, 'users', userId, 'studyNotes', item.id), item.payload, { merge: true });
        } else if (item.op === 'note_delete') {
          await deleteDoc(doc(db, 'users', userId, 'studyNotes', item.id));
        } else if (item.op === 'group_upsert') {
          await setDoc(doc(db, 'users', userId, 'studyNoteGroups', item.id), item.payload, { merge: true });
        } else if (item.op === 'group_delete') {
          await deleteDoc(doc(db, 'users', userId, 'studyNoteGroups', item.id));
        }
        synced += 1;
      } catch {
        remaining.push(item);
      }
    }

    writeQueue(remaining);
    return synced;
  }
}
