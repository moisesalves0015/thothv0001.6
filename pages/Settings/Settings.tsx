
import React, { useState, useEffect } from 'react';
import {
  Settings as SettingsIcon,
  Bell,
  Lock,
  Globe,
  Moon,
  ShieldCheck,
  UserCircle,
  Smartphone,
  CheckCircle2,
  ChevronRight,
  ShieldAlert,
  Image as ImageIcon,
  Upload,
  Trash2,
  Loader2,
  BellOff,
  EyeOff,
  AlertTriangle,
  KeyRound,
  Mail,
  Film
} from 'lucide-react';
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  linkWithCredential,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  updatePassword,
  verifyBeforeUpdateEmail,
} from 'firebase/auth';
import { toast } from 'sonner';
import { useTheme } from '../../contexts/ThemeContext';
import { useAuth } from '../../contexts/AuthContext';
import { StorageService } from '../../modules/storage/storage.service';
import AccountStoragePanel from './components/AccountStoragePanel';
import {
  ACCEPTED_ANIMATED_MEDIA_ATTR,
  MAX_ANIMATED_MEDIA_MB,
  MAX_SHORT_VIDEO_SECONDS,
  isGifUrl,
  isVideoUrl,
  validateAnimatedMediaFile,
  validateShortVideoDuration,
} from '../../modules/media/media.utils';
import { PushNotificationService } from '../../modules/notification/push.service';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  NOTIFICATION_CATEGORY_META,
  NotificationCategory,
  NotificationPreferences,
  PushDeviceRecord,
} from '../../modules/notification/push.utils';

const Settings: React.FC = () => {
  const { isDarkMode, toggleTheme, backgroundImage, setAppBackground } = useTheme();
  const { user } = useAuth();
  const [privacy, setPrivacy] = useState(false);
  const [lang, setLang] = useState('Português (BR)');
  const [isUploadingBg, setIsUploadingBg] = useState(false);

  // Estado real de Push PWA + Preferências + Dispositivos registrados
  const [pushEnv, setPushEnv] = useState(() => PushNotificationService.getEnvironmentStatus());
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(DEFAULT_NOTIFICATION_PREFERENCES);
  const [devices, setDevices] = useState<PushDeviceRecord[]>([]);
  const [loadingPush, setLoadingPush] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);

  // Acesso: E-mail & Senha (suporte a contas Google sem senha cadastrada + troca de senha/e-mail)
  const hasPasswordProvider = Boolean(
    user?.providerData?.some((p) => p.providerId === 'password')
  );
  const hasGoogleProvider = Boolean(
    user?.providerData?.some((p) => p.providerId === 'google.com')
  );
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [newEmailInput, setNewEmailInput] = useState('');
  const [savingCredentials, setSavingCredentials] = useState(false);

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.email) {
      toast.error('Conta sem e-mail vinculado.');
      return;
    }
    if (newPassword.length < 6) {
      toast.error('A senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('As senhas digitadas não conferem.');
      return;
    }

    setSavingCredentials(true);
    try {
      if (!hasPasswordProvider) {
        // Conta criada só com Google -> vincula credencial de E-mail + Senha
        const cred = EmailAuthProvider.credential(user.email, newPassword);
        try {
          await linkWithCredential(user, cred);
        } catch (err: any) {
          if (err?.code === 'auth/requires-recent-login' && hasGoogleProvider) {
            await reauthenticateWithPopup(user, new GoogleAuthProvider());
            await linkWithCredential(user, cred);
          } else {
            throw err;
          }
        }
        toast.success('Senha cadastrada com sucesso! Agora você pode entrar com Google ou E-mail e Senha.');
      } else {
        if (!currentPassword) {
          toast.error('Informe sua senha atual para alterá-la.');
          setSavingCredentials(false);
          return;
        }
        const currentCred = EmailAuthProvider.credential(user.email, currentPassword);
        await reauthenticateWithCredential(user, currentCred);
        await updatePassword(user, newPassword);
        toast.success('Senha atualizada com sucesso!');
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        toast.error('Senha atual incorreta.');
      } else if (code === 'auth/provider-already-linked') {
        toast.info('Esta conta já possui senha vinculada.');
      } else if (code === 'auth/requires-recent-login') {
        toast.error('Por segurança, saia e entre novamente antes de cadastrar/alterar a senha.');
      } else {
        toast.error('Não foi possível salvar a senha. Tente novamente.');
      }
    } finally {
      setSavingCredentials(false);
    }
  };

  const handleUpdateEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const cleanEmail = newEmailInput.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      toast.error('Informe um e-mail válido.');
      return;
    }
    if (cleanEmail === user.email?.toLowerCase()) {
      toast.info('Este já é o seu e-mail atual.');
      return;
    }

    setSavingCredentials(true);
    try {
      try {
        await verifyBeforeUpdateEmail(user, cleanEmail);
      } catch (err: any) {
        if (err?.code === 'auth/requires-recent-login') {
          if (hasGoogleProvider) {
            await reauthenticateWithPopup(user, new GoogleAuthProvider());
            await verifyBeforeUpdateEmail(user, cleanEmail);
          } else if (currentPassword && user.email) {
            await reauthenticateWithCredential(
              user,
              EmailAuthProvider.credential(user.email, currentPassword)
            );
            await verifyBeforeUpdateEmail(user, cleanEmail);
          } else {
            throw err;
          }
        } else {
          throw err;
        }
      }
      toast.success(`Link de confirmação enviado para ${cleanEmail}. Confirme no seu e-mail para concluir a troca.`);
      setNewEmailInput('');
    } catch (err: any) {
      if (err?.code === 'auth/email-already-in-use') {
        toast.error('Este e-mail já está em uso por outra conta.');
      } else if (err?.code === 'auth/requires-recent-login') {
        toast.error('Informe sua senha atual ou faça login recente para alterar o e-mail.');
      } else {
        toast.error('Não foi possível solicitar a alteração de e-mail.');
      }
    } finally {
      setSavingCredentials(false);
    }
  };
  const currentDeviceId = PushNotificationService.getCurrentDeviceId();
  const isCurrentDeviceRegistered = devices.some((d) => d.deviceId === currentDeviceId && d.active);

  const loadPushState = async () => {
    if (!user?.uid) return;
    setPushEnv(PushNotificationService.getEnvironmentStatus());
    try {
      const [prefs, devs] = await Promise.all([
        PushNotificationService.getUserPreferences(user.uid),
        PushNotificationService.listUserDevices(user.uid),
      ]);
      setNotifPrefs(prefs);
      setDevices(devs);
    } catch {
      // silencioso
    }
  };

  useEffect(() => {
    loadPushState();
  }, [user?.uid]);

  const handleEnablePush = async () => {
    if (!user?.uid) return;
    setLoadingPush(true);
    try {
      const res = await PushNotificationService.enablePushOnThisDevice(user.uid);
      setPushEnv(PushNotificationService.getEnvironmentStatus());
      if (res.ok) {
        toast.success(res.message);
        await loadPushState();
      } else {
        toast.error(res.message);
      }
    } finally {
      setLoadingPush(false);
    }
  };

  const handleDisablePushThisDevice = async () => {
    if (!user?.uid) return;
    setLoadingPush(true);
    try {
      await PushNotificationService.unlinkCurrentDevice(user.uid);
      toast.info('Notificações push desativadas neste dispositivo.');
      await loadPushState();
    } finally {
      setLoadingPush(false);
    }
  };

  const handleUpdatePrefs = async (next: NotificationPreferences) => {
    if (!user?.uid) return;
    setNotifPrefs(next);
    setSavingPrefs(true);
    try {
      await PushNotificationService.saveUserPreferences(user.uid, next);
      toast.success('Preferências de notificação salvas.');
    } catch {
      toast.error('Não foi possível salvar preferências.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleRemoveDevice = async (deviceId: string) => {
    if (!user?.uid) return;
    try {
      await PushNotificationService.removeUserDevice(user.uid, deviceId);
      setDevices((prev) => prev.filter((d) => d.deviceId !== deviceId));
      toast.success('Dispositivo desvinculado.');
    } catch {
      toast.error('Erro ao remover dispositivo.');
    }
  };

  const handleBgUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    const fileCheck = validateAnimatedMediaFile(file);
    if (!fileCheck.ok) {
      toast.error(fileCheck.error);
      e.target.value = '';
      return;
    }

    const durationCheck = await validateShortVideoDuration(file);
    if (!durationCheck.ok) {
      toast.error(durationCheck.error || 'Vídeo muito longo.');
      e.target.value = '';
      return;
    }

    setIsUploadingBg(true);
    try {
      const timestamp = Date.now();
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const url = await StorageService.uploadFile(`users/${user.uid}/backgrounds/${timestamp}_${safeName}`, file);
      setAppBackground(url);
      toast.success(
        file.type.startsWith('video/')
          ? 'Vídeo animado aplicado como plano de fundo!'
          : 'Plano de fundo atualizado!'
      );
    } catch (error) {
      console.error("Erro ao atualizar background:", error);
      toast.error("Não foi possível enviar a mídia. Tente novamente.");
    } finally {
      setIsUploadingBg(false);
      e.target.value = '';
    }
  };

  // Componente de Toggle customizado com design Thoth
  const Toggle = ({ active, onToggle }: { active: boolean, onToggle: () => void }) => (
    <button
      onClick={onToggle}
      className={`w-12 h-6 rounded-full relative transition-all duration-300 ${active ? 'bg-[#006c55] shadow-lg shadow-[#006c55]/20' : 'bg-slate-200 dark:bg-slate-700'}`}
    >
      <div className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow-md transition-all duration-300 ${active ? 'left-7' : 'left-1'}`}></div>
    </button>
  );

  return (
    <div className="flex flex-col gap-6 pb-20 animate-in fade-in duration-500">
      <div className="thoth-page-header hidden lg:block">
        <h1 className="text-[28px] font-black text-slate-900 dark:text-white tracking-tight leading-tight uppercase">Configurações</h1>
        <p className="text-slate-500 text-xs uppercase font-bold tracking-widest">Painel de Controle e Preferências</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

        {/* Coluna de Categorias Principal */}
        <div className="lg:col-span-8 space-y-6">

          {/* Seção: Interface e Visual */}
          <div className="glass-panel rounded-2xl p-6 bg-white/70 dark:bg-slate-900/50 border border-white/40 dark:border-white/5 shadow-xl">
            <h3 className="text-[10px] font-black uppercase text-slate-400 tracking-[0.2em] mb-6 flex items-center gap-2">
              <UserCircle size={14} className="text-[#006c55]" /> Experiência de Usuário
            </h3>

            <div className="space-y-3">
              {/* MODO ESCURO */}
              <div className="flex items-center justify-between p-4 bg-white/50 dark:bg-slate-800/40 border border-white dark:border-white/5 rounded-2xl hover:bg-white dark:hover:bg-slate-800 transition-all shadow-sm">
                <div className="flex items-center gap-4">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-sm transition-colors ${isDarkMode ? 'bg-[#d9f1a2] text-[#006c55]' : 'bg-slate-100 text-slate-400'}`}>
                    <Moon size={18} fill={isDarkMode ? "currentColor" : "none"} />
                  </div>
                  <div>
                    <p className="text-[13px] font-black text-slate-800 dark:text-slate-100">Interface Dark</p>
                    <p className="text-[11px] text-slate-400 font-bold uppercase tracking-tighter">Otimizado para baixa luminosidade</p>
                  </div>
                </div>
                <Toggle active={isDarkMode} onToggle={toggleTheme} />
              </div>

              {/* BACKGROUND CUSTOMIZADO */}
              <div className="flex flex-col p-4 bg-white/50 dark:bg-slate-800/40 border border-white dark:border-white/5 rounded-2xl transition-all shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-slate-100 dark:bg-slate-800 rounded-xl flex items-center justify-center text-slate-400 shadow-sm">
                      {backgroundImage && isVideoUrl(backgroundImage) ? <Film size={18} className="text-[#006c55]" /> : <ImageIcon size={18} />}
                    </div>
                    <div>
                      <p className="text-[13px] font-black text-slate-800 dark:text-slate-100">Plano de Fundo</p>
                      <p className="text-[11px] text-slate-400 font-bold uppercase tracking-tighter">
                        Imagens, GIFs ou vídeos curtos (até {MAX_SHORT_VIDEO_SECONDS}s / {MAX_ANIMATED_MEDIA_MB}MB)
                      </p>
                    </div>
                  </div>
                  {backgroundImage && (
                    <button onClick={() => setAppBackground(null)} className="text-red-500 hover:text-red-700 bg-red-50 dark:bg-red-900/20 p-2 rounded-lg transition-colors" title="Restaurar padrão">
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>

                <div className="w-full space-y-2.5">
                  <label className={`flex items-center justify-center gap-2 w-full py-3 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl cursor-pointer hover:border-[#006c55] hover:bg-slate-50 dark:hover:bg-slate-800 transition-all group ${isUploadingBg ? 'opacity-50 pointer-events-none' : ''}`}>
                    {isUploadingBg ? (
                      <>
                        <Loader2 size={16} className="animate-spin text-[#006c55]" />
                        <span className="text-[11px] font-bold text-slate-500">Enviando mídia...</span>
                      </>
                    ) : (
                      <>
                        <Upload size={16} className="text-slate-400 group-hover:text-[#006c55] transition-colors" />
                        <span className="text-[11px] font-bold text-slate-500 group-hover:text-[#006c55] transition-colors">Carregar Imagem, GIF ou Vídeo Curto</span>
                        <input type="file" accept={ACCEPTED_ANIMATED_MEDIA_ATTR} className="hidden" onChange={handleBgUpload} />
                      </>
                    )}
                  </label>
                  {backgroundImage && (
                    <div className="space-y-1.5">
                      <div className="relative h-20 w-full rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 bg-slate-900/10">
                        {isVideoUrl(backgroundImage) ? (
                          <video
                            src={backgroundImage}
                            autoPlay
                            loop
                            muted
                            playsInline
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <img
                            src={backgroundImage}
                            alt="Prévia do plano de fundo"
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <p className="text-[9px] text-[#006c55] font-black uppercase tracking-widest text-center flex items-center justify-center gap-1">
                        <CheckCircle2 size={10} />{' '}
                        {isVideoUrl(backgroundImage)
                          ? 'Vídeo animado ativo'
                          : isGifUrl(backgroundImage)
                            ? 'GIF animado ativo'
                            : 'Imagem personalizada ativa'}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* IDIOMA */}
              <div className="flex items-center justify-between p-4 bg-white/50 dark:bg-slate-800/40 border border-white dark:border-white/5 rounded-2xl hover:bg-white dark:hover:bg-slate-800 transition-all shadow-sm">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 bg-slate-100 dark:bg-slate-800 rounded-xl flex items-center justify-center text-slate-400 shadow-sm"><Globe size={18} /></div>
                  <div>
                    <p className="text-[13px] font-black text-slate-800 dark:text-slate-100">Idioma do Ecossistema</p>
                    <p className="text-[11px] text-slate-400 font-bold uppercase tracking-tighter">Sincronização Global Thoth</p>
                  </div>
                </div>
                <select
                  value={lang}
                  onChange={(e) => setLang(e.target.value)}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-1.5 text-[11px] font-black uppercase tracking-widest text-[#006c55] focus:outline-none focus:ring-2 focus:ring-[#006c55]/20 cursor-pointer shadow-sm"
                >
                  <option>Português (BR)</option>
                  <option>English (US)</option>
                  <option>Español</option>
                </select>
              </div>
            </div>
          </div>

          {/* Seção: Armazenamento da Conta (Visão nativa estilo iOS/Android + SaaS-ready) */}
          <AccountStoragePanel />

          {/* Seção: Segurança */}
          <div className="glass-panel rounded-2xl p-6 bg-white/70 dark:bg-slate-900/50 border border-white/40 dark:border-white/5 shadow-xl">
            <h3 className="text-[10px] font-black uppercase text-slate-400 tracking-[0.2em] mb-6 flex items-center gap-2">
              <ShieldCheck size={14} className="text-[#006c55]" /> Segurança & Privacidade
            </h3>

            <div className="space-y-3">
              {/* CENTRAL REAL DE NOTIFICAÇÕES PUSH PWA & PREFERÊNCIAS */}
              <div className="p-4 bg-white/60 dark:bg-slate-800/40 border border-white dark:border-white/5 rounded-2xl space-y-4 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-sm ${isCurrentDeviceRegistered ? 'bg-[#006c55]/15 text-[#006c55] dark:text-emerald-400' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}`}>
                      {isCurrentDeviceRegistered ? <Bell size={18} /> : <BellOff size={18} />}
                    </div>
                    <div>
                      <p className="text-[13px] font-black text-slate-800 dark:text-slate-100">Notificações Push (PWA / FCM)</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                        {isCurrentDeviceRegistered
                          ? 'Este dispositivo está registrado para receber alertas de chat, avisos e lembretes.'
                          : pushEnv.reason === 'ios_needs_pwa_install'
                          ? 'No iOS, instale o THOTH na Tela de Início para habilitar push.'
                          : !pushEnv.supported
                          ? 'Navegador sem suporte a Web Push (a central in-app continua ativa).'
                          : pushEnv.permission === 'denied'
                          ? 'Permissão bloqueada no navegador. Reative nas configurações do site.'
                          : 'Ative para receber mensagens do chat, avisos e lembretes fora do app.'}
                      </p>
                    </div>
                  </div>

                  {pushEnv.supported && pushEnv.permission !== 'denied' && (
                    isCurrentDeviceRegistered ? (
                      <button
                        type="button"
                        disabled={loadingPush}
                        onClick={handleDisablePushThisDevice}
                        className="h-9 px-3.5 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 shrink-0 inline-flex items-center gap-1.5"
                      >
                        {loadingPush && <Loader2 size={13} className="animate-spin" />}
                        Desativar neste dispositivo
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={loadingPush}
                        onClick={handleEnablePush}
                        className="h-9 px-4 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-bold shrink-0 inline-flex items-center gap-1.5 shadow-sm"
                      >
                        {loadingPush ? <Loader2 size={13} className="animate-spin" /> : <Bell size={13} />}
                        Ativar neste dispositivo
                      </button>
                    )
                  )}
                </div>

                {pushEnv.permission === 'denied' && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700/40 text-[11px] text-amber-800 dark:text-amber-200 flex items-start gap-2">
                    <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                    <span>
                      A permissão de notificações foi negada neste navegador. Clique no ícone de cadeado/ajustes ao lado do endereço do site, altere <strong>Notificações</strong> para <strong>Permitir</strong> e recarregue a página.
                    </span>
                  </div>
                )}

                {/* Preferência de privacidade na tela bloqueada */}
                <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200/70 dark:border-white/10">
                  <div className="flex items-center gap-3">
                    <EyeOff size={16} className="text-slate-400 shrink-0" />
                    <div>
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100">Prévia de conteúdo sensível no push</p>
                      <p className="text-[10.5px] text-slate-500">
                        Desativado por padrão para não exibir o texto de mensagens privadas na tela bloqueada.
                      </p>
                    </div>
                  </div>
                  <Toggle
                    active={notifPrefs.showSensitivePreview}
                    onToggle={() =>
                      handleUpdatePrefs({
                        ...notifPrefs,
                        showSensitivePreview: !notifPrefs.showSensitivePreview,
                      })
                    }
                  />
                </div>

                {/* Categorias reais implementadas */}
                <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                      Categorias de Push
                    </span>
                    {savingPrefs && <Loader2 size={12} className="animate-spin text-[#006c55]" />}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(Object.keys(NOTIFICATION_CATEGORY_META) as NotificationCategory[]).map((cat) => (
                      <label
                        key={cat}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/70 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-100 block truncate">
                            {NOTIFICATION_CATEGORY_META[cat].label}
                          </span>
                          <span className="text-[10px] text-slate-500 block truncate">
                            {NOTIFICATION_CATEGORY_META[cat].description}
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          checked={notifPrefs.categories[cat] !== false}
                          onChange={(e) =>
                            handleUpdatePrefs({
                              ...notifPrefs,
                              categories: {
                                ...notifPrefs.categories,
                                [cat]: e.target.checked,
                              },
                            })
                          }
                          className="rounded accent-[#006c55] shrink-0"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                {/* Dispositivos registrados (sem expor token bruto) */}
                {devices.length > 0 && (
                  <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 space-y-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Smartphone size={11} /> Instalações Notificáveis ({devices.length})
                    </span>
                    <div className="space-y-1.5">
                      {devices.map((dev) => (
                        <div
                          key={dev.deviceId}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/70 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-slate-800 dark:text-slate-100 truncate">
                              {dev.label}
                              {dev.deviceId === currentDeviceId && (
                                <span className="ml-1.5 text-[9.5px] font-bold px-1.5 py-0.5 rounded-full bg-[#006c55]/10 text-[#006c55] dark:text-emerald-400">
                                  Este dispositivo
                                </span>
                              )}
                            </p>
                            <p className="text-[10px] text-slate-400 font-mono">
                              ID mascarado: {dev.tokenFingerprint}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveDevice(dev.deviceId)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/20"
                            title="Revogar notificações neste dispositivo"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* ACESSO: E-MAIL & SENHA (permite cadastrar senha em contas Google + editar e-mail/senha) */}
              <div className="p-4 bg-white/60 dark:bg-slate-800/40 border border-white dark:border-white/5 rounded-2xl space-y-4 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-[#006c55]/12 text-[#006c55] dark:text-emerald-400 flex items-center justify-center shadow-sm">
                      <KeyRound size={18} />
                    </div>
                    <div>
                      <p className="text-[13px] font-black text-slate-800 dark:text-slate-100">
                        {hasPasswordProvider ? 'E-mail e Senha de Acesso' : 'Cadastrar Senha de Acesso'}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                        E-mail atual: <strong className="text-slate-700 dark:text-slate-200">{user?.email || '—'}</strong>
                        {' · '}
                        {hasPasswordProvider
                          ? 'Login por E-mail e Senha ativo'
                          : hasGoogleProvider
                          ? 'Conta vinculada apenas ao Google (sem senha ainda)'
                          : 'Defina uma senha para entrar com e-mail e senha'}
                      </p>
                    </div>
                  </div>
                </div>

                <form onSubmit={handleSavePassword} className="space-y-2.5 pt-2 border-t border-slate-200/70 dark:border-white/10">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                    {hasPasswordProvider ? 'Alterar senha atual' : 'Criar senha para entrar também com E-mail e Senha'}
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {hasPasswordProvider && (
                      <input
                        type="password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Senha atual"
                        className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                      />
                    )}
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Nova senha (mín. 6 caracteres)"
                      className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                    />
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Confirmar nova senha"
                      className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingCredentials || !newPassword}
                      className="h-9 px-4 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {savingCredentials && <Loader2 size={13} className="animate-spin" />}
                      {hasPasswordProvider ? 'Atualizar Senha' : 'Cadastrar Senha'}
                    </button>
                  </div>
                </form>

                <form onSubmit={handleUpdateEmail} className="space-y-2.5 pt-2 border-t border-slate-200/70 dark:border-white/10">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Mail size={11} /> Alterar E-mail da Conta
                  </span>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="email"
                      value={newEmailInput}
                      onChange={(e) => setNewEmailInput(e.target.value)}
                      placeholder="Digite o novo e-mail..."
                      className="flex-1 h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="submit"
                      disabled={savingCredentials || !newEmailInput.trim()}
                      className="h-9 px-4 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 disabled:opacity-50 shrink-0"
                    >
                      Enviar confirmação de troca
                    </button>
                  </div>
                </form>
              </div>

              {/* PRIVACIDADE */}
              <div className="flex items-center justify-between p-4 bg-white/50 dark:bg-slate-800/40 border border-white dark:border-white/5 rounded-2xl transition-all shadow-sm">
                <div className="flex items-center gap-4">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-sm ${privacy ? 'bg-amber-50 text-amber-500' : 'bg-slate-100 text-slate-400'}`}>
                    <Lock size={18} />
                  </div>
                  <div>
                    <p className="text-[13px] font-black text-slate-800 dark:text-slate-100">Modo de Perfil Invisível</p>
                    <p className="text-[11px] text-slate-400 font-bold uppercase tracking-tighter">Esconder status online e mural</p>
                  </div>
                </div>
                <Toggle active={privacy} onToggle={() => setPrivacy(!privacy)} />
              </div>
            </div>
          </div>
        </div>

        {/* Coluna Lateral: Status e Infos */}
        <div className="lg:col-span-4 space-y-6">
          {/* Status da Assinatura */}
          <div className="glass-panel rounded-2xl p-6 bg-slate-900 text-white shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-[#006c55]/30 rounded-full blur-[60px] pointer-events-none"></div>
            <h3 className="text-[10px] font-black uppercase text-slate-500 tracking-[0.2em] mb-4 relative z-10">Licenciamento</h3>
            <div className="flex items-center gap-4 mb-6 relative z-10">
              <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center border border-white/10">
                <Smartphone size={24} className="text-[#d9f1a2]" />
              </div>
              <div>
                <p className="text-sm font-black">Thoth Creative Pro</p>
                <p className="text-[10px] font-bold text-emerald-400 uppercase tracking-tighter flex items-center gap-1">
                  <CheckCircle2 size={10} /> Ativo via TICS ID
                </p>
              </div>
            </div>
            <button className="w-full py-3.5 bg-[#006c55] hover:bg-emerald-600 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all shadow-lg shadow-black/20 flex items-center justify-center gap-2">
              Gerenciar Plano <ChevronRight size={14} />
            </button>
          </div>

          {/* Versão e Legal */}
          <div className="glass-panel rounded-2xl p-6 bg-white/70 dark:bg-slate-900/50 border border-white/40 dark:border-white/5 shadow-xl">
            <div className="flex flex-col items-center text-center">
              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-4">Build 2.4.0 • Protocolo Neural 1.2</p>
              <div className="flex items-center justify-center gap-4 w-full pt-4 border-t border-slate-100 dark:border-white/5">
                <button className="text-[9px] font-black text-[#006c55] uppercase tracking-widest hover:underline">Políticas</button>
                <div className="w-1.5 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full"></div>
                <button className="text-[9px] font-black text-[#006c55] uppercase tracking-widest hover:underline">Termos</button>
              </div>
              <div className="mt-6 flex items-center gap-2 px-3 py-1.5 bg-red-50 dark:bg-red-900/10 rounded-lg text-red-500 border border-red-100 dark:border-red-900/20">
                <ShieldAlert size={12} />
                <span className="text-[8px] font-black uppercase tracking-widest">Sair de Todas as Sessões</span>
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};

export default Settings;
