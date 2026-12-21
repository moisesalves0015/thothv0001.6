import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db } from '../../firebase';
import {
  ActivePresenceView,
  canPerformWorkspaceAction,
  enqueueIdempotentOfflineOp,
  mergeSharedCardFields,
  PRESENCE_EXPIRE_MS,
  PRESENCE_IDLE_MS,
  pruneExpiredPresence,
  SharedFieldConflict,
  SharedWorkspaceCard,
  WorkspaceOfflineOp,
  WorkspacePresenceRecord,
  WorkspaceRole,
} from './shared-workspace.utils';

export interface SharedWorkspaceDoc {
  id: string;
  title: string;
  disciplineId?: string;
  ownerId: string;
  memberIds: string[];
  memberRoles: Record<string, WorkspaceRole>;
  createdAt: number;
  updatedAt: number;
}

export interface WorkspaceAuditEntry {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  targetId?: string;
  summary: string;
  createdAt: number;
}

const OFFLINE_QUEUE_KEY = 'thoth_shared_workspace_ops_v1';

function readOfflineOps(): WorkspaceOfflineOp[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    return raw ? (JSON.parse(raw) as WorkspaceOfflineOp[]) : [];
  } catch {
    return [];
  }
}

function writeOfflineOps(ops: WorkspaceOfflineOp[]): void {
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(ops));
  } catch {
    // ignore quota
  }
}

function assertSignedIn(userId: string): void {
  const uid = auth.currentUser?.uid;
  if (!userId || (uid && uid !== userId)) {
    throw new Error('SHARED_WORKSPACE_UNAUTHORIZED');
  }
}

/**
 * Serviço Firestore em tempo real para Coedição Multiusuário (N38) e Presença Temporária (N42).
 * Coleção raiz: `studySharedWorkspaces/{workspaceId}`
 * Subcoleções: `cards`, `connections`, `presence/{userId}` (1 doc por usuário, sobrescrito por heartbeat), `auditLogs`.
 */
export class SharedWorkspaceService {
  static async createWorkspace(
    ownerId: string,
    ownerName: string,
    title: string,
    disciplineId?: string
  ): Promise<SharedWorkspaceDoc> {
    assertSignedIn(ownerId);
    const now = Date.now();
    const id = `ws_${now}_${Math.random().toString(36).slice(2, 7)}`;
    const ws: SharedWorkspaceDoc = {
      id,
      title: title.trim() || 'Espaço compartilhado de estudo',
      disciplineId,
      ownerId,
      memberIds: [ownerId],
      memberRoles: { [ownerId]: 'owner' },
      createdAt: now,
      updatedAt: now,
    };

    await setDoc(doc(db, 'studySharedWorkspaces', id), ws);
    await this.recordAudit(id, ownerId, ownerName, 'workspace_created', id, `Criou o espaço "${ws.title}"`);
    return ws;
  }

  static subscribeWorkspace(
    workspaceId: string,
    callback: (ws: SharedWorkspaceDoc | null) => void,
    onError?: (err: any) => void
  ) {
    return onSnapshot(
      doc(db, 'studySharedWorkspaces', workspaceId),
      (snap) => {
        callback(snap.exists() ? ({ id: snap.id, ...(snap.data() as any) } as SharedWorkspaceDoc) : null);
      },
      (err) => onError?.(err)
    );
  }

  static subscribeCards(
    workspaceId: string,
    callback: (cards: SharedWorkspaceCard[]) => void
  ) {
    return onSnapshot(
      collection(db, 'studySharedWorkspaces', workspaceId, 'cards'),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SharedWorkspaceCard, 'id'>) }))
          .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        callback(list);
      },
      () => callback([])
    );
  }

  static async upsertCardWithConflictCheck(
    workspaceId: string,
    role: WorkspaceRole | undefined,
    baseCard: SharedWorkspaceCard,
    localCard: SharedWorkspaceCard,
    actorId: string,
    actorName: string
  ): Promise<{ card: SharedWorkspaceCard; conflicts: SharedFieldConflict[]; synced: boolean }> {
    assertSignedIn(actorId);
    if (!canPerformWorkspaceAction(role, 'edit')) {
      throw new Error('WORKSPACE_PERMISSION_DENIED');
    }

    const opId = `op_${workspaceId}_${localCard.id}_${localCard.updatedAt}`;
    const cardRef = doc(db, 'studySharedWorkspaces', workspaceId, 'cards', localCard.id);

    try {
      const remoteSnap = await getDoc(cardRef);
      const remoteCard = remoteSnap.exists()
        ? ({ id: remoteSnap.id, ...(remoteSnap.data() as Omit<SharedWorkspaceCard, 'id'>) } as SharedWorkspaceCard)
        : baseCard;

      const { merged, conflicts } = mergeSharedCardFields(baseCard, localCard, remoteCard);
      merged.lastEditedBy = actorId;
      merged.lastEditedByName = actorName;

      await setDoc(cardRef, merged, { merge: true });
      await this.recordAudit(
        workspaceId,
        actorId,
        actorName,
        conflicts.length > 0 ? 'card_merged_conflict' : 'card_updated',
        merged.id,
        conflicts.length > 0
          ? `Editou "${merged.title}" com resolução de ${conflicts.length} conflito(s)`
          : `Editou cartão "${merged.title}"`
      );
      return { card: merged, conflicts, synced: true };
    } catch {
      const queued = enqueueIdempotentOfflineOp(readOfflineOps(), {
        opId,
        workspaceId,
        cardId: localCard.id,
        base: baseCard,
        local: localCard,
        createdAt: Date.now(),
      });
      writeOfflineOps(queued);
      return { card: localCard, conflicts: [], synced: false };
    }
  }

  static async flushOfflineQueue(
    workspaceId: string,
    role: WorkspaceRole | undefined,
    actorId: string,
    actorName: string
  ): Promise<number> {
    const ops = readOfflineOps();
    const targetOps = ops.filter((o) => o.workspaceId === workspaceId);
    if (targetOps.length === 0) return 0;

    let flushed = 0;
    const remaining: WorkspaceOfflineOp[] = ops.filter((o) => o.workspaceId !== workspaceId);

    for (const op of targetOps) {
      const res = await this.upsertCardWithConflictCheck(
        workspaceId,
        role,
        op.base,
        op.local,
        actorId,
        actorName
      );
      if (res.synced) {
        flushed += 1;
      } else {
        remaining.push(op);
      }
    }

    writeOfflineOps(remaining);
    return flushed;
  }

  static async inviteMember(
    workspace: SharedWorkspaceDoc,
    actorId: string,
    actorName: string,
    targetUid: string,
    role: Exclude<WorkspaceRole, 'owner'>
  ): Promise<void> {
    assertSignedIn(actorId);
    if (!canPerformWorkspaceAction(workspace.memberRoles[actorId], 'manage_members')) {
      throw new Error('WORKSPACE_OWNER_REQUIRED');
    }
    const nextMembers = Array.from(new Set([...workspace.memberIds, targetUid]));
    const nextRoles = { ...workspace.memberRoles, [targetUid]: role };
    await updateDoc(doc(db, 'studySharedWorkspaces', workspace.id), {
      memberIds: nextMembers,
      memberRoles: nextRoles,
      updatedAt: Date.now(),
    });
    await this.recordAudit(
      workspace.id,
      actorId,
      actorName,
      'member_invited',
      targetUid,
      `Adicionou participante ${targetUid} como ${role}`
    );
  }

  static async removeMember(
    workspace: SharedWorkspaceDoc,
    actorId: string,
    actorName: string,
    targetUid: string
  ): Promise<void> {
    assertSignedIn(actorId);
    if (!canPerformWorkspaceAction(workspace.memberRoles[actorId], 'manage_members')) {
      throw new Error('WORKSPACE_OWNER_REQUIRED');
    }
    if (targetUid === workspace.ownerId) return;
    const nextMembers = workspace.memberIds.filter((id) => id !== targetUid);
    const nextRoles = { ...workspace.memberRoles };
    delete nextRoles[targetUid];
    await updateDoc(doc(db, 'studySharedWorkspaces', workspace.id), {
      memberIds: nextMembers,
      memberRoles: nextRoles,
      updatedAt: Date.now(),
    });
    await deleteDoc(doc(db, 'studySharedWorkspaces', workspace.id, 'presence', targetUid)).catch(() => {});
    await this.recordAudit(
      workspace.id,
      actorId,
      actorName,
      'member_removed',
      targetUid,
      `Removeu acesso de ${targetUid}`
    );
  }

  /**
   * Heartbeat temporário de presença (N42): sobrescreve SEMPRE o mesmo doc `presence/{userId}`
   * (zero crescimento infinito de documentos!).
   */
  static async sendPresenceHeartbeat(
    workspaceId: string,
    userId: string,
    displayName: string,
    role: WorkspaceRole,
    editingCardId: string | null = null
  ): Promise<void> {
    assertSignedIn(userId);
    const payload: WorkspacePresenceRecord = {
      userId,
      displayName,
      role,
      lastHeartbeatAt: Date.now(),
      editingCardId,
    };
    await setDoc(doc(db, 'studySharedWorkspaces', workspaceId, 'presence', userId), payload, {
      merge: true,
    });
  }

  static async clearPresence(workspaceId: string, userId: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'studySharedWorkspaces', workspaceId, 'presence', userId));
    } catch {
      // ignore if offline
    }
  }

  static subscribePresence(
    workspaceId: string,
    callback: (active: ActivePresenceView[]) => void
  ) {
    let latestRaw: WorkspacePresenceRecord[] = [];
    const emit = () => {
      callback(pruneExpiredPresence(latestRaw, Date.now(), PRESENCE_IDLE_MS, PRESENCE_EXPIRE_MS));
    };

    const unsub = onSnapshot(
      collection(db, 'studySharedWorkspaces', workspaceId, 'presence'),
      (snap) => {
        latestRaw = snap.docs.map((d) => d.data() as WorkspacePresenceRecord);
        emit();
      },
      () => callback([])
    );

    // Reavalia expiração periodicamente mesmo sem novos eventos do servidor
    const expiryTimer = window.setInterval(emit, 10_000);
    return () => {
      unsub();
      window.clearInterval(expiryTimer);
    };
  }

  static async recordAudit(
    workspaceId: string,
    actorId: string,
    actorName: string,
    action: string,
    targetId: string,
    summary: string
  ): Promise<void> {
    try {
      const id = `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'studySharedWorkspaces', workspaceId, 'auditLogs', id), {
        id,
        actorId,
        actorName,
        action,
        targetId,
        summary,
        createdAt: Date.now(),
      } satisfies WorkspaceAuditEntry);
    } catch {
      // audit best-effort offline
    }
  }

  static subscribeAuditLogs(
    workspaceId: string,
    callback: (logs: WorkspaceAuditEntry[]) => void
  ) {
    return onSnapshot(
      collection(db, 'studySharedWorkspaces', workspaceId, 'auditLogs'),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as WorkspaceAuditEntry)
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
          .slice(0, 25);
        callback(list);
      },
      () => callback([])
    );
  }
}
