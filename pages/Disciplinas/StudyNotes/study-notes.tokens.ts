import { StudyNoteColor, StudyNoteSourceType, StudyNoteStatus } from '../../../types';

export const NOTE_COLOR_META: Record<
  StudyNoteColor,
  {
    label: string;
    meaning: string;
    cardBg: string;
    cardBorder: string;
    tapeBg: string;
    dotBg: string;
  }
> = {
  yellow: {
    label: 'Ideia principal',
    meaning: 'Ponto central da aula ou leitura',
    cardBg: 'bg-[#FFFBE6] dark:bg-[#2B2614]',
    cardBorder: 'border-amber-200/90 dark:border-amber-500/30',
    tapeBg: 'bg-amber-300/60 dark:bg-amber-400/25',
    dotBg: 'bg-amber-400',
  },
  blue: {
    label: 'Conceito',
    meaning: 'Definição, fórmula ou termo técnico',
    cardBg: 'bg-[#EFF7FF] dark:bg-[#142333]',
    cardBorder: 'border-sky-200/90 dark:border-sky-500/30',
    tapeBg: 'bg-sky-300/55 dark:bg-sky-400/25',
    dotBg: 'bg-sky-500',
  },
  green: {
    label: 'Entendido',
    meaning: 'Conteúdo compreendido ou dominado',
    cardBg: 'bg-[#EEFBF4] dark:bg-[#112A22]',
    cardBorder: 'border-emerald-200/90 dark:border-emerald-500/30',
    tapeBg: 'bg-emerald-300/55 dark:bg-emerald-400/25',
    dotBg: 'bg-[#006c55]',
  },
  rose: {
    label: 'Dúvida',
    meaning: 'Ponto para perguntar ou revisar',
    cardBg: 'bg-[#FFF1F4] dark:bg-[#2F161E]',
    cardBorder: 'border-rose-200/90 dark:border-rose-500/30',
    tapeBg: 'bg-rose-300/55 dark:bg-rose-400/25',
    dotBg: 'bg-rose-500',
  },
  lilac: {
    label: 'Referência',
    meaning: 'Conexão, citação ou leitura complementar',
    cardBg: 'bg-[#F6F2FF] dark:bg-[#231B33]',
    cardBorder: 'border-violet-200/90 dark:border-violet-500/30',
    tapeBg: 'bg-violet-300/55 dark:bg-violet-400/25',
    dotBg: 'bg-violet-500',
  },
  cream: {
    label: 'Nota geral',
    meaning: 'Anotação livre ou rascunho de estudo',
    cardBg: 'bg-[#FCFBF7] dark:bg-[#1E222B]',
    cardBorder: 'border-slate-200/90 dark:border-white/12',
    tapeBg: 'bg-stone-300/55 dark:bg-white/15',
    dotBg: 'bg-stone-400',
  },
};

export const NOTE_STATUS_META: Record<
  StudyNoteStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  to_study: {
    label: 'A estudar',
    badgeClass: 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200',
    dotClass: 'bg-slate-400',
  },
  in_progress: {
    label: 'Em estudo',
    badgeClass: 'bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-200',
    dotClass: 'bg-sky-500',
  },
  reviewing: {
    label: 'Revisando',
    badgeClass: 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200',
    dotClass: 'bg-amber-500',
  },
  mastered: {
    label: 'Dominado',
    badgeClass: 'bg-emerald-100 text-[#006c55] dark:bg-emerald-500/20 dark:text-emerald-200',
    dotClass: 'bg-[#006c55]',
  },
  paused: {
    label: 'Pausado',
    badgeClass: 'bg-stone-100 text-stone-600 dark:bg-white/10 dark:text-slate-400',
    dotClass: 'bg-stone-400',
  },
};

export const SOURCE_TYPE_LABELS: Record<StudyNoteSourceType, string> = {
  lesson: 'Aula',
  material: 'Material',
  assignment: 'Trabalho',
  evaluation: 'Avaliação',
  announcement: 'Aviso',
  reminder: 'Lembrete',
  faq: 'Dúvida',
  discipline: 'Ementa',
};

export const SUGGESTED_TAGS = [
  'Resumo',
  'Fichamento',
  'CaiNaProva',
  'Dúvida',
  'Definição',
  'Exemplo',
  'Referência',
  'Revisar',
];

export const SUGGESTED_GROUPS = [
  'Visão geral',
  'Conceitos principais',
  'A estudar',
  'Revisar antes da prova',
  'Dúvidas',
  'Dominado',
  'Referências',
];

export interface StudyNoteTemplate {
  id: string;
  label: string;
  color: StudyNoteColor;
  defaultTags: string[];
  titlePrefix: string;
  body: string;
}

export const STUDY_NOTE_TEMPLATES: StudyNoteTemplate[] = [
  {
    id: 'lesson_summary',
    label: 'Resumo da aula',
    color: 'yellow',
    defaultTags: ['Resumo'],
    titlePrefix: 'Resumo — ',
    body: '## Ideia central da aula\n\n\n## Pontos-chave\n- \n- \n\n## O que revisar depois\n- [ ] ',
  },
  {
    id: 'text_fichamento',
    label: 'Fichamento de texto',
    color: 'lilac',
    defaultTags: ['Fichamento', 'Referência'],
    titlePrefix: 'Fichamento — ',
    body: '## Referência bibliográfica\n\n## Tese principal do autor\n\n## Citações importantes\n> ""\n\n## Minha análise crítica\n',
  },
  {
    id: 'concept',
    label: 'Conceito',
    color: 'blue',
    defaultTags: ['Definição'],
    titlePrefix: 'Conceito: ',
    body: '## Definição com minhas palavras\n\n## Exemplo prático\n\n## Conexão com outros temas\n',
  },
  {
    id: 'doubt',
    label: 'Dúvida para perguntar',
    color: 'rose',
    defaultTags: ['Dúvida'],
    titlePrefix: 'Dúvida: ',
    body: '## O que não ficou claro\n\n## Onde apareceu (aula / página)\n\n## Pergunta objetiva para o professor\n',
  },
  {
    id: 'exam_prep',
    label: 'Preparação para prova',
    color: 'yellow',
    defaultTags: ['CaiNaProva', 'Revisar'],
    titlePrefix: 'Revisão de prova — ',
    body: '## Tópicos cobrados\n- [ ] \n- [ ] \n\n## Possíveis questões\n1. \n\n## Fórmulas / definições essenciais\n',
  },
  {
    id: 'critical_reading',
    label: 'Leitura crítica',
    color: 'cream',
    defaultTags: ['Fichamento'],
    titlePrefix: 'Leitura crítica — ',
    body: '## Problema levantado\n\n## Argumentos fortes\n- \n\n## Limitações ou contrapontos\n- \n',
  },
  {
    id: 'study_plan',
    label: 'Plano de estudo',
    color: 'green',
    defaultTags: ['Revisar'],
    titlePrefix: 'Plano de estudo — ',
    body: '## Objetivo desta semana\n\n## Checklist de estudo\n- [ ] Ler material base\n- [ ] Fazer resumo próprio\n- [ ] Resolver exercícios\n',
  },
];
