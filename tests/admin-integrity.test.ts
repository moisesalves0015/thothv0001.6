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
  evaluateDeletionRisk,
  buildDeleteConfirmationPhrase,
  isDeletePhraseValid,
} from '../modules/admin/admin.utils.ts';

import {
  calculateCtr,
  isCampaignEligible,
  selectEligibleCampaigns,
  computeMarketingSummary,
} from '../modules/admin/marketing.utils.ts';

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

test('Arquitetura CRM: Monitoramento Global é escalável (server-side count + O(1) lookup) e Ganhos ficam em Gráficas', () => {
  const overviewSource = fs.readFileSync(
    path.join(ROOT_DIR, 'pages', 'Admin', 'OverviewAdmin.tsx'),
    'utf8'
  );
  for (const col of ['users', 'posts', 'disciplines', 'events', 'researches', 'badges', 'printerStations', 'printRequests']) {
    assert.ok(overviewSource.includes(`'${col}'`), `OverviewAdmin deve agregar coleção ${col}`);
  }
  assert.ok(overviewSource.includes('AdminService.getCount'));
  assert.ok(overviewSource.includes('AdminService.directLookup'));
  assert.equal(overviewSource.includes('onSnapshot'), false);
  assert.equal(overviewSource.includes('FinancialAnalytics'), false);

  const moduleSource = fs.readFileSync(
    path.join(ROOT_DIR, 'pages', 'Admin', 'PlatformModuleAdmin.tsx'),
    'utf8'
  );
  assert.ok(moduleSource.includes('startAfter'));
  assert.ok(moduleSource.includes('AdminService.getCount'));
  assert.equal(moduleSource.includes('onSnapshot'), false);

  const portalSource = fs.readFileSync(
    path.join(ROOT_DIR, 'pages', 'Admin', 'AdminPortal.tsx'),
    'utf8'
  );
  assert.ok(portalSource.includes('ModerationAdmin'));
  assert.ok(portalSource.includes('SystemConfigAdmin'));

  const printHubSource = fs.readFileSync(
    path.join(ROOT_DIR, 'pages', 'Admin', 'PrintHubAdmin.tsx'),
    'utf8'
  );
  assert.ok(printHubSource.includes('FinancialAnalytics'));
  assert.ok(printHubSource.includes('PrinterStationsAdmin'));
  assert.ok(printHubSource.includes('OrdersAdmin'));
  assert.ok(printHubSource.includes('ServiceAnalytics'));
});

test('Marketing Ads: calculateCtr calcula percentual com segurança contra zero', () => {
  assert.equal(calculateCtr(0, 0), 0);
  assert.equal(calculateCtr(1000, 45), 4.5);
  assert.equal(calculateCtr(300, 10), 3.33);
});

test('Marketing Ads: segmentação, agendamento, cap de impressões e prioridade funcionam corretamente', () => {
  const now = 1_750_000_000_000;
  const base = {
    id: 'c1',
    name: 'Campanha UFPE',
    advertiser: 'Parceiro',
    badgeText: 'Patrocinado',
    headline: 'Oferta',
    description: 'Desc',
    ctaLabel: 'Ver',
    destinationUrl: '/home',
    placement: 'home_banner' as const,
    status: 'active' as const,
    priority: 8,
    targeting: {
      roles: ['Estudante'] as Array<'all' | 'Estudante' | 'Professor'>,
      universities: ['UFPE'],
      courses: ['Direito'],
    },
    schedule: { startAt: now - 10000, endAt: now + 10000 },
    budget: { totalBRL: 500, maxImpressions: 1000 },
    impressions: 200,
    clicks: 20,
    createdAt: now - 5000,
  };

  // Match exato
  assert.equal(
    isCampaignEligible(base, 'home_banner', { role: 'Estudante', university: 'UFPE', course: 'Direito' }, now),
    true
  );
  // Posicionamento diferente
  assert.equal(
    isCampaignEligible(base, 'feed_sponsored', { role: 'Estudante', university: 'UFPE', course: 'Direito' }, now),
    false
  );
  // Universidade diferente
  assert.equal(
    isCampaignEligible(base, 'home_banner', { role: 'Estudante', university: 'USP', course: 'Direito' }, now),
    false
  );
  // Papel diferente
  assert.equal(
    isCampaignEligible(base, 'home_banner', { role: 'Professor', university: 'UFPE', course: 'Direito' }, now),
    false
  );
  // Cap de impressões atingido
  assert.equal(
    isCampaignEligible({ ...base, impressions: 1000 }, 'home_banner', { role: 'Estudante', university: 'UFPE', course: 'Direito' }, now),
    false
  );
  // Fora da janela de agendamento
  assert.equal(
    isCampaignEligible(base, 'home_banner', { role: 'Estudante', university: 'UFPE', course: 'Direito' }, now + 20000),
    false
  );

  // Ordenação por prioridade
  const lowPrio = { ...base, id: 'c_low', priority: 2 };
  const highPrio = { ...base, id: 'c_high', priority: 10 };
  const selected = selectEligibleCampaigns([lowPrio, highPrio], 'home_banner', { role: 'Estudante', university: 'UFPE', course: 'Direito' }, now);
  assert.equal(selected[0].id, 'c_high');
  assert.equal(selected[1].id, 'c_low');
});

test('Marketing Ads: computeMarketingSummary consolida métricas globais de campanhas', () => {
  const summary = computeMarketingSummary([
    { status: 'active', impressions: 1000, clicks: 50, budget: { totalBRL: 300 } } as any,
    { status: 'paused', impressions: 500, clicks: 25, budget: { totalBRL: 200 } } as any,
  ]);
  assert.equal(summary.totalCampaigns, 2);
  assert.equal(summary.activeCampaigns, 1);
  assert.equal(summary.pausedCampaigns, 1);
  assert.equal(summary.totalImpressions, 1500);
  assert.equal(summary.totalClicks, 75);
  assert.equal(summary.averageCtr, 5);
  assert.equal(summary.totalBudgetBRL, 500);
});

test('Integridade de Infraestrutura: Marketing integrado na Home, AdminPortal e Firestore Rules', () => {
  const homeSource = fs.readFileSync(path.join(ROOT_DIR, 'pages', 'Home', 'Home.tsx'), 'utf8');
  assert.ok(homeSource.includes('PlatformAdSlot'));
  assert.ok(homeSource.includes('home_banner'));

  const portalSource = fs.readFileSync(path.join(ROOT_DIR, 'pages', 'Admin', 'AdminPortal.tsx'), 'utf8');
  assert.ok(portalSource.includes('MarketingAdmin'));

  const rulesSource = fs.readFileSync(path.join(ROOT_DIR, 'firestore.rules'), 'utf8');
  for (const col of ['adCampaigns', 'systemConfig', 'reports', 'adminAuditLogs']) {
    assert.ok(rulesSource.includes(`match /${col}/`), `firestore.rules deve conter regras para ${col}`);
  }
});

test('Exclusão Segura: evaluateDeletionRisk classifica corretamente low, medium e critical', () => {
  const clean = evaluateDeletionRisk({
    printerStations: 0,
    printRequests: 0,
    posts: 0,
    disciplines: 0,
    events: 0,
    researches: 0,
    badges: 0,
    isAdminAccount: false,
  });
  assert.equal(clean.level, 'low');
  assert.equal(clean.totalLinked, 0);
  assert.equal(clean.blockers.length, 0);

  const moderate = evaluateDeletionRisk({
    printerStations: 0,
    printRequests: 2,
    posts: 3,
    disciplines: 0,
    events: 1,
    researches: 0,
    badges: 0,
    isAdminAccount: false,
  });
  assert.equal(moderate.level, 'medium');
  assert.equal(moderate.totalLinked, 6);

  const critical = evaluateDeletionRisk({
    printerStations: 1,
    printRequests: 0,
    posts: 0,
    disciplines: 2,
    events: 0,
    researches: 0,
    badges: 0,
    isAdminAccount: true,
  });
  assert.equal(critical.level, 'critical');
  assert.equal(critical.blockers.length, 3);
});

test('Exclusão Segura: buildDeleteConfirmationPhrase e isDeletePhraseValid exigem frase exata', () => {
  const phrase = buildDeleteConfirmationPhrase({ id: 'u1', email: 'teste@thoth.com' });
  assert.equal(phrase, 'EXCLUIR teste@thoth.com');
  assert.equal(isDeletePhraseValid('EXCLUIR teste@thoth.com', phrase), true);
  assert.equal(isDeletePhraseValid('excluir teste@thoth.com', phrase), false);
  assert.equal(isDeletePhraseValid('', phrase), false);
});
