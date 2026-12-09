import React, { useMemo } from 'react';
import {
  Users,
  ShieldCheck,
  BadgeCheck,
  GraduationCap,
  Building2,
  UserX,
  TrendingUp,
} from 'lucide-react';
import { normalizeUserRole } from '../../../modules/admin/admin.utils';

interface UserAnalyticsProps {
  users: any[];
  timeRange: '24h' | '7d' | '30d' | 'all';
}

const RANGE_LABELS: Record<UserAnalyticsProps['timeRange'], string> = {
  '24h': 'Últimas 24 horas',
  '7d': 'Últimos 7 dias',
  '30d': 'Últimos 30 dias',
  all: 'Todo o período',
};

const UserAnalytics: React.FC<UserAnalyticsProps> = ({ users, timeRange }) => {
  const analytics = useMemo(() => {
    const now = Date.now();
    const cutoff =
      timeRange === '24h'
        ? now - 86_400_000
        : timeRange === '7d'
          ? now - 7 * 86_400_000
          : timeRange === '30d'
            ? now - 30 * 86_400_000
            : 0;

    let admins = 0;
    let moderators = 0;
    let professors = 0;
    let students = 0;
    let verified = 0;
    let suspended = 0;
    let newInPeriod = 0;

    const uniCounts = new Map<string, number>();
    const courseCounts = new Map<string, number>();

    for (const u of users) {
      const role = normalizeUserRole(u.role);
      if (role === 'Admin') admins++;
      else if (role === 'Moderador') moderators++;
      else if (role === 'Professor') professors++;
      else students++;

      if (u.verified) verified++;
      if (u.suspended) suspended++;

      const createdMs =
        u.createdAt?.toMillis?.() ||
        (typeof u.createdAt === 'number' ? u.createdAt : Date.parse(u.createdAt || '') || 0);
      if (cutoff === 0 || (createdMs > 0 && createdMs >= cutoff)) {
        newInPeriod++;
      }

      const uni = (u.university || '').trim();
      if (uni) uniCounts.set(uni, (uniCounts.get(uni) || 0) + 1);

      const course = (u.course || '').trim();
      if (course) courseCounts.set(course, (courseCounts.get(course) || 0) + 1);
    }

    const topUniversities = Array.from(uniCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    const topCourses = Array.from(courseCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    return {
      total: users.length,
      admins,
      moderators,
      professors,
      students,
      verified,
      suspended,
      newInPeriod,
      topUniversities,
      topCourses,
    };
  }, [users, timeRange]);

  const roleBars = [
    { label: 'Estudantes', count: analytics.students },
    { label: 'Professores', count: analytics.professors },
    { label: 'Moderadores', count: analytics.moderators },
    { label: 'Administradores', count: analytics.admins },
  ];

  return (
    <div className="space-y-4 pb-8">
      {/* Header Metadata */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <span>
          Origem: <strong className="font-mono text-slate-700 dark:text-slate-200">/users</strong> · Base analisada:{' '}
          <strong className="tabular-nums text-slate-700 dark:text-slate-200">{analytics.total}</strong> contas
        </span>
        <span>Período de crescimento: {RANGE_LABELS[timeRange]}</span>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em]">Total de Contas</span>
            <Users size={15} />
          </div>
          <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {analytics.total.toLocaleString('pt-BR')}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {analytics.students} estudantes · {analytics.professors} profs
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em]">Novos no Período</span>
            <TrendingUp size={15} className="text-[#006c55] dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-bold tabular-nums text-[#006c55] dark:text-emerald-400">
            +{analytics.newInPeriod.toLocaleString('pt-BR')}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">{RANGE_LABELS[timeRange]}</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em]">Contas Verificadas</span>
            <BadgeCheck size={15} className="text-[#006c55] dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {analytics.verified}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {analytics.total > 0 ? ((analytics.verified / analytics.total) * 100).toFixed(1) : '0.0'}% da base
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em]">Contas Suspensas</span>
            <UserX size={15} className={analytics.suspended > 0 ? 'text-rose-500' : 'text-slate-400'} />
          </div>
          <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {analytics.suspended}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {analytics.admins} admins · {analytics.moderators} mods
          </p>
        </div>
      </div>

      {/* Distribution Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Roles Breakdown */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <ShieldCheck size={14} className="text-[#006c55] dark:text-emerald-400" />
            <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-900 dark:text-white">
              Distribuição por Papel
            </h3>
          </div>
          <div className="space-y-3">
            {roleBars.map((bar) => {
              const pct = analytics.total > 0 ? Math.round((bar.count / analytics.total) * 100) : 0;
              return (
                <div key={bar.label}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-slate-700 dark:text-slate-300">{bar.label}</span>
                    <span className="font-bold tabular-nums text-slate-900 dark:text-white">
                      {bar.count} <span className="text-slate-400 font-normal">({pct}%)</span>
                    </span>
                  </div>
                  <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#006c55] dark:bg-emerald-500 rounded-full"
                      style={{ width: `${Math.max(2, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Top Universities */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <Building2 size={14} className="text-[#006c55] dark:text-emerald-400" />
            <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-900 dark:text-white">
              Principais Instituições
            </h3>
          </div>
          {analytics.topUniversities.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">Nenhuma instituição informada.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {analytics.topUniversities.map(([uni, count]) => (
                <div key={uni} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-700 dark:text-slate-300 truncate">{uni}</span>
                  <span className="font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
                    {count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top Courses */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <GraduationCap size={14} className="text-[#006c55] dark:text-emerald-400" />
            <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-900 dark:text-white">
              Principais Cursos
            </h3>
          </div>
          {analytics.topCourses.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">Nenhum curso informado.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {analytics.topCourses.map(([course, count]) => (
                <div key={course} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-700 dark:text-slate-300 truncate">{course}</span>
                  <span className="font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
                    {count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default UserAnalytics;
