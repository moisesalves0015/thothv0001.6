import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  isUserAdmin,
  normalizeUserRole,
  maskPickupCode,
  computeNetworkKpis,
  filterAdminOrders,
  filterAdminUsers,
  buildCsvContent,
} from '../modules/admin/admin.utils.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

test('RBAC: isUserAdmin reconhece apenas papel admin (case-insensitive)', () => {
  assert.equal(isUserAdmin({ role: 'admin' }), true);
  assert.equal(isUserAdmin({ role: 'Admin' }), true);
  assert.equal(isUserAdmin({ role: '  ADMIN  ' }), true);
  assert.equal(isUserAdmin({ role: 'Professor' }), false);
  assert.equal(isUserAdmin({ role: 'Estudante' }), false);
  assert.equal(isUserAdmin({ role: '' }), false);
  assert.equal(isUserAdmin(null), false);
  assert.equal(isUserAdmin(undefined), false);
});

test('RBAC: normalizeUserRole padroniza funções de usuários', () => {
  assert.equal(normalizeUserRole('admin'), 'Admin');
  assert.equal(normalizeUserRole('Administrator'), 'Admin');
  assert.equal(normalizeUserRole('professor'), 'Professor');
  assert.equal(normalizeUserRole('Docente'), 'Professor');
  assert.equal(normalizeUserRole('Estudante'), 'Estudante');
  assert.equal(normalizeUserRole(undefined), 'Estudante');
});

test('Privacidade: maskPickupCode oculta por padrão e só revela sob demanda', () => {
  assert.equal(maskPickupCode('4821'), '••••');
  assert.equal(maskPickupCode('4821', false), '••••');
  assert.equal(maskPickupCode('4821', true), '4821');
  assert.equal(maskPickupCode('', true), '----');
  assert.equal(maskPickupCode(null, false), '----');
});

test('KPIs da Rede: calcula receita, comissão, ticket médio e ignora pedidos cancelados', () => {
  const stations: any[] = [
    { id: 's1', stationId: 'ST-01', name: 'Gráfica Central', status: 'active', isOpen: true, commissionRate: 10 },
    { id: 's2', stationId: 'ST-02', name: 'Copy Express', status: 'active', isOpen: false, commissionRate: 5 },
    { id: 's3', stationId: 'ST-03', name: 'Gráfica Inativa', status: 'inactive', isOpen: false, commissionRate: 8 },
  ];

  const users: any[] = [
    { id: 'u1', role: 'admin', email: 'adm@thoth.com' },
    { id: 'u2', role: 'Admin', email: 'adm2@thoth.com' },
    { id: 'u3', role: 'Professor', email: 'prof@thoth.com' },
    { id: 'u4', role: 'Estudante', email: 'alu@thoth.com' },
  ];

  const orders: any[] = [
    { id: 'o1', stationId: 'ST-01', status: 'ready', totalPrice: 100 },
    { id: 'o2', stationId: 'ST-02', status: 'pending', totalPrice: 40 },
    { id: 'o3', stationId: 'ST-01', status: 'cancelled', totalPrice: 500 },
  ];

  const kpis = computeNetworkKpis(orders, users, stations);

  assert.equal(kpis.totalUsers, 4);
  assert.equal(kpis.adminUsers, 2);
  assert.equal(kpis.professorUsers, 1);
  assert.equal(kpis.studentUsers, 1);
  assert.equal(kpis.totalStations, 3);
  assert.equal(kpis.activeStations, 2);
  assert.equal(kpis.openStations, 1);
  assert.equal(kpis.totalOrders, 3);
  assert.equal(kpis.activeOrders, 1);
  assert.equal(kpis.readyOrders, 1);
  assert.equal(kpis.cancelledOrders, 1);
  assert.equal(kpis.grossRevenue, 140);
  assert.equal(kpis.estimatedCommission, 12); // 10% de 100 + 5% de 40
  assert.equal(kpis.averageTicket, 70); // 140 / 2 pedidos válidos
  assert.equal(kpis.topStationName, 'Gráfica Central');
  assert.equal(kpis.topStationRevenue, 100);
});

test('Filtros Admin: filterAdminOrders filtra por status, estação, arquivados e busca', () => {
  const orders: any[] = [
    { id: 'ord_aaa111', fileName: 'tcc.pdf', customerName: 'Maria', stationId: 'ST-01', status: 'pending', archived: false, pickupCode: '9911' },
    { id: 'ord_bbb222', fileName: 'apostila.pdf', customerName: 'João', stationId: 'ST-02', status: 'ready', archived: true, pickupCode: '2233' },
  ];

  assert.equal(filterAdminOrders(orders, { archived: 'active' }).length, 1);
  assert.equal(filterAdminOrders(orders, { archived: 'archived' }).length, 1);
  assert.equal(filterAdminOrders(orders, { status: 'ready' }).length, 1);
  assert.equal(filterAdminOrders(orders, { stationId: 'ST-01' }).length, 1);
  assert.equal(filterAdminOrders(orders, { search: 'maria' }).length, 1);
  assert.equal(filterAdminOrders(orders, { search: '9911' }).length, 1);
  assert.equal(filterAdminOrders(orders, { search: 'inexistente' }).length, 0);
});

test('Filtros Admin: filterAdminUsers normaliza papel Admin/admin e busca por email/UID', () => {
  const users: any[] = [
    { id: 'uid-1', fullName: 'Moisés Alves', email: 'moises@thoth.com', role: 'admin', university: 'UFPE' },
    { id: 'uid-2', fullName: 'Ana Souza', email: 'ana@thoth.com', role: 'Admin', university: 'USP' },
    { id: 'uid-3', fullName: 'Carlos Lima', email: 'carlos@thoth.com', role: 'Estudante', university: 'UFPE' },
  ];

  assert.equal(filterAdminUsers(users, '', 'Admin').length, 2);
  assert.equal(filterAdminUsers(users, 'ufpe', 'all').length, 2);
  assert.equal(filterAdminUsers(users, 'uid-3', 'all').length, 1);
});

test('Exportação CSV: buildCsvContent aplica BOM UTF-8 e escapa vírgulas, aspas e quebras de linha', () => {
  const csv = buildCsvContent(
    ['Nome', 'Observação', 'Valor'],
    [
      ['Gráfica "Central"', 'Entrega, rápida\nHoje', 45.5],
      ['Sem Obs', null, 0],
    ]
  );

  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('"Gráfica ""Central""","Entrega, rápida\nHoje",45.5'));
  assert.ok(csv.includes('Sem Obs,,0'));
});

test('Integridade de Segurança: comprovante PDF e CRM da gráfica não expõem pickupCode', () => {
  const pdfSource = fs.readFileSync(
    path.join(ROOT_DIR, 'modules', 'print', 'print-receipt.pdf.ts'),
    'utf8'
  );
  // Nenhuma expressão acessando req.pickupCode no PDF
  assert.equal(pdfSource.includes('req.pickupCode'), false);

  const printerCrmSource = fs.readFileSync(
    path.join(ROOT_DIR, 'pages', 'Printers', 'PrinterDashboard.tsx'),
    'utf8'
  );
  const pickupCodeMatches = printerCrmSource.match(/pickupCode/g) || [];
  // Deve aparecer exclusivamente na validação de entrega (verifyOrder.pickupCode)
  assert.equal(pickupCodeMatches.length, 1);
  assert.ok(printerCrmSource.includes('verifyOrder.pickupCode'));
});

test('Integridade Mobile: Topbar inclui botões de Área Gráfica e Painel Admin restrito', () => {
  const topbarSource = fs.readFileSync(
    path.join(ROOT_DIR, 'components', 'layout', 'Topbar.tsx'),
    'utf8'
  );
  assert.ok(topbarSource.includes('/printers/login'));
  assert.ok(topbarSource.includes('/portal-ultra-secreto-thoth-crm'));
  assert.ok(topbarSource.includes('isAdmin'));
});

test('Arquitetura CRM: Monitoramento Global cobre toda a plataforma e Ganhos ficam em Gráficas', () => {
  const overviewSource = fs.readFileSync(
    path.join(ROOT_DIR, 'pages', 'Admin', 'OverviewAdmin.tsx'),
    'utf8'
  );
  for (const col of ['users', 'posts', 'disciplines', 'events', 'researches', 'badges', 'printerStations', 'printRequests']) {
    assert.ok(overviewSource.includes(`'${col}'`), `OverviewAdmin deve monitorar coleção ${col}`);
  }
  assert.equal(overviewSource.includes('FinancialAnalytics'), false);

  const printHubSource = fs.readFileSync(
    path.join(ROOT_DIR, 'pages', 'Admin', 'PrintHubAdmin.tsx'),
    'utf8'
  );
  assert.ok(printHubSource.includes('FinancialAnalytics'));
  assert.ok(printHubSource.includes('PrinterStationsAdmin'));
  assert.ok(printHubSource.includes('OrdersAdmin'));
  assert.ok(printHubSource.includes('ServiceAnalytics'));
});
