import React, { useState, useEffect } from 'react';
import {
  Bell,
  Send,
  Trash2,
  Loader2,
  Users,
  User,
  RefreshCw,
  Settings2,
  FlaskConical,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Save,
  Activity,
  History,
} from 'lucide-react';
import {
  collection,
  query,
  getDocs,
  getDoc,
  setDoc,
  deleteDoc,
  doc,
  limit,
  where,
  orderBy,
} from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { toast } from 'sonner';
import { db } from '../../firebase';
import { useAuth } from '../../contexts/AuthContext';
import { AdminService } from '../../modules/admin/admin.service';
import { NotificationService } from '../../modules/notification/notification.service';
import { PushNotificationService } from '../../modules/notification/push.service';
import {
  DEFAULT_GLOBAL_PUSH_CONFIG,
  GlobalPushConfig,
  NOTIFICATION_CATEGORY_META,
  NotificationCategory,
  renderSafePushTemplate,
  sanitizeInternalRoute,
} from '../../modules/notification/push.utils';

const NotificationsAdmin: React.FC = () => {
  const { user, userProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<'config' | 'tests' | 'dispatch'>('config');

  // KPI & Dispatch state
  const [totalCount, setTotalCount] = useState(0);
  const [recent, setRecent] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const [targetMode, setTargetMode] = useState<'single' | 'role'>('single');
  const [targetUid, setTargetUid] = useState('');
  const [targetRole, setTargetRole] = useState<'all' | 'Estudante' | 'Professor' | 'Admin'>('all');
  const [notifType, setNotifType] = useState<'academic' | 'reminder' | 'badge' | 'connection'>('academic');
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');

  // Global Push Config & Diagnostics
  const [globalConfig, setGlobalConfig] = useState<GlobalPushConfig>(DEFAULT_GLOBAL_PUSH_CONFIG);
  const [savingConfig, setSavingConfig] = useState(false);
  const [serverDiag, setServerDiag] = useState<any | null>(null);
  const [checkingDiag, setCheckingDiag] = useState(false);
  const clientEnv = PushNotificationService.getEnvironmentStatus();
  const runtimeMode = import.meta.env.MODE || 'production';

  // Test Center state
  const [testTargetUid, setTestTargetUid] = useState('');
  const [testCategory, setTestCategory] = useState<NotificationCategory>('notice');
  const [testTitle, setTestTitle] = useState('Verificação do Canal Push THOTH');
  const [testBody, setTestBody] = useState('Mensagem controlada enviada pela Central de Testes do CRM.');
  const [testRoute, setTestRoute] = useState('/notificacoes');
  const [testConfirmed, setTestConfirmed] = useState(false);
  const [runningSim, setRunningSim] = useState(false);
  const [sendingRealTest, setSendingRealTest] = useState(false);
  const [sendingAllCategories, setSendingAllCategories] = useState(false);
  const [lastTestReport, setLastTestReport] = useState<{
    mode: 'simulation' | 'real_test';
    correlationId: string;
    status: string;
    steps: Array<{ label: string; ok: boolean; detail: string }>;
  } | null>(null);
  const [testLogs, setTestLogs] = useState<any[]>([]);

  useEffect(() => {
    if (user?.uid && !testTargetUid) {
      setTestTargetUid(user.uid);
    }
  }, [user?.uid]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [count, snap, cfgSnap, logsSnap] = await Promise.all([
        AdminService.getCount('notifications'),
        getDocs(query(collection(db, 'notifications'), limit(25))),
        getDoc(doc(db, 'systemConfig', 'notifications')),
        getDocs(query(collection(db, 'pushTestLogs'), orderBy('createdAtMs', 'desc'), limit(15))).catch(
          () => ({ docs: [] } as any)
        ),
      ]);
      setTotalCount(count);
      setRecent(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      if (cfgSnap.exists()) {
        const d = cfgSnap.data() as any;
        setGlobalConfig({
          ...DEFAULT_GLOBAL_PUSH_CONFIG,
          ...d,
          categories: {
            ...DEFAULT_GLOBAL_PUSH_CONFIG.categories,
            ...(d.categories || {}),
          },
          templates: {
            ...DEFAULT_GLOBAL_PUSH_CONFIG.templates,
            ...(d.templates || {}),
          },
        });
      }
      setTestLogs(logsSnap.docs.map((d: any) => ({ id: d.id, ...d.data() })));
    } catch {
      setRecent([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCheckServerDiagnostics = async () => {
    setCheckingDiag(true);
    try {
      const fn = httpsCallable(getFunctions(), 'getPushSystemDiagnostics');
      const res: any = await fn({});
      setServerDiag({ reachable: true, ...res.data });
      toast.success('Diagnóstico do servidor FCM confirmado.');
    } catch (err: any) {
      setServerDiag({
        reachable: false,
        error:
          err?.code === 'functions/not-found' ||
          err?.code === 'functions/unavailable' ||
          err?.code === 'functions/internal' ||
          /CORS|fetch|network/i.test(String(err?.message || ''))
            ? 'Cloud Functions ainda não implantadas neste projeto Firebase (execute: cd functions && npm run build && npx firebase-tools deploy --only functions --project thothv0001-4).'
            : err?.message || 'Não foi possível contactar a Cloud Function de diagnóstico.',
      });
    } finally {
      setCheckingDiag(false);
    }
  };

  const handleSaveGlobalConfig = async () => {
    setSavingConfig(true);
    try {
      const payload: GlobalPushConfig = {
        ...globalConfig,
        maxTestPushesPerHour: Math.max(1, Math.min(100, Number(globalConfig.maxTestPushesPerHour) || 15)),
        updatedAt: Date.now(),
        updatedBy: user?.email || user?.uid || 'admin',
      };
      await setDoc(doc(db, 'systemConfig', 'notifications'), payload, { merge: true });
      await AdminService.logAction({
        action: 'UPDATE_PUSH_GLOBAL_CONFIG',
        targetCollection: 'systemConfig',
        targetId: 'notifications',
        summary: `Configuração global de push atualizada (canal ${payload.enabled ? 'ATIVO' : 'DESATIVADO'})`,
        adminUid: user?.uid,
        adminEmail: user?.email || undefined,
      });
      toast.success('Configuração global de notificações salva!');
    } catch {
      toast.error('Não foi possível salvar a configuração global.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleRunSimulation = async () => {
    setRunningSim(true);
    const correlationId = `sim_${Date.now()}`;
    try {
      const target = testTargetUid.trim() || user?.uid || '';
      const safeRoute = sanitizeInternalRoute(testRoute);
      const renderedTitle = renderSafePushTemplate(testTitle, {
        title: testTitle,
        sender: userProfile?.fullName || user?.displayName || 'Admin',
      });
      const devices = target ? await PushNotificationService.listUserDevices(target).catch(() => []) : [];
      const activeDevices = devices.filter((d) => d.active);

      const steps = [
        {
          label: '1. Configuração global e categoria',
          ok: globalConfig.enabled && globalConfig.categories[testCategory] !== false,
          detail:
            globalConfig.enabled && globalConfig.categories[testCategory] !== false
              ? `Canal global ativo e categoria "${NOTIFICATION_CATEGORY_META[testCategory].label}" habilitada.`
              : 'Canal global ou categoria desativados na configuração do CRM.',
        },
        {
          label: '2. Chave pública VAPID & Service Worker PWA',
          ok: clientEnv.vapidConfigured && clientEnv.supported,
          detail: clientEnv.vapidConfigured
            ? 'VAPID pública detectada e navegador compatível com Push API.'
            : 'VITE_FIREBASE_VAPID_KEY ausente neste ambiente (push real ficará bloqueado no cliente).',
        },
        {
          label: '3. Validação de rota segura (Deep-Link)',
          ok: safeRoute === testRoute.trim() || !testRoute.trim(),
          detail: `Rota resolvida com segurança: ${safeRoute}`,
        },
        {
          label: '4. Dispositivos registrados do destinatário',
          ok: activeDevices.length > 0,
          detail:
            activeDevices.length > 0
              ? `${activeDevices.length} instalação(ões) ativa(s) encontrada(s) (sem expor tokens).`
              : 'Nenhum dispositivo registrado em pushDevices para este UID.',
        },
        {
          label: '5. Renderização segura de template',
          ok: Boolean(renderedTitle),
          detail: `Prévia do título: "[TESTE] ${renderedTitle}"`,
        },
      ];

      setLastTestReport({
        mode: 'simulation',
        correlationId,
        status: steps.every((s) => s.ok) ? 'simulated' : 'attention_needed',
        steps,
      });
      toast.info('Simulação (dry-run) concluída — nenhum push real foi enviado.');
    } finally {
      setRunningSim(false);
    }
  };

  const handleSendRealTestPush = async () => {
    const target = testTargetUid.trim();
    if (!target) {
      toast.error('Informe o UID individual autorizado para o teste.');
      return;
    }
    if (!testConfirmed) {
      toast.error('Marque a confirmação de envio individual antes de disparar o teste real.');
      return;
    }

    setSendingRealTest(true);
    try {
      const fn = httpsCallable(getFunctions(), 'sendAdminTestPush');
      const res: any = await fn({
        targetUid: target,
        category: testCategory,
        title: testTitle.trim(),
        body: testBody.trim(),
        route: sanitizeInternalRoute(testRoute),
      });
      const data = res.data || {};
      setLastTestReport({
        mode: 'real_test',
        correlationId: data.correlationId || `test_${Date.now()}`,
        status: data.status || 'unknown',
        steps: [
          {
            label: 'Autorização Admin no servidor (Cloud Function)',
            ok: true,
            detail: 'Papel administrativo validado no backend.',
          },
          {
            label: 'Resposta do provedor FCM',
            ok: data.status === 'accepted_by_fcm',
            detail:
              data.status === 'accepted_by_fcm'
                ? `Solicitação aceita pelo FCM para ${data.acceptedCount} dispositivo(s). Nota: aceitação pelo FCM não garante exibição visual pelo SO se o aparelho estiver offline ou em modo Não Perturbe.`
                : `Status retornado: ${data.status} (${data.reason || 'verifique se o usuário tem dispositivo ativo'}).`,
          },
          {
            label: 'Higienização de tokens inválidos',
            ok: true,
            detail: `${data.prunedTokens || 0} token(s) inválido(s)/expirado(s) removido(s) automaticamente.`,
          },
        ],
      });
      setTestConfirmed(false);
      toast.success('Teste individual processado pelo backend FCM.');
      loadData();
    } catch (err: any) {
      const msg =
        err?.code === 'functions/not-found' ||
        err?.code === 'functions/unavailable' ||
        err?.code === 'functions/internal' ||
        /CORS|fetch|network/i.test(String(err?.message || ''))
          ? 'Cloud Function sendAdminTestPush ainda não foi implantada no projeto Firebase (requer plano Blaze + firebase deploy --only functions).'
          : err?.message || 'Erro ao executar push de teste real.';
      setLastTestReport({
        mode: 'real_test',
        correlationId: `err_${Date.now()}`,
        status: 'failed',
        steps: [{ label: 'Chamada ao backend FCM', ok: false, detail: msg }],
      });
      toast.error(msg);
    } finally {
      setSendingRealTest(false);
    }
  };

  const handleSendAllCategoriesTest = async () => {
    const target = testTargetUid.trim();
    if (!target) {
      toast.error('Informe o UID individual autorizado para o teste.');
      return;
    }
    if (!testConfirmed) {
      toast.error('Marque a confirmação de envio individual antes de testar todas as categorias.');
      return;
    }

    setSendingAllCategories(true);
    const categories = Object.keys(NOTIFICATION_CATEGORY_META) as NotificationCategory[];
    const steps: Array<{ label: string; ok: boolean; detail: string }> = [];
    const batchId = `batch_${Date.now()}`;

    const samplePayloads: Record<NotificationCategory, { title: string; body: string; route: string }> = {
      chat: {
        title: '💬 Ana Clara • Privado',
        body: '"Oi! Você já conseguiu revisar os slides da aula de hoje?"',
        route: '/mensagens',
      },
      academic: {
        title: '📚 Engenharia de Software • Prof. Carlos',
        body: '"Pessoal, o roteiro atualizado do trabalho já está disponível nos arquivos!"',
        route: '/disciplinas',
      },
      connection: {
        title: '🤝 Novo pedido de conexão',
        body: 'Lucas Mendes (Ciência da Computação) quer se conectar com você no THOTH.',
        route: '/conexoes',
      },
      notice: {
        title: '📢 Aviso • Semana Acadêmica 2026',
        body: 'As inscrições para as oficinas práticas encerram hoje às 23h59.',
        route: '/notificacoes',
      },
      reminder: {
        title: '⏰ Lembrete • Entrega do Seminário',
        body: 'Faltam 30 minutos para o prazo final da sua atividade agendada.',
        route: '/home',
      },
      event: {
        title: '🎓 Certificado disponível!',
        body: 'Seu certificado em PDF do Simpósio de Tecnologia já pode ser baixado.',
        route: '/eventos',
      },
    };

    try {
      const fn = httpsCallable(getFunctions(), 'sendAdminTestPush');
      for (const cat of categories) {
        const meta = NOTIFICATION_CATEGORY_META[cat];
        const sample = samplePayloads[cat];
        try {
          const res: any = await fn({
            targetUid: target,
            category: cat,
            title: sample.title,
            body: sample.body,
            route: sample.route,
            bypassPreferences: true,
          });
          const d = res.data || {};
          steps.push({
            label: `${meta.label} (${cat})`,
            ok: d.status === 'accepted_by_fcm',
            detail:
              d.status === 'accepted_by_fcm'
                ? `Aceito pelo FCM (${d.acceptedCount} disp.) · rota ${meta.defaultRoute} · ${d.correlationId}`
                : `Status: ${d.status} (${d.reason || 'sem dispositivos ativos'})`,
          });
        } catch (err: any) {
          steps.push({
            label: `${meta.label} (${cat})`,
            ok: false,
            detail: err?.message || 'Erro na chamada',
          });
        }
      }

      const okCount = steps.filter((s) => s.ok).length;
      setLastTestReport({
        mode: 'real_test',
        correlationId: batchId,
        status: okCount === categories.length ? 'accepted_by_fcm' : 'partial',
        steps,
      });
      setTestConfirmed(false);
      toast.success(`Bateria concluída: ${okCount}/${categories.length} categorias aceitas pelo FCM.`);
      loadData();
    } finally {
      setSendingAllCategories(false);
    }
  };

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !desc.trim()) {
      toast.error('Informe título e mensagem da notificação.');
      return;
    }

    setSending(true);
    try {
      if (targetMode === 'single') {
        if (!targetUid.trim()) {
          toast.error('Informe o UID do usuário destinatário.');
          setSending(false);
          return;
        }
        await NotificationService.createNotification({
          userId: targetUid.trim(),
          type: notifType,
          title: title.trim(),
          desc: desc.trim(),
        });
        await AdminService.logAction({
          action: 'SEND_NOTIFICATION_SINGLE',
          targetCollection: 'notifications',
          targetId: targetUid.trim(),
          summary: `Notificação "${title.trim()}" enviada para UID ${targetUid.trim()}`,
          adminUid: user?.uid,
          adminEmail: user?.email || undefined,
        });
        toast.success('Notificação enviada ao usuário!');
      } else {
        const usersQ =
          targetRole === 'all'
            ? query(collection(db, 'users'), limit(100))
            : query(collection(db, 'users'), where('role', '==', targetRole), limit(100));
        const usersSnap = await getDocs(usersQ);
        await Promise.all(
          usersSnap.docs.map((uDoc) =>
            NotificationService.createNotification({
              userId: uDoc.id,
              type: notifType,
              title: title.trim(),
              desc: desc.trim(),
            })
          )
        );
        await AdminService.logAction({
          action: 'SEND_NOTIFICATION_BROADCAST',
          targetCollection: 'notifications',
          targetId: targetRole,
          summary: `Notificação "${title.trim()}" disparada para ${usersSnap.size} usuário(s) (${targetRole})`,
          adminUid: user?.uid,
          adminEmail: user?.email || undefined,
        });
        toast.success(`Notificação disparada para ${usersSnap.size} usuário(s)!`);
      }

      setTitle('');
      setDesc('');
      setTargetUid('');
      loadData();
    } catch (error) {
      console.error(error);
      toast.error('Falha ao disparar notificação.');
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'notifications', id));
      setRecent((prev) => prev.filter((n) => n.id !== id));
      setTotalCount((c) => Math.max(0, c - 1));
      toast.success('Notificação removida.');
    } catch {
      toast.error('Não foi possível remover a notificação.');
    }
  };

  return (
    <div className="space-y-5 pb-10">
      {/* Navegação por abas da Central de Notificações & Push FCM */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist">
          {(
            [
              { id: 'config', label: 'Configuração & Diagnóstico FCM', icon: Settings2 },
              { id: 'tests', label: 'Central de Testes (Push)', icon: FlaskConical },
              { id: 'dispatch', label: 'Disparo Oficial & Recentes', icon: Send },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                activeTab === tab.id
                  ? 'bg-[#006c55] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <tab.icon size={14} />
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
          Ambiente: <strong className="uppercase">{runtimeMode}</strong>
        </span>
      </div>

      {/* ABA 1: CONFIGURAÇÃO GLOBAL & DIAGNÓSTICO FCM */}
      {activeTab === 'config' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Diagnóstico Técnico (Sem expor segredos) */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#006c55] dark:text-emerald-400">
                  Telemetria Técnica
                </span>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Estado da Integração FCM / PWA
                </h3>
              </div>
              <button
                type="button"
                disabled={checkingDiag}
                onClick={handleCheckServerDiagnostics}
                className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:border-[#006c55]"
              >
                {checkingDiag ? <Loader2 size={12} className="animate-spin" /> : <Activity size={12} />}
                Testar Backend
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-300 font-medium">Chave Pública VAPID (Cliente)</span>
                <span className={`font-bold ${clientEnv.vapidConfigured ? 'text-[#006c55] dark:text-emerald-400' : 'text-amber-600'}`}>
                  {clientEnv.vapidConfigured ? 'Detectada' : 'Ausente (.env)'}
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-300 font-medium">Service Worker Único PWA</span>
                <span className="font-bold text-[#006c55] dark:text-emerald-400">
                  sw.js + thoth-push-sw.js
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-300 font-medium">Agendador de Lembretes</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  processDueReminders (5 min)
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-300 font-medium">Credenciais Firebase Admin</span>
                <span className="font-semibold text-slate-500">
                  Somente no servidor (nunca no cliente)
                </span>
              </div>
            </div>

            {serverDiag && (
              <div
                className={`p-3 rounded-xl border text-xs space-y-1 ${
                  serverDiag.reachable
                    ? 'bg-emerald-50/70 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
                    : 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-700/40 text-amber-900 dark:text-amber-200'
                }`}
              >
                <p className="font-bold flex items-center gap-1.5">
                  {serverDiag.reachable ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                  {serverDiag.reachable
                    ? `Cloud Functions ativas (${serverDiag.projectId})`
                    : 'Backend Cloud Functions pendente'}
                </p>
                <p className="text-[11px]">
                  {serverDiag.reachable
                    ? `Dispositivos ativos na sua conta admin: ${serverDiag.callerActiveDevicesCount}.`
                    : serverDiag.error}
                </p>
              </div>
            )}
          </div>

          {/* Controles Globais por Categoria & Templates Seguros */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#006c55] dark:text-emerald-400">
                  Governança de Canais
                </span>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Ativação Global, Categorias &amp; Templates
                </h3>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={globalConfig.enabled}
                  onChange={(e) => setGlobalConfig({ ...globalConfig, enabled: e.target.checked })}
                  className="rounded accent-[#006c55]"
                />
                Canal Push Ativo
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(Object.keys(NOTIFICATION_CATEGORY_META) as NotificationCategory[]).map((cat) => (
                <label
                  key={cat}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 cursor-pointer"
                >
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-slate-800 dark:text-white block truncate">
                      {NOTIFICATION_CATEGORY_META[cat].label}
                    </span>
                    <span className="text-[10px] text-slate-500 block truncate">
                      Rota padrão: {NOTIFICATION_CATEGORY_META[cat].defaultRoute}
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={globalConfig.categories[cat] !== false}
                    onChange={(e) =>
                      setGlobalConfig({
                        ...globalConfig,
                        categories: {
                          ...globalConfig.categories,
                          [cat]: e.target.checked,
                        },
                      })
                    }
                    className="rounded accent-[#006c55]"
                  />
                </label>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                  Template Título de Chat (placeholders: {'{sender}'})
                </label>
                <input
                  type="text"
                  value={globalConfig.templates.chatTitle}
                  onChange={(e) =>
                    setGlobalConfig({
                      ...globalConfig,
                      templates: { ...globalConfig.templates, chatTitle: e.target.value },
                    })
                  }
                  className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                  Corpo Privado (tela bloqueada sem prévia)
                </label>
                <input
                  type="text"
                  value={globalConfig.templates.chatPrivateBody}
                  onChange={(e) =>
                    setGlobalConfig({
                      ...globalConfig,
                      templates: { ...globalConfig.templates, chatPrivateBody: e.target.value },
                    })
                  }
                  className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <span className="text-[11px] text-slate-500">
                Alterações afetam imediatamente novos eventos processados pelo backend e ficam registradas em auditoria.
              </span>
              <button
                type="button"
                disabled={savingConfig}
                onClick={handleSaveGlobalConfig}
                className="h-9 px-4 rounded-lg bg-[#006c55] hover:bg-[#005845] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
              >
                {savingConfig ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                Salvar Configuração
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ABA 2: CENTRAL DE TESTES (SIMULAÇÃO VS PUSH REAL INDIVIDUAL) */}
      {activeTab === 'tests' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#006c55] dark:text-emerald-400">
                Testes Controlados &amp; Auditáveis
              </span>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Simulação (Dry-Run) &amp; Push de Teste Individual
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Restrito a um único destinatário autorizado (nunca disparo em massa) e com prefixo obrigatório [TESTE].
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                  UID do Destinatário Individual *
                </label>
                <input
                  type="text"
                  value={testTargetUid}
                  onChange={(e) => setTestTargetUid(e.target.value)}
                  placeholder="Seu UID ou UID de conta de teste"
                  className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                  Categoria do Teste
                </label>
                <select
                  value={testCategory}
                  onChange={(e) => setTestCategory(e.target.value as NotificationCategory)}
                  className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {(Object.keys(NOTIFICATION_CATEGORY_META) as NotificationCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {NOTIFICATION_CATEGORY_META[cat].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                  Título do Teste
                </label>
                <input
                  type="text"
                  value={testTitle}
                  onChange={(e) => setTestTitle(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                  Rota Interna Segura (Deep-Link)
                </label>
                <input
                  type="text"
                  value={testRoute}
                  onChange={(e) => setTestRoute(e.target.value)}
                  placeholder="/notificacoes"
                  className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                Corpo da Mensagem de Teste
              </label>
              <textarea
                rows={2}
                value={testBody}
                onChange={(e) => setTestBody(e.target.value)}
                className="w-full p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <label className="flex items-start gap-2 p-3 rounded-xl bg-amber-50/70 dark:bg-amber-900/15 border border-amber-200/80 dark:border-amber-700/40 text-[11px] text-amber-900 dark:text-amber-200 cursor-pointer">
              <input
                type="checkbox"
                checked={testConfirmed}
                onChange={(e) => setTestConfirmed(e.target.checked)}
                className="mt-0.5 rounded accent-[#006c55]"
              />
              <span>
                Confirmo o envio de <strong>1 push real rotulado [TESTE]</strong> exclusivamente para o UID <code className="font-mono">{testTargetUid || '—'}</code>.
              </span>
            </label>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={runningSim}
                onClick={handleRunSimulation}
                className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5"
              >
                {runningSim ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />}
                Simular / Diagnosticar (sem enviar)
              </button>
              <button
                type="button"
                disabled={sendingRealTest || sendingAllCategories || !testConfirmed}
                onClick={handleSendRealTestPush}
                className="h-9 px-4 rounded-lg bg-[#006c55] hover:bg-[#005845] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-45"
              >
                {sendingRealTest ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                Enviar Push de Teste Real
              </button>
              <button
                type="button"
                disabled={sendingRealTest || sendingAllCategories || !testConfirmed}
                onClick={handleSendAllCategoriesTest}
                className="h-9 px-4 rounded-lg bg-slate-900 dark:bg-emerald-600 hover:opacity-90 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-45"
              >
                {sendingAllCategories ? <Loader2 size={13} className="animate-spin" /> : <FlaskConical size={13} />}
                Testar Todas (6 Categorias)
              </button>
            </div>

            {lastTestReport && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-800 dark:text-white">
                    Resultado ({lastTestReport.mode === 'simulation' ? 'Simulação' : 'Push Real'})
                  </span>
                  <span className="font-mono text-slate-400">{lastTestReport.correlationId}</span>
                </div>
                <div className="space-y-1.5">
                  {lastTestReport.steps.map((st, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-[11px]">
                      {st.ok ? (
                        <CheckCircle2 size={13} className="text-[#006c55] dark:text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle size={13} className="text-amber-500 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <strong className="text-slate-800 dark:text-slate-100">{st.label}:</strong>{' '}
                        <span className="text-slate-600 dark:text-slate-300">{st.detail}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Histórico de Testes (sem tokens nem conteúdo privado) */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <History size={13} /> Histórico de Testes Push
              </h3>
              <button
                type="button"
                onClick={loadData}
                className="text-slate-400 hover:text-[#006c55]"
                title="Atualizar histórico"
              >
                <RefreshCw size={13} />
              </button>
            </div>

            {testLogs.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">
                Nenhum push de teste real registrado ainda.
              </p>
            ) : (
              <div className="space-y-2 max-h-[380px] overflow-y-auto">
                {testLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 text-[11px] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-800 dark:text-white uppercase">
                        {log.category || 'notice'} · {log.status}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {log.createdAtMs ? new Date(log.createdAtMs).toLocaleTimeString('pt-BR') : '—'}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500 font-mono truncate">
                      Correlação: {log.correlationId} · Aceitos FCM: {log.acceptedCount ?? 0}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ABA 3: DISPARO OFICIAL & RECENTES (preservado integralmente) */}
      {activeTab === 'dispatch' && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <form
              onSubmit={handleDispatch}
              className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#006c55] dark:text-emerald-400">
                    Disparo Oficial
                  </span>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Enviar Notificação na Plataforma
                  </h3>
                </div>
                <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setTargetMode('single')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 ${
                      targetMode === 'single'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500'
                    }`}
                  >
                    <User size={12} /> Individual
                  </button>
                  <button
                    type="button"
                    onClick={() => setTargetMode('role')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 ${
                      targetMode === 'role'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500'
                    }`}
                  >
                    <Users size={12} /> Por Grupo
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {targetMode === 'single' ? (
                  <div>
                    <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                      UID do Usuário Destinatário *
                    </label>
                    <input
                      type="text"
                      value={targetUid}
                      onChange={(e) => setTargetUid(e.target.value)}
                      placeholder="Cole o UID do usuário..."
                      className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                      Público-alvo (lote de até 100)
                    </label>
                    <select
                      value={targetRole}
                      onChange={(e) => setTargetRole(e.target.value as any)}
                      className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <option value="all">Todos os usuários</option>
                      <option value="Estudante">Estudantes</option>
                      <option value="Professor">Professores</option>
                      <option value="Admin">Administradores</option>
                    </select>
                  </div>
                )}

                <div>
                  <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                    Categoria da Notificação
                  </label>
                  <select
                    value={notifType}
                    onChange={(e) => setNotifType(e.target.value as any)}
                    className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    <option value="academic">Aviso Acadêmico</option>
                    <option value="reminder">Lembrete</option>
                    <option value="badge">Conquista / Emblema</option>
                    <option value="connection">Conexão</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                  Título *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Atualização importante do semestre"
                  className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                  Mensagem *
                </label>
                <textarea
                  rows={3}
                  required
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  placeholder="Digite o comunicado que será entregue na central de notificações..."
                  className="w-full p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={sending}
                  className="h-9 px-4 rounded-lg bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {sending ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                  <span>Disparar Notificação</span>
                </button>
              </div>
            </form>

            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between text-slate-500 mb-2">
                  <span className="text-[10px] font-bold uppercase tracking-[0.16em]">
                    Total na Plataforma
                  </span>
                  <Bell size={16} className="text-[#006c55] dark:text-emerald-400" />
                </div>
                <p className="text-3xl font-black tabular-nums text-slate-900 dark:text-white">
                  {totalCount.toLocaleString('pt-BR')}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Notificações registradas na coleção global (in-app + fila push).
                </p>
              </div>
              <button
                type="button"
                onClick={loadData}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 hover:border-[#006c55]"
              >
                <RefreshCw size={13} /> Atualizar Métricas
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Notificações Recentes (amostra de até 25)
              </h4>
            </div>
            {loading ? (
              <div className="p-8 flex justify-center">
                <Loader2 size={20} className="animate-spin text-[#006c55]" />
              </div>
            ) : recent.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                Nenhuma notificação encontrada.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {recent.map((n) => (
                  <div
                    key={n.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {n.title}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">{n.desc}</p>
                      <p className="text-[10px] text-slate-400 font-mono">
                        UID: {n.userId} · {n.type} · {n.isRead ? 'Lida' : 'Não lida'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(n.id)}
                      className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 hover:border-rose-300 flex items-center justify-center shrink-0"
                      title="Remover notificação"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default NotificationsAdmin;
