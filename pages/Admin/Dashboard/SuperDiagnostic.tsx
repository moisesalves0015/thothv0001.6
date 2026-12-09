import React, { useState, useEffect, useCallback } from 'react';
import {
  Activity,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Database,
  ShieldCheck,
  HardDrive,
  Printer,
  Wifi,
  Clock,
  Loader2,
} from 'lucide-react';
import { where } from 'firebase/firestore';
import { auth, storage } from '../../../firebase';
import { AdminService } from '../../../modules/admin/admin.service';

type CheckStatus = 'ok' | 'warn' | 'error';

interface DiagnosticCheck {
  id: string;
  label: string;
  category: string;
  status: CheckStatus;
  detail: string;
  recommendation?: string;
  latencyMs?: number;
}

const SuperDiagnostic: React.FC = () => {
  const [checks, setChecks] = useState<DiagnosticCheck[]>([]);
  const [running, setRunning] = useState(true);
  const [lastRunAt, setLastRunAt] = useState<Date | null>(null);

  const runDiagnostics = useCallback(async () => {
    setRunning(true);
    const results: DiagnosticCheck[] = [];

    // 1. Auth Session Check
    const currentUser = auth.currentUser;
    results.push({
      id: 'auth',
      label: 'Sessão Firebase Auth',
      category: 'Autenticação',
      status: currentUser ? 'ok' : 'error',
      detail: currentUser
        ? `Autenticado como ${currentUser.email || currentUser.uid}`
        : 'Nenhuma sessão autenticada ativa.',
      recommendation: currentUser ? undefined : 'Faça login novamente para restaurar o token.',
    });

    // 2. Firestore Connectivity + Main Collections Latency
    const t0 = performance.now();
    try {
      const [usersCount, postsCount, disciplinesCount, stationsCount, pendingOrders] =
        await Promise.all([
          AdminService.getCount('users'),
          AdminService.getCount('posts'),
          AdminService.getCount('disciplines'),
          AdminService.getCount('printerStations'),
          AdminService.getCount('printRequests', [where('status', 'in', ['pending', 'printing'])]),
        ]);
      const latencyMs = Math.round(performance.now() - t0);

      results.push({
        id: 'firestore',
        label: 'Conexão Cloud Firestore',
        category: 'Banco de Dados',
        status: latencyMs < 1800 ? 'ok' : 'warn',
        latencyMs,
        detail: `Agregações respondendo em ${latencyMs}ms (${usersCount} usuários, ${postsCount} posts, ${disciplinesCount} disciplinas).`,
        recommendation: latencyMs >= 1800 ? 'Latência elevada detectada na rede atual.' : undefined,
      });

      results.push({
        id: 'print_queue',
        label: 'Filas de Impressão & Estações',
        category: 'Operação Gráfica',
        status: stationsCount > 0 ? 'ok' : 'warn',
        detail: `${stationsCount} estação(ões) cadastrada(s) · ${pendingOrders} pedido(s) em fila/produção.`,
        recommendation: stationsCount === 0 ? 'Cadastre ao menos uma gráfica parceira.' : undefined,
      });
    } catch {
      results.push({
        id: 'firestore',
        label: 'Conexão Cloud Firestore',
        category: 'Banco de Dados',
        status: 'error',
        detail: 'Falha ao executar consulta agregada no Firestore.',
        recommendation: 'Verifique conexão de internet e regras do Firestore.',
      });
    }

    // 3. Storage Bucket Config Check (without exposing credentials)
    const bucketConfigured = Boolean(storage?.app?.options?.storageBucket);
    results.push({
      id: 'storage',
      label: 'Firebase Storage',
      category: 'Armazenamento',
      status: bucketConfigured ? 'ok' : 'warn',
      detail: bucketConfigured
        ? 'Bucket de arquivos configurado e pronto para uploads.'
        : 'Bucket de Storage não detectado na configuração.',
    });

    // 4. Service Worker / PWA Cache Status
    const swSupported = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
    let swActive = false;
    if (swSupported) {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        swActive = Boolean(reg?.active);
      } catch {
        swActive = false;
      }
    }
    results.push({
      id: 'pwa_sw',
      label: 'Service Worker & Cache PWA',
      category: 'Aplicativo',
      status: swSupported ? 'ok' : 'warn',
      detail: swActive
        ? 'Service Worker ativo com auto-update e limpeza automática de cache.'
        : swSupported
          ? 'Suportado pelo navegador (modo desenvolvimento ou aguardando registro).'
          : 'Service Worker não suportado neste ambiente.',
    });

    // 5. Network Online Status
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    results.push({
      id: 'network',
      label: 'Conectividade de Rede',
      category: 'Infraestrutura',
      status: isOnline ? 'ok' : 'error',
      detail: isOnline ? 'Navegador online e sincronizado.' : 'Navegador em modo offline.',
    });

    setChecks(results);
    setLastRunAt(new Date());
    setRunning(false);
  }, []);

  useEffect(() => {
    runDiagnostics();
  }, [runDiagnostics]);

  const okCount = checks.filter((c) => c.status === 'ok').length;
  const warnCount = checks.filter((c) => c.status === 'warn').length;
  const errCount = checks.filter((c) => c.status === 'error').length;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <Activity size={15} className="text-[#006c55] dark:text-emerald-400" />
            <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-900 dark:text-white">
              Diagnóstico Operacional do Sistema
            </h3>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-2">
            <span>Thoth Suite v1.6</span>
            {lastRunAt && (
              <span className="inline-flex items-center gap-1 tabular-nums">
                · <Clock size={10} /> Última verificação: {lastRunAt.toLocaleTimeString('pt-BR')}
              </span>
            )}
          </p>
        </div>

        <button
          type="button"
          disabled={running}
          onClick={runDiagnostics}
          className="h-8 px-3 rounded-lg bg-[#006c55] hover:bg-[#005845] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          {running ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
          <span>Executar Verificação</span>
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
          <span className="text-[10px] font-semibold uppercase text-slate-500 block">Saudáveis</span>
          <span className="text-xl font-bold tabular-nums text-[#006c55] dark:text-emerald-400">
            {okCount}
          </span>
        </div>
        <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
          <span className="text-[10px] font-semibold uppercase text-slate-500 block">Alertas</span>
          <span className="text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {warnCount}
          </span>
        </div>
        <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
          <span className="text-[10px] font-semibold uppercase text-slate-500 block">Falhas</span>
          <span className="text-xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
            {errCount}
          </span>
        </div>
      </div>

      {/* Checks List */}
      <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
        {checks.map((item) => (
          <div
            key={item.id}
            className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
          >
            <div className="flex items-start gap-3 min-w-0">
              <div className="mt-0.5 shrink-0">
                {item.status === 'ok' ? (
                  <CheckCircle2 size={16} className="text-[#006c55] dark:text-emerald-400" />
                ) : item.status === 'warn' ? (
                  <AlertTriangle size={16} className="text-amber-500" />
                ) : (
                  <XCircle size={16} className="text-rose-500" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    {item.label}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[9.5px] font-semibold text-slate-500 uppercase">
                    {item.category}
                  </span>
                  {typeof item.latencyMs === 'number' && (
                    <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                      {item.latencyMs}ms
                    </span>
                  )}
                </div>
                <p className="text-[11.5px] text-slate-600 dark:text-slate-400 mt-0.5">
                  {item.detail}
                </p>
                {item.recommendation && (
                  <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300 mt-1">
                    Recomendação: {item.recommendation}
                  </p>
                )}
              </div>
            </div>

            <span
              className={`self-start sm:self-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase shrink-0 ${
                item.status === 'ok'
                  ? 'bg-emerald-500/10 text-[#006c55] dark:text-emerald-400'
                  : item.status === 'warn'
                    ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
              }`}
            >
              {item.status === 'ok' ? 'Operacional' : item.status === 'warn' ? 'Atenção' : 'Erro'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default SuperDiagnostic;
