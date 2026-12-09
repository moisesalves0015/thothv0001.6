import React, { useState } from 'react';
import { ShieldCheck, Lock, X, Loader2, KeyRound } from 'lucide-react';
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
} from 'firebase/auth';
import { toast } from 'sonner';
import { auth } from '../../firebase';
import { AdminService } from '../../modules/admin/admin.service';

// Janela de step-up mantida EXCLUSIVAMENTE em memória (nunca em localStorage)
let lastStepUpVerifiedAt = 0;
const STEP_UP_TTL_MS = 5 * 60 * 1000; // 5 minutos

export function hasRecentStepUpAuth(nowMs = Date.now()): boolean {
  return lastStepUpVerifiedAt > 0 && nowMs - lastStepUpVerifiedAt < STEP_UP_TTL_MS;
}

export function resetStepUpAuth(): void {
  lastStepUpVerifiedAt = 0;
}

interface StepUpAuthModalProps {
  isOpen: boolean;
  actionLabel: string;
  onVerified: () => void;
  onCancel: () => void;
}

/**
 * Modal de Step-Up Authentication (Reautenticação Firebase) para ações administrativas críticas.
 * Suporta provedor E-mail/Senha e Google Auth nativamente, sem senhas fixas nem tokens no localStorage.
 */
const StepUpAuthModal: React.FC<StepUpAuthModalProps> = ({
  isOpen,
  actionLabel,
  onVerified,
  onCancel,
}) => {
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen) return null;

  const currentUser = auth.currentUser;
  const providerIds = (currentUser?.providerData || []).map((p) => p.providerId);
  const hasPasswordProvider = providerIds.includes('password');
  const hasGoogleProvider = providerIds.includes('google.com');

  const markVerifiedAndProceed = async (method: string) => {
    lastStepUpVerifiedAt = Date.now();
    await AdminService.logAction({
      action: 'STEP_UP_AUTH_SUCCESS',
      targetCollection: 'auth',
      targetId: currentUser?.uid || 'unknown',
      summary: `Reautenticação (${method}) confirmada para: ${actionLabel}`,
      adminUid: currentUser?.uid,
      adminEmail: currentUser?.email || undefined,
    });
    setPassword('');
    setErrorMsg('');
    onVerified();
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !currentUser.email || !password) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const cred = EmailAuthProvider.credential(currentUser.email, password);
      await reauthenticateWithCredential(currentUser, cred);
      await markVerifiedAndProceed('password');
    } catch (err: any) {
      console.error('Step-up auth error:', err);
      setErrorMsg('Senha incorreta ou sessão expirada. Tente novamente.');
      await AdminService.logAction({
        action: 'STEP_UP_AUTH_DENIED',
        targetCollection: 'auth',
        targetId: currentUser?.uid || 'unknown',
        summary: `Tentativa de reautenticação falhou para: ${actionLabel}`,
        adminUid: currentUser?.uid,
        adminEmail: currentUser?.email || undefined,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleReauth = async () => {
    if (!currentUser) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const provider = new GoogleAuthProvider();
      await reauthenticateWithPopup(currentUser, provider);
      await markVerifiedAndProceed('google');
    } catch (err) {
      console.error('Google step-up error:', err);
      setErrorMsg('Não foi possível concluir a reautenticação via Google.');
      toast.error('Reautenticação cancelada ou falhou.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[150] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#006c55]/10 text-[#006c55] dark:text-emerald-400 flex items-center justify-center">
              <ShieldCheck size={17} />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#006c55] dark:text-emerald-400">
                Step-Up Authentication
              </span>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Confirme sua identidade
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 text-xs text-slate-600 dark:text-slate-300">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
              Ação protegida
            </span>
            <strong className="text-slate-900 dark:text-white">{actionLabel}</strong>
          </div>

          {hasPasswordProvider && (
            <form onSubmit={handlePasswordSubmit} className="space-y-3">
              <div>
                <label className="text-[11px] font-semibold text-slate-500 block mb-1">
                  Senha da conta ({currentUser?.email})
                </label>
                <div className="relative">
                  <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    required
                    autoFocus
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Digite sua senha atual..."
                    className="w-full h-9 pl-9 pr-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
                  />
                </div>
              </div>

              {errorMsg && (
                <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={loading || !password}
                className="w-full h-9 rounded-lg bg-[#006c55] hover:bg-[#005845] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                {loading ? <Loader2 size={13} className="animate-spin" /> : <KeyRound size={13} />}
                <span>Reautenticar e Continuar</span>
              </button>
            </form>
          )}

          {hasGoogleProvider && (
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleReauth}
              className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#006c55] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-2"
            >
              {loading && <Loader2 size={13} className="animate-spin" />}
              <span>Confirmar com Conta Google</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default StepUpAuthModal;
