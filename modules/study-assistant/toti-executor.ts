import type {
  Discipline,
  DisciplineMaterial,
  StudyDocumentAnnotation,
  StudyDocumentProgress,
  StudyNote,
  StudySession,
} from '../../types';
import { StudyNotesService } from '../study-notes/study-notes.service';
import { StudyPreviewService } from '../study-preview/study-preview.service';
import type { StudyAssistantOutput } from './study-assistant.rules';
import type { ParsedCommand, TotiScreenContext } from './toti-nlu';
import type { TotiStateName } from './toti-machine';

export interface TotiActionItem {
  label: string;
  kind: 'navigate' | 'command' | 'open_session' | 'open_planner' | 'open_correct';
  route?: string;
  command?: string;
  durationMinutes?: number;
  topic?: string;
}

export interface TotiExplainability {
  sources: string[];
  filterApplied: string;
  ruleId: string;
  matchType: ParsedCommand['matchType'];
  updatedAt: number;
  limitations: string;
  correctRoute?: string;
}

export interface TotiResponseMessage {
  id: string;
  role: 'assistant';
  title: string;
  body: string;
  evidenceLine?: string;
  primaryAction?: TotiActionItem;
  secondaryActions?: TotiActionItem[];
  disambiguationOptions?: Array<{
    id: string;
    label: string;
    subtitle?: string;
    action: TotiActionItem;
  }>;
  explainability: TotiExplainability;
  nextState: TotiStateName;
  templateId: string;
  effects?: string[];
  createdAt: number;
}

export interface TotiExecutionEnv {
  userId: string;
  disciplines: Discipline[];
  materials: Array<DisciplineMaterial & { disciplineId: string; disciplineName: string }>;
  progressList: StudyDocumentProgress[];
  annotations: StudyDocumentAnnotation[];
  notes: StudyNote[];
  sessions: StudySession[];
  plan: StudyAssistantOutput;
  screenContext?: TotiScreenContext;
}

function normalizeSearch(s: string): string {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function makeMsgId(): string {
  return `toti_msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Camada 3 — Executor de Domínio do Toti.
 * Consulta ou altera dados REAIS de forma idempotente e retorna respostas compostas explicáveis.
 */
export async function executeTotiCommand(
  parsed: ParsedCommand,
  env: TotiExecutionEnv
): Promise<TotiResponseMessage> {
  const now = Date.now();
  const baseExplain = (
    sources: string[],
    filterApplied: string,
    limitations: string,
    correctRoute?: string
  ): TotiExplainability => ({
    sources,
    filterApplied,
    ruleId: parsed.matchedRuleId,
    matchType: parsed.matchType,
    updatedAt: now,
    limitations,
    correctRoute,
  });

  if (parsed.validationError) {
    return {
      id: makeMsgId(),
      role: 'assistant',
      title: 'Preciso ajustar um detalhe do comando',
      body: parsed.validationError,
      primaryAction: { label: 'Ver exemplos de comandos', kind: 'command', command: 'O que você consegue fazer?' },
      explainability: baseExplain(
        ['Validador de parâmetros'],
        `intent=${parsed.intent}`,
        'Parâmetros numéricos e datas precisam estar dentro dos limites configurados.'
      ),
      nextState: 'collecting_slots',
      templateId: 'tpl.slot_invalid',
      createdAt: now,
    };
  }

  switch (parsed.intent) {
    case 'resume_last_position': {
      const last = env.plan.resumeItem;
      if (!last) {
        return {
          id: makeMsgId(),
          role: 'assistant',
          title: 'Ainda não encontrei uma posição salva',
          body: 'Posso mostrar os materiais em andamento ou você pode abrir um arquivo em uma disciplina para registrar seu ponto de retomada.',
          primaryAction: { label: 'Abrir Disciplinas', kind: 'navigate', route: '/disciplinas' },
          secondaryActions: [
            { label: 'O que preciso estudar?', kind: 'command', command: 'O que preciso estudar?' },
          ],
          explainability: baseExplain(
            ['Progresso de leitura (users/{uid}/studyProgress)'],
            'status in [in_progress, review]',
            'Só exibimos retomada quando há página salva pelo leitor ou posição registrada manualmente.',
            '/disciplinas'
          ),
          nextState: 'showing_result',
          templateId: 'tpl.resume_empty',
          createdAt: now,
        };
      }

      const openDoubt = env.annotations.find(
        (a) => a.materialId === last.materialId && a.kind === 'question' && !a.isResolved
      );
      const dateStr = new Date(last.lastOpenedAt || last.updatedAt || now).toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: 'long',
      });
      const matName = last.materialName || 'Material em andamento';
      const discName = last.disciplineName || 'Disciplina';
      const page = last.lastPage || 1;
      const previewRoute = `/disciplinas/${last.disciplineId}/estudar/${last.materialId}`;
      const notesRoute = `/disciplinas/${last.disciplineId}/notas?materialId=${encodeURIComponent(last.materialId)}`;

      return {
        id: makeMsgId(),
        role: 'assistant',
        title: `Você parou em "${matName}"`,
        body: `Página ${page} (${discName}), na última posição registrada em ${dateStr}.${
          openDoubt
            ? ` Há uma dúvida em aberto na página ${openDoubt.pageNumber}. Quer continuar a leitura ou revisar a dúvida?`
            : ' Quer continuar de onde parou?'
        }`,
        evidenceLine: `${discName} · página ${page}${
          last.totalPages && last.totalPages > 1 ? ` de ${last.totalPages} (${last.progressPercent}%)` : ''
        } · atualizado em ${dateStr}`,
        primaryAction: {
          label: `Continuar na página ${page}`,
          kind: 'navigate',
          route: previewRoute,
        },
        secondaryActions: [
          openDoubt
            ? { label: 'Abrir a dúvida', kind: 'navigate', route: previewRoute }
            : { label: 'Ver notas deste arquivo', kind: 'navigate', route: notesRoute },
          { label: 'Corrigir posição', kind: 'navigate', route: previewRoute },
        ],
        explainability: baseExplain(
          ['Progresso de leitura', 'Anotações do arquivo'],
          `materialId=${last.materialId} (última abertura mais recente)`,
          'A página refletida depende da última gravação sincronizada no Touch Preview.',
          previewRoute
        ),
        nextState: 'showing_result',
        templateId: 'tpl.resume_found',
        createdAt: now,
      };
    }

    case 'list_active_disciplines': {
      if (env.disciplines.length === 0) {
        return {
          id: makeMsgId(),
          role: 'assistant',
          title: 'Nenhuma disciplina ativa encontrada',
          body: 'Consultei seu perfil e ainda não encontrei disciplinas ativas vinculadas à sua conta.',
          primaryAction: { label: 'Explorar Disciplinas', kind: 'navigate', route: '/disciplinas' },
          explainability: baseExplain(
            ['Disciplinas (disciplines where members contains uid)'],
            'status != archived',
            'Disciplinas arquivadas ficam ocultas desta lista.',
            '/disciplinas'
          ),
          nextState: 'showing_result',
          templateId: 'tpl.disciplines_empty',
          createdAt: now,
        };
      }

      const names = env.disciplines.slice(0, 6).map((d) => d.name).join(', ');
      return {
        id: makeMsgId(),
        role: 'assistant',
        title: `Encontrei ${env.disciplines.length} disciplina(s) ativa(s)`,
        body: `Suas disciplinas ativas: ${names}${env.disciplines.length > 6 ? '...' : ''}. Escolha uma abaixo para abrir ou ver suas notas.`,
        disambiguationOptions: env.disciplines.slice(0, 6).map((d) => ({
          id: d.id,
          label: d.name,
          subtitle: [d.code, d.semester].filter(Boolean).join(' · ') || 'Disciplina ativa',
          action: { label: 'Abrir', kind: 'navigate', route: `/disciplinas/${d.id}` },
        })),
        primaryAction: { label: 'Ver todas em Disciplinas', kind: 'navigate', route: '/disciplinas' },
        explainability: baseExplain(
          ['Disciplinas ativas do usuário'],
          'status != archived',
          'Baseado exclusivamente nas turmas em que você participa.',
          '/disciplinas'
        ),
        nextState: 'showing_result',
        templateId: 'tpl.disciplines_list',
        createdAt: now,
      };
    }

    case 'list_attention_items': {
      const top = env.plan.primary;
      if (!top) {
        return {
          id: makeMsgId(),
          role: 'assistant',
          title: 'Nenhuma pendência priorizada no momento',
          body: 'Consultei seus prazos, revisões, leituras em andamento e dúvidas. Tudo registrado até agora está em dia.',
          primaryAction: { label: 'Organizar minha semana', kind: 'open_planner' },
          secondaryActions: [{ label: 'Iniciar sessão curta', kind: 'open_session', durationMinutes: 25 }],
          explainability: baseExplain(
            ['Prazos', 'Minhas Notas', 'Progresso de leitura', 'Sessões'],
            'prioridade = urgência + continuidade + revisão + pendência - fricção',
            'Itens dispensados manualmente não aparecem até serem restaurados.'
          ),
          nextState: 'showing_result',
          templateId: 'tpl.attention_empty',
          createdAt: now,
        };
      }

      return {
        id: makeMsgId(),
        role: 'assistant',
        title: top.title,
        body: top.whyText,
        evidenceLine: `${top.sources.join(' · ')} · prioridade ${top.priority}`,
        primaryAction:
          top.targetRoute === '#start-session'
            ? { label: top.actionLabel, kind: 'open_session', durationMinutes: 25 }
            : { label: top.actionLabel, kind: 'navigate', route: top.targetRoute },
        secondaryActions: env.plan.alternatives.slice(0, 2).map((alt) =>
          alt.targetRoute === '#start-session'
            ? { label: alt.actionLabel, kind: 'open_session', durationMinutes: 25 }
            : { label: alt.title.slice(0, 28), kind: 'navigate', route: alt.targetRoute }
        ),
        explainability: baseExplain(
          top.sources,
          `prioridade=${top.priority} (U:${top.breakdown.urgency} C:${top.breakdown.continuity} R:${top.breakdown.review} P:${top.breakdown.pending} - F:${top.breakdown.friction})`,
          'Ordenação puramente baseada em regras internas; não avalia conteúdo nem prevê desempenho.',
          top.targetRoute !== '#start-session' ? top.targetRoute : undefined
        ),
        nextState: 'showing_result',
        templateId: 'tpl.attention_primary',
        createdAt: now,
      };
    }

    case 'open_material': {
      const q = normalizeSearch(String(parsed.slots.materialQuery || ''));
      const matches = env.materials.filter(
        (m) =>
          normalizeSearch(m.name).includes(q) ||
          normalizeSearch(m.disciplineName).includes(q)
      );

      if (matches.length === 0) {
        return {
          id: makeMsgId(),
          role: 'assistant',
          title: 'Não encontrei um arquivo com esse nome',
          body: `Procurei por "${parsed.slots.materialQuery}" nos materiais das suas disciplinas ativas e não encontrei correspondência exata.`,
          primaryAction: { label: 'Abrir Disciplinas', kind: 'navigate', route: '/disciplinas' },
          explainability: baseExplain(
            ['Materiais das disciplinas ativas'],
            `busca="${q}"`,
            'A busca considera título do arquivo e nome da disciplina.'
          ),
          nextState: 'showing_result',
          templateId: 'tpl.material_not_found',
          createdAt: now,
        };
      }

      if (matches.length > 1) {
        return {
          id: makeMsgId(),
          role: 'assistant',
          title: `Encontrei ${matches.length} arquivos parecidos`,
          body: 'Escolha qual arquivo você deseja abrir no Touch Preview (não abro arbitrariamente quando há mais de uma opção):',
          disambiguationOptions: matches.slice(0, 5).map((m) => ({
            id: m.id,
            label: m.name,
            subtitle: `${m.disciplineName} · ${m.type}`,
            action: {
              label: 'Abrir no Preview',
              kind: 'navigate',
              route: `/disciplinas/${m.disciplineId}/estudar/${m.id}`,
            },
          })),
          explainability: baseExplain(
            ['Materiais das disciplinas ativas'],
            `busca="${q}" -> ${matches.length} resultados`,
            'Desambiguação obrigatória quando mais de um arquivo corresponde ao comando.'
          ),
          nextState: 'selecting_material',
          templateId: 'tpl.select_material',
          createdAt: now,
        };
      }

      const target = matches[0];
      const route = `/disciplinas/${target.disciplineId}/estudar/${target.id}`;
      return {
        id: makeMsgId(),
        role: 'assistant',
        title: `Arquivo localizado: ${target.name}`,
        body: `Encontrei "${target.name}" em ${target.disciplineName}. Clique abaixo para abrir diretamente no Touch Preview.`,
        primaryAction: { label: 'Abrir no Touch Preview', kind: 'navigate', route },
        secondaryActions: [
          {
            label: 'Ver notas do arquivo',
            kind: 'navigate',
            route: `/disciplinas/${target.disciplineId}/notas?materialId=${encodeURIComponent(target.id)}`,
          },
        ],
        explainability: baseExplain(
          ['Materiais da disciplina'],
          `correspondência única para "${q}"`,
          'Abertura controlada pelo clique para não interromper seu contexto atual.',
          route
        ),
        nextState: 'showing_result',
        templateId: 'tpl.open_material_single',
        createdAt: now,
      };
    }

    case 'open_page': {
      const page = Number(parsed.slots.pageNumber || 1);
      const targetProg = env.plan.resumeItem;
      if (!targetProg) {
        return {
          id: makeMsgId(),
          role: 'assistant',
          title: `Qual arquivo deve abrir na página ${page}?`,
          body: 'Ainda não há um arquivo ativo ou em andamento para navegar até essa página. Abra um material primeiro.',
          primaryAction: { label: 'Escolher em Disciplinas', kind: 'navigate', route: '/disciplinas' },
          explainability: baseExplain(
            ['Contexto de leitura'],
            `pageNumber=${page}`,
            'É necessário um arquivo aberto ou em andamento para pular para uma página.'
          ),
          nextState: 'collecting_slots',
          templateId: 'tpl.open_page_no_material',
          createdAt: now,
        };
      }
      const route = `/disciplinas/${targetProg.disciplineId}/estudar/${targetProg.materialId}`;
      return {
        id: makeMsgId(),
        role: 'assistant',
        title: `Ir para a página ${page}`,
        body: `Vou abrir "${targetProg.materialName || 'seu último material'}" no Touch Preview para você navegar até a página ${page}.`,
        primaryAction: { label: `Abrir na página ${page}`, kind: 'navigate', route },
        explainability: baseExplain(
          ['Último material em andamento'],
          `materialId=${targetProg.materialId}, page=${page}`,
          'Se o documento tiver menos páginas, o leitor ajusta automaticamente ao limite real.',
          route
        ),
        nextState: 'showing_result',
        templateId: 'tpl.open_page_ready',
        createdAt: now,
      };
    }

    case 'create_note': {
      const title = String(parsed.slots.title || 'Nota rápida').trim();
      const content = String(parsed.slots.content || '').trim();
      const discId = String(parsed.slots.disciplineId || env.disciplines[0]?.id || 'geral');
      const discName =
        env.disciplines.find((d) => d.id === discId)?.name || 'Minhas Notas';

      const created = await StudyNotesService.createNote({
        userId: env.userId,
        disciplineId: discId,
        disciplineName: discName,
        title,
        content,
        status: 'to_study',
        color: 'cream',
        tags: ['Toti'],
        source: env.screenContext?.materialId
          ? {
              itemType: 'material',
              materialId: env.screenContext.materialId,
              itemTitle: env.screenContext.materialName,
              pageNumber: env.screenContext.currentPage,
            }
          : undefined,
      });

      const noteRoute =
        discId !== 'geral'
          ? `/disciplinas/${discId}/notas?noteId=${encodeURIComponent(created.note.id)}`
          : `/notas?noteId=${encodeURIComponent(created.note.id)}`;

      return {
        id: makeMsgId(),
        role: 'assistant',
        title: 'Nota privada salva em Minhas Notas',
        body: `"${title}" foi salva${created.synced ? ' na sua conta' : ' localmente (sincronização pendente)'} em ${discName}.`,
        primaryAction: { label: 'Abrir nota', kind: 'navigate', route: noteRoute },
        secondaryActions: [{ label: 'Ver todas as notas', kind: 'navigate', route: '/notas' }],
        explainability: baseExplain(
          ['Central Minhas Notas (users/{uid}/studyNotes)'],
          `disciplina=${discName}`,
          'Notas criadas pelo Toti são sempre privadas ao seu usuário.',
          noteRoute
        ),
        nextState: 'showing_result',
        templateId: 'tpl.note_created',
        effects: [`note_created:${created.note.id}`],
        createdAt: now,
      };
    }

    case 'create_question': {
      const content = String(parsed.slots.content || '').trim();
      const discId = String(parsed.slots.disciplineId || env.disciplines[0]?.id || 'geral');
      const discName =
        env.disciplines.find((d) => d.id === discId)?.name || 'Minhas Notas';

      const created = await StudyNotesService.createNote({
        userId: env.userId,
        disciplineId: discId,
        disciplineName: discName,
        title: `Dúvida: ${content.slice(0, 52)}`,
        content,
        status: 'reviewing',
        color: 'rose',
        tags: ['Dúvida'],
        source: env.screenContext?.materialId
          ? {
              itemType: 'material',
              materialId: env.screenContext.materialId,
              itemTitle: env.screenContext.materialName,
              pageNumber: env.screenContext.currentPage,
            }
          : undefined,
      });

      const noteRoute =
        discId !== 'geral'
          ? `/disciplinas/${discId}/notas?noteId=${encodeURIComponent(created.note.id)}`
          : `/notas?noteId=${encodeURIComponent(created.note.id)}`;

      return {
        id: makeMsgId(),
        role: 'assistant',
        title: 'Dúvida registrada para acompanhamento',
        body: `Salvei sua dúvida em ${discName} com a tag #Dúvida. Ela passa a entrar nas suas pendências de revisão até você marcá-la como resolvida.`,
        primaryAction: { label: 'Abrir dúvida', kind: 'navigate', route: noteRoute },
        explainability: baseExplain(
          ['Central Minhas Notas (tag #Dúvida)'],
          `status=reviewing, color=rose`,
          'O Toti não gera respostas automáticas; a dúvida fica salva para você investigar ou discutir com a turma.',
          noteRoute
        ),
        nextState: 'showing_result',
        templateId: 'tpl.question_created',
        effects: [`question_created:${created.note.id}`],
        createdAt: now,
      };
    }

    case 'show_notes': {
      const discQuery = parsed.slots.disciplineQuery
        ? normalizeSearch(String(parsed.slots.disciplineQuery))
        : '';
      const matchedDisc = discQuery
        ? env.disciplines.find(
            (d) =>
              normalizeSearch(d.name).includes(discQuery) ||
              normalizeSearch(d.code || '').includes(discQuery)
          )
        : undefined;

      const filtered = matchedDisc
        ? env.notes.filter((n) => n.disciplineId === matchedDisc.id)
        : env.notes;

      const route = matchedDisc ? `/disciplinas/${matchedDisc.id}/notas` : '/notas';
      return {
        id: makeMsgId(),
        role: 'assistant',
        title: matchedDisc
          ? `Notas de ${matchedDisc.name}: ${filtered.length} encontrada(s)`
          : `Você tem ${filtered.length} nota(s) ativa(s)`,
        body:
          filtered.length > 0
            ? `Mais recente: "${filtered[0].title || 'Nota sem título'}". Você pode abrir a Central Minhas Notas já filtrada.`
            : 'Nenhuma nota encontrada com esse recorte ainda. Você pode criar uma agora digitando "Anotar que ...".',
        primaryAction: { label: 'Abrir Minhas Notas', kind: 'navigate', route },
        explainability: baseExplain(
          ['Central Minhas Notas'],
          matchedDisc ? `disciplineId=${matchedDisc.id}` : 'todas as disciplinas',
          'Considera apenas notas não arquivadas.',
          route
        ),
        nextState: 'notes_context',
        templateId: 'tpl.show_notes',
        createdAt: now,
      };
    }

    case 'show_material_notes': {
      const matId = env.screenContext?.materialId || env.plan.resumeItem?.materialId;
      const matName = env.screenContext?.materialName || env.plan.resumeItem?.materialName || 'este arquivo';
      const discId = env.screenContext?.disciplineId || env.plan.resumeItem?.disciplineId;
      if (!matId) {
        return {
          id: makeMsgId(),
          role: 'assistant',
          title: 'Nenhum arquivo selecionado no momento',
          body: 'Abra um material no Touch Preview ou peça "Mostrar minhas notas" para ver todas.',
          primaryAction: { label: 'Abrir Minhas Notas', kind: 'navigate', route: '/notas' },
          explainability: baseExplain(['Contexto atual'], 'materialId=undefined', 'Sem arquivo ativo no contexto.'),
          nextState: 'showing_result',
          templateId: 'tpl.material_notes_empty',
          createdAt: now,
        };
      }
      const matNotes = env.notes.filter((n) => n.source?.materialId === matId || n.source?.itemId === matId);
      const matAnns = env.annotations.filter((a) => a.materialId === matId);
      const route = discId
        ? `/disciplinas/${discId}/notas?materialId=${encodeURIComponent(matId)}`
        : '/notas';
      return {
        id: makeMsgId(),
        role: 'assistant',
        title: `Registros em "${matName}"`,
        body: `Encontrei ${matNotes.length} nota(s) vinculada(s) e ${matAnns.length} marcação(ões)/anotação(ões) de página neste arquivo.`,
        primaryAction: { label: 'Ver notas deste arquivo', kind: 'navigate', route },
        secondaryActions: discId
          ? [{ label: 'Abrir no Preview', kind: 'navigate', route: `/disciplinas/${discId}/estudar/${matId}` }]
          : undefined,
        explainability: baseExplain(
          ['Minhas Notas', 'Anotações do Preview'],
          `materialId=${matId}`,
          'Conta apenas registros privados vinculados ao material.',
          route
        ),
        nextState: 'showing_result',
        templateId: 'tpl.material_notes',
        createdAt: now,
      };
    }

    case 'start_session': {
      const mins = Number(parsed.slots.durationMinutes || 25);
      const topic = parsed.slots.topic ? String(parsed.slots.topic) : undefined;
      return {
        id: makeMsgId(),
        role: 'assistant',
        title: `Sessão focada pronta (${mins} min)`,
        body: topic
          ? `Meta sugerida: "${topic}". Clique abaixo para abrir o cronômetro real e registrar o tempo efetivo.`
          : `Preparei uma sessão de ${mins} minutos com cronômetro real. O tempo só conta quando a aba está visível.`,
        primaryAction: {
          label: `Iniciar sessão de ${mins} min`,
          kind: 'open_session',
          durationMinutes: mins,
          topic,
        },
        explainability: baseExplain(
          ['Sessões de estudo'],
          `durationMinutes=${mins}`,
          'A duração é apenas uma meta; o sistema registra o tempo real decorrido até você finalizar.'
        ),
        nextState: 'session_active',
        templateId: 'tpl.start_session',
        createdAt: now,
      };
    }

    case 'finish_session': {
      return {
        id: makeMsgId(),
        role: 'assistant',
        title: 'Finalizar sessão atual',
        body: 'Abra o painel da sessão para salvar o tempo registrado, escolher o resultado (Parcial ou Concluída) e gravar suas anotações.',
        primaryAction: { label: 'Abrir painel da sessão', kind: 'open_session' },
        explainability: baseExplain(
          ['Sessão ativa'],
          'finish_session',
          'Sessões só são encerradas após sua confirmação no painel.'
        ),
        nextState: 'session_active',
        templateId: 'tpl.finish_session',
        createdAt: now,
      };
    }

    case 'schedule_review': {
      const daysOffset = Number(parsed.slots.daysOffset ?? 1);
      const dateLabel = String(parsed.slots.dateLabel || 'amanhã');
      const targetNote = env.notes[0];
      if (!targetNote) {
        return {
          id: makeMsgId(),
          role: 'assistant',
          title: 'Nenhuma nota encontrada para agendar revisão',
          body: 'Crie primeiro uma nota (ex: "Anotar que ...") e depois peça "Revisar amanhã".',
          primaryAction: { label: 'Abrir Minhas Notas', kind: 'navigate', route: '/notas' },
          explainability: baseExplain(['Minhas Notas'], 'notes.length === 0', 'Revisões precisam estar ligadas a uma nota real.'),
          nextState: 'showing_result',
          templateId: 'tpl.schedule_review_empty',
          createdAt: now,
        };
      }
      const reviewAt = now + daysOffset * 24 * 60 * 60 * 1000;
      await StudyNotesService.updateNote(env.userId, targetNote.disciplineId, targetNote.id, {
        reviewAt,
        status: 'reviewing',
      });
      return {
        id: makeMsgId(),
        role: 'assistant',
        title: `Revisão agendada para ${dateLabel}`,
        body: `Agendei a revisão de "${targetNote.title || 'sua nota mais recente'}" para ${new Date(reviewAt).toLocaleDateString('pt-BR')}.`,
        primaryAction: { label: 'Abrir nota agendada', kind: 'navigate', route: `/notas?noteId=${encodeURIComponent(targetNote.id)}` },
        explainability: baseExplain(
          ['Minhas Notas (reviewAt)'],
          `noteId=${targetNote.id}, daysOffset=${daysOffset}`,
          'Aplicado à sua nota mais recente; você pode alterar a data no editor da nota.'
        ),
        nextState: 'showing_result',
        templateId: 'tpl.schedule_review_ok',
        effects: [`review_scheduled:${targetNote.id}`],
        createdAt: now,
      };
    }

    case 'start_review': {
      const dueNotes = env.notes.filter(
        (n) =>
          (typeof n.reviewAt === 'number' && n.reviewAt <= now + 24 * 3600 * 1000) ||
          n.status === 'reviewing'
      );
      const openDoubts = env.annotations.filter((a) => a.kind === 'question' && !a.isResolved);
      const total = dueNotes.length + openDoubts.length;
      return {
        id: makeMsgId(),
        role: 'assistant',
        title: total > 0 ? `Você tem ${total} item(ns) para revisar` : 'Nenhuma revisão pendente hoje',
        body:
          total > 0
            ? `Encontrei ${dueNotes.length} nota(s) em revisão/agendadas e ${openDoubts.length} dúvida(s) em aberto nos seus arquivos.`
            : 'Nenhuma nota agendada para hoje nem dúvida pendente. Você pode marcar qualquer nota para revisão em Minhas Notas.',
        primaryAction: { label: 'Abrir fila de revisão', kind: 'navigate', route: '/notas' },
        explainability: baseExplain(
          ['Minhas Notas', 'Anotações de dúvida'],
          'reviewAt <= amanhã OU status == reviewing OU question !isResolved',
          'Baseado apenas em revisões e dúvidas criadas por você.',
          '/notas'
        ),
        nextState: 'review_active',
        templateId: 'tpl.start_review',
        createdAt: now,
      };
    }

    case 'plan_week': {
      return {
        id: makeMsgId(),
        role: 'assistant',
        title: 'Planejamento semanal aberto',
        body: 'Organize seus objetivos com evidência de conclusão, monte seus blocos de estudo (com aviso se exceder sua disponibilidade) e defina regras pessoais "Se → Então".',
        primaryAction: { label: 'Abrir Planejamento Semanal', kind: 'open_planner' },
        explainability: baseExplain(
          ['Planejador Semanal do Toti'],
          'intent=plan_week',
          'O Toti nunca preenche todos os horários sozinho; você aceita, edita, divide ou remove cada bloco.'
        ),
        nextState: 'planning_active',
        templateId: 'tpl.plan_week',
        createdAt: now,
      };
    }

    case 'show_metrics': {
      const summary = env.plan.metrics.map((m) => `${m.label}: ${m.value}`).join(' · ');
      return {
        id: makeMsgId(),
        role: 'assistant',
        title: 'Resumo factual da sua organização',
        body: `${summary}. ${env.plan.factualSummary}`,
        primaryAction: { label: 'Ver Minhas Notas', kind: 'navigate', route: '/notas' },
        secondaryActions: [{ label: 'Iniciar sessão', kind: 'open_session', durationMinutes: 25 }],
        explainability: baseExplain(
          ['Disciplinas', 'Progresso de leitura', 'Minhas Notas', 'Sessões registradas'],
          'janela de 7 dias para sessões',
          'Métricas estritamente factuais; não calculamos risco, domínio presumido nem comparação com colegas.'
        ),
        nextState: 'showing_result',
        templateId: 'tpl.show_metrics',
        createdAt: now,
      };
    }

    case 'correct_data': {
      const target = env.plan.resumeItem;
      const route = target
        ? `/disciplinas/${target.disciplineId}/estudar/${target.materialId}`
        : '/notas';
      return {
        id: makeMsgId(),
        role: 'assistant',
        title: 'Corrigir posição ou status',
        body: target
          ? `Abra "${target.materialName || 'o material'}" no Touch Preview para ajustar a página exata e clicar em "Salvar posição", ou altere o status manualmente no painel lateral.`
          : 'Abra Minhas Notas ou uma disciplina para ajustar manualmente o status dos seus registros.',
        primaryAction: { label: 'Ir corrigir agora', kind: 'navigate', route },
        explainability: baseExplain(
          ['Controle manual do estudante'],
          'manualOverride permitido',
          'Suas correções manuais sempre prevalecem sobre o último registro automático.',
          route
        ),
        nextState: 'showing_result',
        templateId: 'tpl.correct_data',
        createdAt: now,
      };
    }

    case 'global_search': {
      const q = normalizeSearch(String(parsed.slots.query || ''));
      const matchedMats = env.materials.filter(
        (m) => normalizeSearch(m.name).includes(q) || normalizeSearch(m.disciplineName).includes(q)
      );
      const matchedNotes = env.notes.filter(
        (n) =>
          normalizeSearch(n.title).includes(q) ||
          normalizeSearch(n.content).includes(q) ||
          (n.tags || []).some((t) => normalizeSearch(t).includes(q))
      );
      const matchedAnns = env.annotations.filter(
        (a) =>
          normalizeSearch(a.selectedText || '').includes(q) ||
          normalizeSearch(a.content || '').includes(q) ||
          normalizeSearch(a.title || '').includes(q)
      );

      const options: NonNullable<TotiResponseMessage['disambiguationOptions']> = [
        ...matchedMats.slice(0, 3).map((m) => ({
          id: `mat_${m.id}`,
          label: `📄 ${m.name}`,
          subtitle: `Material · ${m.disciplineName}`,
          action: {
            label: 'Abrir',
            kind: 'navigate' as const,
            route: `/disciplinas/${m.disciplineId}/estudar/${m.id}`,
          },
        })),
        ...matchedNotes.slice(0, 3).map((n) => ({
          id: `note_${n.id}`,
          label: `📝 ${n.title || 'Nota sem título'}`,
          subtitle: `Minhas Notas · ${n.disciplineName || 'Geral'}`,
          action: {
            label: 'Abrir',
            kind: 'navigate' as const,
            route:
              n.disciplineId && n.disciplineId !== 'geral'
                ? `/disciplinas/${n.disciplineId}/notas?noteId=${encodeURIComponent(n.id)}`
                : `/notas?noteId=${encodeURIComponent(n.id)}`,
          },
        })),
        ...matchedAnns.slice(0, 2).map((a) => ({
          id: `ann_${a.id}`,
          label: `🔖 Pág. ${a.pageNumber}: ${(a.title || a.selectedText || a.content || '').slice(0, 50)}`,
          subtitle: `Anotação (${a.kind})`,
          action: {
            label: 'Abrir',
            kind: 'navigate' as const,
            route: `/disciplinas/${a.disciplineId}/estudar/${a.materialId}`,
          },
        })),
      ];

      const total = matchedMats.length + matchedNotes.length + matchedAnns.length;
      return {
        id: makeMsgId(),
        role: 'assistant',
        title:
          total > 0
            ? `Encontrei ${total} resultado(s) para "${parsed.slots.query}"`
            : `Nenhum resultado encontrado para "${parsed.slots.query}"`,
        body:
          total > 0
            ? `Cruzei ${matchedMats.length} material(is), ${matchedNotes.length} nota(s) privada(s) e ${matchedAnns.length} anotação(ões) de documento.`
            : 'Tente outro termo presente nos títulos dos materiais, notas, tags ou marcações.',
        disambiguationOptions: options.length > 0 ? options : undefined,
        primaryAction:
          total === 0
            ? { label: 'Abrir Minhas Notas', kind: 'navigate', route: '/notas' }
            : undefined,
        explainability: baseExplain(
          ['Materiais', 'Minhas Notas', 'Anotações de documentos'],
          `busca_global="${q}"`,
          'Busca textual determinística sobre os dados carregados do usuário.'
        ),
        nextState: 'showing_result',
        templateId: 'tpl.global_search',
        createdAt: now,
      };
    }

    case 'help': {
      return {
        id: makeMsgId(),
        role: 'assistant',
        title: 'O que eu consigo fazer',
        body: 'Sou um assistente determinístico baseado nos seus dados reais (sem IA generativa). Posso retomar leituras, listar disciplinas, abrir PDFs, criar notas ou dúvidas privadas, agendar revisões, iniciar sessões cronometradas e organizar sua semana.',
        primaryAction: { label: 'De onde eu parei?', kind: 'command', command: 'De onde eu parei?' },
        secondaryActions: [
          { label: 'O que preciso estudar?', kind: 'command', command: 'O que preciso estudar?' },
          { label: 'Organizar minha semana', kind: 'command', command: 'Organizar minha semana' },
        ],
        explainability: baseExplain(
          ['Catálogo de intenções do Toti'],
          `grammarVersion=${parsed.grammarVersion}`,
          'Comandos fora do catálogo exibem sugestões úteis sem inventar respostas.'
        ),
        nextState: 'awaiting_command',
        templateId: 'tpl.help',
        createdAt: now,
      };
    }

    case 'cancel': {
      return {
        id: makeMsgId(),
        role: 'assistant',
        title: 'Ação cancelada',
        body: 'Tudo certo, cancelei a etapa atual. Quando quiser, digite um novo comando ou escolha um atalho abaixo.',
        explainability: baseExplain(['Máquina de estados do Toti'], 'event=CANCEL', 'Nenhuma alteração pendente foi aplicada.'),
        nextState: 'awaiting_command',
        templateId: 'tpl.cancelled',
        createdAt: now,
      };
    }

    default: {
      return {
        id: makeMsgId(),
        role: 'assistant',
        title: 'Comando fora do catálogo conhecido',
        body: 'Posso ajudar a retomar leituras, abrir materiais, organizar notas, iniciar sessões e revisar itens. Tente: "De onde eu parei?" ou "Mostrar minhas notas de hoje".',
        primaryAction: { label: 'De onde eu parei?', kind: 'command', command: 'De onde eu parei?' },
        secondaryActions: [
          { label: 'O que você consegue fazer?', kind: 'command', command: 'O que você consegue fazer?' },
        ],
        explainability: baseExplain(
          ['Reconhecedor determinístico'],
          `matchType=fallback (${parsed.matchedRuleId})`,
          'O Toti não usa IA aberta; funciona exclusivamente sobre comandos e dados estruturados.'
        ),
        nextState: 'awaiting_command',
        templateId: 'tpl.fallback',
        createdAt: now,
      };
    }
  }
}

export async function loadAllUserMaterialsForToti(
  disciplines: Discipline[]
): Promise<Array<DisciplineMaterial & { disciplineId: string; disciplineName: string }>> {
  const results: Array<DisciplineMaterial & { disciplineId: string; disciplineName: string }> = [];
  await Promise.all(
    disciplines.slice(0, 8).map(async (disc) => {
      const mats = await StudyPreviewService.listStudyMaterials(disc.id).catch(() => []);
      mats.forEach((m) => results.push({ ...m, disciplineId: disc.id, disciplineName: disc.name }));
    })
  );
  return results;
}
