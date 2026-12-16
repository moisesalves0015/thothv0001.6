import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Mail,
  Lock,
  User,
  ArrowRight,
  Loader2,
  AlertCircle,
  Building2,
  Check,
  ChevronLeft,
  AtSign,
  Phone,
  Eye,
  EyeOff,
  CheckCircle2,
} from 'lucide-react';
import { AuthService } from '../../modules/auth/auth.service';
import { UserService } from '../../modules/user/user.service';
import { useSystemConfig } from '../../contexts/SystemConfigContext';
import { AcademicCatalogService } from '../../modules/academic/academic-catalog.service';
import {
  AcademicCatalogConfig,
  DEFAULT_ACADEMIC_CATALOG,
  getActiveUniversities,
} from '../../modules/academic/academic-catalog.utils';

const Signup: React.FC = () => {
  const { config: systemConfig } = useSystemConfig();
  const [catalog, setCatalog] = useState<AcademicCatalogConfig>(DEFAULT_ACADEMIC_CATALOG);
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Form Data
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [university, setUniversity] = useState(DEFAULT_ACADEMIC_CATALOG.universities[0].name);

  // Validation States
  const [isCheckingUser, setIsCheckingUser] = useState(false);
  const [isUserAvailable, setIsUserAvailable] = useState<boolean | null>(null);
  const [isCheckingEmail, setIsCheckingEmail] = useState(false);
  const [isEmailAvailable, setIsEmailAvailable] = useState<boolean | null>(null);
  const [isCheckingPhone, setIsCheckingPhone] = useState(false);
  const [isPhoneAvailable, setIsPhoneAvailable] = useState<boolean | null>(null);

  const navigate = useNavigate();

  useEffect(() => {
    const unsub = AcademicCatalogService.subscribeCatalog((data) => {
      setCatalog(data);
      const activeUnivs = getActiveUniversities(data);
      if (activeUnivs.length > 0) {
        setUniversity((prev) =>
          activeUnivs.some((u) => u.name === prev) ? prev : activeUnivs[0].name
        );
      }
    });
    return () => unsub();
  }, []);

  const activeUniversities = useMemo(() => getActiveUniversities(catalog), [catalog]);

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    const capitalized = val.replace(/(?:^|\s)\S/g, (a) => a.toUpperCase());
    setFullName(capitalized);
  };

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let val = e.target.value.replace(/\D/g, '');
    if (val.length > 11) val = val.substring(0, 11);
    if (val.length > 10) {
      val = val.replace(/^(\d{2})(\d{5})(\d{4})/, '($1) $2-$3');
    } else if (val.length > 6) {
      val = val.replace(/^(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3');
    } else if (val.length > 2) {
      val = val.replace(/^(\d{2})(\d{0,5})/, '($1) $2');
    }
    setPhoneNumber(val);
  };

  useEffect(() => {
    const checkPhone = async () => {
      const cleanPhone = phoneNumber.replace(/\D/g, '');
      if (cleanPhone.length < 10) {
        setIsPhoneAvailable(null);
        return;
      }
      setIsCheckingPhone(true);
      try {
        const available = await UserService.checkPhoneAvailability(cleanPhone);
        setIsPhoneAvailable(available);
      } catch (err) {
        console.error(err);
      } finally {
        setIsCheckingPhone(false);
      }
    };
    const t = setTimeout(() => {
      if (step === 2 && phoneNumber) checkPhone();
    }, 550);
    return () => clearTimeout(t);
  }, [phoneNumber, step]);

  useEffect(() => {
    const checkEmail = async () => {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setIsEmailAvailable(null);
        return;
      }
      setIsCheckingEmail(true);
      try {
        const available = await UserService.checkEmailAvailability(email);
        setIsEmailAvailable(available);
      } catch (err) {
        console.error(err);
      } finally {
        setIsCheckingEmail(false);
      }
    };
    const t = setTimeout(() => {
      if (step === 1 && email) checkEmail();
    }, 550);
    return () => clearTimeout(t);
  }, [email, step]);

  useEffect(() => {
    const checkUsername = async () => {
      if (username.length < 3) {
        setIsUserAvailable(null);
        return;
      }
      setIsCheckingUser(true);
      try {
        const available = await UserService.checkUsernameAvailability(username);
        setIsUserAvailable(available);
      } catch (err) {
        console.error(err);
      } finally {
        setIsCheckingUser(false);
      }
    };
    const t = setTimeout(() => {
      if (step === 2 && username) checkUsername();
    }, 450);
    return () => clearTimeout(t);
  }, [username, step]);

  const validatePassword = (pass: string) => {
    const hasNumber = /\d/.test(pass);
    const hasSpecial = /[!@#$%^&*(),.?":{}|<>_\-+=]/.test(pass);
    const hasLength = pass.length >= 6;
    return { hasNumber, hasSpecial, hasLength, isValid: hasNumber && hasSpecial && hasLength };
  };

  const pwdCheck = validatePassword(password);

  const handleNextStep = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (step === 1) {
      if (!email.trim() || !pwdCheck.isValid) {
        setError('Preencha um e-mail válido e atenda aos requisitos da senha.');
        return;
      }
      if (!systemConfig.featureFlags.allowNewSignups) {
        setError('Novos cadastros estão temporariamente pausados pela administração.');
        return;
      }
      const allowedDomains = systemConfig.moderation?.allowedEmailDomains || [];
      if (allowedDomains.length > 0) {
        const emailDomain = email.trim().split('@')[1]?.toLowerCase() || '';
        const isDomainAllowed = allowedDomains.some(
          (d) => emailDomain === d.toLowerCase() || emailDomain.endsWith(`.${d.toLowerCase()}`)
        );
        if (!isDomainAllowed) {
          setError(`Cadastro restrito aos domínios: ${allowedDomains.join(', ')}`);
          return;
        }
      }
      if (isEmailAvailable === false) {
        setError('Este e-mail já está cadastrado.');
        return;
      }
      setStep(2);
    } else if (step === 2) {
      const cleanPhone = phoneNumber.replace(/\D/g, '');
      if (!fullName.trim() || username.trim().length < 3 || cleanPhone.length < 10) {
        setError('Preencha nome completo, @usuário (mín. 3 letras) e telefone válido.');
        return;
      }
      if (isUserAvailable === false) {
        setError('Este @usuário já está em uso.');
        return;
      }
      if (isPhoneAvailable === false) {
        setError('Este telefone já está cadastrado.');
        return;
      }
      setStep(3);
    }
  };

  const handleFinalSubmit = async () => {
    if (!systemConfig.featureFlags.allowNewSignups) {
      setError('Novos cadastros estão temporariamente pausados pela administração.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const firebaseUser = await AuthService.register(fullName.trim(), email.trim(), password);
      await UserService.createCompleteProfile({
        uid: firebaseUser.uid,
        email: email.trim(),
        fullName: fullName.trim(),
        username: username.trim().toLowerCase(),
        phoneNumber: phoneNumber.trim(),
        university,
      });
      navigate('/onboarding');
    } catch (err) {
      const signupErr = err as { code?: string; message?: string };
      console.error('Signup error:', signupErr);
      if (signupErr.code === 'auth/email-already-in-use') {
        setError('Este e-mail já está sendo utilizado.');
        setStep(1);
      } else if (signupErr.message && signupErr.message.includes('nome de usuário')) {
        setError(signupErr.message);
        setStep(2);
      } else if (signupErr.code === 'permission-denied') {
        setError('Permissão insuficiente ao finalizar cadastro. Tente novamente.');
      } else {
        setError(signupErr.message || 'Falha ao cadastrar. Tente novamente.');
      }
    } finally {
      setLoading(false);
    }
  };

  const stepTitles = [
    { title: 'Crie sua conta', subtitle: 'Comece com seu e-mail e uma senha segura.' },
    { title: 'Sua identidade', subtitle: 'Como seus colegas vão encontrar você na rede.' },
    { title: 'Sua universidade', subtitle: 'Confirme sua instituição para personalizar o Thoth.' },
  ];

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 bg-gradient-to-br from-slate-100 via-emerald-50/30 to-slate-100 dark:from-slate-950 dark:via-emerald-950/20 dark:to-slate-950">
      <div className="w-full max-w-[460px] liquid-glass rounded-[28px] p-6 sm:p-9 shadow-2xl border border-white/60 dark:border-white/10 animate-in fade-in zoom-in-95 duration-500">
        {/* Topo */}
        <div className="flex items-center justify-between mb-6">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => { setError(''); setStep((s) => s - 1); }}
              className="w-9 h-9 rounded-xl bg-white/80 dark:bg-slate-800 border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-[#006c55]"
              aria-label="Voltar etapa"
            >
              <ChevronLeft size={18} />
            </button>
          ) : (
            <div className="w-9" />
          )}

          <div className="text-center">
            <div className="text-[30px] font-black text-[#006c55] dark:text-emerald-400 tracking-[-0.06em] leading-none">
              thoth
            </div>
            <p className="text-[9.5px] uppercase tracking-[0.22em] font-semibold text-slate-400 mt-1">
              etapa {step} de 3
            </p>
          </div>

          <div className="w-9" />
        </div>

        {/* Barra de progresso */}
        <div className="grid grid-cols-3 gap-1.5 mb-6">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                idx <= step ? 'bg-[#006c55] dark:bg-emerald-400' : 'bg-slate-200 dark:bg-slate-800'
              }`}
            />
          ))}
        </div>

        <div className="text-center mb-6">
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white tracking-[-0.02em]">
            {stepTitles[step - 1].title}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {stepTitles[step - 1].subtitle}
          </p>
        </div>

        {error && (
          <div className="mb-5 p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-800/60 flex items-start gap-2.5">
            <AlertCircle className="text-rose-500 shrink-0 mt-0.5" size={16} />
            <p className="text-rose-700 dark:text-rose-300 text-xs font-medium leading-snug">{error}</p>
          </div>
        )}

        <form onSubmit={step < 3 ? handleNextStep : (e) => { e.preventDefault(); handleFinalSubmit(); }} className="space-y-4">
          {/* PASSO 1 */}
          {step === 1 && (
            <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 ml-1">
                  E-mail
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seu.email@uerj.br"
                    className="w-full h-12 pl-11 pr-10 bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 rounded-2xl text-[16px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#006c55] focus:ring-4 focus:ring-[#006c55]/10"
                  />
                  <div className="absolute right-3.5 top-1/2 -translate-y-1/2">
                    {isCheckingEmail ? (
                      <Loader2 size={15} className="animate-spin text-slate-400" />
                    ) : isEmailAvailable === true ? (
                      <CheckCircle2 size={16} className="text-emerald-500" />
                    ) : isEmailAvailable === false ? (
                      <AlertCircle size={16} className="text-rose-500" />
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 ml-1">
                  Senha
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Crie uma senha forte"
                    className="w-full h-12 pl-11 pr-11 bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 rounded-2xl text-[16px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#006c55] focus:ring-4 focus:ring-[#006c55]/10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>

                {/* Requisitos visuais da senha */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {[
                    { ok: pwdCheck.hasLength, label: '6+ caracteres' },
                    { ok: pwdCheck.hasNumber, label: '1 número' },
                    { ok: pwdCheck.hasSpecial, label: '1 símbolo (!@#)' },
                  ].map((req) => (
                    <span
                      key={req.label}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                        req.ok
                          ? 'bg-emerald-500/15 text-[#006c55] dark:text-emerald-300'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                      }`}
                    >
                      <Check size={10} /> {req.label}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* PASSO 2 */}
          {step === 2 && (
            <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 ml-1">
                  Nome Completo
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={handleNameChange}
                    placeholder="Seu nome completo"
                    className="w-full h-12 pl-11 pr-4 bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 rounded-2xl text-[16px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#006c55] focus:ring-4 focus:ring-[#006c55]/10"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 ml-1">
                  Nome de Usuário (@)
                </label>
                <div className="relative">
                  <AtSign className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, ''))}
                    placeholder="seunome"
                    className="w-full h-12 pl-11 pr-10 bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 rounded-2xl text-[16px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#006c55] focus:ring-4 focus:ring-[#006c55]/10"
                  />
                  <div className="absolute right-3.5 top-1/2 -translate-y-1/2">
                    {isCheckingUser ? (
                      <Loader2 size={15} className="animate-spin text-slate-400" />
                    ) : isUserAvailable === true ? (
                      <CheckCircle2 size={16} className="text-emerald-500" />
                    ) : isUserAvailable === false ? (
                      <AlertCircle size={16} className="text-rose-500" />
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 ml-1">
                  WhatsApp / Telefone
                </label>
                <div className="relative">
                  <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
                  <input
                    type="tel"
                    required
                    value={phoneNumber}
                    onChange={handlePhoneChange}
                    placeholder="(21) 99999-9999"
                    className="w-full h-12 pl-11 pr-10 bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 rounded-2xl text-[16px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#006c55] focus:ring-4 focus:ring-[#006c55]/10"
                  />
                  <div className="absolute right-3.5 top-1/2 -translate-y-1/2">
                    {isCheckingPhone ? (
                      <Loader2 size={15} className="animate-spin text-slate-400" />
                    ) : isPhoneAvailable === true ? (
                      <CheckCircle2 size={16} className="text-emerald-500" />
                    ) : isPhoneAvailable === false ? (
                      <AlertCircle size={16} className="text-rose-500" />
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* PASSO 3: UNIVERSIDADE (puxada do Catálogo Acadêmico no Firestore — UERJ ativa) */}
          {step === 3 && (
            <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
              <div className="space-y-2">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 ml-1">
                  Instituição de Ensino
                </label>
                <div className="space-y-2">
                  {activeUniversities.map((u) => {
                    const selected = university === u.name;
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => setUniversity(u.name)}
                        className={`w-full p-4 rounded-2xl border text-left flex items-center gap-3.5 transition-all ${
                          selected
                            ? 'bg-[#006c55]/10 dark:bg-emerald-500/15 border-[#006c55] ring-1 ring-[#006c55]'
                            : 'bg-white/75 dark:bg-slate-900/60 border-slate-200/80 dark:border-white/10 hover:border-slate-300'
                        }`}
                      >
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            selected
                              ? 'bg-[#006c55] text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                          }`}
                        >
                          <Building2 size={18} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#006c55] dark:text-emerald-400">
                            {u.acronym}
                          </span>
                          <p className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                            {u.name}
                          </p>
                        </div>
                        {selected && <CheckCircle2 size={18} className="text-[#006c55] dark:text-emerald-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-12 mt-2 bg-[#006c55] hover:bg-[#005845] text-white rounded-2xl font-semibold text-sm shadow-lg shadow-[#006c55]/25 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="animate-spin" size={18} />
            ) : step < 3 ? (
              <>
                Continuar <ArrowRight size={17} />
              </>
            ) : (
              <>
                Criar conta e personalizar <ArrowRight size={17} />
              </>
            )}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-200/60 dark:border-white/10 text-center">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Já possui conta?{' '}
            <Link to="/login" className="font-semibold text-[#006c55] dark:text-emerald-400 hover:underline">
              Fazer login
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Signup;
