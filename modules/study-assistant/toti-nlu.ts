/**
 * Camada 1 — Reconhecimento Determinístico do Toti (sem IA generativa, sem LLM, sem API externa).
 * Ordem de reconhecimento em camadas:
 * 1. Normalização (caixa, acentos, espaços, pontuação)
 * 2. Comandos exatos
 * 3. Aliases cadastrados
 * 4. Padrões com placeholders tipados e validados
 * 5. Contexto da tela atual
 * 6. Fallback útil
 */

export const TOTI_GRAMMAR_VERSION = '1.0.0';

export type StudyIntent =
  | 'resume_last_position'
  | 'list_active_disciplines'
  | 'list_attention_items'
  | 'open_material'
  | 'open_page'
  | 'create_note'
  | 'create_question'
  | 'show_notes'
  | 'show_material_notes'
  | 'start_session'
  | 'finish_session'
  | 'schedule_review'
  | 'start_review'
  | 'plan_week'
  | 'show_metrics'
  | 'correct_data'
  | 'global_search'
  | 'help'
  | 'cancel'
  | 'unknown';

export type MatchType =
  | 'exact'
  | 'alias'
  | 'pattern'
  | 'context'
  | 'ambiguous'
  | 'fallback';

export interface TotiScreenContext {
  route?: string;
  disciplineId?: string;
  disciplineName?: string;
  materialId?: string;
  materialName?: string;
  currentPage?: number;
  activeSessionId?: string | null;
}

export interface ParsedCommand {
  intent: StudyIntent;
  slots: Record<string, string | number | undefined>;
  matchType: MatchType;
  matchedRuleId: string;
  grammarVersion: string;
  rawText: string;
  normalizedText: string;
  validationError?: string;
}

export function normalizeCommandText(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[?!.,;]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const EXACT_COMMANDS: Record<string, { intent: StudyIntent; ruleId: string }> = {
  'de onde eu parei': { intent: 'resume_last_position', ruleId: 'exact.resume_last_position' },
  'onde eu parei': { intent: 'resume_last_position', ruleId: 'exact.resume_where_stopped' },
  'continuar estudo': { intent: 'resume_last_position', ruleId: 'exact.resume_continue_study' },
  'continuar leitura': { intent: 'resume_last_position', ruleId: 'exact.resume_continue_reading' },
  'quais disciplinas tenho': { intent: 'list_active_disciplines', ruleId: 'exact.list_disciplines' },
  'minhas disciplinas': { intent: 'list_active_disciplines', ruleId: 'exact.my_disciplines' },
  'o que preciso estudar': { intent: 'list_attention_items', ruleId: 'exact.attention_items' },
  'o que estudar hoje': { intent: 'list_attention_items', ruleId: 'exact.attention_today' },
  'quais notas fiz neste arquivo': { intent: 'show_material_notes', ruleId: 'exact.material_notes' },
  'notas deste arquivo': { intent: 'show_material_notes', ruleId: 'exact.material_notes_short' },
  'finalizar sessao': { intent: 'finish_session', ruleId: 'exact.finish_session' },
  'encerrar sessao': { intent: 'finish_session', ruleId: 'exact.end_session' },
  'o que tenho para revisar': { intent: 'start_review', ruleId: 'exact.start_review' },
  'minhas revisoes de hoje': { intent: 'start_review', ruleId: 'exact.today_reviews' },
  'organizar minha semana': { intent: 'plan_week', ruleId: 'exact.plan_week' },
  'planejar semana': { intent: 'plan_week', ruleId: 'exact.plan_week_short' },
  'como esta minha organizacao': { intent: 'show_metrics', ruleId: 'exact.show_metrics' },
  'minhas metricas': { intent: 'show_metrics', ruleId: 'exact.metrics_short' },
  'essa pagina esta errada': { intent: 'correct_data', ruleId: 'exact.correct_page' },
  'corrigir posicao': { intent: 'correct_data', ruleId: 'exact.correct_position' },
  'o que voce consegue fazer': { intent: 'help', ruleId: 'exact.help_capabilities' },
  'ajuda': { intent: 'help', ruleId: 'exact.help' },
  'comandos': { intent: 'help', ruleId: 'exact.help_commands' },
  'cancelar': { intent: 'cancel', ruleId: 'exact.cancel' },
  'deixa pra la': { intent: 'cancel', ruleId: 'exact.cancel_colloquial' },
  'minhas notas recentes': { intent: 'show_notes', ruleId: 'exact.recent_notes' },
  'mostrar minhas notas': { intent: 'show_notes', ruleId: 'exact.show_notes' },
  'minhas notas': { intent: 'show_notes', ruleId: 'exact.show_notes_short' },
};

const ALIAS_PATTERNS: Array<{ intent: StudyIntent; ruleId: string; phrases: string[] }> = [
  {
    intent: 'resume_last_position',
    ruleId: 'alias.resume',
    phrases: ['retomar leitura', 'retomar estudo', 'ultimo arquivo', 'ultima pagina', 'voltar a ler'],
  },
  {
    intent: 'list_active_disciplines',
    ruleId: 'alias.disciplines',
    phrases: ['listar disciplinas', 'ver disciplinas', 'disciplinas ativas', 'materias ativas'],
  },
  {
    intent: 'list_attention_items',
    ruleId: 'alias.attention',
    phrases: ['o que fazer agora', 'proxima acao', 'prioridades', 'o que esta pendente', 'o que revisar ou estudar'],
  },
  {
    intent: 'start_review',
    ruleId: 'alias.review',
    phrases: ['revisoes pendentes', 'fila de revisao', 'iniciar revisao', 'revisar hoje'],
  },
  {
    intent: 'plan_week',
    ruleId: 'alias.plan_week',
    phrases: ['planejamento semanal', 'montar cronograma', 'blocos de estudo', 'time blocking'],
  },
  {
    intent: 'show_metrics',
    ruleId: 'alias.metrics',
    phrases: ['meu progresso', 'resumo da semana', 'sessoes registradas', 'como estou organizado'],
  },
  {
    intent: 'correct_data',
    ruleId: 'alias.correct',
    phrases: ['corrigir dados', 'ajustar pagina', 'status errado', 'mudar status'],
  },
  {
    intent: 'help',
    ruleId: 'alias.help',
    phrases: ['como funciona', 'exemplos de comandos', 'menu de comandos'],
  },
  {
    intent: 'cancel',
    ruleId: 'alias.cancel',
    phrases: ['esquece', 'parar acao', 'fechar isso', 'nao quero mais'],
  },
];

function parseRelativeDateToken(rawToken: string): { label: string; daysOffset: number } | null {
  const token = normalizeCommandText(rawToken);
  if (token === 'hoje') return { label: 'hoje', daysOffset: 0 };
  if (token === 'amanha') return { label: 'amanhã', daysOffset: 1 };
  if (token === 'depois de amanha') return { label: 'depois de amanhã', daysOffset: 2 };
  const inDays = token.match(/^em (\d+) dias?$/);
  if (inDays) {
    const n = parseInt(inDays[1], 10);
    if (n >= 0 && n <= 90) return { label: `em ${n} dia(s)`, daysOffset: n };
  }
  return null;
}

/**
 * Interpreta uma entrada de texto do estudante de forma 100% determinística.
 */
export function parseTotiCommand(
  rawText: string,
  context: TotiScreenContext = {}
): ParsedCommand {
  const normalizedText = normalizeCommandText(rawText);

  if (!normalizedText) {
    return {
      intent: 'unknown',
      slots: {},
      matchType: 'fallback',
      matchedRuleId: 'fallback.empty',
      grammarVersion: TOTI_GRAMMAR_VERSION,
      rawText,
      normalizedText,
    };
  }

  // 1. Comandos exatos
  const exact = EXACT_COMMANDS[normalizedText];
  if (exact) {
    const extraSlots: Record<string, string | number | undefined> = {};
    if (normalizedText === 'minhas notas recentes') extraSlots.filter = 'recent';
    return {
      intent: exact.intent,
      slots: extraSlots,
      matchType: 'exact',
      matchedRuleId: exact.ruleId,
      grammarVersion: TOTI_GRAMMAR_VERSION,
      rawText,
      normalizedText,
    };
  }

  // 2. Aliases cadastrados
  for (const group of ALIAS_PATTERNS) {
    if (group.phrases.some((p) => normalizedText === p || normalizedText.includes(p))) {
      return {
        intent: group.intent,
        slots: {},
        matchType: 'alias',
        matchedRuleId: group.ruleId,
        grammarVersion: TOTI_GRAMMAR_VERSION,
        rawText,
        normalizedText,
      };
    }
  }

  // 3. Padrões com placeholders tipados e validados

  // 3a. Ir para página <pageNumber>
  const pageMatch = normalizedText.match(/^(?:ir para(?: a)?|abrir(?: a)?|pagina)\s+(?:pagina\s+)?(-?\d+)$/);
  if (pageMatch) {
    const pageNumber = parseInt(pageMatch[1], 10);
    if (Number.isNaN(pageNumber) || pageNumber <= 0) {
      return {
        intent: 'open_page',
        slots: { pageNumber },
        matchType: 'pattern',
        matchedRuleId: 'pattern.open_page.invalid',
        grammarVersion: TOTI_GRAMMAR_VERSION,
        rawText,
        normalizedText,
        validationError: 'Informe um número de página positivo (maior que zero).',
      };
    }
    return {
      intent: 'open_page',
      slots: { pageNumber, materialId: context.materialId },
      matchType: 'pattern',
      matchedRuleId: 'pattern.open_page',
      grammarVersion: TOTI_GRAMMAR_VERSION,
      rawText,
      normalizedText,
    };
  }

  // 3b. Salvar nota <title>: <content> | Anotar que <content> | Criar nota <content>
  const titledNoteRaw = rawText.trim().match(/^(?:salvar|criar)\s+nota\s+([^:]{2,80}):\s*(.+)$/i);
  if (titledNoteRaw) {
    return {
      intent: 'create_note',
      slots: {
        title: titledNoteRaw[1].trim(),
        content: titledNoteRaw[2].trim(),
        disciplineId: context.disciplineId,
        materialId: context.materialId,
        pageNumber: context.currentPage,
      },
      matchType: 'pattern',
      matchedRuleId: 'pattern.create_note.titled',
      grammarVersion: TOTI_GRAMMAR_VERSION,
      rawText,
      normalizedText,
    };
  }

  const quickNoteRaw = rawText.trim().match(/^(?:anotar(?:\s+que)?|salvar\s+nota|criar\s+nota)\s+(.+)$/i);
  if (quickNoteRaw) {
    const content = quickNoteRaw[1].trim();
    return {
      intent: 'create_note',
      slots: {
        title: content.slice(0, 56),
        content,
        disciplineId: context.disciplineId,
        materialId: context.materialId,
        pageNumber: context.currentPage,
      },
      matchType: 'pattern',
      matchedRuleId: 'pattern.create_note.quick',
      grammarVersion: TOTI_GRAMMAR_VERSION,
      rawText,
      normalizedText,
    };
  }

  // 3c. Criar dúvida sobre <content>
  const doubtRaw = rawText.trim().match(/^(?:criar|registrar|anotar)\s+d[uú]vida(?:\s+sobre)?\s+(.+)$/i);
  if (doubtRaw) {
    return {
      intent: 'create_question',
      slots: {
        content: doubtRaw[1].trim(),
        disciplineId: context.disciplineId,
        materialId: context.materialId,
        pageNumber: context.currentPage,
      },
      matchType: 'pattern',
      matchedRuleId: 'pattern.create_question',
      grammarVersion: TOTI_GRAMMAR_VERSION,
      rawText,
      normalizedText,
    };
  }

  // 3d. Iniciar estudo [<topic>] por <durationMinutes> minutos | Estudar por <durationMinutes> minutos
  const sessionMatch = normalizedText.match(
    /^(?:iniciar\s+(?:estudo|sessao)|estudar)(?:\s+(.+?))?\s+por\s+(-?\d+)\s*(?:min|minutos?)$/
  );
  if (sessionMatch) {
    const topic = sessionMatch[1]?.trim() || undefined;
    const durationMinutes = parseInt(sessionMatch[2], 10);
    if (Number.isNaN(durationMinutes) || durationMinutes < 5 || durationMinutes > 240) {
      return {
        intent: 'start_session',
        slots: { topic, durationMinutes },
        matchType: 'pattern',
        matchedRuleId: 'pattern.start_session.invalid_duration',
        grammarVersion: TOTI_GRAMMAR_VERSION,
        rawText,
        normalizedText,
        validationError: 'A duração da sessão deve ficar entre 5 e 240 minutos.',
      };
    }
    return {
      intent: 'start_session',
      slots: { topic, durationMinutes, disciplineId: context.disciplineId },
      matchType: 'pattern',
      matchedRuleId: 'pattern.start_session.timed',
      grammarVersion: TOTI_GRAMMAR_VERSION,
      rawText,
      normalizedText,
    };
  }

  if (/^(?:iniciar\s+(?:estudo|sessao)|comecar\s+sessao|estudar\s+agora)$/.test(normalizedText)) {
    return {
      intent: 'start_session',
      slots: { durationMinutes: 25, disciplineId: context.disciplineId },
      matchType: 'alias',
      matchedRuleId: 'alias.start_session_default',
      grammarVersion: TOTI_GRAMMAR_VERSION,
      rawText,
      normalizedText,
    };
  }

  // 3e. Revisar <item?> <date> | Revisar amanhã
  const reviewDateOnly = normalizedText.match(/^revisar\s+(hoje|amanha|depois de amanha|em \d+ dias?)$/);
  if (reviewDateOnly) {
    const parsedDate = parseRelativeDateToken(reviewDateOnly[1]);
    return {
      intent: 'schedule_review',
      slots: {
        dateLabel: parsedDate?.label || reviewDateOnly[1],
        daysOffset: parsedDate?.daysOffset ?? 1,
        materialId: context.materialId,
      },
      matchType: 'pattern',
      matchedRuleId: 'pattern.schedule_review.date_only',
      grammarVersion: TOTI_GRAMMAR_VERSION,
      rawText,
      normalizedText,
    };
  }

  const reviewItemDate = normalizedText.match(
    /^revisar\s+(.+?)\s+(hoje|amanha|depois de amanha|em \d+ dias?)$/
  );
  if (reviewItemDate) {
    const parsedDate = parseRelativeDateToken(reviewItemDate[2]);
    return {
      intent: 'schedule_review',
      slots: {
        itemQuery: reviewItemDate[1].trim(),
        dateLabel: parsedDate?.label || reviewItemDate[2],
        daysOffset: parsedDate?.daysOffset ?? 1,
      },
      matchType: 'pattern',
      matchedRuleId: 'pattern.schedule_review.item_and_date',
      grammarVersion: TOTI_GRAMMAR_VERSION,
      rawText,
      normalizedText,
    };
  }

  // 3f. Mostrar notas [de <discipline>] / Mostrar minhas notas de hoje
  const showNotesToday = normalizedText.match(/^(?:mostrar\s+)?(?:minhas\s+)?notas\s+de\s+hoje$/);
  if (showNotesToday) {
    return {
      intent: 'show_notes',
      slots: { filter: 'today' },
      matchType: 'pattern',
      matchedRuleId: 'pattern.show_notes.today',
      grammarVersion: TOTI_GRAMMAR_VERSION,
      rawText,
      normalizedText,
    };
  }

  const showNotesDisc = normalizedText.match(
    /^(?:mostrar|ver|abrir)\s+(?:minhas\s+)?notas(?:\s+(?:de|da|do)\s+(.+))?$/
  );
  if (showNotesDisc) {
    return {
      intent: 'show_notes',
      slots: { disciplineQuery: showNotesDisc[1]?.trim() || undefined },
      matchType: 'pattern',
      matchedRuleId: 'pattern.show_notes.discipline',
      grammarVersion: TOTI_GRAMMAR_VERSION,
      rawText,
      normalizedText,
    };
  }

  // 3g. Abrir [o pdf/arquivo] <material>
  const openMatMatch = normalizedText.match(
    /^abrir\s+(?:(?:o|a)\s+)?(?:arquivo|pdf|material|slides?)?(?:\s+(?:de|da|do))?\s*(.+)$/
  );
  if (openMatMatch && openMatMatch[1]?.trim()) {
    return {
      intent: 'open_material',
      slots: { materialQuery: openMatMatch[1].trim() },
      matchType: 'pattern',
      matchedRuleId: 'pattern.open_material',
      grammarVersion: TOTI_GRAMMAR_VERSION,
      rawText,
      normalizedText,
    };
  }

  // 3h. Busca global cruzada: buscar <termo> | procurar <termo>
  const globalSearchMatch = normalizedText.match(/^(?:buscar|procurar|pesquisar)(?:\s+por)?\s+(.+)$/);
  if (globalSearchMatch && globalSearchMatch[1]?.trim()) {
    return {
      intent: 'global_search',
      slots: { query: globalSearchMatch[1].trim() },
      matchType: 'pattern',
      matchedRuleId: 'pattern.global_search',
      grammarVersion: TOTI_GRAMMAR_VERSION,
      rawText,
      normalizedText,
    };
  }

  // 4. Contexto da tela atual (ex: "neste arquivo" ou número solto quando em preview)
  if (context.materialId && /^\d+$/.test(normalizedText)) {
    const pageNumber = parseInt(normalizedText, 10);
    if (pageNumber > 0) {
      return {
        intent: 'open_page',
        slots: { pageNumber, materialId: context.materialId },
        matchType: 'context',
        matchedRuleId: 'context.preview_page_number',
        grammarVersion: TOTI_GRAMMAR_VERSION,
        rawText,
        normalizedText,
      };
    }
  }

  // 5. Fallback honesto e útil
  return {
    intent: 'unknown',
    slots: {},
    matchType: 'fallback',
    matchedRuleId: 'fallback.unrecognized',
    grammarVersion: TOTI_GRAMMAR_VERSION,
    rawText,
    normalizedText,
  };
}

export const TOTI_HELP_EXAMPLES = [
  { command: 'De onde eu parei?', description: 'Mostra a última posição salva com opção de continuar' },
  { command: 'O que preciso estudar?', description: 'Ordena prioridades por prazos, revisões e pendências reais' },
  { command: 'Quais disciplinas tenho?', description: 'Lista suas disciplinas ativas com atalho para notas' },
  { command: 'Abrir o PDF de Antropologia', description: 'Localiza o arquivo e abre no Touch Preview' },
  { command: 'Anotar que a tese central é...', description: 'Cria uma nota privada em Minhas Notas' },
  { command: 'Criar dúvida sobre este trecho', description: 'Registra uma dúvida para revisão posterior' },
  { command: 'Mostrar minhas notas de História', description: 'Abre a Central Minhas Notas filtrada' },
  { command: 'Estudar por 25 minutos', description: 'Inicia uma sessão focada com cronômetro real' },
  { command: 'Revisar amanhã', description: 'Agenda revisão determinística para amanhã' },
  { command: 'Organizar minha semana', description: 'Abre objetivos, blocos semanais e planos Se-Então' },
];
