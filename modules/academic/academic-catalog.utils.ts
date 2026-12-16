/**
 * Catálogo Acadêmico oficial do THOTH (Universidades, Cursos e Interesses por Curso).
 * Persistido no Firestore em `systemConfig/academicCatalog` e administrável pelo CRM.
 */

export interface AcademicUniversity {
  id: string;
  acronym: string;
  name: string;
  active: boolean;
  emailDomains?: string[];
}

export interface AcademicCourse {
  id: string;
  name: string;
  area: string;
  interests: string[];
  active: boolean;
}

export interface AcademicCatalogConfig {
  universities: AcademicUniversity[];
  courses: AcademicCourse[];
  updatedAt?: string;
}

export const DEFAULT_UNIVERSITIES: AcademicUniversity[] = [
  {
    id: 'uerj',
    acronym: 'UERJ',
    name: 'UERJ - Universidade do Estado do Rio de Janeiro',
    active: true,
    emailDomains: ['uerj.br', 'grad.uerj.br'],
  },
];

export const DEFAULT_COURSES: AcademicCourse[] = [
  {
    id: 'ciencia-computacao',
    name: 'Ciência da Computação',
    area: 'Exatas & Tecnologia',
    active: true,
    interests: [
      'Inteligência Artificial',
      'Desenvolvimento Web',
      'Ciência de Dados',
      'Segurança da Informação',
      'Engenharia de Software',
      'Sistemas Distribuídos',
      'Algoritmos e Competições',
      'Mobile & Apps',
      'Computação Gráfica',
    ],
  },
  {
    id: 'engenharia-computacao',
    name: 'Engenharia de Computação',
    area: 'Exatas & Tecnologia',
    active: true,
    interests: [
      'Sistemas Embarcados',
      'Robótica',
      'Internet das Coisas (IoT)',
      'Inteligência Artificial',
      'Arquitetura de Hardware',
      'Redes de Computadores',
      'Automação Industrial',
      'Desenvolvimento Full-Stack',
    ],
  },
  {
    id: 'engenharia-civil',
    name: 'Engenharia Civil',
    area: 'Exatas & Tecnologia',
    active: true,
    interests: [
      'Estruturas e Concreto',
      'BIM e Modelagem 3D',
      'Geotecnia',
      'Saneamento e Hidráulica',
      'Construção Sustentável',
      'Gestão de Obras',
      'Transportes e Mobilidade',
      'Urbanismo',
    ],
  },
  {
    id: 'engenharia-producao',
    name: 'Engenharia de Produção',
    area: 'Exatas & Tecnologia',
    active: true,
    interests: [
      'Gestão de Projetos',
      'Logística e Supply Chain',
      'Pesquisa Operacional',
      'Qualidade e Lean',
      'Finanças Corporativas',
      'Inovação e Startups',
      'Análise de Dados',
      'Sustentabilidade Industrial',
    ],
  },
  {
    id: 'engenharia-mecanica',
    name: 'Engenharia Mecânica',
    area: 'Exatas & Tecnologia',
    active: true,
    interests: [
      'Termodinâmica e Energia',
      'Automotiva e Aeroespacial',
      'Projetos CAD/CAE',
      'Manufatura Avançada',
      'Mecânica dos Fluidos',
      'Robótica e Mecatrônica',
      'Materiais e Metalurgia',
      'Energias Renováveis',
    ],
  },
  {
    id: 'engenharia-quimica',
    name: 'Engenharia Química',
    area: 'Exatas & Tecnologia',
    active: true,
    interests: [
      'Processos Industriais',
      'Petróleo e Gás',
      'Biotecnologia',
      'Polímeros e Materiais',
      'Meio Ambiente e Efluentes',
      'Cosméticos e Fármacos',
      'Energia Limpa',
      'Catálise',
    ],
  },
  {
    id: 'direito',
    name: 'Direito',
    area: 'Humanas & Sociais',
    active: true,
    interests: [
      'Direito Constitucional',
      'Direito Penal',
      'Direito Civil e Contratos',
      'Direito Digital e LGPD',
      'Direitos Humanos',
      'Direito Tributário',
      'Direito do Trabalho',
      'Direito Internacional',
      'Concursos Públicos',
    ],
  },
  {
    id: 'medicina',
    name: 'Medicina',
    area: 'Saúde',
    active: true,
    interests: [
      'Clínica Médica',
      'Cirurgia Geral',
      'Pediatria',
      'Cardiologia',
      'Neurologia',
      'Saúde Pública e SUS',
      'Pesquisa Clínica',
      'Emergência e UTI',
      'Residência Médica',
    ],
  },
  {
    id: 'enfermagem',
    name: 'Enfermagem',
    area: 'Saúde',
    active: true,
    interests: [
      'Saúde Coletiva',
      'Enfermagem Hospitalar',
      'Urgência e Emergência',
      'Obstetrícia e Neonatologia',
      'Gestão em Saúde',
      'Cuidados Paliativos',
      'Saúde Mental',
      'Atenção Primária',
    ],
  },
  {
    id: 'odontologia',
    name: 'Odontologia',
    area: 'Saúde',
    active: true,
    interests: [
      'Ortodontia',
      'Implantodontia',
      'Cirurgia Bucomaxilofacial',
      'Endodontia',
      'Dentística Estética',
      'Odontopediatria',
      'Periodontia',
      'Saúde Bucal Coletiva',
    ],
  },
  {
    id: 'nutricao',
    name: 'Nutrição',
    area: 'Saúde',
    active: true,
    interests: [
      'Nutrição Clínica',
      'Nutrição Esportiva',
      'Segurança Alimentar',
      'Nutrição Materno-Infantil',
      'Saúde Pública',
      'Gastronomia Funcional',
      'Comportamento Alimentar',
      'Pesquisa em Alimentos',
    ],
  },
  {
    id: 'psicologia',
    name: 'Psicologia',
    area: 'Humanas & Saúde',
    active: true,
    interests: [
      'Psicologia Clínica',
      'Psicanálise',
      'Terapia Cognitivo-Comportamental',
      'Neuropsicologia',
      'Psicologia Social',
      'Psicologia Organizacional',
      'Saúde Mental',
      'Psicologia Escolar',
    ],
  },
  {
    id: 'administracao',
    name: 'Administração',
    area: 'Sociais Aplicadas',
    active: true,
    interests: [
      'Empreendedorismo',
      'Marketing Estratégico',
      'Finanças e Investimentos',
      'Gestão de Pessoas',
      'Consultoria Empresarial',
      'Produtos Digitais',
      'ESG e Sustentabilidade',
      'Gestão Pública',
    ],
  },
  {
    id: 'ciencias-economicas',
    name: 'Ciências Econômicas',
    area: 'Sociais Aplicadas',
    active: true,
    interests: [
      'Macroeconomia',
      'Mercado Financeiro',
      'Econometria',
      'Políticas Públicas',
      'Desenvolvimento Econômico',
      'Economia Internacional',
      'Finanças Quantitativas',
      'Economia Comportamental',
    ],
  },
  {
    id: 'ciencias-contabeis',
    name: 'Ciências Contábeis',
    area: 'Sociais Aplicadas',
    active: true,
    interests: [
      'Auditoria',
      'Planejamento Tributário',
      'Controladoria',
      'Contabilidade Societária',
      'Perícia Contábil',
      'Finanças Corporativas',
      'Compliance e Governança',
      'Contabilidade Pública',
    ],
  },
  {
    id: 'arquitetura-urbanismo',
    name: 'Arquitetura e Urbanismo',
    area: 'Artes & Design',
    active: true,
    interests: [
      'Projeto Arquitetônico',
      'Planejamento Urbano',
      'Design de Interiores',
      'Patrimônio Histórico',
      'Arquitetura Sustentável',
      'Paisagismo',
      'BIM e Modelagem',
      'Habitação Social',
    ],
  },
  {
    id: 'design',
    name: 'Design',
    area: 'Artes & Design',
    active: true,
    interests: [
      'UX / UI Design',
      'Identidade Visual e Branding',
      'Design Editorial',
      'Design de Produto',
      'Motion Design',
      'Tipografia',
      'Ilustração Digital',
      'Design Thinking',
    ],
  },
  {
    id: 'jornalismo',
    name: 'Jornalismo',
    area: 'Comunicação',
    active: true,
    interests: [
      'Jornalismo Investigativo',
      'Jornalismo Digital',
      'Audiojornalismo e Podcasts',
      'Fotojornalismo',
      'Jornalismo de Dados',
      'Cultura e Entretenimento',
      'Assessoria de Imprensa',
      'Política e Sociedade',
    ],
  },
  {
    id: 'relacoes-publicas',
    name: 'Relações Públicas',
    area: 'Comunicação',
    active: true,
    interests: [
      'Comunicação Corporativa',
      'Gestão de Crise',
      'Eventos e Cerimonial',
      'Branding e Reputação',
      'Mídias Sociais',
      'Comunicação Interna',
      'Relações Governamentais',
      'Marketing de Influência',
    ],
  },
  {
    id: 'pedagogia',
    name: 'Pedagogia',
    area: 'Educação & Humanas',
    active: true,
    interests: [
      'Educação Infantil',
      'Alfabetização e Letramento',
      'Educação Inclusiva',
      'Tecnologias Educacionais',
      'Gestão Escolar',
      'Políticas Educacionais',
      'Psicopedagogia',
      'Ensino Híbrido',
    ],
  },
  {
    id: 'letras',
    name: 'Letras',
    area: 'Educação & Humanas',
    active: true,
    interests: [
      'Literatura Brasileira',
      'Linguística Aplicada',
      'Tradução e Revisão',
      'Escrita Criativa',
      'Ensino de Idiomas',
      'Produção Editorial',
      'Análise do Discurso',
      'Literatura Comparada',
    ],
  },
  {
    id: 'historia',
    name: 'História',
    area: 'Educação & Humanas',
    active: true,
    interests: [
      'História do Brasil',
      'História Contemporânea',
      'Patrimônio e Museologia',
      'História da Arte',
      'Pesquisa Documental',
      'História Política',
      'Ensino de História',
      'História Oral',
    ],
  },
  {
    id: 'ciencias-biologicas',
    name: 'Ciências Biológicas',
    area: 'Biológicas',
    active: true,
    interests: [
      'Genética e Biologia Molecular',
      'Ecologia e Conservação',
      'Biologia Marinha',
      'Microbiologia',
      'Botânica',
      'Zoologia',
      'Biotecnologia',
      'Divulgação Científica',
    ],
  },
  {
    id: 'matematica',
    name: 'Matemática',
    area: 'Exatas & Tecnologia',
    active: true,
    interests: [
      'Matemática Pura',
      'Matemática Aplicada',
      'Estatística e Probabilidade',
      'Olimpíadas de Matemática',
      'Educação Matemática',
      'Criptografia',
      'Modelagem Computacional',
      'Finanças Quantitativas',
    ],
  },
];

export const DEFAULT_ACADEMIC_CATALOG: AcademicCatalogConfig = {
  universities: DEFAULT_UNIVERSITIES,
  courses: DEFAULT_COURSES,
};

export function normalizeAcademicCatalog(raw?: Partial<AcademicCatalogConfig> | null): AcademicCatalogConfig {
  const universities =
    Array.isArray(raw?.universities) && raw.universities.length > 0
      ? raw.universities.map((u) => ({
          id: String(u.id || '').trim() || slugifyAcademicId(u.name || u.acronym || 'univ'),
          acronym: String(u.acronym || '').trim().toUpperCase(),
          name: String(u.name || '').trim(),
          active: u.active !== false,
          emailDomains: Array.isArray(u.emailDomains) ? u.emailDomains : [],
        }))
      : DEFAULT_UNIVERSITIES;

  const courses =
    Array.isArray(raw?.courses) && raw.courses.length > 0
      ? raw.courses.map((c) => ({
          id: String(c.id || '').trim() || slugifyAcademicId(c.name || 'curso'),
          name: String(c.name || '').trim(),
          area: String(c.area || 'Geral').trim(),
          active: c.active !== false,
          interests: Array.isArray(c.interests)
            ? Array.from(new Set(c.interests.map((i) => String(i).trim()).filter(Boolean)))
            : [],
        }))
      : DEFAULT_COURSES;

  return {
    universities,
    courses,
    updatedAt: raw?.updatedAt,
  };
}

export function slugifyAcademicId(text: string): string {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || `item-${Date.now()}`;
}

export function getActiveUniversities(catalog: AcademicCatalogConfig): AcademicUniversity[] {
  return catalog.universities.filter((u) => u.active);
}

export function getActiveCourses(catalog: AcademicCatalogConfig): AcademicCourse[] {
  return catalog.courses.filter((c) => c.active);
}

/**
 * Retorna exclusivamente os interesses voltados para o curso selecionado.
 */
export function getInterestsForCourse(
  catalog: AcademicCatalogConfig,
  courseNameOrId: string
): string[] {
  const clean = String(courseNameOrId || '').trim().toLowerCase();
  if (!clean) return [];
  const match = catalog.courses.find(
    (c) => c.id.toLowerCase() === clean || c.name.toLowerCase() === clean
  );
  return match ? match.interests : [];
}
