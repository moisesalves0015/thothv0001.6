import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Camera,
  Check,
  Loader2,
  ArrowRight,
  ArrowLeft,
  School,
  GraduationCap,
  Building2,
  UserCircle,
  Search,
  Plus,
  X,
  BookOpen,
  Award,
} from 'lucide-react';
import { updateProfile } from 'firebase/auth';
import { toast } from 'sonner';
import { useAuth } from '../../contexts/AuthContext';
import { StorageService } from '../../modules/storage/storage.service';
import { UserService } from '../../modules/user/user.service';
import { resolveUserAvatar } from '../../modules/user/avatar.utils';
import { AcademicCatalogService } from '../../modules/academic/academic-catalog.service';
import {
  AcademicCatalogConfig,
  DEFAULT_ACADEMIC_CATALOG,
  getActiveCourses,
  getInterestsForCourse,
} from '../../modules/academic/academic-catalog.utils';

const ROLES = [
  {
    id: 'Estudante',
    label: 'Estudante',
    icon: GraduationCap,
    description: 'Troco materiais, acompanho disciplinas e participo de eventos.',
  },
  {
    id: 'Professor',
    label: 'Professor',
    icon: School,
    description: 'Organizo turmas, publico avisos e oriento estudantes.',
  },
  {
    id: 'Entidade',
    label: 'Entidade / Liga',
    icon: Building2,
    description: 'Divulgo eventos, projetos e emito certificados acadêmicos.',
  },
  {
    id: 'Outro',
    label: 'Visitante / Outro',
    icon: UserCircle,
    description: 'Acompanho a comunidade e conteúdos da universidade.',
  },
];

const MAX_INTERESTS = 8;

const Onboarding: React.FC = () => {
  const { user, userProfile, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [catalog, setCatalog] = useState<AcademicCatalogConfig>(DEFAULT_ACADEMIC_CATALOG);
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);

  const [role, setRole] = useState('Estudante');
  const [course, setCourse] = useState('');
  const [searchCourse, setSearchCourse] = useState('');
  const [interests, setInterests] = useState<string[]>([]);
  const [customInterest, setCustomInterest] = useState('');
  const [certificateName, setCertificateName] = useState(
    userProfile?.fullName || user?.displayName || ''
  );
  const [photoURL, setPhotoURL] = useState(userProfile?.photoURL || user?.photoURL || '');
  const [bio, setBio] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const unsub = AcademicCatalogService.subscribeCatalog(setCatalog);
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!certificateName && (userProfile?.fullName || user?.displayName)) {
      setCertificateName(userProfile?.fullName || user?.displayName || '');
    }
  }, [userProfile?.fullName, user?.displayName, certificateName]);

  const activeCourses = useMemo(() => getActiveCourses(catalog), [catalog]);

  const filteredCourses = useMemo(() => {
    const q = searchCourse.trim().toLowerCase();
    if (!q) return activeCourses;
    return activeCourses.filter(
      (c) => c.name.toLowerCase().includes(q) || c.area.toLowerCase().includes(q)
    );
  }, [activeCourses, searchCourse]);

  // Apenas interesses voltados para o curso selecionado!
  const courseInterests = useMemo(
    () => getInterestsForCourse(catalog, course),
    [catalog, course]
  );

  const handleSelectCourse = (selectedCourseName: string) => {
    if (selectedCourseName !== course) {
      setCourse(selectedCourseName);
      // Mantém apenas interesses compatíveis ou customizados se desejar limpar ao trocar
      const nextSuggested = getInterestsForCourse(catalog, selectedCourseName);
      setInterests((prev) => prev.filter((item) => nextSuggested.includes(item)));
    }
  };

  const toggleInterest = (interest: string) => {
    setInterests((prev) => {
      if (prev.includes(interest)) return prev.filter((i) => i !== interest);
      if (prev.length >= MAX_INTERESTS) {
        toast.info(`Você pode escolher até ${MAX_INTERESTS} interesses.`);
        return prev;
      }
      return [...prev, interest];
    });
  };

  const handleAddCustomInterest = () => {
    const clean = customInterest.trim();
    if (!clean) return;
    if (interests.some((i) => i.toLowerCase() === clean.toLowerCase())) {
      setCustomInterest('');
      return;
    }
    if (interests.length >= MAX_INTERESTS) {
      toast.info(`Limite de ${MAX_INTERESTS} interesses atingido.`);
      return;
    }
    setInterests((prev) => [...prev, clean]);
    setCustomInterest('');
  };

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Selecione uma imagem válida (JPG, PNG ou WebP).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('A foto de perfil deve ter no máximo 10MB.');
      return;
    }
    setSelectedFile(file);
    setPhotoURL(URL.createObjectURL(file));
  };

  const handleFinish = async () => {
    if (!user) return;
    setLoading(true);
    try {
      let finalPhotoURL = photoURL && !photoURL.startsWith('blob:') ? photoURL : '';

      if (selectedFile) {
        const ext = (selectedFile.name.split('.').pop() || 'jpg').replace(/[^a-zA-Z0-9]/g, '');
        finalPhotoURL = await StorageService.uploadFile(
          `avatars/${user.uid}/profile_${Date.now()}.${ext}`,
          selectedFile
        );
        await updateProfile(user, { photoURL: finalPhotoURL });
      }

      const safeRole = ['Estudante', 'Professor', 'Entidade', 'Outro'].includes(role)
        ? role
        : 'Estudante';

      await UserService.updateProfile(user.uid, {
        role: safeRole,
        course,
        certificateName: certificateName.trim() || userProfile?.fullName || user.displayName || '',
        photoURL: finalPhotoURL,
        bio: bio.trim(),
        interests,
        onboardingComplete: true,
        joinedAt: new Date().toISOString(),
      });

      await refreshUser();
      toast.success('Perfil configurado! Bem-vindo ao Thoth.');
      navigate('/home');
    } catch (error: any) {
      console.error('Error updating profile during onboarding:', error);
      toast.error(error?.message || 'Erro ao salvar perfil. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  const previewAvatar = resolveUserAvatar(
    photoURL,
    certificateName || userProfile?.fullName || user?.displayName || 'Estudante'
  );

  const customSelectedInterests = interests.filter((i) => !courseInterests.includes(i));

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 bg-gradient-to-br from-slate-100 via-emerald-50/30 to-slate-100 dark:from-slate-950 dark:via-emerald-950/20 dark:to-slate-950">
      <div className="w-full max-w-[560px] liquid-glass rounded-[28px] p-5 sm:p-8 shadow-2xl border border-white/60 dark:border-white/10 animate-in fade-in zoom-in-95 duration-500">
        {/* Topo */}
        <div className="flex items-center justify-between mb-5">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="w-9 h-9 rounded-xl bg-white/80 dark:bg-slate-800 border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-[#006c55]"
              aria-label="Voltar"
            >
              <ArrowLeft size={17} />
            </button>
          ) : (
            <div className="w-9" />
          )}

          <div className="text-center">
            <span className="text-[26px] font-black text-[#006c55] dark:text-emerald-400 tracking-[-0.06em] leading-none block">
              thoth
            </span>
            <span className="text-[9.5px] uppercase tracking-[0.22em] font-semibold text-slate-400 mt-0.5 block">
              configuração inicial • {step} de 4
            </span>
          </div>

          <div className="w-9" />
        </div>

        {/* Barra de progresso */}
        <div className="grid grid-cols-4 gap-1.5 mb-6">
          {[1, 2, 3, 4].map((s) => (
            <div
              key={s}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                s <= step ? 'bg-[#006c55] dark:bg-emerald-400' : 'bg-slate-200 dark:bg-slate-800'
              }`}
            />
          ))}
        </div>

        {/* PASSO 1: PAPEL */}
        {step === 1 && (
          <div className="space-y-5 animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="text-center">
              <h1 className="text-xl font-semibold text-slate-900 dark:text-white tracking-[-0.02em]">
                Qual é o seu papel na universidade?
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Personalizamos sua experiência de acordo com o seu perfil acadêmico.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ROLES.map((item) => {
                const Icon = item.icon;
                const active = role === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setRole(item.id)}
                    className={`p-4 rounded-2xl border text-left transition-all flex items-start gap-3 ${
                      active
                        ? 'bg-[#006c55]/10 dark:bg-emerald-500/15 border-[#006c55] ring-1 ring-[#006c55]'
                        : 'bg-white/75 dark:bg-slate-900/55 border-slate-200/80 dark:border-white/10 hover:border-slate-300'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-[#006c55] text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300'
                      }`}
                    >
                      <Icon size={18} />
                    </div>
                    <div className="min-w-0">
                      <p className={`text-sm font-semibold ${active ? 'text-[#006c55] dark:text-emerald-300' : 'text-slate-900 dark:text-white'}`}>
                        {item.label}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        {item.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* PASSO 2: CURSO (UERJ / Catálogo do CRM) */}
        {step === 2 && (
          <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="text-center">
              <h1 className="text-xl font-semibold text-slate-900 dark:text-white tracking-[-0.02em]">
                Qual é o seu curso?
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Selecione seu curso para exibirmos interesses e colegas da sua área.
              </p>
            </div>

            <div className="relative">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchCourse}
                onChange={(e) => setSearchCourse(e.target.value)}
                placeholder="Buscar curso ou área..."
                className="w-full h-11 pl-10 pr-4 rounded-2xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-[16px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#006c55]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[290px] overflow-y-auto pr-1">
              {filteredCourses.map((c) => {
                const active = course === c.name;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelectCourse(c.name)}
                    className={`p-3 rounded-2xl border text-left flex items-center justify-between gap-2 transition-all ${
                      active
                        ? 'bg-[#006c55]/10 dark:bg-emerald-500/15 border-[#006c55] ring-1 ring-[#006c55]'
                        : 'bg-white/75 dark:bg-slate-900/55 border-slate-200/80 dark:border-white/10 hover:border-slate-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className={`text-xs font-semibold truncate ${active ? 'text-[#006c55] dark:text-emerald-300' : 'text-slate-900 dark:text-white'}`}>
                        {c.name}
                      </p>
                      <p className="text-[10.5px] text-slate-400 truncate">{c.area}</p>
                    </div>
                    {active && <Check size={15} className="text-[#006c55] dark:text-emerald-400 shrink-0" />}
                  </button>
                );
              })}
              {filteredCourses.length === 0 && (
                <div className="col-span-full py-6 text-center text-xs text-slate-400">
                  Nenhum curso encontrado para &ldquo;{searchCourse}&rdquo;.
                </div>
              )}
            </div>
          </div>
        )}

        {/* PASSO 3: INTERESSES VOLTADOS EXCLUSIVAMENTE PARA O CURSO + DIGITAR NOVOS */}
        {step === 3 && (
          <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="text-center">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 text-[11px] font-semibold mb-2">
                <BookOpen size={12} /> {course || 'Seu curso'}
              </div>
              <h1 className="text-xl font-semibold text-slate-900 dark:text-white tracking-[-0.02em]">
                Seus interesses em {course || 'sua área'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Escolha até {MAX_INTERESTS} temas do seu curso ou digite novos interesses abaixo.
              </p>
            </div>

            {/* Campo para o usuário digitar e criar novos interesses */}
            <div className="flex gap-2">
              <input
                type="text"
                value={customInterest}
                onChange={(e) => setCustomInterest(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomInterest();
                  }
                }}
                placeholder="Digite um interesse personalizado..."
                className="flex-1 h-11 px-4 rounded-2xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-[16px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#006c55]"
              />
              <button
                type="button"
                onClick={handleAddCustomInterest}
                className="h-11 px-4 rounded-2xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0"
              >
                <Plus size={15} /> Adicionar
              </button>
            </div>

            {/* Sugestões filtradas apenas para o curso selecionado */}
            <div className="space-y-2">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                Sugestões para {course} ({interests.length}/{MAX_INTERESTS})
              </p>
              <div className="flex flex-wrap gap-2">
                {courseInterests.map((item) => {
                  const selected = interests.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => toggleInterest(item)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all inline-flex items-center gap-1.5 ${
                        selected
                          ? 'bg-[#006c55] text-white border-[#006c55] shadow-sm'
                          : 'bg-white/75 dark:bg-slate-900/55 text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-white/10 hover:border-[#006c55]/50'
                      }`}
                    >
                      {selected && <Check size={12} />}
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interesses personalizados criados pelo aluno */}
            {customSelectedInterests.length > 0 && (
              <div className="space-y-1.5 pt-2">
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                  Seus interesses adicionados
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {customSelectedInterests.map((item) => (
                    <span
                      key={item}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 text-xs font-semibold"
                    >
                      {item}
                      <button type="button" onClick={() => toggleInterest(item)} aria-label={`Remover ${item}`}>
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* PASSO 4: FOTO, CERTIFICADO & BIO */}
        {step === 4 && (
          <div className="space-y-5 animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="text-center">
              <h1 className="text-xl font-semibold text-slate-900 dark:text-white tracking-[-0.02em]">
                Finalize seu perfil
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Adicione sua foto (ou mantenha suas iniciais) e confirme seu nome para certificados.
              </p>
            </div>

            {/* Avatar */}
            <div className="flex flex-col items-center gap-2.5">
              <div className="relative">
                <img
                  src={previewAvatar}
                  alt="Prévia do avatar"
                  className="w-24 h-24 rounded-full object-cover border-4 border-white dark:border-slate-700 shadow-lg"
                />
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="absolute bottom-0 right-0 w-9 h-9 rounded-full bg-[#006c55] hover:bg-[#005845] text-white border-2 border-white dark:border-slate-900 flex items-center justify-center shadow-md"
                  title="Escolher foto"
                >
                  <Camera size={15} />
                </button>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handlePhotoSelect}
                />
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {selectedFile ? 'Foto selecionada!' : 'Opcional • clique na câmera para enviar'}
              </span>
            </div>

            <div className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 ml-1 inline-flex items-center gap-1">
                  <Award size={12} className="text-[#006c55]" /> Nome completo para certificados
                </label>
                <input
                  type="text"
                  value={certificateName}
                  onChange={(e) => setCertificateName(e.target.value)}
                  placeholder="Como deve aparecer nos certificados oficiais"
                  className="w-full h-11 px-4 rounded-2xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-[16px] text-slate-900 dark:text-white focus:outline-none focus:border-[#006c55]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 ml-1">
                  Sobre você (opcional)
                </label>
                <textarea
                  value={bio}
                  maxLength={300}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Fale brevemente sobre seus interesses acadêmicos..."
                  className="w-full h-24 p-3.5 rounded-2xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-[16px] text-slate-900 dark:text-white resize-none focus:outline-none focus:border-[#006c55]"
                />
              </div>
            </div>
          </div>
        )}

        {/* Rodapé de Navegação */}
        <div className="mt-7 flex items-center justify-end gap-2">
          {step < 4 ? (
            <button
              type="button"
              disabled={(step === 1 && !role) || (step === 2 && !course)}
              onClick={() => setStep((s) => s + 1)}
              className="w-full h-12 rounded-2xl bg-[#006c55] hover:bg-[#005845] text-white text-sm font-semibold shadow-lg shadow-[#006c55]/25 disabled:opacity-45 transition-all flex items-center justify-center gap-2"
            >
              Continuar <ArrowRight size={17} />
            </button>
          ) : (
            <button
              type="button"
              disabled={loading}
              onClick={handleFinish}
              className="w-full h-12 rounded-2xl bg-[#006c55] hover:bg-[#005845] text-white text-sm font-semibold shadow-lg shadow-[#006c55]/25 disabled:opacity-50 transition-all flex items-center justify-center gap-2"
            >
              {loading ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                <>
                  Concluir e entrar no Thoth <ArrowRight size={17} />
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default Onboarding;
