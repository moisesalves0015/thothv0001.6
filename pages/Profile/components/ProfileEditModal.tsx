import React, { useState, useRef, useMemo } from 'react';
import {
  User,
  Camera,
  Trash2,
  Briefcase,
  FolderKanban,
  Activity,
  Shield,
  Plus,
  X,
  Loader2,
  Globe,
  Users,
  Lock,
  Save,
  Settings,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import ThothModalShell, { ThothModalTabItem } from '../../../components/shared/ThothModalShell';
import { StorageService } from '../../../modules/storage/storage.service';
import { resolveUserAvatar } from '../../../modules/user/avatar.utils';
import {
  ACTIVITY_TYPE_LABELS,
  EducationDegreeLevel,
  ProfileActivityItem,
  ProfileActivityType,
  ProfileEducationItem,
  ProfilePrivacySettings,
  ProfileProjectItem,
  ProfileTrajectoryItem,
  ProfileVisibility,
  resolveProfilePrivacy,
  resolvePublicProfileRole,
  sanitizeExternalUrl,
} from '../../../modules/user/profile.utils';

export type ProfileEditTab = 'identity' | 'about' | 'projects' | 'activities' | 'privacy';

interface ProfileEditModalProps {
  isOpen: boolean;
  initialTab?: ProfileEditTab;
  uid: string;
  profileData: any;
  onClose: () => void;
  onSave: (payload: Record<string, any>) => Promise<void>;
  onOpenSettings: () => void;
}

const ALLOWED_ACADEMIC_ROLES = ['Estudante', 'Professor', 'Entidade', 'Outro'];

const createId = () => `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

const ProfileEditModal: React.FC<ProfileEditModalProps> = ({
  isOpen,
  initialTab = 'identity',
  uid,
  profileData,
  onClose,
  onSave,
  onOpenSettings,
}) => {
  const [activeTab, setActiveTab] = useState<ProfileEditTab>(initialTab);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingProjectCoverId, setUploadingProjectCoverId] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  const photoInputRef = useRef<HTMLInputElement>(null);

  // Identidade & Acadêmico
  const [fullName, setFullName] = useState<string>(profileData?.fullName || profileData?.name || '');
  const [certificateName, setCertificateName] = useState<string>(profileData?.certificateName || profileData?.fullName || profileData?.name || '');
  const [course, setCourse] = useState<string>(profileData?.course || '');
  const [university, setUniversity] = useState<string>(profileData?.university || '');
  const [period, setPeriod] = useState<string>(profileData?.period || '');
  const [location, setLocation] = useState<string>(profileData?.location || '');
  const [website, setWebsite] = useState<string>(profileData?.website || '');
  const [lattesUrl, setLattesUrl] = useState<string>(profileData?.lattesUrl || '');
  const [photoURL, setPhotoURL] = useState<string>(profileData?.photoURL || '');
  const currentRole = String(profileData?.role || 'Estudante');
  const isPrivilegedRole = !ALLOWED_ACADEMIC_ROLES.includes(currentRole);
  const [academicRole, setAcademicRole] = useState<string>(() => resolvePublicProfileRole(profileData));

  // Sobre Mim & Trajetória
  const [bio, setBio] = useState<string>(profileData?.bio || '');
  const [skills, setSkills] = useState<string[]>(Array.isArray(profileData?.skills) ? profileData.skills : []);
  const [skillInput, setSkillInput] = useState('');
  const [interests, setInterests] = useState<string[]>(Array.isArray(profileData?.interests) ? profileData.interests : []);
  const [interestInput, setInterestInput] = useState('');
  const [trajectory, setTrajectory] = useState<ProfileTrajectoryItem[]>(
    Array.isArray(profileData?.trajectory)
      ? profileData.trajectory.map((t: any, i: number) => ({
          id: t.id || `traj_${i}`,
          title: t.title || '',
          company: t.company || '',
          period: t.period || '',
          description: t.description || '',
        }))
      : []
  );
  const [education, setEducation] = useState<ProfileEducationItem[]>(
    Array.isArray(profileData?.education)
      ? profileData.education.map((ed: any, i: number) => ({
          id: ed.id || `edu_${i}`,
          degree: (ed.degree as EducationDegreeLevel) || 'Graduação',
          course: ed.course || '',
          institution: ed.institution || '',
          period: ed.period || '',
          status: ed.status === 'Concluído' ? 'Concluído' : 'Em andamento',
        }))
      : []
  );

  // Projetos
  const [projects, setProjects] = useState<ProfileProjectItem[]>(
    Array.isArray(profileData?.projects)
      ? profileData.projects.map((p: any, i: number) => ({
          id: p.id || `proj_${i}`,
          title: p.title || '',
          description: p.description || '',
          category: p.category || 'Acadêmico',
          status: p.status || 'Em andamento',
          period: p.period || '',
          link: p.link || '',
          coverImage: p.coverImage || '',
        }))
      : []
  );

  // Atividades
  const [activities, setActivities] = useState<ProfileActivityItem[]>(
    Array.isArray(profileData?.activities)
      ? profileData.activities.map((a: any, i: number) => ({
          id: a.id || `act_${i}`,
          title: a.title || '',
          type: (a.type as ProfileActivityType) || 'academica',
          organization: a.organization || '',
          role: a.role || '',
          period: a.period || '',
          description: a.description || '',
        }))
      : []
  );

  // Privacidade
  const [privacy, setPrivacy] = useState<ProfilePrivacySettings>(() => resolveProfilePrivacy(profileData));

  const markDirty = () => {
    if (!isDirty) setIsDirty(true);
  };

  const tabs: ThothModalTabItem[] = useMemo(
    () => [
      { id: 'identity', label: 'Identidade', shortLabel: 'Perfil', icon: <User size={14} /> },
      { id: 'about', label: 'Sobre & Trajetória', shortLabel: 'Sobre', icon: <Briefcase size={14} /> },
      { id: 'projects', label: 'Projetos', shortLabel: 'Projetos', icon: <FolderKanban size={14} />, badgeCount: projects.length },
      { id: 'activities', label: 'Atividades', shortLabel: 'Atividades', icon: <Activity size={14} />, badgeCount: activities.length },
      { id: 'privacy', label: 'Privacidade', shortLabel: 'Privacidade', icon: <Shield size={14} /> },
    ],
    [projects.length, activities.length]
  );

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Selecione uma imagem válida (JPG, PNG ou WebP).');
      e.target.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('A foto deve ter no máximo 10MB.');
      e.target.value = '';
      return;
    }

    setUploadingPhoto(true);
    try {
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
      const url = await StorageService.uploadFile(`avatars/${uid}/profile_${Date.now()}.${ext}`, file);
      setPhotoURL(url);
      markDirty();
      toast.success('Foto carregada! Clique em Salvar para aplicar.');
    } catch (err) {
      console.error('[ProfileEditModal] Erro ao enviar foto:', err);
      toast.error('Não foi possível enviar a foto.');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleRemovePhoto = () => {
    setPhotoURL('');
    markDirty();
    toast.info('Foto removida. Suas iniciais serão exibidas após salvar.');
  };

  const handleProjectCoverUpload = async (projectId: string, file: File) => {
    if (!file.type.startsWith('image/')) {
      toast.error('Envie uma imagem para a capa do projeto.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toast.error('A capa deve ter no máximo 8MB.');
      return;
    }
    setUploadingProjectCoverId(projectId);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const url = await StorageService.uploadFile(`users/${uid}/projects/${Date.now()}_${safeName}`, file);
      setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, coverImage: url } : p)));
      markDirty();
      toast.success('Capa do projeto enviada!');
    } catch {
      toast.error('Não foi possível enviar a capa.');
    } finally {
      setUploadingProjectCoverId(null);
    }
  };

  const addTag = (list: string[], setList: React.Dispatch<React.SetStateAction<string[]>>, value: string, clear: () => void) => {
    const clean = value.trim();
    if (!clean) return;
    if (list.some((item) => item.toLowerCase() === clean.toLowerCase())) {
      clear();
      return;
    }
    setList([...list, clean]);
    clear();
    markDirty();
  };

  const handleSubmit = async () => {
    const cleanName = fullName.trim();
    if (cleanName.length < 2) {
      toast.error('Informe seu nome (mínimo 2 caracteres).');
      setActiveTab('identity');
      return;
    }

    setSaving(true);
    try {
      const cleanProjects = projects
        .filter((p) => p.title.trim())
        .map((p) => ({
          ...p,
          title: p.title.trim(),
          description: p.description.trim(),
          category: p.category.trim() || 'Acadêmico',
          link: sanitizeExternalUrl(p.link),
        }));

      const cleanActivities = activities
        .filter((a) => a.title.trim())
        .map((a) => ({
          ...a,
          title: a.title.trim(),
          organization: a.organization.trim(),
          role: a.role.trim(),
          period: a.period.trim(),
          description: a.description.trim(),
        }));

      const cleanTrajectory = trajectory
        .filter((t) => t.title.trim() || t.company.trim())
        .map((t) => ({
          ...t,
          title: t.title.trim(),
          company: t.company.trim(),
          period: t.period.trim(),
          description: t.description.trim(),
        }));

      const cleanEducation = education
        .filter((ed) => ed.course.trim() || ed.institution.trim())
        .map((ed) => ({
          ...ed,
          course: ed.course.trim(),
          institution: ed.institution.trim(),
          period: ed.period.trim(),
        }));

      const payload: Record<string, any> = {
        name: cleanName,
        fullName: cleanName,
        displayName: cleanName,
        displayRole: ALLOWED_ACADEMIC_ROLES.includes(academicRole) ? academicRole : 'Estudante',
        certificateName: certificateName.trim() || cleanName,
        course: course.trim(),
        university: university.trim(),
        period: period.trim(),
        location: location.trim(),
        website: sanitizeExternalUrl(website),
        lattesUrl: sanitizeExternalUrl(lattesUrl),
        photoURL: photoURL || '',
        bio: bio.trim(),
        skills,
        interests,
        education: cleanEducation,
        trajectory: cleanTrajectory,
        projects: cleanProjects,
        activities: cleanActivities,
        privacySettings: privacy,
      };

      // Só atualiza role se não for papel privilegiado (admin/moderador)
      if (!isPrivilegedRole && ALLOWED_ACADEMIC_ROLES.includes(academicRole)) {
        payload.role = academicRole;
      }

      await onSave(payload);
      setIsDirty(false);
    } finally {
      setSaving(false);
    }
  };

  const previewAvatar = resolveUserAvatar(photoURL, fullName || 'Estudante');

  const footer = (
    <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 w-full">
      <button
        type="button"
        onClick={() => {
          onClose();
          onOpenSettings();
        }}
        className="h-10 px-4 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-600 dark:text-slate-300 hover:border-[#006c55] hover:text-[#006c55] dark:hover:text-emerald-400 inline-flex items-center justify-center gap-1.5 transition-all"
      >
        <Settings size={14} /> Configurações da Conta
      </button>

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="h-10 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-all"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={handleSubmit}
          disabled={saving || uploadingPhoto}
          className="h-10 px-5 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-[#006c55]/20 inline-flex items-center gap-2 disabled:opacity-50 transition-all"
        >
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
          Salvar Perfil
        </button>
      </div>
    </div>
  );

  return (
    <ThothModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="Editar Perfil Completo"
      subtitle="Personalize identidade, sobre mim, projetos, atividades e privacidade"
      icon={<User size={18} />}
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={(id) => setActiveTab(id as ProfileEditTab)}
      isDirty={isDirty}
      maxWidthClass="max-w-4xl"
      footer={footer}
    >
      <div className="px-4 py-5 sm:px-6 sm:py-6">
      {/* ABA 1: IDENTIDADE & FOTO */}
      {activeTab === 'identity' && (
        <div className="space-y-6">
          {/* Foto de Perfil Unificada */}
          <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/70 dark:border-white/5 flex flex-col sm:flex-row items-center gap-4">
            <div className="relative shrink-0">
              <img
                src={previewAvatar}
                alt="Prévia da foto de perfil"
                className="w-20 h-20 rounded-full object-cover border-4 border-white dark:border-slate-700 shadow-lg"
              />
              {uploadingPhoto && (
                <div className="absolute inset-0 rounded-full bg-black/50 flex items-center justify-center">
                  <Loader2 size={20} className="text-white animate-spin" />
                </div>
              )}
            </div>
            <div className="flex-1 text-center sm:text-left">
              <p className="text-sm font-black text-slate-900 dark:text-white">Foto de Perfil Unificada</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Sua foto aparece em todo o Thoth. Se remover, suas iniciais serão exibidas automaticamente.
              </p>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mt-3">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handlePhotoUpload}
                />
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => photoInputRef.current?.click()}
                  className="h-9 px-3.5 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-all disabled:opacity-50"
                >
                  <Camera size={14} /> {photoURL ? 'Trocar Foto' : 'Enviar Foto'}
                </button>
                {photoURL && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="h-9 px-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-xs font-bold inline-flex items-center gap-1.5 transition-all"
                  >
                    <Trash2 size={14} /> Voltar às Iniciais
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Campos Principais */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">Nome Completo *</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => { setFullName(e.target.value); markDirty(); }}
                placeholder="Seu nome"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#006c55]/30"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">Nome para Certificados</label>
              <input
                type="text"
                value={certificateName}
                onChange={(e) => { setCertificateName(e.target.value); markDirty(); }}
                placeholder="Nome completo oficial"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#006c55]/30"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">Curso / Área</label>
              <input
                type="text"
                value={course}
                onChange={(e) => { setCourse(e.target.value); markDirty(); }}
                placeholder="Ex: Ciência da Computação"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#006c55]/30"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">Universidade / Instituição</label>
              <input
                type="text"
                value={university}
                onChange={(e) => { setUniversity(e.target.value); markDirty(); }}
                placeholder="Ex: UFMG, USP..."
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#006c55]/30"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">Período / Semestre</label>
              <input
                type="text"
                value={period}
                onChange={(e) => { setPeriod(e.target.value); markDirty(); }}
                placeholder="Ex: 6º período ou Formado"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#006c55]/30"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">Localização</label>
              <input
                type="text"
                value={location}
                onChange={(e) => { setLocation(e.target.value); markDirty(); }}
                placeholder="Ex: Belo Horizonte, MG"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#006c55]/30"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">Site / Portfólio / LinkedIn</label>
              <input
                type="url"
                value={website}
                onChange={(e) => { setWebsite(e.target.value); markDirty(); }}
                placeholder="https://meuportfolio.com"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#006c55]/30"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">Currículo Lattes (CNPq)</label>
              <input
                type="url"
                value={lattesUrl}
                onChange={(e) => { setLattesUrl(e.target.value); markDirty(); }}
                placeholder="http://lattes.cnpq.br/..."
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#006c55]/30"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                Status Público no Perfil
              </label>
              <select
                value={academicRole}
                onChange={(e) => { setAcademicRole(e.target.value); markDirty(); }}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#006c55]/30"
              >
                {ALLOWED_ACADEMIC_ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* ABA 2: SOBRE MIM & TRAJETÓRIA */}
      {activeTab === 'about' && (
        <div className="space-y-6">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">Sobre Mim (Biografia)</label>
              <span className="text-[10px] font-bold text-slate-400">{bio.length}/600</span>
            </div>
            <textarea
              value={bio}
              maxLength={600}
              onChange={(e) => { setBio(e.target.value); markDirty(); }}
              placeholder="Conte sobre sua trajetória acadêmica, interesses, pesquisas e o que você busca na rede Thoth..."
              className="w-full h-28 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white resize-none focus:outline-none focus:ring-2 focus:ring-[#006c55]/30"
            />
          </div>

          {/* Habilidades & Interesses */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-white/5 space-y-3">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">Habilidades</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={skillInput}
                  onChange={(e) => setSkillInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addTag(skills, setSkills, skillInput, () => setSkillInput(''));
                    }
                  }}
                  placeholder="Ex: Python, Design, Redação..."
                  className="flex-1 h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => addTag(skills, setSkills, skillInput, () => setSkillInput(''))}
                  className="h-9 px-3 rounded-xl bg-[#006c55] text-white text-xs font-bold"
                >
                  <Plus size={14} />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {skills.map((s) => (
                  <span key={s} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#006c55]/10 text-[#006c55] dark:text-emerald-400 text-[11px] font-bold">
                    {s}
                    <button type="button" onClick={() => { setSkills(skills.filter((x) => x !== s)); markDirty(); }}>
                      <X size={11} />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-white/5 space-y-3">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">Interesses</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={interestInput}
                  onChange={(e) => setInterestInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addTag(interests, setInterests, interestInput, () => setInterestInput(''));
                    }
                  }}
                  placeholder="Ex: IA, Bioética, Cinema..."
                  className="flex-1 h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => addTag(interests, setInterests, interestInput, () => setInterestInput(''))}
                  className="h-9 px-3 rounded-xl bg-[#006c55] text-white text-xs font-bold"
                >
                  <Plus size={14} />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {interests.map((item) => (
                  <span key={item} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold">
                    {item}
                    <button type="button" onClick={() => { setInterests(interests.filter((x) => x !== item)); markDirty(); }}>
                      <X size={11} />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Formação Acadêmica (Estilo Lattes: Graduações, Pós, Mestrado, Doutorado) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                  Formação Acadêmica (Lattes)
                </label>
                <p className="text-[11px] text-slate-400">Adicione graduações, pós-graduações, mestrados e doutorados</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEducation([
                    ...education,
                    { id: createId(), degree: 'Graduação', course: '', institution: '', period: '', status: 'Em andamento' },
                  ]);
                  markDirty();
                }}
                className="h-8 px-3 rounded-xl bg-[#006c55]/10 text-[#006c55] dark:text-emerald-400 hover:bg-[#006c55] hover:text-white text-[11px] font-black inline-flex items-center gap-1 transition-all shrink-0"
              >
                <Plus size={13} /> Adicionar Formação
              </button>
            </div>

            {education.length === 0 ? (
              <p className="text-xs text-slate-400 italic py-3.5 text-center rounded-2xl border border-dashed border-slate-200 dark:border-white/10">
                Nenhuma formação extra cadastrada (seu curso e universidade principais continuam visíveis).
              </p>
            ) : (
              <div className="space-y-2.5">
                {education.map((ed) => (
                  <div key={ed.id} className="p-3.5 rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-white/5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-black uppercase tracking-wider text-[#006c55] dark:text-emerald-400">
                        {ed.degree}
                      </span>
                      <button
                        type="button"
                        onClick={() => { setEducation(education.filter((x) => x.id !== ed.id)); markDirty(); }}
                        className="text-rose-500 hover:text-rose-600 p-1"
                        title="Remover formação"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <select
                        value={ed.degree}
                        onChange={(e) => {
                          setEducation(education.map((x) => (x.id === ed.id ? { ...x, degree: e.target.value as EducationDegreeLevel } : x)));
                          markDirty();
                        }}
                        className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white"
                      >
                        {(['Graduação', 'Especialização', 'Mestrado', 'Doutorado', 'Pós-Doutorado', 'Técnico', 'Outro'] as EducationDegreeLevel[]).map((deg) => (
                          <option key={deg} value={deg}>{deg}</option>
                        ))}
                      </select>
                      <select
                        value={ed.status}
                        onChange={(e) => {
                          setEducation(education.map((x) => (x.id === ed.id ? { ...x, status: e.target.value as 'Em andamento' | 'Concluído' } : x)));
                          markDirty();
                        }}
                        className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                      >
                        <option value="Em andamento">Em andamento</option>
                        <option value="Concluído">Concluído</option>
                      </select>
                      <input
                        type="text"
                        value={ed.course}
                        onChange={(e) => {
                          setEducation(education.map((x) => (x.id === ed.id ? { ...x, course: e.target.value } : x)));
                          markDirty();
                        }}
                        placeholder="Curso / Programa *"
                        className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                      />
                      <input
                        type="text"
                        value={ed.institution}
                        onChange={(e) => {
                          setEducation(education.map((x) => (x.id === ed.id ? { ...x, institution: e.target.value } : x)));
                          markDirty();
                        }}
                        placeholder="Universidade / Instituição *"
                        className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <input
                      type="text"
                      value={ed.period}
                      onChange={(e) => {
                        setEducation(education.map((x) => (x.id === ed.id ? { ...x, period: e.target.value } : x)));
                        markDirty();
                      }}
                      placeholder="Período (ex: 2021 - 2025)"
                      className="w-full h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Trajetória */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">Trajetória Acadêmica e Profissional</label>
              <button
                type="button"
                onClick={() => {
                  setTrajectory([...trajectory, { id: createId(), title: '', company: '', period: '', description: '' }]);
                  markDirty();
                }}
                className="h-8 px-3 rounded-xl bg-[#006c55]/10 text-[#006c55] dark:text-emerald-400 hover:bg-[#006c55] hover:text-white text-[11px] font-black inline-flex items-center gap-1 transition-all"
              >
                <Plus size={13} /> Adicionar Experiência
              </button>
            </div>

            {trajectory.length === 0 ? (
              <p className="text-xs text-slate-400 italic py-4 text-center rounded-2xl border border-dashed border-slate-200 dark:border-white/10">
                Nenhuma experiência adicionada ainda.
              </p>
            ) : (
              <div className="space-y-3">
                {trajectory.map((item) => (
                  <div key={item.id} className="p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-white/5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-black uppercase tracking-wider text-[#006c55] dark:text-emerald-400">Experiência</span>
                      <button
                        type="button"
                        onClick={() => { setTrajectory(trajectory.filter((t) => t.id !== item.id)); markDirty(); }}
                        className="text-rose-500 hover:text-rose-600 p-1"
                        title="Remover"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        value={item.title}
                        onChange={(e) => {
                          setTrajectory(trajectory.map((t) => (t.id === item.id ? { ...t, title: e.target.value } : t)));
                          markDirty();
                        }}
                        placeholder="Cargo / Função"
                        className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                      />
                      <input
                        type="text"
                        value={item.company}
                        onChange={(e) => {
                          setTrajectory(trajectory.map((t) => (t.id === item.id ? { ...t, company: e.target.value } : t)));
                          markDirty();
                        }}
                        placeholder="Instituição / Empresa"
                        className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                      />
                      <input
                        type="text"
                        value={item.period}
                        onChange={(e) => {
                          setTrajectory(trajectory.map((t) => (t.id === item.id ? { ...t, period: e.target.value } : t)));
                          markDirty();
                        }}
                        placeholder="Ex: 2024 - Atual"
                        className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <textarea
                      value={item.description}
                      onChange={(e) => {
                        setTrajectory(trajectory.map((t) => (t.id === item.id ? { ...t, description: e.target.value } : t)));
                        markDirty();
                      }}
                      placeholder="Resumo das atividades desempenhadas..."
                      className="w-full h-16 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white resize-none"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ABA 3: MEUS PROJETOS */}
      {activeTab === 'projects' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-black text-slate-900 dark:text-white">Portfólio de Projetos</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Mostre trabalhos acadêmicos, TCCs, apps, pesquisas ou iniciativas</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setProjects([
                  { id: createId(), title: '', description: '', category: 'Acadêmico', status: 'Em andamento', period: '', link: '', coverImage: '' },
                  ...projects,
                ]);
                markDirty();
              }}
              className="h-9 px-3.5 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
            >
              <Plus size={14} /> Novo Projeto
            </button>
          </div>

          {projects.length === 0 ? (
            <div className="py-10 text-center rounded-2xl border border-dashed border-slate-200 dark:border-white/10">
              <FolderKanban size={28} className="mx-auto text-slate-300 dark:text-slate-600 mb-2" />
              <p className="text-xs font-bold text-slate-500">Nenhum projeto adicionado ainda.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {projects.map((proj) => (
                <div key={proj.id} className="p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200/70 dark:border-white/5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-[#006c55] dark:text-emerald-400">Projeto</span>
                    <button
                      type="button"
                      onClick={() => { setProjects(projects.filter((p) => p.id !== proj.id)); markDirty(); }}
                      className="text-rose-500 hover:text-rose-600 p-1"
                      title="Remover projeto"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={proj.title}
                      onChange={(e) => {
                        setProjects(projects.map((p) => (p.id === proj.id ? { ...p, title: e.target.value } : p)));
                        markDirty();
                      }}
                      placeholder="Título do projeto *"
                      className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={proj.category}
                        onChange={(e) => {
                          setProjects(projects.map((p) => (p.id === proj.id ? { ...p, category: e.target.value } : p)));
                          markDirty();
                        }}
                        placeholder="Categoria"
                        className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                      />
                      <select
                        value={proj.status}
                        onChange={(e) => {
                          setProjects(projects.map((p) => (p.id === proj.id ? { ...p, status: e.target.value as any } : p)));
                          markDirty();
                        }}
                        className="h-9 px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                      >
                        <option value="Em andamento">Em andamento</option>
                        <option value="Concluído">Concluído</option>
                        <option value="Pausado">Pausado</option>
                      </select>
                    </div>
                  </div>

                  <textarea
                    value={proj.description}
                    onChange={(e) => {
                      setProjects(projects.map((p) => (p.id === proj.id ? { ...p, description: e.target.value } : p)));
                      markDirty();
                    }}
                    placeholder="Descreva o objetivo, tecnologias ou resultados do projeto..."
                    className="w-full h-16 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white resize-none"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
                    <input
                      type="url"
                      value={proj.link || ''}
                      onChange={(e) => {
                        setProjects(projects.map((p) => (p.id === proj.id ? { ...p, link: e.target.value } : p)));
                        markDirty();
                      }}
                      placeholder="Link do projeto (GitHub, PDF, Site...)"
                      className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                    />
                    <label className="h-9 px-3 rounded-xl border border-dashed border-slate-300 dark:border-white/15 bg-white dark:bg-slate-900 flex items-center justify-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer hover:border-[#006c55]">
                      {uploadingProjectCoverId === proj.id ? (
                        <Loader2 size={13} className="animate-spin text-[#006c55]" />
                      ) : (
                        <Upload size={13} />
                      )}
                      {proj.coverImage ? 'Trocar Capa' : 'Capa do Projeto (opcional)'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleProjectCoverUpload(proj.id, f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ABA 4: MINHAS ATIVIDADES */}
      {activeTab === 'activities' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-black text-slate-900 dark:text-white">Atividades Acadêmicas e Extracurriculares</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Monitorias, ligas, iniciação científica, extensão, eventos e voluntariado</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setActivities([
                  { id: createId(), title: '', type: 'academica', organization: '', role: '', period: '', description: '' },
                  ...activities,
                ]);
                markDirty();
              }}
              className="h-9 px-3.5 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
            >
              <Plus size={14} /> Nova Atividade
            </button>
          </div>

          {activities.length === 0 ? (
            <div className="py-10 text-center rounded-2xl border border-dashed border-slate-200 dark:border-white/10">
              <Activity size={28} className="mx-auto text-slate-300 dark:text-slate-600 mb-2" />
              <p className="text-xs font-bold text-slate-500">Nenhuma atividade registrada ainda.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {activities.map((act) => (
                <div key={act.id} className="p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200/70 dark:border-white/5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-[#006c55] dark:text-emerald-400">
                      {ACTIVITY_TYPE_LABELS[act.type] || 'Atividade'}
                    </span>
                    <button
                      type="button"
                      onClick={() => { setActivities(activities.filter((a) => a.id !== act.id)); markDirty(); }}
                      className="text-rose-500 hover:text-rose-600 p-1"
                      title="Remover atividade"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={act.title}
                      onChange={(e) => {
                        setActivities(activities.map((a) => (a.id === act.id ? { ...a, title: e.target.value } : a)));
                        markDirty();
                      }}
                      placeholder="Nome da atividade *"
                      className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white"
                    />
                    <select
                      value={act.type}
                      onChange={(e) => {
                        setActivities(activities.map((a) => (a.id === act.id ? { ...a, type: e.target.value as ProfileActivityType } : a)));
                        markDirty();
                      }}
                      className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                    >
                      {Object.entries(ACTIVITY_TYPE_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>{label}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={act.organization}
                      onChange={(e) => {
                        setActivities(activities.map((a) => (a.id === act.id ? { ...a, organization: e.target.value } : a)));
                        markDirty();
                      }}
                      placeholder="Liga, Laboratório ou Grupo"
                      className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={act.role}
                        onChange={(e) => {
                          setActivities(activities.map((a) => (a.id === act.id ? { ...a, role: e.target.value } : a)));
                          markDirty();
                        }}
                        placeholder="Função"
                        className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                      />
                      <input
                        type="text"
                        value={act.period}
                        onChange={(e) => {
                          setActivities(activities.map((a) => (a.id === act.id ? { ...a, period: e.target.value } : a)));
                          markDirty();
                        }}
                        placeholder="Período"
                        className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                  <textarea
                    value={act.description}
                    onChange={(e) => {
                      setActivities(activities.map((a) => (a.id === act.id ? { ...a, description: e.target.value } : a)));
                      markDirty();
                    }}
                    placeholder="Detalhes da participação ou conquistas..."
                    className="w-full h-16 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white resize-none"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ABA 5: PRIVACIDADE & VISIBILIDADE */}
      {activeTab === 'privacy' && (
        <div className="space-y-5">
          <div>
            <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-2.5">
              Quem pode visualizar seu perfil completo?
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(
                [
                  {
                    id: 'public' as ProfileVisibility,
                    title: 'Perfil Público',
                    desc: 'Qualquer pessoa logada no Thoth pode ver',
                    icon: Globe,
                  },
                  {
                    id: 'connections' as ProfileVisibility,
                    title: 'Somente Conexões',
                    desc: 'Apenas suas conexões aceitas veem detalhes',
                    icon: Users,
                  },
                  {
                    id: 'private' as ProfileVisibility,
                    title: 'Perfil Privado',
                    desc: 'Somente você vê suas seções e publicações',
                    icon: Lock,
                  },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = privacy.visibility === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => { setPrivacy({ ...privacy, visibility: opt.id }); markDirty(); }}
                    className={`p-3.5 rounded-2xl border text-left transition-all ${
                      active
                        ? 'bg-[#006c55]/10 border-[#006c55] ring-1 ring-[#006c55]'
                        : 'bg-slate-50/80 dark:bg-slate-800/40 border-slate-200/70 dark:border-white/5 hover:border-slate-300'
                    }`}
                  >
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center mb-2 ${active ? 'bg-[#006c55] text-white' : 'bg-slate-200/70 dark:bg-slate-700 text-slate-500 dark:text-slate-300'}`}>
                      <Icon size={15} />
                    </div>
                    <p className={`text-xs font-black ${active ? 'text-[#006c55] dark:text-emerald-400' : 'text-slate-800 dark:text-slate-100'}`}>
                      {opt.title}
                    </p>
                    <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Controles Granulares por Seção */}
          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
              Seções visíveis para visitantes autorizados
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(
                [
                  { key: 'showCourseAndUniversity', label: 'Exibir Curso e Universidade' },
                  { key: 'showLocation', label: 'Exibir Localização' },
                  { key: 'showBadgesWall', label: 'Exibir Mural de Emblemas' },
                  { key: 'showTimeline', label: 'Exibir Timeline de Posts' },
                  { key: 'showProjects', label: 'Exibir Meus Projetos' },
                  { key: 'showActivities', label: 'Exibir Minhas Atividades' },
                  { key: 'showCertificates', label: 'Exibir Meus Certificados' },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-white/5 cursor-pointer"
                >
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">{item.label}</span>
                  <input
                    type="checkbox"
                    checked={privacy[item.key]}
                    onChange={(e) => {
                      setPrivacy({ ...privacy, [item.key]: e.target.checked });
                      markDirty();
                    }}
                    className="rounded accent-[#006c55] w-4 h-4"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Mensagens Diretas */}
          <div className="p-3.5 rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-xs font-black text-slate-800 dark:text-slate-100">Quem pode iniciar conversa com você</p>
              <p className="text-[11px] text-slate-400">Controla o botão de mensagem no seu perfil</p>
            </div>
            <select
              value={privacy.allowMessagesFrom}
              onChange={(e) => {
                setPrivacy({ ...privacy, allowMessagesFrom: e.target.value as 'everyone' | 'connections' });
                markDirty();
              }}
              className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs font-bold text-[#006c55] dark:text-emerald-400"
            >
              <option value="everyone">Todos no Thoth</option>
              <option value="connections">Somente Conexões</option>
            </select>
          </div>
        </div>
      )}
      </div>
    </ThothModalShell>
  );
};

export default ProfileEditModal;
