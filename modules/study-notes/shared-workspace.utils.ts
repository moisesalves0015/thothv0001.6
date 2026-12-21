/**
 * Motor puro e determinístico de Coedição Multiusuário (N38) e Presença Temporária (N42).
 * - RBAC explícito: owner, editor, commenter, viewer
 * - Merge 3-way por campo com detecção e resolução determinística de conflitos
 * - Presença temporária por heartbeat com estados online / away / expired (nunca `online: true` fixo)
 * - Fila offline idempotente por `opId`
 */

export type WorkspaceRole = 'owner' | 'editor' | 'commenter' | 'viewer';

export type WorkspaceAction =
  | 'read'
  | 'comment'
  | 'edit'
  | 'manage_members'
  | 'delete_workspace';

export interface SharedWorkspaceCard {
  id: string;
  title: string;
  content: string;
  color: string;
  status: string;
  tags: string[];
  x: number;
  y: number;
  version: number;
  lastEditedBy: string;
  lastEditedByName?: string;
  updatedAt: number;
}

export interface SharedFieldConflict {
  field: keyof Pick<SharedWorkspaceCard, 'title' | 'content' | 'color' | 'status' | 'x' | 'y' | 'tags'>;
  localValue: unknown;
  remoteValue: unknown;
  chosen: 'local' | 'remote';
  resolvedAt: number;
}

export interface SharedMergeResult {
  merged: SharedWorkspaceCard;
  conflicts: SharedFieldConflict[];
}

export type PresenceStatus = 'online' | 'away' | 'expired';

export interface WorkspacePresenceRecord {
  userId: string;
  displayName: string;
  lastHeartbeatAt: number;
  editingCardId?: string | null;
  role?: WorkspaceRole;
}

export interface ActivePresenceView extends WorkspacePresenceRecord {
  status: 'online' | 'away';
}

export interface WorkspaceOfflineOp {
  opId: string;
  workspaceId: string;
  cardId: string;
  base: SharedWorkspaceCard;
  local: SharedWorkspaceCard;
  createdAt: number;
}

export const PRESENCE_IDLE_MS = 25_000;
export const PRESENCE_EXPIRE_MS = 60_000;

export function canPerformWorkspaceAction(
  role: WorkspaceRole | null | undefined,
  action: WorkspaceAction
): boolean {
  if (!role) return false;
  switch (action) {
    case 'read':
      return role === 'owner' || role === 'editor' || role === 'commenter' || role === 'viewer';
    case 'comment':
      return role === 'owner' || role === 'editor' || role === 'commenter';
    case 'edit':
      return role === 'owner' || role === 'editor';
    case 'manage_members':
    case 'delete_workspace':
      return role === 'owner';
    default:
      return false;
  }
}

function valuesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, idx) => v === b[idx]);
  }
  return false;
}

/**
 * Merge 3-way por campo (N38):
 * - Se Usuário A edita `title` e Usuário B edita `content`, AMBAS as alterações são preservadas.
 * - Se ambos editam o mesmo campo simultaneamente com valores diferentes, resolve de forma
 *   determinística (`updatedAt` mais recente; desempate por `lastEditedBy`) e registra o conflito
 *   explicitamente em `conflicts` para visibilidade/histórico.
 */
export function mergeSharedCardFields(
  base: SharedWorkspaceCard,
  local: SharedWorkspaceCard,
  remote: SharedWorkspaceCard,
  now = Date.now()
): SharedMergeResult {
  const fields: Array<
    keyof Pick<SharedWorkspaceCard, 'title' | 'content' | 'color' | 'status' | 'x' | 'y' | 'tags'>
  > = ['title', 'content', 'color', 'status', 'x', 'y', 'tags'];

  const merged: SharedWorkspaceCard = {
    ...remote,
    version: Math.max(local.version || 0, remote.version || 0) + 1,
    updatedAt: Math.max(local.updatedAt || 0, remote.updatedAt || 0, now),
  };
  const conflicts: SharedFieldConflict[] = [];

  for (const field of fields) {
    const baseVal = base[field];
    const localVal = local[field];
    const remoteVal = remote[field];

    const localChanged = !valuesEqual(localVal, baseVal);
    const remoteChanged = !valuesEqual(remoteVal, baseVal);

    if (localChanged && !remoteChanged) {
      (merged as any)[field] = localVal;
    } else if (!localChanged && remoteChanged) {
      (merged as any)[field] = remoteVal;
    } else if (localChanged && remoteChanged && !valuesEqual(localVal, remoteVal)) {
      const localWins =
        local.updatedAt > remote.updatedAt ||
        (local.updatedAt === remote.updatedAt &&
          String(local.lastEditedBy) >= String(remote.lastEditedBy));
      (merged as any)[field] = localWins ? localVal : remoteVal;
      conflicts.push({
        field,
        localValue: localVal,
        remoteValue: remoteVal,
        chosen: localWins ? 'local' : 'remote',
        resolvedAt: now,
      });
    } else {
      (merged as any)[field] = localVal;
    }
  }

  return { merged, conflicts };
}

/**
 * Classifica presença temporária com base no último heartbeat (nunca usa `online: true` permanente).
 */
export function classifyPresenceStatus(
  lastHeartbeatAt: number,
  now = Date.now(),
  idleMs = PRESENCE_IDLE_MS,
  expireMs = PRESENCE_EXPIRE_MS
): PresenceStatus {
  const elapsed = Math.max(0, now - (lastHeartbeatAt || 0));
  if (elapsed > expireMs) return 'expired';
  if (elapsed > idleMs) return 'away';
  return 'online';
}

/**
 * Remove automaticamente registros de presença expirados (evita usuários fantasmas após queda de rede).
 */
export function pruneExpiredPresence(
  entries: WorkspacePresenceRecord[],
  now = Date.now(),
  idleMs = PRESENCE_IDLE_MS,
  expireMs = PRESENCE_EXPIRE_MS
): ActivePresenceView[] {
  const result: ActivePresenceView[] = [];
  for (const item of entries) {
    const status = classifyPresenceStatus(item.lastHeartbeatAt, now, idleMs, expireMs);
    if (status === 'expired') continue;
    result.push({ ...item, status });
  }
  return result.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'online' ? -1 : 1;
    return (b.lastHeartbeatAt || 0) - (a.lastHeartbeatAt || 0);
  });
}

/**
 * Idempotência de fila offline: garante que um `opId` nunca seja enfileirado em duplicidade.
 */
export function enqueueIdempotentOfflineOp(
  queue: WorkspaceOfflineOp[],
  op: WorkspaceOfflineOp
): WorkspaceOfflineOp[] {
  if (queue.some((q) => q.opId === op.opId)) return queue;
  return [...queue, op];
}
