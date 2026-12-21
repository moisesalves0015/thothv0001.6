import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  setDoc,
} from 'firebase/firestore';
import { auth, db } from '../../firebase';
import type { StudyAnchoredTask } from '../../types';

const TASKS_STORAGE_PREFIX = 'thoth_study_anchored_tasks_v1_';

function assertOwner(userId: string): void {
  const current = auth.currentUser?.uid;
  if (!userId || (current && current !== userId)) {
    throw new Error('STUDY_TASKS_ACCESS_DENIED');
  }
}

/**
 * Serviço de Tarefas Ancoradas à Página / Seleção no Touch Preview (P35–P39).
 * Persistência real em Firestore (`users/{userId}/studyTasks/{taskId}`) com cache local offline.
 */
export class StudyTasksService {
  static listAllLocal(userId: string): StudyAnchoredTask[] {
    if (!userId) return [];
    try {
      const raw = localStorage.getItem(`${TASKS_STORAGE_PREFIX}${userId}`);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private static saveAllLocal(userId: string, tasks: StudyAnchoredTask[]): void {
    try {
      localStorage.setItem(`${TASKS_STORAGE_PREFIX}${userId}`, JSON.stringify(tasks));
    } catch {
      // ignore quota
    }
  }

  static async listAll(userId: string): Promise<StudyAnchoredTask[]> {
    assertOwner(userId);
    const local = this.listAllLocal(userId);
    try {
      const snap = await getDocs(collection(db, 'users', userId, 'studyTasks'));
      const remote = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<StudyAnchoredTask, 'id'>),
      }));
      const merged = new Map<string, StudyAnchoredTask>();
      remote.forEach((t) => merged.set(t.id, t));
      local.forEach((t) => {
        const ex = merged.get(t.id);
        if (!ex || (t.updatedAt || 0) > (ex.updatedAt || 0)) merged.set(t.id, t);
      });
      const list = Array.from(merged.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      this.saveAllLocal(userId, list);
      return list;
    } catch {
      return local;
    }
  }

  static async listForMaterial(userId: string, materialId: string): Promise<StudyAnchoredTask[]> {
    const all = await this.listAll(userId);
    return all.filter((t) => t.materialId === materialId);
  }

  static async create(
    payload: Omit<StudyAnchoredTask, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<{ task: StudyAnchoredTask; synced: boolean }> {
    assertOwner(payload.userId);
    const now = Date.now();
    const task: StudyAnchoredTask = {
      ...payload,
      id: `task_${now}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: now,
      updatedAt: now,
    };
    const all = [task, ...this.listAllLocal(payload.userId)];
    this.saveAllLocal(payload.userId, all);

    try {
      await setDoc(doc(db, 'users', payload.userId, 'studyTasks', task.id), task, { merge: true });
      return { task, synced: true };
    } catch {
      return { task, synced: false };
    }
  }

  static async update(
    userId: string,
    taskId: string,
    patch: Partial<StudyAnchoredTask>
  ): Promise<{ tasks: StudyAnchoredTask[]; synced: boolean }> {
    assertOwner(userId);
    const updatedAt = Date.now();
    const all = this.listAllLocal(userId).map((t) =>
      t.id === taskId ? { ...t, ...patch, updatedAt } : t
    );
    this.saveAllLocal(userId, all);

    try {
      await setDoc(
        doc(db, 'users', userId, 'studyTasks', taskId),
        { ...patch, updatedAt },
        { merge: true }
      );
      return { tasks: all, synced: true };
    } catch {
      return { tasks: all, synced: false };
    }
  }

  static async remove(userId: string, taskId: string): Promise<boolean> {
    assertOwner(userId);
    const all = this.listAllLocal(userId).filter((t) => t.id !== taskId);
    this.saveAllLocal(userId, all);
    try {
      await deleteDoc(doc(db, 'users', userId, 'studyTasks', taskId));
      return true;
    } catch {
      return false;
    }
  }
}
