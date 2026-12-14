import React, { useState, useEffect } from 'react';
import {
  Sliders,
  Megaphone,
  AlertTriangle,
  Save,
  Loader2,
  Gauge,
  RotateCcw,
  ShieldCheck,
  Globe,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../contexts/AuthContext';
import StepUpAuthModal, { hasRecentStepUpAuth } from '../../components/admin/StepUpAuthModal';
import {
  AdminService,
  DEFAULT_PLATFORM_CONFIG,
  PlatformSystemConfig,
} from '../../modules/admin/admin.service';

const FLAG_LABELS: Array<{
  key: keyof PlatformSystemConfig['featureFlags'];
  label: string;
  desc: string;
}> = [
  { key: 'allowNewSignups', label: 'Novos Cadastros', desc: 'Permite criação de novas contas na plataforma.' },
  { key: 'enableFeedPosting', label: 'Publicações no Feed', desc: 'Habilita criação de posts, mídias e discussões.' },
  { key: 'enablePrintOrders', label: 'Pedidos em Gráficas', desc: 'Habilita envio de arquivos para impressão.' },
  { key: 'enablePublicPrintShops', label: 'Vitrines Públicas (/pd)', desc: 'Acesso externo às páginas das gráficas sem login.' },
  { key: 'enableEventsCreation', label: 'Criação de Eventos', desc: 'Permite cadastro de novos eventos acadêmicos.' },
  { key: 'enableResearches', label: 'Módulo de Pesquisas', desc: 'Habilita formulários e coleta de respostas científicas.' },
  { key: 'enableDirectChat', label: 'Mensagens Diretas', desc: 'Habilita envio de mensagens no chat em tempo real.' },
];

const SystemConfigAdmin: React.FC = () => {
  const { user } = useAuth();
  const [config, setConfig] = useState<PlatformSystemConfig>(DEFAULT_PLATFORM_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [stepUpOpen, setStepUpOpen] = useState(false);

  useEffect(() => {
    AdminService.getPlatformConfig()
      .then(setConfig)
      .finally(() => setLoading(false));
  }, []);

  const executeSave = async () => {
    setSaving(true);
    try {
      await AdminService.savePlatformConfig(config, user || undefined);
      toast.success('Configurações globais salvas em systemConfig/platform.');
    } catch (error) {
      console.error(error);
      toast.error('Erro ao salvar configurações globais.');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (!hasRecentStepUpAuth()) {
      setStepUpOpen(true);
      return;
    }
    await executeSave();
  };

  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 flex items-center justify-center text-slate-400">
        <Loader2 size={24} className="animate-spin text-[#006c55]" />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Top Save Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#006c55] dark:text-emerald-400">
            Controle Global · /systemConfig/platform
          </span>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Alterações são persistidas no Firestore e registradas automaticamente na trilha de auditoria.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setConfig(DEFAULT_PLATFORM_CONFIG)}
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5"
          >
            <RotateCcw size={13} /> Padrão
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="h-9 px-4 rounded-lg bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
            <span>Salvar Alterações</span>
          </button>
        </div>
      </div>

      {/* Maintenance Mode + Global Broadcast */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <AlertTriangle size={16} className={config.maintenanceMode ? 'text-amber-500' : 'text-slate-400'} />
              <div>
                <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-slate-900 dark:text-white">
                  Modo Manutenção
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Bloqueia operações críticas enquanto exibe aviso global.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                setConfig((prev) => ({ ...prev, maintenanceMode: !prev.maintenanceMode }))
              }
              className={`w-11 h-6 rounded-full transition-colors p-0.5 ${
                config.maintenanceMode ? 'bg-amber-500' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                  config.maintenanceMode ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div>
            <label className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 block mb-1.5">
              Mensagem exibida aos usuários
            </label>
            <textarea
              rows={3}
              value={config.maintenanceMessage}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, maintenanceMessage: e.target.value }))
              }
              className="w-full p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
            />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Megaphone size={16} className="text-[#006c55] dark:text-emerald-400" />
              <div>
                <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-slate-900 dark:text-white">
                  Aviso Global (Broadcast)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Comunicado oficial para toda a base de usuários.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                setConfig((prev) => ({
                  ...prev,
                  announcement: { ...prev.announcement, enabled: !prev.announcement.enabled },
                }))
              }
              className={`w-11 h-6 rounded-full transition-colors p-0.5 ${
                config.announcement.enabled ? 'bg-[#006c55]' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                  config.announcement.enabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              placeholder="Título do aviso..."
              value={config.announcement.title}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  announcement: { ...prev.announcement, title: e.target.value },
                }))
              }
              className="sm:col-span-2 h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
            />
            <select
              value={config.announcement.type}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  announcement: { ...prev.announcement, type: e.target.value as any },
                }))
              }
              className="h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              <option value="info">Informativo</option>
              <option value="warning">Alerta</option>
              <option value="maintenance">Manutenção</option>
            </select>
          </div>

          <textarea
            rows={2}
            placeholder="Texto do comunicado..."
            value={config.announcement.message}
            onChange={(e) =>
              setConfig((prev) => ({
                ...prev,
                announcement: { ...prev.announcement, message: e.target.value },
              }))
            }
            className="w-full p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
          />
        </div>
      </div>

      {/* Feature Flags Matrix */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <Sliders size={15} className="text-[#006c55] dark:text-emerald-400" />
          <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-900 dark:text-white">
            Feature Flags da Plataforma
          </h3>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {FLAG_LABELS.map((flag) => {
            const enabled = config.featureFlags[flag.key];
            return (
              <div
                key={flag.key}
                className="px-5 py-3.5 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    {flag.label}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{flag.desc}</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      featureFlags: {
                        ...prev.featureFlags,
                        [flag.key]: !prev.featureFlags[flag.key],
                      },
                    }))
                  }
                  className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                    enabled ? 'bg-[#006c55]' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                      enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Operational Quotas & Limits */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Gauge size={15} className="text-[#006c55] dark:text-emerald-400" />
          <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-900 dark:text-white">
            Limites & Quotas Operacionais
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
              Upload máximo por arquivo (MB)
            </label>
            <input
              type="number"
              min={1}
              max={200}
              value={config.limits.maxUploadMb}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  limits: { ...prev.limits, maxUploadMb: Number(e.target.value) || 25 },
                }))
              }
              className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold tabular-nums text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
              Máx. pedidos/dia por usuário
            </label>
            <input
              type="number"
              min={1}
              max={500}
              value={config.limits.maxDailyPrintOrdersPerUser}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  limits: {
                    ...prev.limits,
                    maxDailyPrintOrdersPerUser: Number(e.target.value) || 20,
                  },
                }))
              }
              className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold tabular-nums text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
              Comissão padrão de novas gráficas (%)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={config.limits.defaultCommissionRate}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  limits: {
                    ...prev.limits,
                    defaultCommissionRate: Number(e.target.value) || 0,
                  },
                }))
              }
              className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold tabular-nums text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
              Máx. posts por hora / usuário (Anti-Spam)
            </label>
            <input
              type="number"
              min={1}
              max={200}
              value={config.limits.maxPostsPerHour}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  limits: {
                    ...prev.limits,
                    maxPostsPerHour: Number(e.target.value) || 15,
                  },
                }))
              }
              className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold tabular-nums text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
              Auto-ocultar após N denúncias
            </label>
            <input
              type="number"
              min={1}
              max={100}
              value={config.limits.autoHideReportThreshold}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  limits: {
                    ...prev.limits,
                    autoHideReportThreshold: Number(e.target.value) || 5,
                  },
                }))
              }
              className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold tabular-nums text-slate-900 dark:text-white"
            />
          </div>
        </div>
      </div>

      {/* Anti-Spam, Domínios & Branding */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck size={15} className="text-[#006c55] dark:text-emerald-400" />
              <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-900 dark:text-white">
                Moderação Automática & Acesso
              </h3>
            </div>
            <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={config.moderation.requireEmailVerification}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    moderation: {
                      ...prev.moderation,
                      requireEmailVerification: e.target.checked,
                    },
                  }))
                }
                className="rounded border-slate-300 text-[#006c55]"
              />
              Exigir e-mail verificado
            </label>
          </div>

          <div>
            <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
              Domínios institucionais permitidos (separados por vírgula; vazio = aberto)
            </label>
            <input
              type="text"
              value={config.moderation.allowedEmailDomains.join(', ')}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  moderation: {
                    ...prev.moderation,
                    allowedEmailDomains: e.target.value
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  },
                }))
              }
              placeholder="Ex: ufpe.br, usp.br, unicamp.br"
              className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
              Palavras-chave bloqueadas no filtro automático (vírgula)
            </label>
            <input
              type="text"
              value={config.moderation.blockedKeywords.join(', ')}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  moderation: {
                    ...prev.moderation,
                    blockedKeywords: e.target.value
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  },
                }))
              }
              placeholder="Ex: golpe, spam, fraude"
              className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Globe size={15} className="text-[#006c55] dark:text-emerald-400" />
            <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-900 dark:text-white">
              Institucional & Links Legais
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                E-mail oficial de suporte
              </label>
              <input
                type="email"
                value={config.branding.supportEmail}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    branding: { ...prev.branding, supportEmail: e.target.value },
                  }))
                }
                className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                WhatsApp oficial de suporte (com DDI/DDD)
              </label>
              <input
                type="text"
                value={config.branding.supportWhatsapp || ''}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    branding: { ...prev.branding, supportWhatsapp: e.target.value },
                  }))
                }
                placeholder="5521999999999"
                className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                URL Termos de Uso
              </label>
              <input
                type="url"
                value={config.branding.termsUrl}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    branding: { ...prev.branding, termsUrl: e.target.value },
                  }))
                }
                className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                URL Política de Privacidade
              </label>
              <input
                type="url"
                value={config.branding.privacyUrl}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    branding: { ...prev.branding, privacyUrl: e.target.value },
                  }))
                }
                className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Controle Master de Disciplinas (Avisos & Lembretes Automáticos) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-900 dark:text-white">
              Controle Master de Disciplinas (Lembretes & Avisos Automáticos)
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Define regras globais para os lembretes automáticos e avisos exibidos na página de Disciplinas.
            </p>
          </div>
          <div className="flex items-center gap-4">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={config.disciplinesConfig.enableAutoReminders}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    disciplinesConfig: {
                      ...prev.disciplinesConfig,
                      enableAutoReminders: e.target.checked,
                    },
                  }))
                }
                className="rounded border-slate-300 text-[#006c55]"
              />
              Lembretes Automáticos
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={config.disciplinesConfig.enableDisciplineAnnouncements}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    disciplinesConfig: {
                      ...prev.disciplinesConfig,
                      enableDisciplineAnnouncements: e.target.checked,
                    },
                  }))
                }
                className="rounded border-slate-300 text-[#006c55]"
              />
              Avisos Agregados
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
              Antecedência padrão dos lembretes (horas)
            </label>
            <input
              type="number"
              min={1}
              max={168}
              value={config.disciplinesConfig.defaultReminderLeadHours}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  disciplinesConfig: {
                    ...prev.disciplinesConfig,
                    defaultReminderLeadHours: Number(e.target.value) || 24,
                  },
                }))
              }
              className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold tabular-nums text-slate-900 dark:text-white"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
              Aviso Global Fixo para Disciplinas (opcional)
            </label>
            <input
              type="text"
              value={config.disciplinesConfig.globalDisciplineNotice}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  disciplinesConfig: {
                    ...prev.disciplinesConfig,
                    globalDisciplineNotice: e.target.value,
                  },
                }))
              }
              placeholder="Ex: Semana de provas finais — verifique os prazos de entrega."
              className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
            />
          </div>
        </div>
      </div>
      <StepUpAuthModal
        isOpen={stepUpOpen}
        actionLabel="Salvar configurações críticas da plataforma (Manutenção / Feature Flags / Limites)"
        onCancel={() => setStepUpOpen(false)}
        onVerified={() => {
          setStepUpOpen(false);
          executeSave();
        }}
      />
    </div>
  );
};

export default SystemConfigAdmin;
