import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
} from 'firebase/firestore';
import { db } from '../../firebase';
import type { DisciplineMaterial, PersonalLibraryItem } from '../../types';
import {
  buildPersonalLibraryCopy,
  buildPersonalLibraryItemId,
  findPersonalLibraryCopy,
} from './personal-library.utils';

const LIBRARY_CACHE_PREFIX = 'thoth_personal_library_v1_';

function readLibraryCache(userId: string): PersonalLibraryItem[] {
  try {
    const raw = localStorage.getItem(`${LIBRARY_CACHE_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PersonalLibraryItem[]) : [];
  } catch {
    return [];
  }
}

function writeLibraryCache(userId: string, items: PersonalLibraryItem[]): void {
  try {
    localStorage.setItem(`${LIBRARY_CACHE_PREFIX}${userId}`, JSON.stringify(items));
  } catch {
    // ignore storage quota
  }
}

function stripUndefined<T extends Record<string, any>>(obj: T): Record<string, any> {
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) clean[k] = v;
  }
  return clean;
}

export class PersonalLibraryService {
  /**
   * Lista todos os arquivos duplicados na Minha Biblioteca do usuário (Firestore + cache offline).
   */
  static async listItems(userId: string): Promise<PersonalLibraryItem[]> {
    if (!userId) return [];
    const cached = readLibraryCache(userId);
    try {
      const snap = await getDocs(collection(db, 'users', userId, 'personalLibrary'));
      const remote = snap.docs
        .map((d) => ({ ...(d.data() as PersonalLibraryItem), id: d.id, isPersonalCopy: true as const }))
        .sort((a, b) => (b.duplicatedAt || 0) - (a.duplicatedAt || 0));
      writeLibraryCache(userId, remote);
      return remote;
    } catch {
      return cached.sort((a, b) => (b.duplicatedAt || 0) - (a.duplicatedAt || 0));
    }
  }

  /**
   * Busca um item específico da Minha Biblioteca pelo ID.
   */
  static async getItem(userId: string, itemId: string): Promise<PersonalLibraryItem | null> {
    if (!userId || !itemId) return null;
    const cached = readLibraryCache(userId).find((item) => item.id === itemId) || null;
    try {
      const ref = doc(db, 'users', userId, 'personalLibrary', itemId);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        return {
          ...(snap.data() as PersonalLibraryItem),
          id: snap.id,
          isPersonalCopy: true,
        };
      }
      return cached;
    } catch {
      return cached;
    }
  }

  /**
   * Verifica se o material de uma disciplina já está duplicado na biblioteca pessoal do usuário.
   */
  static async findBySource(
    userId: string,
    sourceDisciplineId: string,
    sourceMaterialId: string
  ): Promise<PersonalLibraryItem | null> {
    if (!userId || !sourceMaterialId) return null;

    // 1. Checagem rápida pelo ID determinístico
    const deterministicId = buildPersonalLibraryItemId(sourceDisciplineId, sourceMaterialId);
    const direct = await this.getItem(userId, deterministicId);
    if (direct) return direct;

    // 2. Fallback por varredura na lista
    const all = await this.listItems(userId);
    return findPersonalLibraryCopy(all, sourceDisciplineId, sourceMaterialId);
  }

  /**
   * Duplica um material da disciplina para a Minha Biblioteca do estudante.
   * Idempotente: se já existir cópia da mesma origem, retorna a cópia existente (a menos que forceNew = true).
   */
  static async duplicateFromDiscipline(
    userId: string,
    params: {
      disciplineId: string;
      disciplineName: string;
      material: DisciplineMaterial;
      forceNew?: boolean;
    }
  ): Promise<{ item: PersonalLibraryItem; alreadyExisted: boolean; synced: boolean }> {
    if (!userId) {
      throw new Error('USER_NOT_AUTHENTICATED');
    }

    if (!params.forceNew) {
      const existing = await this.findBySource(userId, params.disciplineId, params.material.id);
      if (existing) {
        return { item: existing, alreadyExisted: true, synced: true };
      }
    }

    const copy = buildPersonalLibraryCopy({
      userId,
      disciplineId: params.disciplineId,
      disciplineName: params.disciplineName,
      material: params.material,
      forceNewId: params.forceNew,
    });

    // Atualiza cache local imediatamente para experiência instantânea e resiliência offline
    const cached = readLibraryCache(userId);
    const nextCache = [copy, ...cached.filter((i) => i.id !== copy.id)];
    writeLibraryCache(userId, nextCache);

    try {
      const ref = doc(db, 'users', userId, 'personalLibrary', copy.id);
      await setDoc(ref, stripUndefined(copy), { merge: true });
      return { item: copy, alreadyExisted: false, synced: true };
    } catch {
      return { item: copy, alreadyExisted: false, synced: false };
    }
  }

  /**
   * Remove uma cópia da Minha Biblioteca (nunca altera o arquivo original do professor).
   */
  static async removeItem(userId: string, itemId: string): Promise<boolean> {
    if (!userId || !itemId) return false;
    const cached = readLibraryCache(userId).filter((i) => i.id !== itemId);
    writeLibraryCache(userId, cached);
    try {
      await deleteDoc(doc(db, 'users', userId, 'personalLibrary', itemId));
      return true;
    } catch {
      return false;
    }
  }
}
