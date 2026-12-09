import React, { useState, useEffect, useMemo } from 'react';
import {
  ShieldCheck,
  Lock,
  Database,
  Users,
  Landmark,
  Printer,
  CheckCircle2,
  Download,
  Search,
  Activity,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { collection, query, onSnapshot, orderBy, limit } from 'firebase/firestore';
import { toast } from 'sonner';
import { db } from '../../firebase';
import { PrintRequest } from '../../types';
import { PrinterStation } from '../../modules/print/printer.service';
import {
  AdminUserRecord,
  computeNetworkKpis,
  downloadCsv,
} from '../../modules/admin/admin.utils';
import SuperDiagnostic from './Dashboard/SuperDiagnostic';

interface GovernanceAdminProps {
  mode: 'rules' | 'logs';
}

interface AuditEvent {
  id: string;
  type: 'admin' | 'order' | 'user' | 'station';
  title: string;
  subtitle: string;
  timestamp: number;
  badge: string;
}

const GovernanceAdmin: React.FC<GovernanceAdminProps> = ({ mode }) => {
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [stations, setStations] = useState<PrinterStation[]>([]);
  const [orders, setOrders] = useState<PrintRequest[]>([]);
  const [adminLogs, setAdminLogs] = useState<any[]>([]);
  const [logSearch, setLogSearch] = useState('');
  const [logType, setLogType] = useState<'all' | 'admin' | 'order' | 'user' | 'station'>('all');
  const [showDiagnostic, setShowDiagnostic] = useState(false);

  useEffect(() => {
    const unsubUsers = onSnapshot(
      query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(200)),
      (snap) => setUsers(snap.docs.map((d) => ({ id: d.id, ...d.data() } as AdminUserRecord)))
    );

    const unsubStations = onSnapshot(collection(db, 'printerStations'), (snap) => {
      setStations(snap.docs.map((d) => ({ id: d.id, ...d.data() } as PrinterStation)));
    });

    const unsubOrders = onSnapshot(
      query(collection(db, 'printRequests'), orderBy('timestamp', 'desc'), limit(150)),
      (snap) => setOrders(snap.docs.map((d) => ({ id: d.id, ...d.data() } as PrintRequest)))
    );

    const unsubAdminLogs = onSnapshot(
      query(collection(db, 'adminAuditLogs'), orderBy('timestamp', 'desc'), limit(100)),
      (snap) => setAdminLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );

    return () => {
      unsubUsers();
      unsubStations();
      unsubOrders();
      unsubAdminLogs();
    };
  }, []);

  const kpis = useMemo(
    () => computeNetworkKpis(orders, users, stations),
    [orders, users, stations]
  );

  const auditEvents = useMemo<AuditEvent[]>(() => {
    const items: AuditEvent[] = [];

    adminLogs.forEach((log) => {
      items.push({
        id: `adm_${log.id}`,
        type: 'admin',
        title: `${log.action || 'ADMIN_ACTION'} · /${log.targetCollection || 'system'}/${log.targetId || ''}`,
        subtitle: `${log.summary || ''} · Por ${log.adminEmail || log.adminUid || 'admin'}`,
        timestamp: Number(log.timestamp) || Date.now(),
        badge: 'Admin',
      });
    });

    orders.slice(0, 60).forEach((o) => {
      items.push({
        id: `ord_${o.id}`,
        type: 'order',
        title: `Pedido #${o.id.slice(-6).toUpperCase()} · ${o.fileName || 'Documento'}`,
        subtitle: `${o.customerName || 'Visitante'} -> ${o.printerName || o.stationId} · R$ ${(o.totalPrice || 0).toFixed(2)}`,
        timestamp: Number(o.timestamp) || Date.now(),
        badge: o.status,
      });
    });

    users.slice(0, 40).forEach((u) => {
      const ts =
        u.createdAt?.toMillis?.() ||
        (typeof u.createdAt === 'number' ? u.createdAt : Date.parse(u.createdAt || '') || 0);
      items.push({
        id: `usr_${u.id}`,
        type: 'user',
        title: `Conta · ${u.fullName || u.name || u.email || u.id}`,
        subtitle: `${u.email || 'Sem e-mail'} · Função: ${u.role || 'Estudante'}`,
        timestamp: ts || Date.now(),
        badge: u.role || 'Estudante',
      });
    });

    stations.forEach((st) => {
      items.push({
        id: `st_${st.id}`,
        type: 'station',
        title: `Gráfica · ${st.name}`,
        subtitle: `ID ${st.stationId} · ${st.ownerEmail || 'Sem e-mail'} · Comissão ${st.commissionRate || 0}%`,
        timestamp: Number((st as any).updatedAt || (st as any).createdAt) || Date.now(),
        badge: st.status === 'active' ? 'Ativa' : 'Inativa',
      });
    });

    return items.sort((a, b) => b.timestamp - a.timestamp);
  }, [adminLogs, orders, users, stations]);

  const filteredEvents = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return auditEvents.filter((ev) => {
      if (logType !== 'all' && ev.type !== logType) return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.subtitle.toLowerCase().includes(q) ||
        ev.badge.toLowerCase().includes(q)
      );
    });
  }, [auditEvents, logSearch, logType]);

  const handleExportAuditCsv = () => {
    downloadCsv(
      `thoth_auditoria_${new Date().toISOString().slice(0, 10)}.csv`,
      ['Data/Hora', 'Tipo', 'Evento', 'Detalhes', 'Status/Tag'],
      filteredEvents.map((ev) => [
        new Date(ev.timestamp).toLocaleString('pt-BR'),
        ev.type,
        ev.title,
        ev.subtitle,
        ev.badge,
      ])
    );
    toast.success(`${filteredEvents.length} registros de auditoria exportados.`);
  };

  if (mode === 'rules') {
    const securityChecks = [
      {
        title: 'Guarda de Rota Administrativa (AdminRoute)',
        desc: 'Somente contas com role "admin" acessam /portal-ultra-secreto-thoth-crm.',
        status: 'Ativo',
      },
      {
        title: 'Sigilo do Código de Retirada',
        desc: 'Código oculto no CRM das gráficas, no PDF/folha de rosto e nas mensagens automáticas.',
        status: 'Protegido',
      },
      {
        title: 'Escopo de Parceiros Gráficos',
        desc: 'Operadores acessam apenas pedidos da sua estação vinculada e validam entrega por código.',
        status: 'Ativo',
      },
      {
        title: 'Regras Firestore & Storage',
        desc: 'Leitura pública de vitrines liberada; escrita restrita a donos autenticados e admins.',
        status: 'Configurado',
      },
    ];

    return (
      <div className="space-y-4 pb-10">
        {/* RBAC Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            {
              label: 'Administradores',
              value: kpis.adminUsers,
              sub: 'Acesso global',
              icon: <ShieldCheck size={15} className="text-[#006c55] dark:text-emerald-400" />,
            },
            {
              label: 'Professores',
              value: kpis.professorUsers,
              sub: 'Gestão acadêmica',
              icon: <Users size={15} />,
            },
            {
              label: 'Estudantes',
              value: kpis.studentUsers,
              sub: 'Base ativa',
              icon: <Users size={15} />,
            },
            {
              label: 'Gráficas Ativas',
              value: `${kpis.activeStations}/${kpis.totalStations}`,
              sub: `${kpis.openStations} abertas agora`,
              icon: <Landmark size={15} />,
            },
          ].map((item, i) => (
            <div key={i} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="flex items-center justify-between mb-1.5 text-slate-500 dark:text-slate-400">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em]">
                  {item.label}
                </span>
                {item.icon}
              </div>
              <p className="text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">
                {item.value}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{item.sub}</p>
            </div>
          ))}
        </div>

        {/* Security & Policy Matrix */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-white/10">
            <div>
              <span className="text-[9.5px] font-semibold uppercase tracking-[0.2em] text-[#006c55] dark:text-emerald-400">
                Governança & Segurança
              </span>
              <h3 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
                Matriz de Permissões e Políticas Ativas
              </h3>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/12 border border-emerald-500/25 text-[#006c55] dark:text-emerald-300 text-[11px] font-semibold self-start sm:self-auto">
              <Lock size={12} /> Integridade Verificada
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {securityChecks.map((check, idx) => (
              <div
                key={idx}
                className="rounded-2xl bg-white/75 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10 p-4 flex items-start gap-3"
              >
                <div className="w-8 h-8 rounded-xl bg-[#006c55]/12 text-[#006c55] dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                  <CheckCircle2 size={16} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                      {check.title}
                    </h4>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-[#006c55] dark:text-emerald-300 shrink-0">
                      {check.status}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {check.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // mode === 'logs'
  return (
    <div className="space-y-4 pb-10">
      {/* Controls */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-col md:flex-row gap-2.5 items-stretch md:items-center justify-between">
        <div className="relative flex-1 min-w-0">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={logSearch}
            onChange={(e) => setLogSearch(e.target.value)}
            placeholder="Filtrar eventos por usuário, pedido, gráfica ou status..."
            className="w-full h-10 pl-10 pr-4 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'admin', 'order', 'user', 'station'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setLogType(t)}
              className={`h-9 px-3 rounded-xl text-[11px] font-semibold transition-all ${
                logType === t
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                  : 'bg-white/75 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-white/10'
              }`}
            >
              {t === 'all' ? 'Todos' : t === 'admin' ? 'Auditoria Admin' : t === 'order' ? 'Pedidos' : t === 'user' ? 'Usuários' : 'Gráficas'}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setShowDiagnostic((prev) => !prev)}
            className={`h-9 px-3 rounded-xl text-[11px] font-semibold flex items-center gap-1.5 border transition-all ${
              showDiagnostic
                ? 'bg-[#006c55] text-white border-[#006c55]'
                : 'bg-white/80 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-white/10'
            }`}
          >
            <Activity size={13} />
            <span>Diagnóstico</span>
          </button>

          <button
            type="button"
            onClick={handleExportAuditCsv}
            className="h-9 px-3.5 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-[11px] font-semibold flex items-center gap-1.5 shadow-sm"
          >
            <Download size={13} />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {showDiagnostic && (
        <div className="liquid-glass rounded-[24px] p-4 sm:p-6">
          <SuperDiagnostic />
        </div>
      )}

      {/* Real-time Audit Stream */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database size={15} className="text-[#006c55] dark:text-emerald-400" />
            <span className="text-xs font-semibold text-slate-900 dark:text-white">
              Fluxo de Auditoria em Tempo Real ({filteredEvents.length})
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
            <RefreshCw size={11} /> Live Firestore
          </span>
        </div>

        <div className="divide-y divide-slate-200/60 dark:divide-white/[0.06] max-h-[560px] overflow-y-auto no-scrollbar">
          {filteredEvents.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400">
              Nenhum registro encontrado.
            </div>
          ) : (
            filteredEvents.map((ev) => (
              <div
                key={ev.id}
                className="px-4 sm:px-5 py-3.5 flex items-start sm:items-center justify-between gap-3 hover:bg-white/60 dark:hover:bg-white/[0.03] transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 sm:mt-0 ${
                      ev.type === 'order'
                        ? 'bg-[#006c55]/12 text-[#006c55] dark:text-emerald-400'
                        : ev.type === 'user'
                          ? 'bg-sky-500/12 text-sky-600 dark:text-sky-400'
                          : 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {ev.type === 'order' ? (
                      <Printer size={14} />
                    ) : ev.type === 'user' ? (
                      <Users size={14} />
                    ) : (
                      <Landmark size={14} />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {ev.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {ev.subtitle}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1.5 shrink-0">
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-[10px] font-semibold text-slate-600 dark:text-slate-300 uppercase">
                    {ev.badge}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] text-slate-400 tabular-nums">
                    <Clock size={10} />
                    {new Date(ev.timestamp).toLocaleString('pt-BR', {
                      day: '2-digit',
                      month: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default GovernanceAdmin;
