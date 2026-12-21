import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../../firebase';
import type { StudyNoteConnection } from '../../types';

export interface SpatialNodeLayout {
  x: number;
  y: number;
  width?: number;
  height?: number;
}

export interface SpatialCanvasDocument {
  scopeKey: string;
  positions: Record<string, SpatialNodeLayout>;
  connections: StudyNoteConnection[];
  updatedAt: number;
}

const SPATIAL_CACHE_PREFIX = 'thoth_spatial_canvas_v1_';

function assertOwner(userId: string): void {
  const current = auth.currentUser?.uid;
  if (!userId || (current && current !== userId)) {
    throw new Error('SPATIAL_CANVAS_ACCESS_DENIED');
  }
}

/**
 * Serviço de persistência real em Firestore para o Canvas Espacial Infinito (N01–N03, N25).
 * Caminho: `users/{userId}/studyCanvas/{scopeKey}` com cache local e resolução de conflito por `updatedAt`.
 */
export class SpatialCanvasService {
  static loadLocal(userId: string, scopeKey: string): SpatialCanvasDocument {
    try {
      const raw = localStorage.getItem(`${SPATIAL_CACHE_PREFIX}${userId}_${scopeKey}`);
      if (!raw) return { scopeKey, positions: {}, connections: [], updatedAt: 0 };
      const parsed = JSON.parse(raw);
      return {
        scopeKey,
        positions: parsed?.positions || {},
        connections: Array.isArray(parsed?.connections) ? parsed.connections : [],
        updatedAt: parsed?.updatedAt || 0,
      };
    } catch {
      return { scopeKey, positions: {}, connections: [], updatedAt: 0 };
    }
  }

  static saveLocal(userId: string, docData: SpatialCanvasDocument): void {
    try {
      localStorage.setItem(
        `${SPATIAL_CACHE_PREFIX}${userId}_${docData.scopeKey}`,
        JSON.stringify(docData)
      );
    } catch {
      // ignore quota
    }
  }

  static async load(userId: string, scopeKey: string): Promise<SpatialCanvasDocument> {
    assertOwner(userId);
    const local = this.loadLocal(userId, scopeKey);
    try {
      const snap = await getDoc(doc(db, 'users', userId, 'studyCanvas', scopeKey));
      if (!snap.exists()) return local;
      const remote = snap.data() as SpatialCanvasDocument;
      if ((local.updatedAt || 0) > (remote.updatedAt || 0)) {
        return local;
      }
      this.saveLocal(userId, remote);
      return remote;
    } catch {
      return local;
    }
  }

  static async save(
    userId: string,
    scopeKey: string,
    positions: Record<string, SpatialNodeLayout>,
    connections: StudyNoteConnection[]
  ): Promise<{ synced: boolean; data: SpatialCanvasDocument }> {
    assertOwner(userId);
    const data: SpatialCanvasDocument = {
      scopeKey,
      positions,
      connections,
      updatedAt: Date.now(),
    };
    this.saveLocal(userId, data);
    try {
      await setDoc(doc(db, 'users', userId, 'studyCanvas', scopeKey), data, { merge: true });
      return { synced: true, data };
    } catch {
      return { synced: false, data };
    }
  }
}
