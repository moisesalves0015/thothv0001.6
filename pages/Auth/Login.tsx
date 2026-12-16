import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Mail,
  Lock,
  ArrowRight,
  Loader2,
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  ArrowLeft,
  CheckCircle2,
} from 'lucide-react';
import {
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  sendPasswordResetEmail,
} from 'firebase/auth';
import { AuthService } from '../../modules/auth/auth.service';
import { useAuth } from '../../contexts/AuthContext';
import { auth } from '../../firebase';

const Login: React.FC = () => {
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [keepLoggedIn, setKeepLoggedIn] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Esqueci minha senha
  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);

  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();

  useEffect(() => {
    if (user && !authLoading) {
      navigate('/home');
    }
  }, [user, authLoading, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      await setPersistence(auth, keepLoggedIn ? browserLocalPersistence : browserSessionPersistence);
      await AuthService.login(email.trim(), password);
      navigate('/home');
    } catch (err) {
      const authErr = err as { code?: string };
      console.error('Auth Error:', authErr.code);
      if (authErr.code === 'auth/invalid-credential' || authErr.code === 'auth/wrong-password' || authErr.code === 'auth/user-not-found') {
        setError('E-mail ou senha incorretos. Confira seus dados ou redefina sua senha.');
      } else if (authErr.code === 'auth/too-many-requests') {
        setError('Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.');
      } else {
        setError('Não foi possível conectar ao Thoth. Verifique sua conexão e tente novamente.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = resetEmail.trim();
    if (!clean) {
      setError('Digite o e-mail cadastrado na sua conta.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await sendPasswordResetEmail(auth, clean);
      setResetSent(true);
    } catch (err) {
      const authErr = err as { code?: string };
      if (authErr.code === 'auth/invalid-email') {
        setError('Formato de e-mail inválido.');
      } else if (authErr.code === 'auth/user-not-found') {
        // Por segurança e clareza, ainda orienta verificar o endereço
        setResetSent(true);
      } else {
        setError('Não foi possível enviar o link de recuperação. Tente novamente.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 bg-gradient-to-br from-slate-100 via-emerald-50/30 to-slate-100 dark:from-slate-950 dark:via-emerald-950/20 dark:to-slate-950">
      <div className="w-full max-w-[440px] liquid-glass rounded-[28px] p-6 sm:p-9 shadow-2xl border border-white/60 dark:border-white/10 animate-in fade-in zoom-in-95 duration-500">
        {/* Marca */}
        <div className="flex flex-col items-center mb-7">
          <div className="text-[38px] font-black text-[#006c55] dark:text-emerald-400 tracking-[-0.06em] leading-none">
            thoth
          </div>
          <span className="text-[9.5px] uppercase tracking-[0.26em] font-semibold text-slate-400 dark:text-slate-500 mt-1.5">
            rede acadêmica integrada
          </span>
        </div>

        {mode === 'login' ? (
          <>
            <div className="text-center mb-6">
              <h1 className="text-xl font-semibold text-slate-900 dark:text-white tracking-[-0.02em]">
                Bem-vindo de volta
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Entre com sua conta para acessar seu ecossistema universitário.
              </p>
            </div>

            {error && (
              <div className="mb-5 p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-800/60 flex items-start gap-2.5">
                <AlertCircle className="text-rose-500 shrink-0 mt-0.5" size={16} />
                <p className="text-rose-700 dark:text-rose-300 text-xs font-medium leading-snug">{error}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 ml-1">
                  E-mail
                </label>
                <div className="relative group">
                  <Mail
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#006c55] dark:group-focus-within:text-emerald-400 transition-colors"
                    size={17}
                  />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seu.email@uerj.br"
                    className="w-full h-12 pl-11 pr-4 bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 rounded-2xl text-[16px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#006c55] focus:ring-4 focus:ring-[#006c55]/10 transition-all"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Senha
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setResetEmail(email);
                      setResetSent(false);
                      setError('');
                      setMode('forgot');
                    }}
                    className="text-[11px] font-semibold text-[#006c55] dark:text-emerald-400 hover:underline"
                  >
                    Esqueci minha senha
                  </button>
                </div>
                <div className="relative group">
                  <Lock
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#006c55] dark:group-focus-within:text-emerald-400 transition-colors"
                    size={17}
                  />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-12 pl-11 pr-11 bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 rounded-2xl text-[16px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#006c55] focus:ring-4 focus:ring-[#006c55]/10 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setKeepLoggedIn(!keepLoggedIn)}
                className={`w-full flex items-center gap-3 p-3.5 rounded-2xl border text-left transition-all ${
                  keepLoggedIn
                    ? 'bg-[#006c55]/8 dark:bg-emerald-500/10 border-[#006c55]/40'
                    : 'bg-white/50 dark:bg-slate-900/40 border-slate-200/70 dark:border-white/10'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-all ${
                    keepLoggedIn
                      ? 'bg-[#006c55] border-[#006c55] text-white'
                      : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600'
                  }`}
                >
                  {keepLoggedIn && <Check size={12} strokeWidth={3} />}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">Manter conectado</p>
                  <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                    Mantém sua sessão ativa neste dispositivo
                  </p>
                </div>
              </button>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-12 bg-[#006c55] hover:bg-[#005845] text-white rounded-2xl font-semibold text-sm shadow-lg shadow-[#006c55]/25 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 className="animate-spin" size={18} />
                ) : (
                  <>
                    Entrar no Thoth <ArrowRight size={17} />
                  </>
                )}
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-slate-200/60 dark:border-white/10 text-center">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ainda não tem conta?{' '}
                <Link
                  to="/signup"
                  className="font-semibold text-[#006c55] dark:text-emerald-400 hover:underline"
                >
                  Criar conta gratuitamente
                </Link>
              </p>
            </div>
          </>
        ) : (
          <div className="animate-in fade-in slide-in-from-right-4 duration-300">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
                setResetSent(false);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-[#006c55] dark:hover:text-emerald-400 mb-4"
            >
              <ArrowLeft size={14} /> Voltar para o login
            </button>

            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-2xl bg-[#006c55]/12 text-[#006c55] dark:text-emerald-400 flex items-center justify-center shrink-0">
                <KeyRound size={19} />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white leading-tight">
                  Recuperar senha
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Enviaremos um link seguro para redefinir sua senha.
                </p>
              </div>
            </div>

            {error && (
              <div className="mb-4 p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-800/60 flex items-start gap-2.5">
                <AlertCircle className="text-rose-500 shrink-0 mt-0.5" size={16} />
                <p className="text-rose-700 dark:text-rose-300 text-xs font-medium">{error}</p>
              </div>
            )}

            {resetSent ? (
              <div className="p-5 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 text-center space-y-3">
                <CheckCircle2 size={32} className="mx-auto text-[#006c55] dark:text-emerald-400" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">Link enviado!</p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                    Se existir uma conta com <strong>{resetEmail}</strong>, você receberá as instruções na caixa de entrada (verifique também o spam).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setResetSent(false);
                  }}
                  className="w-full h-11 rounded-xl bg-[#006c55] text-white text-xs font-semibold"
                >
                  Voltar ao Login
                </button>
              </div>
            ) : (
              <form onSubmit={handleResetPassword} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 ml-1">
                    E-mail cadastrado
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
                    <input
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="seu.email@uerj.br"
                      className="w-full h-12 pl-11 pr-4 bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 rounded-2xl text-[16px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#006c55] focus:ring-4 focus:ring-[#006c55]/10"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 bg-[#006c55] hover:bg-[#005845] text-white rounded-2xl font-semibold text-sm shadow-lg shadow-[#006c55]/25 flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {loading ? <Loader2 className="animate-spin" size={18} /> : 'Enviar link de recuperação'}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default Login;
