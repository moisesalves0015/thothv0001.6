import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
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
  Sparkles,
  Users,
  Calendar,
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
import PointingHandCue from '../../components/shared/PointingHandCue';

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

const TUTORIAL_SLIDES = [
  {
    id: 'emblemas',
    title: 'Personalize com Emblemas',
    description: 'Monte seu mural de emblemas com imagens, GIFs ou vídeos curtos em loop constante.',
    icon: Sparkles,
    ctaHint: 'Toque para explorar',
    accent: 'from-emerald-500/20 to-teal-500/10',
  },
  {
    id: 'disciplinas',
    title: 'Disciplinas e Certificados',
    description: 'Acompanhe aulas, arquivos, avisos e receba certificados oficiais A4 direto no perfil.',
    icon: Calendar,
    ctaHint: 'Tudo organizado',
    accent: 'from-blue-500/20 to-emerald-500/10',
  },
  {
    id: 'rede',
    title: 'Conecte-se na UERJ',
    description: 'Encontre colegas do seu curso, converse no chat e compartilhe projetos acadêmicos.',
    icon: Users,
    ctaHint: 'Vamos começar!',
    accent: 'from-violet-500/20 to-emerald-500/10',
  },
];

const MAX_INTERESTS = 8;

const Onboarding: React.FC = () => {
  const { user, userProfile, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [catalog, setCatalog] = useState<AcademicCatalogConfig>(DEFAULT_ACADEMIC_CATALOG);
  // 0 = Tutorial animado inicial; 1..4 = Papel, Curso, Interesses, Foto/Bio
  const [step, setStep] = useState(0);
  const [tutorialIndex, setTutorialIndex] = useState(0);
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
  const currentSlide = TUTORIAL_SLIDES[tutorialIndex];
  const SlideIcon = currentSlide.icon;

  return (
    /* Sem fundo sólido — exibe o plano de fundo da aplicação e mantém a janela centralizada sem scroll desnecessário */
    <div className="min-h-[calc(100dvh-110px)] sm:min-h-[calc(100dvh-96px)] w-full flex items-center justify-center px-2 py-2 sm:p-4 bg-transparent">
      <motion.div
        layout
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-[540px] liquid-glass rounded-[26px] p-4 sm:p-7 shadow-2xl border border-white/55 dark:border-white/10"
      >
        {/* Topo Compacto */}
        <div className="flex items-center justify-between mb-4">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="w-8 h-8 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-[#006c55] transition-colors"
              aria-label="Voltar"
            >
              <ArrowLeft size={16} />
            </button>
          ) : (
            <div className="w-8" />
          )}

          <div className="text-center">
            <span className="text-[24px] font-black text-[#006c55] dark:text-emerald-400 tracking-[-0.06em] leading-none block">
              thoth
            </span>
            <span className="text-[9.5px] uppercase tracking-[0.22em] font-semibold text-slate-500 dark:text-slate-400 mt-0.5 block">
              {step === 0 ? 'tour de boas-vindas' : `etapa ${step} de 4`}
            </span>
          </div>

          {step === 0 ? (
            <button
              type="button"
              onClick={() => setStep(1)}
              className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-[#006c55] dark:hover:text-emerald-400 px-2 py-1"
            >
              Pular
            </button>
          ) : (
            <div className="w-8" />
          )}
        </div>

        {/* Barra de progresso (apenas etapas 1..4) */}
        {step > 0 && (
          <div className="grid grid-cols-4 gap-1.5 mb-5">
            {[1, 2, 3, 4].map((s) => (
              <div
                key={s}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  s <= step ? 'bg-[#006c55] dark:bg-emerald-400' : 'bg-slate-200/80 dark:bg-slate-800'
                }`}
              />
            ))}
          </div>
        )}

        <AnimatePresence mode="wait">
          {/* PASSO 0: TUTORIAL INTERATIVO ANIMADO COM MÃOZINHA APONTANDO */}
          {step === 0 && (
            <motion.div
              key="step-0"
              initial={{ opacity: 0, x: 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -18 }}
              transition={{ duration: 0.25 }}
              className="space-y-4"
            >
              <div className="text-center">
                <h1 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white tracking-[-0.02em]">
                  Bem-vindo ao Thoth!
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Veja em segundos o que você pode fazer na sua rede acadêmica.
                </p>
              </div>

              <motion.div
                key={currentSlide.id}
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.28 }}
                onClick={() => setTutorialIndex((i) => (i + 1) % TUTORIAL_SLIDES.length)}
                className={`relative cursor-pointer p-5 rounded-2xl bg-gradient-to-br ${currentSlide.accent} border border-white/60 dark:border-white/10 text-center space-y-2.5`}
              >
                <div className="w-12 h-12 mx-auto rounded-2xl bg-[#006c55] text-white flex items-center justify-center shadow-lg shadow-[#006c55]/25">
                  <SlideIcon size={22} />
                </div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {currentSlide.title}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-sm mx-auto">
                  {currentSlide.description}
                </p>

                {/* Mãozinha animada apontando onde clicar */}
                <div className="pt-2 flex justify-center">
                  <PointingHandCue label={currentSlide.ctaHint} />
                </div>
              </motion.div>

              {/* Indicadores clicáveis do tour */}
              <div className="flex items-center justify-center gap-2">
                {TUTORIAL_SLIDES.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setTutorialIndex(idx)}
                    aria-label={s.title}
                    className={`h-2 rounded-full transition-all ${
                      idx === tutorialIndex
                        ? 'w-7 bg-[#006c55] dark:bg-emerald-400'
                        : 'w-2 bg-slate-300 dark:bg-slate-700'
                    }`}
                  />
                ))}
              </div>
            </motion.div>
          )}

          {/* PASSO 1: PAPEL */}
          {step === 1 && (
            <motion.div
              key="step-1"
              initial={{ opacity: 0, x: 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -18 }}
              transition={{ duration: 0.25 }}
              className="space-y-4"
            >
              <div className="text-center">
                <h1 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white tracking-[-0.02em]">
                  Qual é o seu papel na universidade?
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Escolha como você participa da comunidade acadêmica.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {ROLES.map((item) => {
                  const Icon = item.icon;
                  const active = role === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setRole(item.id)}
                      className={`p-3.5 rounded-2xl border text-left transition-all flex items-start gap-3 ${
                        active
                          ? 'bg-[#006c55]/10 dark:bg-emerald-500/15 border-[#006c55] ring-1 ring-[#006c55]'
                          : 'bg-white/75 dark:bg-slate-900/55 border-slate-200/80 dark:border-white/10 hover:border-slate-300'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          active
                            ? 'bg-[#006c55] text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300'
                        }`}
                      >
                        <Icon size={17} />
                      </div>
                      <div className="min-w-0">
                        <p className={`text-xs font-semibold ${active ? 'text-[#006c55] dark:text-emerald-300' : 'text-slate-900 dark:text-white'}`}>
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
            </motion.div>
          )}

          {/* PASSO 2: CURSO (UERJ / Catálogo do CRM) */}
          {step === 2 && (
            <motion.div
              key="step-2"
              initial={{ opacity: 0, x: 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -18 }}
              transition={{ duration: 0.25 }}
              className="space-y-3.5"
            >
              <div className="text-center">
                <h1 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white tracking-[-0.02em]">
                  Qual é o seu curso?
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Mostraremos interesses e colegas voltados para a sua área.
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[38dvh] overflow-y-auto pr-1">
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
            </motion.div>
          )}

          {/* PASSO 3: INTERESSES EXCLUSIVOS DO CURSO + DIGITAR NOVOS */}
          {step === 3 && (
            <motion.div
              key="step-3"
              initial={{ opacity: 0, x: 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -18 }}
              transition={{ duration: 0.25 }}
              className="space-y-3.5"
            >
              <div className="text-center">
                <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 text-[11px] font-semibold mb-1.5">
                  <BookOpen size={12} /> {course || 'Seu curso'}
                </div>
                <h1 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white tracking-[-0.02em]">
                  Interesses em {course || 'sua área'}
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Escolha até {MAX_INTERESTS} temas ou digite novos interesses abaixo.
                </p>
              </div>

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
                  className="flex-1 h-11 px-3.5 rounded-2xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-[16px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#006c55]"
                />
                <button
                  type="button"
                  onClick={handleAddCustomInterest}
                  className="h-11 px-3.5 rounded-2xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0"
                >
                  <Plus size={15} /> Adicionar
                </button>
              </div>

              <div className="space-y-2 max-h-[30dvh] overflow-y-auto pr-1">
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                  Sugestões do curso ({interests.length}/{MAX_INTERESTS})
                </p>
                <div className="flex flex-wrap gap-1.5">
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

                {customSelectedInterests.length > 0 && (
                  <div className="pt-2 space-y-1.5">
                    <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                      Adicionados por você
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
            </motion.div>
          )}

          {/* PASSO 4: FOTO, CERTIFICADO & BIO */}
          {step === 4 && (
            <motion.div
              key="step-4"
              initial={{ opacity: 0, x: 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -18 }}
              transition={{ duration: 0.25 }}
              className="space-y-4"
            >
              <div className="text-center">
                <h1 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white tracking-[-0.02em]">
                  Finalize seu perfil
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Envie uma foto (ou mantenha suas iniciais) e confirme seu nome para certificados.
                </p>
              </div>

              <div className="flex flex-col items-center gap-2">
                <div className="relative">
                  <img
                    src={previewAvatar}
                    alt="Prévia do avatar"
                    className="w-20 h-20 rounded-full object-cover border-4 border-white dark:border-slate-700 shadow-lg"
                  />
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#006c55] hover:bg-[#005845] text-white border-2 border-white dark:border-slate-900 flex items-center justify-center shadow-md"
                    title="Escolher foto"
                  >
                    <Camera size={14} />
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
                  {selectedFile ? 'Foto pronta para salvar!' : 'Opcional • clique na câmera'}
                </span>
              </div>

              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 ml-1 inline-flex items-center gap-1">
                    <Award size={12} className="text-[#006c55]" /> Nome completo para certificados
                  </label>
                  <input
                    type="text"
                    value={certificateName}
                    onChange={(e) => setCertificateName(e.target.value)}
                    placeholder="Como deve aparecer nos certificados oficiais"
                    className="w-full h-11 px-3.5 rounded-2xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-[16px] text-slate-900 dark:text-white focus:outline-none focus:border-[#006c55]"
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
                    className="w-full h-20 p-3 rounded-2xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-[16px] text-slate-900 dark:text-white resize-none focus:outline-none focus:border-[#006c55]"
                  />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Rodapé de Navegação */}
        <div className="mt-5 flex items-center justify-end gap-2">
          {step === 0 ? (
            <button
              type="button"
              onClick={() => setStep(1)}
              className="w-full h-11 rounded-2xl bg-[#006c55] hover:bg-[#005845] text-white text-sm font-semibold shadow-lg shadow-[#006c55]/25 transition-all flex items-center justify-center gap-2"
            >
              Começar configuração <ArrowRight size={17} />
            </button>
          ) : step < 4 ? (
            <button
              type="button"
              disabled={(step === 1 && !role) || (step === 2 && !course)}
              onClick={() => setStep((s) => s + 1)}
              className="w-full h-11 rounded-2xl bg-[#006c55] hover:bg-[#005845] text-white text-sm font-semibold shadow-lg shadow-[#006c55]/25 disabled:opacity-45 transition-all flex items-center justify-center gap-2"
            >
              Continuar <ArrowRight size={17} />
            </button>
          ) : (
            <button
              type="button"
              disabled={loading}
              onClick={handleFinish}
              className="w-full h-11 rounded-2xl bg-[#006c55] hover:bg-[#005845] text-white text-sm font-semibold shadow-lg shadow-[#006c55]/25 disabled:opacity-50 transition-all flex items-center justify-center gap-2"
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
      </motion.div>
    </div>
  );
};

export default Onboarding;
