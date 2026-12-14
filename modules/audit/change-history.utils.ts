export interface FieldDiffEntry {
  field: string;
  label: string;
  before: string;
  after: string;
}

export interface ChangeHistoryEntry {
  id: string;
  timestamp: number;
  actorUid: string;
  actorName: string;
  actorEmail?: string;
  actorRole: string;
  authProvider: string;
  action: string;
  summary: string;
  changes: FieldDiffEntry[];
}

export interface ActorLikeUser {
  uid?: string | null;
  displayName?: string | null;
  email?: string | null;
  providerData?: Array<{ providerId?: string | null }> | null;
}

export interface ActorLikeProfile {
  fullName?: string;
  displayName?: string;
  name?: string;
  role?: string;
  title?: string;
  course?: string;
}

/**
 * Converte o providerId do Firebase Auth em um rótulo legível do tipo de login/acesso.
 */
export function resolveAuthProviderLabel(
  providerData?: Array<{ providerId?: string | null }> | null
): string {
  const first = providerData?.find((p) => p?.providerId)?.providerId || '';
  switch (first) {
    case 'google.com':
      return 'Google';
    case 'password':
      return 'E-mail e Senha';
    case 'apple.com':
      return 'Apple';
    case 'github.com':
      return 'GitHub';
    case 'microsoft.com':
      return 'Microsoft';
    case 'phone':
      return 'Telefone (SMS)';
    default:
      return first ? first : 'Sessão autenticada';
  }
}

/**
 * Extrai metadados padronizados do autor de uma alteração (nome, cargo/papel, e-mail, tipo de login).
 */
export function buildActorMetadata(
  authUser: ActorLikeUser | null | undefined,
  userProfile?: ActorLikeProfile | null
): {
  actorUid: string;
  actorName: string;
  actorEmail: string;
  actorRole: string;
  authProvider: string;
} {
  const actorName =
    userProfile?.fullName?.trim() ||
    userProfile?.displayName?.trim() ||
    userProfile?.name?.trim() ||
    authUser?.displayName?.trim() ||
    authUser?.email?.split('@')[0] ||
    'Usuário';

  const rawRole = (userProfile?.role || '').trim();
  const actorRole =
    rawRole.toLowerCase() === 'admin'
      ? 'Administrador'
      : rawRole.toLowerCase() === 'moderator' || rawRole.toLowerCase() === 'moderador'
      ? 'Moderador'
      : rawRole || 'Membro';

  return {
    actorUid: authUser?.uid || 'system',
    actorName,
    actorEmail: authUser?.email || '',
    actorRole,
    authProvider: resolveAuthProviderLabel(authUser?.providerData),
  };
}

function formatDiffValue(val: unknown): string {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'Sim' : 'Não';
  if (Array.isArray(val)) return val.length === 0 ? '—' : val.join(', ').slice(0, 120);
  if (typeof val === 'object') return JSON.stringify(val).slice(0, 120);
  return String(val).trim().slice(0, 120) || '—';
}

/**
 * Calcula diferenças campo a campo entre o estado anterior e o novo estado.
 */
export function computeFieldDiffs(
  beforeObj: Record<string, unknown>,
  afterObj: Record<string, unknown>,
  fieldLabels: Record<string, string>
): FieldDiffEntry[] {
  const diffs: FieldDiffEntry[] = [];
  for (const [field, label] of Object.entries(fieldLabels)) {
    const beforeStr = formatDiffValue(beforeObj[field]);
    const afterStr = formatDiffValue(afterObj[field]);
    if (beforeStr !== afterStr) {
      diffs.push({
        field,
        label,
        before: beforeStr,
        after: afterStr,
      });
    }
  }
  return diffs;
}

/**
 * Cria uma entrada completa de histórico de alterações.
 */
export function createChangeHistoryEntry(params: {
  authUser: ActorLikeUser | null | undefined;
  userProfile?: ActorLikeProfile | null;
  action: string;
  summary: string;
  changes?: FieldDiffEntry[];
}): ChangeHistoryEntry {
  const actor = buildActorMetadata(params.authUser, params.userProfile);
  return {
    id: `chg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: Date.now(),
    ...actor,
    action: params.action,
    summary: params.summary,
    changes: params.changes || [],
  };
}

/**
 * Adiciona uma nova entrada ao topo do histórico, limitando o tamanho para manter documentos leves.
 */
export function appendChangeHistory(
  existing: unknown,
  entry: ChangeHistoryEntry,
  maxEntries = 50
): ChangeHistoryEntry[] {
  const prev = Array.isArray(existing) ? (existing as ChangeHistoryEntry[]) : [];
  return [entry, ...prev].slice(0, maxEntries);
}
