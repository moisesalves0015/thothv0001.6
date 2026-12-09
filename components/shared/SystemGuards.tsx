import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, Megaphone, ShieldAlert, LogOut, X, Wrench } from 'lucide-react';
import { signOut } from 'firebase/auth';
import { auth } from '../../firebase';
import { useAuth } from '../../contexts/AuthContext';
import { useSystemConfig } from '../../contexts/SystemConfigContext';
import { isUserAdmin } from '../../modules/admin/admin.utils';

/**
 * Bloqueia acesso de usuários comuns quando o Modo Manutenção está ativo
 * ou quando a conta do usuário foi suspensa pela administração.
 */
export const SystemAccessGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, userProfile } = useAuth();
  const { config } = useSystemConfig();
  const location = useLocation();
  const navigate = useNavigate();

  const isAdmin = isUserAdmin(userProfile);
  const isLoginOrAdminRoute =
    location.pathname === '/login' ||
    location.pathname.startsWith('/portal-ultra-secreto-thoth-crm');

  // 1. Bloqueio de Conta Suspensa (tempo real)
  if (user && userProfile?.suspended === true && !isAdmin) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-4 shadow-xl">
          <div className="w-12 h-12 mx-auto rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <ShieldAlert size={24} />
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-rose-600 dark:text-rose-400">
              Acesso Restrito
            </span>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white mt-1">
              Conta Temporariamente Suspensa
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
              Sua conta foi suspensa pela equipe de moderação do Thoth. Caso acredite que houve um engano, entre em contato com o suporte em{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {config.branding.supportEmail}
              </strong>.
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              await signOut(auth);
              navigate('/login');
            }}
            className="w-full h-10 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center justify-center gap-2"
          >
            <LogOut size={14} />
            Sair da Conta
          </button>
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
