import React, { useState, useEffect, useMemo } from 'react';
import {
  Users,
  FileText,
  BookOpen,
  Calendar,
  FlaskConical,
  Award,
  Landmark,
  Printer,
  ArrowUpRight,
  Activity,
  Loader2,
  Clock,
  BarChart3,
} from 'lucide-react';
import { collection, query, onSnapshot, orderBy, limit } from 'firebase/firestore';
import { db } from '../../firebase';
import { normalizeUserRole } from '../../modules/admin/admin.utils';
import UserAnalytics from './Dashboard/UserAnalytics';
import SuperDiagnostic from './Dashboard/SuperDiagnostic';

type OverviewSubTab = 'global' | 'users_analytics' | 'diagnostic';

interface OverviewAdminProps {
  onNavigateTab?: (tab: string) => void;
}

const OverviewAdmin: React.FC<OverviewAdminProps> = ({ onNavigateTab }) => {
  const [subTab, setSubTab] = useState<OverviewSubTab>('global');
  const [loading, setLoading] = useState(true);

  const [users, setUsers] = useState<any[]>([]);
  const [posts, setPosts] = useState<any[]>([]);
  const [disciplines, setDisciplines] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [researches, setResearches] = useState<any[]>([]);
  const [badges, setBadges] = useState<any[]>([]);
  const [stations, setStations] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);

  useEffect(() => {
    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(1000)),
        (snap) => {
          setUsers(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
          setLoading(false);
        },
        () => setLoading(false)
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'posts'), limit(500)),
        (snap) => setPosts(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        () => {}
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'disciplines'), limit(500)),
        (snap) => setDisciplines(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        () => {}
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'events'), limit(500)),
        (snap) => setEvents(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        () => {}
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'researches'), limit(500)),
        (snap) => setResearches(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        () => {}
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'badges'), limit(500)),
        (snap) => setBadges(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        () => {}
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'printerStations')),
        (snap) => setStations(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        () => {}
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'printRequests'), orderBy('timestamp', 'desc'), limit(500)),
        (snap) => setOrders(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        () => {}
      )
    );

    return () => unsubs.forEach((u) => u());
  }, []);

  const metrics = useMemo(() => {
    const admins = users.filter((u) => normalizeUserRole(u.role) === 'Admin').length;
    const professors = users.filter((u) => normalizeUserRole(u.role) === 'Professor').length;
    const students = users.length - admins - professors;
    const activeStations = stations.filter((s) => s.status === 'active').length;
    const activeOrders = orders.filter((o) => o.status === 'pending' || o.status === 'printing').length;
    const openResearches = researches.filter((r) => r.status !== 'closed').length;

    return {
      admins,
      professors,
      students,
      activeStations,
      activeOrders,
      openResearches,
    };
  }, [users, stations, orders, researches]);

  const moduleDistribution = useMemo(() => {
    const rows = [
      { id: 'users', label: 'Usuários', count: users.length, detail: `${metrics.students} alunos · ${metrics.professors} profs · ${metrics.admins} admins` },
      { id: 'posts', label: 'Publicações no Feed', count: posts.length, detail: 'Postagens, recursos e discussões' },
      { id: 'disciplines', label: 'Disciplinas', count: disciplines.length, detail: 'Turmas e grades acadêmicas' },
      { id: 'events', label: 'Eventos', count: events.length, detail: 'Workshops, palestras e certificados' },
      { id: 'researches', label: 'Pesquisas', count: researches.length, detail: `${metrics.openResearches} em coleta ativa` },
      { id: 'badges', label: 'Emblemas', count: badges.length, detail: 'Conquistas da comunidade' },
      { id: 'graficas', label: 'Gráficas & Pedidos', count: orders.length, detail: `${metrics.activeStations}/${stations.length} estações ativas · ${metrics.activeOrders} em fila` },
    ];
    const maxCount = Math.max(1, ...rows.map((r) => r.count));
    return rows.map((r) => ({ ...r, pct: Math.round((r.count / maxCount) * 100) }));
  }, [users.length, posts.length, disciplines.length, events.length, researches.length, badges.length, orders.length, stations.length, metrics]);

  const recentFeed = useMemo(() => {
    const items: Array<{ id: string; module: string; title: string; meta: string; ts: number; targetTab: string }> = [];

    users.slice(0, 8).forEach((u) => {
      const ts = u.createdAt?.toMillis?.() || Date.parse(u.createdAt || '') || 0;
      items.push({
        id: `u_${u.id}`,
        module: 'Usuário',
        title: u.fullName || u.name || u.email || u.id,
        meta: `${u.email || 'Sem e-mail'} · ${normalizeUserRole(u.role)}`,
        ts,
        targetTab: 'users',
      });
    });

    posts.slice(0, 8).forEach((p) => {
      const ts = p.createdAt?.toMillis?.() || Date.parse(p.timestamp || '') || 0;
      items.push({
        id: `p_${p.id}`,
        module: 'Feed',
        title: (p.content || 'Publicação sem texto').slice(0, 72),
        meta: `Por ${p.author?.name || 'Usuário'} · ${p.likes || 0} curtidas`,
        ts,
        targetTab: 'posts',
      });
    });

    events.slice(0, 6).forEach((ev) => {
      const ts = ev.createdAt?.toMillis?.() || Date.parse(ev.date || '') || 0;
      items.push({
        id: `e_${ev.id}`,
        module: 'Evento',
        title: ev.title || ev.name || 'Evento sem título',
        meta: `${ev.location || 'Campus'} · ${ev.category || 'Geral'}`,
        ts,
        targetTab: 'events',
      });
    });

    researches.slice(0, 6).forEach((r) => {
      const ts = r.createdAt?.toMillis?.() || Date.parse(r.updatedAt || '') || 0;
      items.push({
        id: `r_${r.id}`,
        module: 'Pesquisa',
        title: r.title || 'Pesquisa acadêmica',
        meta: `${r.responseCount || 0} respostas · ${r.area || 'Geral'}`,
        ts,
        targetTab: 'researches',
      });
    });

    disciplines.slice(0, 6).forEach((d) => {
      const ts = d.createdAt?.toMillis?.() || Date.parse(d.updatedAt || '') || 0;
      items.push({
        id: `d_${d.id}`,
        module: 'Disciplina',
        title: d.name || d.title || 'Disciplina',
        meta: `${d.code || 'Sem código'} · ${Array.isArray(d.members) ? d.members.length : 0} membros`,
        ts,
        targetTab: 'disciplines',
      });
    });

    return items.sort((a, b) => b.ts - a.ts).slice(0, 12);
  }, [users, posts, events, researches, disciplines]);

  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 flex flex-col items-center justify-center text-slate-400">
        <Loader2 className="animate-spin text-[#006c55] dark:text-emerald-400 mb-3" size={28} />
        <span className="text-[11px] font-semibold uppercase tracking-[0.2em]">
          Sincronizando telemetria da plataforma...
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Sub-navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {[
            { id: 'global', label: 'Visão Geral da Plataforma', icon: <BarChart3 size={14} /> },
            { id: 'users_analytics', label: 'Analytics de Usuários', icon: <Users size={14} /> },
            { id: 'diagnostic', label: 'Diagnóstico do Sistema', icon: <Activity size={14} /> },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id as OverviewSubTab)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition-colors ${
                subTab === item.id
                  ? 'bg-[#006c55] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab?.('graficas')}
          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#006c55] text-[11.5px] font-semibold text-slate-700 dark:text-slate-200 hover:text-[#006c55] dark:hover:text-emerald-400 inline-flex items-center gap-1.5 transition-colors"
        >
          <Landmark size={13} />
          <span>Ver Ganhos & Gráficas</span>
          <ArrowUpRight size={13} />
        </button>
      </div>

      {subTab === 'users_analytics' && <UserAnalytics users={users} timeRange="30d" />}

      {subTab === 'diagnostic' && <SuperDiagnostic />}

      {subTab === 'global' && (
        <>
          {/* 8-Card Operational KPI Grid (Monochrome Slate + Emerald Accent) */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              {
                label: 'Usuários',
                value: users.length,
                sub: `${metrics.admins} admins · ${metrics.professors} profs`,
                icon: <Users size={15} />,
                tab: 'users',
              },
              {
                label: 'Posts no Feed',
                value: posts.length,
                sub: 'Publicações indexadas',
                icon: <FileText size={15} />,
                tab: 'posts',
              },
              {
                label: 'Disciplinas',
                value: disciplines.length,
                sub: 'Turmas ativas',
                icon: <BookOpen size={15} />,
                tab: 'disciplines',
              },
              {
                label: 'Eventos',
                value: events.length,
                sub: 'Agenda acadêmica',
                icon: <Calendar size={15} />,
                tab: 'events',
              },
              {
                label: 'Pesquisas',
                value: researches.length,
                sub: `${metrics.openResearches} abertas`,
                icon: <FlaskConical size={15} />,
                tab: 'researches',
              },
              {
                label: 'Emblemas',
                value: badges.length,
                sub: 'Catálogo de badges',
                icon: <Award size={15} />,
                tab: 'badges',
              },
              {
                label: 'Gráficas',
                value: `${metrics.activeStations}/${stations.length}`,
                sub: 'Estações ativas',
                icon: <Landmark size={15} />,
                tab: 'graficas',
              },
              {
                label: 'Impressões',
                value: orders.length,
                sub: `${metrics.activeOrders} na fila agora`,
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

          {/* Two-Column Operational Overview */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left: Platform Modules Inventory */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-800 dark:text-slate-100">
                    Módulos da Plataforma
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Volume operacional por coleção Firestore
                  </p>
                </div>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {moduleDistribution.map((row) => (
                  <div
                    key={row.id}
                    className="px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white block">
                          {row.label}
                        </span>
                        <span className="text-[10.5px] text-slate-500 dark:text-slate-400 block truncate">
                          {row.detail}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                          {row.count}
                        </span>
                        <button
                          type="button"
                          onClick={() => onNavigateTab?.(row.id)}
                          className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:border-[#006c55] hover:text-[#006c55] dark:hover:text-emerald-400 transition-colors"
                        >
                          Gerenciar
                        </button>
                      </div>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#006c55] dark:bg-emerald-500 rounded-full transition-all duration-500"
                        style={{ width: `${Math.max(4, row.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: Cross-Platform Recent Activity Table */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-800 dark:text-slate-100">
                    Atividade Recente da Rede
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Últimos registros em Usuários, Feed, Disciplinas, Eventos e Pesquisas
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#006c55] dark:text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Tempo real
                </span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 flex-1 overflow-y-auto max-h-[460px]">
                {recentFeed.length === 0 ? (
                  <div className="p-10 text-center text-xs text-slate-400">
                    Nenhuma atividade recente encontrada.
                  </div>
                ) : (
                  recentFeed.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onNavigateTab?.(item.targetTab)}
                      className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[9.5px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 shrink-0">
                            {item.module}
                          </span>
                          <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {item.title}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {item.meta}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[10px] text-slate-400 tabular-nums shrink-0">
                        <Clock size={10} />
                        {item.ts
                          ? new Date(item.ts).toLocaleDateString('pt-BR', {
                              day: '2-digit',
                              month: '2-digit',
                            })
                          : '—'}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default OverviewAdmin;
