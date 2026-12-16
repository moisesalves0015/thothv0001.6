import React, { useEffect, useState, useMemo } from 'react';
import {
  GraduationCap,
  Building2,
  Plus,
  Trash2,
  Save,
  RotateCcw,
  Search,
  Loader2,
  CheckCircle2,
  X,
  Database,
  UserCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../contexts/AuthContext';
import { AcademicCatalogService } from '../../modules/academic/academic-catalog.service';
import {
  AcademicCatalogConfig,
  AcademicCourse,
  AcademicUniversity,
  DEFAULT_ACADEMIC_CATALOG,
  slugifyAcademicId,
} from '../../modules/academic/academic-catalog.utils';
import { UserService } from '../../modules/user/user.service';

export const MOISES_DEMO_PROFILE_PAYLOAD = {
  bio: 'Graduando na UERJ, criador e arquiteto do ecossistema acadêmico Thoth. Apaixonado por tecnologia educacional, produtos digitais escaláveis, inteligência artificial aplicada ao ensino superior e construção de comunidades universitárias.',
  course: 'Ciência da Computação',
  university: 'UERJ - Universidade do Estado do Rio de Janeiro',
  period: '8º período',
  location: 'Rio de Janeiro, RJ',
  website: 'https://thoth.app',
  lattesUrl: 'http://lattes.cnpq.br/',
  skills: [
    'Arquitetura Full-Stack',
    'TypeScript & React',
    'Firebase & Cloud',
    'Design de Produto',
    'Inteligência Artificial',
    'Gestão de Comunidades',
  ],
  interests: [
    'Inteligência Artificial',
    'Desenvolvimento Web',
    'Engenharia de Software',
    'Ciência de Dados',
    'Mobile & Apps',
  ],
  education: [
    {
      id: 'edu_uerj_grad',
      degree: 'Graduação',
      course: 'Ciência da Computação',
      institution: 'UERJ - Universidade do Estado do Rio de Janeiro',
      period: '2022 - Atual',
      status: 'Em andamento',
    },
    {
      id: 'edu_ext_ia',
      degree: 'Especialização',
      course: 'Extensão em Engenharia de Software e Produtos Digitais',
      institution: 'UERJ — Instituto de Matemática e Estatística',
      period: '2024 - 2025',
      status: 'Concluído',
    },
  ],
  trajectory: [
    {
      id: 'traj_thoth_founder',
      title: 'Fundador & Engenheiro de Produto',
      company: 'Plataforma Acadêmica Thoth',
      period: '2024 - Atual',
      description: 'Idealização, arquitetura full-stack, CRM operacional, sistema de eventos/certificados e rede acadêmica integrada.',
    },
    {
      id: 'traj_ic_uerj',
      title: 'Pesquisador de Iniciação Científica',
      company: 'Laboratório de Sistemas Inteligentes — UERJ',
      period: '2023 - 2025',
      description: 'Pesquisa em recomendação de conteúdos acadêmicos, organização de estudos e interfaces colaborativas.',
    },
  ],
  projects: [
    {
      id: 'proj_thoth_ecosystem',
      title: 'Thoth — Ecossistema Acadêmico & Rede Social',
      category: 'Tecnologia Educacional',
      status: 'Em andamento',
      period: '2024 - Atual',
      description: 'Plataforma completa integrando disciplinas, feed acadêmico, eventos com emissão de certificados oficiais A4, chat em tempo real e hub de gráficas parceiras.',
      link: 'https://thoth.app',
    },
    {
      id: 'proj_thoth_print',
      title: 'Thoth Print — Fila Inteligente de Gráficas Universitárias',
      category: 'Operação & SaaS',
      status: 'Concluído',
      period: '2025',
      description: 'Sistema de pedidos de impressão com código de retirada seguro, cálculo automático de folhas/encadernação e painel CRM para gráficas parceiras.',
      link: 'https://thoth.app',
    },
    {
      id: 'proj_cert_engine',
      title: 'Motor de Certificados Digitais Verificáveis',
      category: 'Pesquisa Aplicada',
      status: 'Concluído',
      period: '2026',
      description: 'Emissão de certificados acadêmicos em PDF A4 com recorte automático de assinaturas, validação pública por código e trilha de auditoria.',
      link: 'https://thoth.app',
    },
  ],
  activities: [
    {
      id: 'act_semana_comp',
      title: 'Organização da Semana de Computação UERJ',
      type: 'evento',
      organization: 'Centro Acadêmico de Computação — UERJ',
      role: 'Coordenador de Tecnologia',
      period: '2024 - 2025',
      description: 'Coordenação de inscrições digitais, credenciamento e emissão automatizada de certificados para mais de 400 participantes.',
    },
    {
      id: 'act_monitoria_ed',
      title: 'Monitoria de Estruturas de Dados e Algoritmos',
      type: 'academica',
      organization: 'IME / UERJ',
      role: 'Monitor Voluntário',
      period: '2024',
      description: 'Apoio semanal a turmas de graduação com listas de exercícios, revisões para provas e oficinas práticas.',
    },
    {
      id: 'act_liga_inovacao',
      title: 'Liga Universitária de Inovação e Startups',
      type: 'extensao',
      organization: 'UERJ Empreende',
      role: 'Diretor de Produto',
      period: '2025 - Atual',
      description: 'Mentoria para projetos estudantis de base tecnológica e conexão com o ecossistema de inovação do Rio de Janeiro.',
    },
  ],
};

const AcademicCatalogAdmin: React.FC = () => {
  const { user } = useAuth();
  const [catalog, setCatalog] = useState<AcademicCatalogConfig>(DEFAULT_ACADEMIC_CATALOG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [seedingProfile, setSeedingProfile] = useState(false);

  // Nova universidade
  const [newUnivAcronym, setNewUnivAcronym] = useState('');
  const [newUnivName, setNewUnivName] = useState('');
  const [newUnivDomain, setNewUnivDomain] = useState('');

  // Novo curso
  const [courseSearch, setCourseSearch] = useState('');
  const [newCourseName, setNewCourseName] = useState('');
  const [newCourseArea, setNewCourseArea] = useState('Exatas & Tecnologia');
  const [newCourseInterests, setNewCourseInterests] = useState('');
  const [interestDraftByCourse, setInterestDraftByCourse] = useState<Record<string, string>>({});

  useEffect(() => {
    setLoading(true);
    const unsub = AcademicCatalogService.subscribeCatalog((data) => {
      setCatalog(data);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const filteredCourses = useMemo(() => {
    const q = courseSearch.trim().toLowerCase();
    if (!q) return catalog.courses;
    return catalog.courses.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.area.toLowerCase().includes(q) ||
        c.interests.some((i) => i.toLowerCase().includes(q))
    );
  }, [catalog.courses, courseSearch]);

  const handleSave = async (nextCatalog: AcademicCatalogConfig = catalog) => {
    setSaving(true);
    try {
      await AcademicCatalogService.saveCatalog(nextCatalog, user?.email || user?.uid);
      toast.success('Catálogo acadêmico salvo no Firestore!');
    } catch (err) {
      console.error(err);
      toast.error('Erro ao salvar catálogo acadêmico.');
    } finally {
      setSaving(false);
    }
  };

  const handleSeedInitial = async () => {
    if (!window.confirm('Injetar o catálogo inicial (UERJ + 24 cursos com interesses específicos) no Firestore?')) {
      return;
    }
    setSaving(true);
    try {
      const seeded = await AcademicCatalogService.seedDefaultCatalog(user?.email || user?.uid);
      setCatalog(seeded);
      toast.success('Catálogo inicial da UERJ injetado no banco de dados!');
    } catch (err) {
      console.error(err);
      toast.error('Erro ao injetar catálogo inicial.');
    } finally {
      setSaving(false);
    }
  };

  const handleSeedMoisesProfile = async () => {
    setSeedingProfile(true);
    try {
      const target = await UserService.getUserByUsername('moises');
      if (!target?.uid) {
        toast.error('Usuário @moises não encontrado no Firestore.');
        return;
      }
      await UserService.updateProfile(target.uid, MOISES_DEMO_PROFILE_PAYLOAD);
      toast.success('Perfil @moises populado com Sobre Mim, Formação, Projetos e Atividades!');
    } catch (err) {
      console.error(err);
      toast.error('Erro ao popular o perfil @moises.');
    } finally {
      setSeedingProfile(false);
    }
  };

  const handleAddUniversity = () => {
    if (!newUnivAcronym.trim() || !newUnivName.trim()) {
      toast.error('Informe sigla e nome da universidade.');
      return;
    }
    const univ: AcademicUniversity = {
      id: slugifyAcademicId(newUnivAcronym),
      acronym: newUnivAcronym.trim().toUpperCase(),
      name: newUnivName.trim(),
      active: true,
      emailDomains: newUnivDomain
        .split(',')
        .map((d) => d.trim().toLowerCase())
        .filter(Boolean),
    };
    const next = { ...catalog, universities: [...catalog.universities, univ] };
    setCatalog(next);
    setNewUnivAcronym('');
    setNewUnivName('');
    setNewUnivDomain('');
    handleSave(next);
  };

  const handleAddCourse = () => {
    if (!newCourseName.trim()) {
      toast.error('Informe o nome do curso.');
      return;
    }
    const interests = newCourseInterests
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const course: AcademicCourse = {
      id: slugifyAcademicId(newCourseName),
      name: newCourseName.trim(),
      area: newCourseArea.trim() || 'Geral',
      active: true,
      interests: interests.length > 0 ? interests : ['Pesquisa Acadêmica', 'Projetos Práticos', 'Extensão'],
    };
    const next = { ...catalog, courses: [course, ...catalog.courses] };
    setCatalog(next);
    setNewCourseName('');
    setNewCourseInterests('');
    handleSave(next);
  };

  const handleAddInterestToCourse = (courseId: string) => {
    const val = (interestDraftByCourse[courseId] || '').trim();
    if (!val) return;
    const next: AcademicCatalogConfig = {
      ...catalog,
      courses: catalog.courses.map((c) =>
        c.id === courseId
          ? { ...c, interests: Array.from(new Set([...c.interests, val])) }
          : c
      ),
    };
    setCatalog(next);
    setInterestDraftByCourse((prev) => ({ ...prev, [courseId]: '' }));
  };

  if (loading) {
    return (
      <div className="py-12 flex items-center justify-center text-slate-400 gap-2">
        <Loader2 size={18} className="animate-spin text-[#006c55]" />
        <span className="text-xs font-semibold">Carregando catálogo acadêmico...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Barra de Ações Operacionais */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <GraduationCap size={16} className="text-[#006c55]" />
            Catálogo Acadêmico (Universidades, Cursos e Interesses)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Alimenta o Cadastro e o Onboarding em tempo real ({catalog.universities.filter((u) => u.active).length} universidade ativa • {catalog.courses.filter((c) => c.active).length} cursos ativos)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={seedingProfile}
            onClick={handleSeedMoisesProfile}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-[#006c55] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {seedingProfile ? <Loader2 size={13} className="animate-spin" /> : <UserCheck size={13} />}
            Popular @moises
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSeedInitial}
            className="h-9 px-3 rounded-lg border border-emerald-600/30 bg-emerald-50 dark:bg-emerald-950/40 text-[#006c55] dark:text-emerald-300 hover:bg-emerald-100 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Database size={13} /> Injetar Catálogo UERJ
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave()}
            className="h-9 px-4 rounded-lg bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
            Salvar Alterações
          </button>
        </div>
      </div>

      {/* Seção 1: Universidades */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Building2 size={14} className="text-[#006c55]" /> Universidades Cadastradas
          </h3>
        </div>

        <div className="space-y-2">
          {catalog.universities.map((univ) => (
            <div
              key={univ.id}
              className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-[#006c55]/10 text-[#006c55] dark:text-emerald-400 text-[10px] font-bold">
                    {univ.acronym}
                  </span>
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{univ.name}</p>
                </div>
                {univ.emailDomains && univ.emailDomains.length > 0 && (
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Domínios: {univ.emailDomains.join(', ')}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setCatalog({
                      ...catalog,
                      universities: catalog.universities.map((u) =>
                        u.id === univ.id ? { ...u, active: !u.active } : u
                      ),
                    })
                  }
                  className={`h-7 px-2.5 rounded text-[11px] font-semibold border ${
                    univ.active
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {univ.active ? 'Ativa no Cadastro' : 'Inativa'}
                </button>
                {catalog.universities.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setCatalog({
                        ...catalog,
                        universities: catalog.universities.filter((u) => u.id !== univ.id),
                      })
                    }
                    className="p-1.5 text-slate-400 hover:text-rose-600"
                    title="Remover universidade"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <input
            type="text"
            value={newUnivAcronym}
            onChange={(e) => setNewUnivAcronym(e.target.value)}
            placeholder="Sigla (ex: UFRJ)"
            className="h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
          />
          <input
            type="text"
            value={newUnivName}
            onChange={(e) => setNewUnivName(e.target.value)}
            placeholder="Nome completo da universidade"
            className="sm:col-span-2 h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
          />
          <button
            type="button"
            onClick={handleAddUniversity}
            className="h-10 px-3 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <Plus size={14} /> Adicionar
          </button>
        </div>
      </div>

      {/* Seção 2: Cursos & Interesses Específicos */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Cursos e Interesses Vinculados ({catalog.courses.length})
          </h3>
          <div className="relative w-full sm:w-64">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={courseSearch}
              onChange={(e) => setCourseSearch(e.target.value)}
              placeholder="Filtrar cursos..."
              className="w-full h-9 pl-9 pr-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
            />
          </div>
        </div>

        {/* Adicionar Novo Curso */}
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
          <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Novo Curso</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={newCourseName}
              onChange={(e) => setNewCourseName(e.target.value)}
              placeholder="Nome do curso (ex: Estatística)"
              className="h-10 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={newCourseArea}
              onChange={(e) => setNewCourseArea(e.target.value)}
              placeholder="Área (ex: Exatas & Tecnologia)"
              className="h-10 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={handleAddCourse}
              className="h-10 px-3 rounded-lg bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Plus size={14} /> Cadastrar Curso
            </button>
          </div>
          <input
            type="text"
            value={newCourseInterests}
            onChange={(e) => setNewCourseInterests(e.target.value)}
            placeholder="Interesses sugeridos separados por vírgula (ex: Estatística Aplicada, Machine Learning, Bioestatística)"
            className="w-full h-10 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
          />
        </div>

        {/* Lista de Cursos */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 max-h-[540px] overflow-y-auto pr-1">
          {filteredCourses.map((course) => (
            <div
              key={course.id}
              className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/70 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{course.name}</p>
                  <p className="text-[10.5px] text-slate-500 dark:text-slate-400">{course.area}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setCatalog({
                        ...catalog,
                        courses: catalog.courses.map((c) =>
                          c.id === course.id ? { ...c, active: !c.active } : c
                        ),
                      })
                    }
                    className={`h-6 px-2 rounded text-[10px] font-semibold ${
                      course.active
                        ? 'bg-emerald-500/15 text-[#006c55] dark:text-emerald-300'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                    }`}
                  >
                    {course.active ? 'Ativo' : 'Oculto'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setCatalog({
                        ...catalog,
                        courses: catalog.courses.filter((c) => c.id !== course.id),
                      })
                    }
                    className="p-1 text-slate-400 hover:text-rose-600"
                    title="Remover curso"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1">
                {course.interests.map((interest) => (
                  <span
                    key={interest}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10.5px] font-medium text-slate-700 dark:text-slate-200"
                  >
                    {interest}
                    <button
                      type="button"
                      onClick={() =>
                        setCatalog({
                          ...catalog,
                          courses: catalog.courses.map((c) =>
                            c.id === course.id
                              ? { ...c, interests: c.interests.filter((x) => x !== interest) }
                              : c
                          ),
                        })
                      }
                      className="text-slate-400 hover:text-rose-500"
                    >
                      <X size={10} />
                    </button>
                  </span>
                ))}
              </div>

              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={interestDraftByCourse[course.id] || ''}
                  onChange={(e) =>
                    setInterestDraftByCourse((prev) => ({ ...prev, [course.id]: e.target.value }))
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddInterestToCourse(course.id);
                    }
                  }}
                  placeholder="Novo interesse para este curso..."
                  className="flex-1 h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => handleAddInterestToCourse(course.id)}
                  className="h-9 px-2.5 rounded-lg bg-[#006c55]/10 text-[#006c55] dark:text-emerald-400 hover:bg-[#006c55] hover:text-white text-xs font-semibold"
                >
                  <Plus size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default AcademicCatalogAdmin;
