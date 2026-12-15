import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, Megaphone, ShieldAlert, LogOut, X, Wrench, UserX, MessageCircle } from 'lucide-react';
import { signOut } from 'firebase/auth';
import { auth } from '../../firebase';
import { useAuth } from '../../contexts/AuthContext';
import { useSystemConfig } from '../../contexts/SystemConfigContext';
import { isUserAdmin } from '../../modules/admin/admin.utils';
import AppLoadingPage from '../AppLoadingPage';

function buildSupportWhatsAppUrl(phoneRaw: string | undefined, message: string): string {
  const digits = String(phoneRaw || '5521999999999').replace(/\D/g, '');
  const fullPhone = digits.length >= 10 && digits.length <= 11 ? `55${digits}` : (digits || '5521999999999');
  return `https://wa.me/${fullPhone}?text=${encodeURIComponent(message)}`;
}

/**
 * Bloqueia acesso de usuários comuns quando o Modo Manutenção está ativo,
 * quando a conta do usuário foi excluída ou quando foi suspensa pela administração.
 */
export const SystemAccessGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, userProfile, profileChecked } = useAuth();
  const { config } = useSystemConfig();
  const location = useLocation();
  const navigate = useNavigate();

  const isAdmin = isUserAdmin(userProfile);
  const isLoginOrAdminRoute =
    location.pathname === '/login' ||
    location.pathname.startsWith('/portal-ultra-secreto-thoth-crm');
  const isSignupOrOnboardingRoute =
    location.pathname === '/signup' ||
    location.pathname === '/onboarding';

  const isExplicitlyDeleted =
    Boolean(userProfile?.deleted === true || userProfile?.status === 'deleted');
  // Detecta também documentos "fantasmas" (ex: conta excluída anteriormente com deleteDoc cujo
  // doc em users/{uid} foi recriado parcialmente apenas com fcmTokens/notificationPreferences sem identidade)
  const hasRealIdentityFields = Boolean(
    userProfile &&
      (userProfile.email || userProfile.fullName || userProfile.name || userProfile.username || userProfile.createdAt)
  );
  const isGhostProfile = Boolean(user && profileChecked && userProfile && !hasRealIdentityFields);

  // Contas antigas que foram removidas com deleteDoc antes das novas regras:
  // se a conta no Firebase Auth tem mais de 3 minutos e não existe doc válido em users/{uid},
  // é garantidamente uma conta excluída legada (mesmo que caia em /onboarding ou /signup).
  const authCreatedMs = user?.metadata?.creationTime
    ? new Date(user.metadata.creationTime).getTime()
    : 0;
  const isOlderThanNewSignupWindow = authCreatedMs > 0 && Date.now() - authCreatedMs > 3 * 60 * 1000;
  const isLegacyDeletedAccount = Boolean(
    user &&
      profileChecked &&
      (!userProfile || isGhostProfile) &&
      (!isSignupOrOnboardingRoute || isOlderThanNewSignupWindow)
  );

  // Enquanto autenticado mas ainda validando o documento users/{uid}, não libera a UI
  if (user && !profileChecked && !isSignupOrOnboardingRoute) {
    return <AppLoadingPage />;
  }

  // 1. Bloqueio Total de Conta Excluída (sem exceção de role — conta excluída NUNCA acessa a plataforma)
  if (user && (isExplicitlyDeleted || isLegacyDeletedAccount)) {
    const deletionReason = String(userProfile?.deletedReason || '').trim();
    const whatsappHref = buildSupportWhatsAppUrl(
      config.branding.supportWhatsapp,
      `Olá, suporte Thoth! Minha conta (${user.email || user.uid}) aparece como excluída e gostaria de mais informações.${deletionReason ? ` Justificativa exibida: "${deletionReason}"` : ''}`
    );

    return (
      <div className="min-h-screen w-full relative overflow-hidden flex items-center justify-center p-4 bg-gradient-to-br from-emerald-50/90 via-slate-50 to-rose-50/70 dark:from-slate-950 dark:via-slate-900 dark:to-rose-950/30">
        {/* Luzes difusas sutis para efeito vidro embaçado */}
        <div className="pointer-events-none absolute -top-24 -left-24 w-80 h-80 rounded-full bg-[#006c55]/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-rose-400/15 blur-3xl" />

        <div className="relative z-10 w-full max-w-[430px] rounded-[28px] bg-white/65 dark:bg-slate-900/60 backdrop-blur-2xl saturate-150 border border-white/75 dark:border-white/12 p-5 sm:p-6 space-y-4 shadow-[0_24px_80px_rgba(15,23,42,0.12)]">
          {/* Caixa 1: Identidade & Status */}
          <div className="rounded-[20px] bg-white/60 dark:bg-white/[0.04] border border-white/70 dark:border-white/10 p-5 text-center space-y-2.5">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-500/10 border border-rose-300/40 dark:border-rose-400/25 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <UserX size={22} strokeWidth={1.5} />
            </div>
            <div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-500/10 border border-rose-300/40 dark:border-rose-400/25 text-rose-600 dark:text-rose-300 text-[9.5px] font-semibold uppercase tracking-[0.2em]">
                Conta Excluída
              </span>
              <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-slate-900 dark:text-white mt-2 leading-tight">
                Esta conta foi excluída
              </h1>
              <p className="text-[12.5px] text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                Seu acesso ao Thoth está temporariamente encerrado pela administração. Para esclarecimentos ou solicitação de reativação, fale com nosso suporte no WhatsApp.
              </p>
            </div>
          </div>

          {/* Caixa 2: Justificativa */}
          <div className="rounded-[20px] bg-rose-50/55 dark:bg-rose-500/[0.08] backdrop-blur-md border border-rose-200/60 dark:border-rose-400/20 p-4 text-left space-y-1.5">
            <span className="text-[9.5px] font-semibold uppercase tracking-[0.18em] text-rose-700 dark:text-rose-300 block">
              Justificativa da Exclusão
            </span>
            <p className="text-[12.5px] text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
              {deletionReason || 'Conta desativada pela equipe administrativa do Thoth.'}
            </p>
          </div>

          {/* Caixa 3: Ações */}
          <div className="rounded-[20px] bg-white/55 dark:bg-white/[0.03] border border-white/70 dark:border-white/10 p-3 space-y-2">
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-11 rounded-2xl bg-[#006c55] hover:bg-[#005845] text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-2 shadow-md shadow-[#006c55]/20 transition-all active:scale-[0.98]"
            >
              <MessageCircle size={16} strokeWidth={1.65} />
              Entrar em contato no WhatsApp
            </a>
            <button
              type="button"
              onClick={async () => {
                try {
                  await signOut(auth);
                } finally {
                  navigate('/login', { replace: true });
                }
              }}
              className="w-full h-10 rounded-2xl bg-white/80 dark:bg-white/[0.08] hover:bg-white dark:hover:bg-white/[0.14] border border-slate-200/75 dark:border-white/12 text-slate-700 dark:text-slate-200 text-[12px] font-semibold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
            >
              <LogOut size={15} strokeWidth={1.65} />
              Sair da Conta
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. Bloqueio de Conta Suspensa (tempo real)
  if (user && userProfile?.suspended === true && !isAdmin) {
    const whatsappHref = buildSupportWhatsAppUrl(
      config.branding.supportWhatsapp,
      `Olá, suporte Thoth! Minha conta (${user.email || user.uid}) está temporariamente suspensa e gostaria de atendimento.`
    );
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-4 shadow-xl">
          <div className="w-12 h-12 mx-auto rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <ShieldAlert size={24} />
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-600 dark:text-amber-400">
              Acesso Restrito · Suspenso
            </span>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white mt-1">
              Conta Temporariamente Suspensa
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
              Sua conta foi suspensa pela equipe de moderação do Thoth. Caso acredite que houve um engano, fale com o suporte pelo WhatsApp ou em{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {config.branding.supportEmail}
              </strong>.
            </p>
          </div>
          <div className="space-y-2">
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-10 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
            >
              <MessageCircle size={15} />
              Falar com o Suporte no WhatsApp
            </a>
            <button
              type="button"
              onClick={async () => {
                try {
                  await signOut(auth);
                } finally {
                  navigate('/login', { replace: true });
                }
              }}
              className="w-full h-10 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center justify-center gap-2"
            >
              <LogOut size={14} />
              Sair da Conta
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. Modo Manutenção Global (tempo real — libera apenas Admins e tela de Login)
  if (config.maintenanceMode && !isAdmin && !isLoginOrAdminRoute) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-7 text-center space-y-4 shadow-xl">
          <div className="w-12 h-12 mx-auto rounded-xl bg-[#006c55]/10 text-[#006c55] dark:text-emerald-400 flex items-center justify-center">
            <Wrench size={22} />
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#006c55] dark:text-emerald-400">
              Thoth · Manutenção Programada
            </span>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white mt-1">
              Voltamos em breve
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
              {config.maintenanceMessage}
            </p>
          </div>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
            <span>{config.branding.supportEmail}</span>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="font-semibold text-[#006c55] dark:text-emerald-400 hover:underline"
            >
              Acesso Admin
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

/**
 * Faixa de Aviso Global (Broadcast) + indicador de Modo Manutenção ativo para Admins.
 */
export const GlobalAnnouncementBanner: React.FC = () => {
  const { userProfile } = useAuth();
  const { config } = useSystemConfig();
  const [dismissedKey, setDismissedKey] = useState<string>('');

  const isAdmin = isUserAdmin(userProfile);
  const announcementKey = `${config.announcement.title}_${config.announcement.message}`;
  const showAnnouncement =
    config.announcement.enabled &&
    (config.announcement.title.trim() || config.announcement.message.trim()) &&
    dismissedKey !== announcementKey;

  if (!showAnnouncement && !(isAdmin && config.maintenanceMode)) {
    return null;
  }

  return (
    <div className="space-y-2 mb-3">
      {isAdmin && config.maintenanceMode && (
        <div className="rounded-xl px-3.5 py-2 bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-amber-200 text-xs font-semibold flex items-center gap-2">
          <AlertTriangle size={14} className="shrink-0" />
          <span>Modo Manutenção ATIVO — usuários comuns estão vendo a tela de manutenção.</span>
        </div>
      )}

      {showAnnouncement && (
        <div
          className={`rounded-xl px-4 py-2.5 border flex items-start justify-between gap-3 text-xs ${
            config.announcement.type === 'warning'
              ? 'bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-100'
              : config.announcement.type === 'maintenance'
                ? 'bg-rose-500/10 border-rose-500/30 text-rose-900 dark:text-rose-100'
                : 'bg-[#006c55]/10 border-[#006c55]/25 text-slate-900 dark:text-slate-100'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <Megaphone size={14} className="mt-0.5 shrink-0 text-[#006c55] dark:text-emerald-400" />
            <div className="min-w-0">
              {config.announcement.title && (
                <strong className="font-semibold mr-1.5">{config.announcement.title}:</strong>
              )}
              <span className="opacity-90">{config.announcement.message}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDismissedKey(announcementKey)}
            aria-label="Fechar aviso"
            className="p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
          >
            <X size={13} />
          </button>
        </div>
      )}
    </div>
  );
};
