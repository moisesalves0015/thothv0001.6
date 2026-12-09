import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  FileText,
  BookOpen,
  Calendar,
  FlaskConical,
  Award,
  Landmark,
  Printer,
  ShieldAlert,
  Search,
  RefreshCw,
  ArrowUpRight,
  Activity,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  X,
  Loader2,
  TrendingUp,
} from 'lucide-react';
import { where } from 'firebase/firestore';
import { toast } from 'sonner';
import {
  AdminService,
  DEFAULT_PLATFORM_CONFIG,
  GlobalLookupResult,
  PlatformSystemConfig,
} from '../../modules/admin/admin.service';
import SuperDiagnostic from './Dashboard/SuperDiagnostic';

interface OverviewAdminProps {
  onNavigateTab?: (tab: string) => void;
}

interface GlobalCounts {
  users: number;
  admins: number;
  posts: number;
  disciplines: number;
  events: number;
  researches: number;
  badges: number;
  stations: number;
  activeStations: number;
  orders: number;
  pendingOrders: number;
  pendingReports: number;
  suspendedUsers: number;
  verifiedUsers: number;
}

const INITIAL_COUNTS: GlobalCounts = {
  users: 0,
  admins: 0,
  posts: 0,
  disciplines: 0,
  events: 0,
  researches: 0,
  badges: 0,
  stations: 0,
  activeStations: 0,
  orders: 0,
  pendingOrders: 0,
  pendingReports: 0,
  suspendedUsers: 0,
  verifiedUsers: 0,
};

const OverviewAdmin: React.FC<OverviewAdminProps> = ({ onNavigateTab }) => {
  const [counts, setCounts] = useState<GlobalCounts>(INITIAL_COUNTS);
  const [config, setConfig] = useState<PlatformSystemConfig>(DEFAULT_PLATFORM_CONFIG);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [showDiagnostic, setShowDiagnostic] = useState(false);

  // Meta-style Global Direct Lookup (O(1) by UID / @username / email / docId)
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResults, setLookupResults] = useState<GlobalLookupResult[] | null>(null);
  const [inspectItem, setInspectItem] = useState<GlobalLookupResult | null>(null);

  const fetchTelemetry = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const [
        users,
        admins,
        posts,
        disciplines,
        events,
        researches,
        badges,
        stations,
        activeStations,
        orders,
        pendingOrders,
        pendingReports,
        suspendedUsers,
        verifiedUsers,
        platformCfg,
      ] = await Promise.all([
        AdminService.getCount('users'),
        AdminService.getCount('users', [where('role', 'in', ['admin', 'Admin'])]),
        AdminService.getCount('posts'),
        AdminService.getCount('disciplines'),
        AdminService.getCount('events'),
        AdminService.getCount('researches'),
        AdminService.getCount('badges'),
        AdminService.getCount('printerStations'),
        AdminService.getCount('printerStations', [where('status', '==', 'active')]),
        AdminService.getCount('printRequests'),
        AdminService.getCount('printRequests', [where('status', 'in', ['pending', 'printing'])]),
        AdminService.getCount('reports', [where('status', '==', 'pending')]),
        AdminService.getCount('users', [where('suspended', '==', true)]),
        AdminService.getCount('users', [where('verified', '==', true)]),
        AdminService.getPlatformConfig(),
      ]);

      setCounts({
        users,
        admins,
        posts,
        disciplines,
        events,
        researches,
        badges,
        stations,
        activeStations,
        orders,
        pendingOrders,
        pendingReports,
        suspendedUsers,
        verifiedUsers,
      });
      setConfig(platformCfg);
      setLastSyncedAt(new Date());
      if (isManual) toast.success('Telemetria agregada atualizada.');
    } catch (error) {
      console.error('Erro ao carregar telemetria:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchTelemetry(false);
  }, [fetchTelemetry]);

  const handleGlobalLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = lookupQuery.trim();
    if (!q) {
      setLookupResults(null);
      return;
    }
    setLookupLoading(true);
    try {
      const found = await AdminService.directLookup(q);
      setLookupResults(found);
      if (found.length === 0) {
        toast.info('Nenhum registro exato encontrado para esse identificador.');
      }
    } catch {
      toast.error('Falha na busca direta.');
    } finally {
      setLookupLoading(false);
    }
  };

  const activeFlagsCount = Object.values(config.featureFlags).filter(Boolean).length;
  const totalFlagsCount = Object.values(config.featureFlags).length;
  const postsPerUser = counts.users > 0 ? (counts.posts / counts.users).toFixed(2) : '0.00';

  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 flex flex-col items-center justify-center text-slate-400">
        <Loader2 className="animate-spin text-[#006c55] dark:text-emerald-400 mb-3" size={26} />
        <span className="text-[11px] font-semibold uppercase tracking-[0.2em]">
          Agregando métricas globais no servidor...
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Global Direct Lookup Bar (Meta / Instagram Operations Style — O(1), zero full-table scan) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#006c55] dark:text-emerald-400">
              Busca Direta O(1) · Escala Global
            </span>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Localize instantaneamente qualquer conta, post, disciplina, evento, pesquisa ou pedido por ID, @username ou e-mail.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {lastSyncedAt && (
              <span className="text-[10.5px] text-slate-400 tabular-nums hidden md:inline">
                Agregado às {lastSyncedAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
            <button
              type="button"
              onClick={() => fetchTelemetry(true)}
              disabled={refreshing}
              className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#006c55] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw size={12} className={refreshing ? 'animate-spin' : ''} />
              <span>Atualizar</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleGlobalLookup} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1 min-w-0">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
              placeholder="Cole um UID, @username, e-mail, stationId ou ID exato de documento..."
              className="w-full h-9 pl-9 pr-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
            />
          </div>
          <button
            type="submit"
            disabled={lookupLoading}
            className="h-9 px-4 rounded-lg bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
          >
            {lookupLoading ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />}
            <span>Consultar</span>
          </button>
        </form>

        {lookupResults && (
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>{lookupResults.length} resultado(s) encontrado(s)</span>
              <button
                type="button"
                onClick={() => {
                  setLookupResults(null);
                  setLookupQuery('');
                }}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 font-semibold"
              >
                Limpar
              </button>
            </div>
            {lookupResults.map((res) => (
              <div
                key={`${res.collection}_${res.id}`}
                className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {res.label}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {res.subtitle}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectItem(res)}
                  className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:border-[#006c55] text-[11px] font-semibold text-slate-700 dark:text-slate-200 shrink-0"
                >
                  Inspecionar
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Operational Health & Action Alerts Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => onNavigateTab?.('moderation')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#006c55] rounded-xl p-4 transition-colors flex items-start justify-between gap-3"
        >
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
              Trust & Safety
            </span>
            <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
              {counts.pendingReports}
              <span className="text-xs font-medium text-slate-400 ml-1.5">pendências</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              {counts.suspendedUsers} contas suspensas · {counts.verifiedUsers} verificadas
            </p>
          </div>
          <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
            <ShieldAlert size={17} className={counts.pendingReports > 0 ? 'text-amber-500' : 'text-[#006c55] dark:text-emerald-400'} />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab?.('config')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#006c55] rounded-xl p-4 transition-colors flex items-start justify-between gap-3"
        >
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
              Feature Flags & Sistema
            </span>
            <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
              {activeFlagsCount}/{totalFlagsCount}
              <span className="text-xs font-medium text-slate-400 ml-1.5">ativos</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Manutenção: {config.maintenanceMode ? 'ATIVADA' : 'Desligada'} · Aviso: {config.announcement.enabled ? 'Ativo' : 'Off'}
            </p>
          </div>
          <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
            <Sliders size={17} className="text-[#006c55] dark:text-emerald-400" />
          </div>
        </button>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-start justify-between gap-3">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
              Densidade da Rede
            </span>
            <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
              {postsPerUser}
              <span className="text-xs font-medium text-slate-400 ml-1.5">posts / usuário</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Contagens server-side (O(1) em milhões de docs)
            </p>
          </div>
          <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#006c55] dark:text-emerald-400 flex items-center justify-center shrink-0">
            <TrendingUp size={17} />
          </div>
        </div>
      </div>

      {/* Platform-Wide Scalable Aggregate Counters (8 Modules) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          {
            label: 'Usuários Totais',
            value: counts.users.toLocaleString('pt-BR'),
            sub: `${counts.admins} admins · ${counts.verifiedUsers} verificados`,
            icon: <Users size={15} />,
            tab: 'users',
          },
          {
            label: 'Posts no Feed',
            value: counts.posts.toLocaleString('pt-BR'),
            sub: 'Busca e moderação sob demanda',
            icon: <FileText size={15} />,
            tab: 'posts',
          },
          {
            label: 'Disciplinas',
            value: counts.disciplines.toLocaleString('pt-BR'),
            sub: 'Turmas e grades acadêmicas',
            icon: <BookOpen size={15} />,
            tab: 'disciplines',
          },
          {
            label: 'Eventos',
            value: counts.events.toLocaleString('pt-BR'),
            sub: 'Agenda e certificações',
            icon: <Calendar size={15} />,
            tab: 'events',
          },
          {
            label: 'Pesquisas',
            value: counts.researches.toLocaleString('pt-BR'),
            sub: 'Formulários e coleta científica',
            icon: <FlaskConical size={15} />,
            tab: 'researches',
          },
          {
            label: 'Emblemas',
            value: counts.badges.toLocaleString('pt-BR'),
            sub: 'Catálogo de badges',
            icon: <Award size={15} />,
            tab: 'badges',
          },
          {
            label: 'Gráficas Parceiras',
            value: `${counts.activeStations}/${counts.stations}`,
            sub: 'Ver ganhos, comissões e estações',
            icon: <Landmark size={15} />,
            tab: 'graficas',
          },
          {
            label: 'Volume de Impressões',
            value: counts.orders.toLocaleString('pt-BR'),
            sub: `${counts.pendingOrders} em fila agora`,
            icon: <Printer size={15} />,
            tab: 'graficas',
          },
        ].map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={() => onNavigateTab?.(kpi.tab)}
            className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#006c55] dark:hover:border-emerald-500/60 rounded-xl p-4 transition-colors group"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                {kpi.label}
              </span>
              <span className="text-slate-400 group-hover:text-[#006c55] dark:group-hover:text-emerald-400 transition-colors">
                {kpi.icon}
              </span>
            </div>
            <div className="text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">
              {kpi.value}
            </div>
            <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span className="truncate">{kpi.sub}</span>
              <ArrowUpRight
                size={12}
                className="opacity-0 group-hover:opacity-100 text-[#006c55] dark:text-emerald-400 shrink-0 transition-opacity"
              />
            </div>
          </button>
        ))}
      </div>

      {/* System Status & Hardware Diagnostic Toggle */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#006c55] dark:text-emerald-400 flex items-center justify-center shrink-0">
            {config.maintenanceMode ? (
              <AlertTriangle size={17} className="text-amber-500" />
            ) : (
              <CheckCircle2 size={17} />
            )}
          </div>
          <div>
            <h3 className="text-xs font-bold text-slate-900 dark:text-white">
              Infraestrutura & Telemetria Firestore
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Painel otimizado com agregações server-side (`getCountFromServer`) — sem download massivo de coleções.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigateTab?.('graficas')}
            className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#006c55] text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
          >
            Ganhos & Gráficas
          </button>
          <button
            type="button"
            onClick={() => setShowDiagnostic((prev) => !prev)}
            className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
              showDiagnostic
                ? 'bg-[#006c55] text-white border-[#006c55]'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#006c55]'
            }`}
          >
            <Activity size={13} />
            <span>{showDiagnostic ? 'Ocultar Diagnóstico' : 'Diagnóstico Técnico'}</span>
          </button>
        </div>
      </div>

      {showDiagnostic && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
          <SuperDiagnostic />
        </div>
      )}

      {/* Inspect Direct Lookup Result Modal */}
      {inspectItem && (
        <div
          className="fixed inset-0 z-[120] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setInspectItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-mono text-slate-400">
                  /{inspectItem.collection}/{inspectItem.id}
                </span>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  {inspectItem.label}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setInspectItem(null)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-4 max-h-[65vh] overflow-auto bg-slate-50 dark:bg-slate-950">
              <pre className="text-[11px] font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-all">
                {JSON.stringify(inspectItem.data, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OverviewAdmin;
