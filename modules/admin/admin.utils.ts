import type { PrintRequest } from '../../types';
import type { PrinterStation } from '../print/printer.service';

export interface AdminUserRecord {
  id: string;
  uid?: string;
  fullName?: string;
  name?: string;
  username?: string;
  email?: string;
  role?: string;
  photoURL?: string;
  university?: string;
  course?: string;
  verified?: boolean;
  createdAt?: any;
  [key: string]: any;
}

export interface NetworkKpis {
  totalUsers: number;
  adminUsers: number;
  professorUsers: number;
  studentUsers: number;
  totalStations: number;
  activeStations: number;
  openStations: number;
  totalOrders: number;
  activeOrders: number;
  readyOrders: number;
  cancelledOrders: number;
  grossRevenue: number;
  estimatedCommission: number;
  averageTicket: number;
  topStationName: string | null;
  topStationRevenue: number;
}

export interface OrderFilterOptions {
  search?: string;
  status?: 'all' | PrintRequest['status'];
  stationId?: string;
  archived?: 'all' | 'active' | 'archived';
}

/**
 * Verificação estrita de perfil administrador (alinhada ao AdminRoute).
 */
export function isUserAdmin(profile?: { role?: unknown } | null): boolean {
  if (!profile || typeof profile.role !== 'string') return false;
  return profile.role.trim().toLowerCase() === 'admin';
}

/**
 * Verificação de papel Moderador (acesso restrito a moderação e conteúdo no CRM).
 */
export function isUserModerator(profile?: { role?: unknown } | null): boolean {
  if (!profile || typeof profile.role !== 'string') return false;
  const r = profile.role.trim().toLowerCase();
  return r === 'moderador' || r === 'moderator';
}

/**
 * Verifica se o usuário tem acesso ao Thoth Console (Admin ou Moderador).
 */
export function hasCrmAccess(profile?: { role?: unknown } | null): boolean {
  return isUserAdmin(profile) || isUserModerator(profile);
}

/**
 * Normaliza papel do usuário para filtros e métricas (case-insensitive).
 */
export function normalizeUserRole(role?: unknown): 'Admin' | 'Moderador' | 'Professor' | 'Estudante' {
  const value = typeof role === 'string' ? role.trim().toLowerCase() : '';
  if (value === 'admin' || value === 'administrator') return 'Admin';
  if (value === 'moderador' || value === 'moderator') return 'Moderador';
  if (value === 'professor' || value === 'docente') return 'Professor';
  return 'Estudante';
}

/**
 * Mascara código de retirada por padrão, revelando apenas quando explicitamente solicitado.
 */
export function maskPickupCode(code?: string | null, isRevealed = false): string {
  const clean = (code || '').trim();
  if (!clean) return '----';
  return isRevealed ? clean : '••••';
}

/**
 * Calcula KPIs consolidados de toda a rede Thoth (usuários, gráficas, pedidos e receita).
 */
export function computeNetworkKpis(
  orders: PrintRequest[],
  users: AdminUserRecord[],
  stations: PrinterStation[]
): NetworkKpis {
  const commissionByStation = new Map<string, number>();
  const nameByStation = new Map<string, string>();
  stations.forEach((st) => {
    commissionByStation.set(st.stationId, Number(st.commissionRate) || 0);
    nameByStation.set(st.stationId, st.name || st.stationId);
  });

  let adminUsers = 0;
  let professorUsers = 0;
  let studentUsers = 0;
  for (const u of users) {
    const normalized = normalizeUserRole(u.role);
    if (normalized === 'Admin') adminUsers++;
    else if (normalized === 'Professor') professorUsers++;
    else studentUsers++;
  }

  let activeOrders = 0;
  let readyOrders = 0;
  let cancelledOrders = 0;
  let grossRevenue = 0;
  let estimatedCommission = 0;
  const revenueByStation = new Map<string, number>();

  for (const order of orders) {
    const price = Number(order.totalPrice) || 0;
    if (order.status === 'cancelled') {
      cancelledOrders++;
      continue;
    }
    if (order.status === 'ready') {
      readyOrders++;
    } else if (order.status === 'pending' || order.status === 'printing') {
      activeOrders++;
    }

    grossRevenue += price;
    const rate = commissionByStation.get(order.stationId) || 0;
    estimatedCommission += (price * rate) / 100;

    const currentStationRev = revenueByStation.get(order.stationId) || 0;
    revenueByStation.set(order.stationId, currentStationRev + price);
  }

  let topStationName: string | null = null;
  let topStationRevenue = 0;
  for (const [stationId, rev] of revenueByStation.entries()) {
    if (rev > topStationRevenue) {
      topStationRevenue = rev;
      topStationName = nameByStation.get(stationId) || stationId;
    }
  }

  const validOrderCount = orders.length - cancelledOrders;
  const averageTicket = validOrderCount > 0 ? grossRevenue / validOrderCount : 0;

  return {
    totalUsers: users.length,
    adminUsers,
    professorUsers,
    studentUsers,
    totalStations: stations.length,
    activeStations: stations.filter((s) => s.status === 'active').length,
    openStations: stations.filter((s) => s.status === 'active' && s.isOpen !== false).length,
    totalOrders: orders.length,
    activeOrders,
    readyOrders,
    cancelledOrders,
    grossRevenue: Number(grossRevenue.toFixed(2)),
    estimatedCommission: Number(estimatedCommission.toFixed(2)),
    averageTicket: Number(averageTicket.toFixed(2)),
    topStationName,
    topStationRevenue: Number(topStationRevenue.toFixed(2)),
  };
}

/**
 * Filtra pedidos globais para o CRM Administrativo (inclui suporte a busca por protocolo, cliente, estação e código).
 */
export function filterAdminOrders(
  orders: PrintRequest[],
  options: OrderFilterOptions
): PrintRequest[] {
  const q = (options.search || '').trim().toLowerCase();
  const status = options.status || 'all';
  const stationId = options.stationId || 'all';
  const archived = options.archived || 'all';

  return orders.filter((order) => {
    if (status !== 'all' && order.status !== status) return false;
    if (stationId !== 'all' && order.stationId !== stationId) return false;
    if (archived === 'active' && order.archived) return false;
    if (archived === 'archived' && !order.archived) return false;

    if (!q) return true;
    const haystack = [
      order.id,
      order.fileName,
      order.customerName,
      order.customerEmail,
      order.printerName,
      order.stationId,
      order.serviceName,
      order.pickupCode,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return haystack.includes(q);
  });
}

/**
 * Filtra usuários para o CRM Administrativo com normalização case-insensitive de função.
 */
export function filterAdminUsers(
  users: AdminUserRecord[],
  searchTerm: string,
  roleFilter: string
): AdminUserRecord[] {
  const q = searchTerm.trim().toLowerCase();
  const normalizedFilter = roleFilter === 'all' ? 'all' : normalizeUserRole(roleFilter);

  return users.filter((user) => {
    if (normalizedFilter !== 'all' && normalizeUserRole(user.role) !== normalizedFilter) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      user.fullName,
      user.name,
      user.username,
      user.email,
      user.university,
      user.course,
      user.id,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return haystack.includes(q);
  });
}

/**
 * Gera conteúdo CSV compatível com RFC-4180 e Excel (UTF-8 BOM).
 */
export function buildCsvContent(
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): string {
  const escapeCell = (value: string | number | boolean | null | undefined): string => {
    const str = value === null || value === undefined ? '' : String(value);
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headerLine = headers.map(escapeCell).join(',');
  const dataLines = rows.map((row) => row.map(escapeCell).join(','));
  return `\uFEFF${[headerLine, ...dataLines].join('\r\n')}`;
}

/**
 * Dispara o download de um arquivo CSV no navegador.
 */
export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): void {
  const csv = buildCsvContent(headers, rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface UserDeletionImpact {
  printerStations: number;
  linkedStationNames?: string[];
  printRequests: number;
  posts: number;
  disciplines: number;
  events: number;
  researches: number;
  badges: number;
  isAdminAccount: boolean;
}

export type DeletionRiskLevel = 'low' | 'medium' | 'critical';

/**
 * Avalia o nível de risco da exclusão de uma conta com base em seus vínculos na plataforma.
 */
export function evaluateDeletionRisk(impact: UserDeletionImpact): {
  level: DeletionRiskLevel;
  totalLinked: number;
  blockers: string[];
} {
  const totalLinked =
    impact.printerStations +
    impact.printRequests +
    impact.posts +
    impact.disciplines +
    impact.events +
    impact.researches +
    impact.badges;

  const blockers: string[] = [];
  if (impact.isAdminAccount) blockers.push('Conta com privilégio de Administrador Global');
  if (impact.printerStations > 0)
    blockers.push(`Proprietário de ${impact.printerStations} gráfica(s) parceira(s)`);
  if (impact.disciplines > 0)
    blockers.push(`Responsável por ${impact.disciplines} disciplina(s) ativa(s)`);

  if (blockers.length > 0) {
    return { level: 'critical', totalLinked, blockers };
  }
  if (totalLinked > 0) {
    return { level: 'medium', totalLinked, blockers };
  }
  return { level: 'low', totalLinked: 0, blockers };
}

/**
 * Gera a frase exata de confirmação exigida para exclusão irreversível de conta.
 */
export function buildDeleteConfirmationPhrase(user: {
  email?: string;
  username?: string;
  id: string;
}): string {
  const identifier = (user.email || user.username || user.id).trim();
  return `EXCLUIR ${identifier}`;
}

/**
 * Valida se a frase digitada pelo admin corresponde exatamente à frase exigida.
 */
export function isDeletePhraseValid(typed: string, expected: string): boolean {
  return typed.trim() === expected.trim() && expected.trim().length > 0;
}
