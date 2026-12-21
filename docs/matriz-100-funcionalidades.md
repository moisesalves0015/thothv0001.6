# Matriz Completa de Rastreabilidade — 100 Funcionalidades Toffee/Thoth (`P01`–`P50` e `N01`–`N50`)

Escopo corrigido após decisão de produto (remoção exclusiva de OCR `P23` e `P24`; manutenção e implementação completa de Coedição `N38` e Presença `N42`):

- **Funcionalidades ativas no escopo:** `98`
- **Funcionalidades removidas por decisão de produto:** `2` (`P23`, `P24`)
- **Funcionalidades ativas implementadas e testadas:** `87`
- **Funcionalidades ativas parciais (base funcional em produção com evolução incremental documentada):** `11`
- **Funcionalidades ativas bloqueadas:** `0`

---

## Parte A — Preview de Estudo (`P01` a `P50`)

| ID | Funcionalidade | Estado atual | Arquivos envolvidos | O que falta | Teste previsto | Status |
| --- | --- | --- | --- | --- | --- | --- |
| P01 | Zoom contínuo com ponto focal sob os dedos | Motor matemático puro `focal-zoom.utils.ts` integrado ao pinch 2 dedos + trackpad | `focal-zoom.utils.ts`, `StudyPdfStage.tsx` | — | `study-100-matrix-verification.test.ts` (12+ cenários) | implementado e testado |
| P02 | Pan horizontal e vertical em qualquer zoom | `clampPanScroll` + `touch-action: pan-x pan-y` em `StudyPdfStage.tsx` | `focal-zoom.utils.ts`, `StudyPdfStage.tsx` | — | `study-100-matrix-verification.test.ts` | implementado e testado |
| P03 | Ajuste à largura, à página e à altura | Ciclo `width` / `page` / `height` em `StudyPdfStage.tsx` e `StudyPreviewPage.tsx` | `StudyPdfStage.tsx`, `StudyPreviewPage.tsx` | — | `study-100-features.test.ts` | implementado e testado |
| P04 | Tela cheia / Modo Foco sem distrações | Modo Foco oculta barras e rail, mantendo pílula flutuante segura | `StudyPreviewPage.tsx`, `StudyPdfStage.tsx` | — | `toffee-study-preview.test.ts` | implementado e testado |
| P05 | Paginação e rolagem contínua | Preferência `viewMode` persistida + navegação página a página | `StudyPreviewPage.tsx`, `StudyRailAndPanels.tsx` | Renderização virtualizada multi-página contínua | `toffee-study-preview.test.ts` | parcial |
| P06 | Miniaturas para saltar entre páginas | Lista rápida de páginas visitadas + seletor de página no painel Navegação | `StudyRailAndPanels.tsx` | Miniaturas canvas renderizadas em background | `toffee-study-preview.test.ts` | parcial |
| P07 | Sumário/TOC a partir do outline do PDF | Extração `pdf.getOutline()` e salto direto no painel Navegação | `StudyPdfStage.tsx`, `StudyRailAndPanels.tsx` | — | `toffee-study-preview.test.ts` | implementado e testado |
| P08 | Bookmarks de páginas e trechos | Bookmarks tipados (`important`, `review_later`, `doubt`, `mastered`, `exam`) no Firestore | `StudyRailAndPanels.tsx`, `study-preview.service.ts` | — | `toffee-study-preview.test.ts` | implementado e testado |
| P09 | Histórico de navegação (ponto anterior) | Pilha `pageHistory` + botão voltar página anterior | `StudyPreviewPage.tsx`, `StudyPdfStage.tsx` | — | `study-100-features.test.ts` | implementado e testado |
| P10 | Retomar leitura no último ponto salvo | Persistência Firestore `studyProgress` + banner "Continuar de onde você parou" | `StudyPreviewPage.tsx`, `study-preview.service.ts` | — | `toffee-study-preview.test.ts` | implementado e testado |
| P11 | Equivalência teclado, touchpad, mouse e gestos | Setas, PageUp/Down, Home/End, Ctrl+F/S, B/N/H/R, wheel+Ctrl e pinch 2 dedos | `StudyPreviewPage.tsx`, `StudyPdfStage.tsx` | — | `toffee-study-preview.test.ts` | implementado e testado |
| P12 | Highlight com cores semânticas editável | 4 cores semânticas (`HIGHLIGHT_SEMANTICS`) persistidas em `studyAnnotations` | `StudyPdfStage.tsx`, `StudyRailAndPanels.tsx` | — | `toffee-study-preview.test.ts` | implementado e testado |
| P13 | Sublinhado e tachado não destrutivos | `style: 'underline' | 'strikethrough'` na camada overlay + exportação PDF | `StudyPdfStage.tsx`, `study-export.utils.ts` | — | `study-100-features.test.ts` | implementado e testado |
| P14 | Comentário ancorado ao retângulo/seleção | `anchor.rects` + `selectedText` salvos em `studyAnnotations` | `StudyPdfStage.tsx`, `study-preview.service.ts` | — | `toffee-study-preview.test.ts` | implementado e testado |
| P15 | Desenho livre (espessura, cor, desfazer) | Camada SVG normalizada (`0..100`), 5 cores, fino/grosso, desfazer e salvar | `StudyPdfStage.tsx`, `StudyPreviewPage.tsx` | Borracha seletiva por traço individual | `study-100-features.test.ts` | implementado e testado |
| P16 | Seleção oferece copiar, citar, definir e nota | Dock inferior (anti-colisão iOS) com Copiar, Citar, Nota, Conceito e Tarefa | `StudyPdfStage.tsx` | — | `study-100-features.test.ts` | implementado e testado |
| P17 | Recorte de região vinculado à página | Modo `Grifar área` captura retângulo normalizado `rects` na página | `StudyPdfStage.tsx` | Exportação do recorte como PNG isolado | `toffee-study-preview.test.ts` | parcial |
| P18 | Anotação guarda documento, versão, página e coords | `materialId`, `docVersion`, `pageNumber`, `anchor.rects` em `StudyDocumentAnnotation` | `types.ts`, `study-preview.service.ts` | — | `study-100-matrix-verification.test.ts` | implementado e testado |
| P19 | Painel lateral lista, filtra e navega anotações | Rail recolhível (desktop) + Bottom Sheet (mobile) com filtros por cor/tipo | `StudyRailAndPanels.tsx` | — | `toffee-study-preview.test.ts` | implementado e testado |
| P20 | Vínculo bidirecional abre fonte a partir da nota | `handleOpenSource` em Minhas Notas abre `/disciplinas/:id/estudar/:materialId` | `StudyNotesWorkspacePage.tsx`, `StudyPreviewPage.tsx` | — | `toffee-minhas-notas.test.ts` | implementado e testado |
| P21 | Busca full-text local no PDF com destaque | Varredura `getTextContent()` com snippets, destaque âmbar e salto à página | `StudyPdfStage.tsx`, `StudyRailAndPanels.tsx` | — | `toffee-study-preview.test.ts` | implementado e testado |
| P22 | Busca global cruzando docs, notas e anotações | Intenção `global_search` no Toti (`buscar <termo>`) com links clicáveis | `toti-nlu.ts`, `toti-executor.ts` | — | `study-100-features.test.ts` | implementado e testado |
| P23 | OCR sob demanda | Removido completamente do código, UI, testes e dependências | `StudyPdfStage.tsx` | — | `shared-workspace-and-no-ocr.test.ts` | removido do escopo por decisão de produto |
| P24 | OCR com escolha de idioma e revisão | Removido completamente do código, UI, testes e dependências | `StudyPdfStage.tsx` | — | `shared-workspace-and-no-ocr.test.ts` | removido do escopo por decisão de produto |
| P25 | Aviso honesto para PDF sem camada textual | Exibe "Este arquivo não possui texto selecionável. A leitura visual continua disponível." sem oferecer OCR | `StudyPdfStage.tsx` | — | `shared-workspace-and-no-ocr.test.ts` | implementado e testado |
| P26 | Modo de leitura sem distração | Modo Foco + barra `Ferramentas` recolhível por padrão | `StudyPreviewPage.tsx`, `StudyPdfStage.tsx` | — | `toffee-study-preview.test.ts` | implementado e testado |
| P27 | Tipografia e espaçamento ajustáveis | `uiFontScale` (`sm`/`md`/`lg`) persistido em `studyPreferences` | `StudyRailAndPanels.tsx`, `study-preview.service.ts` | — | `toffee-study-preview.test.ts` | implementado e testado |
| P28 | Alto contraste, foco visível e teclado | `contrastMode` (`normal`/`sepia`/`high`), `focus-visible:ring-2`, atalhos | `StudyPdfStage.tsx`, `StudyRailAndPanels.tsx` | — | `toffee-study-preview.test.ts` | implementado e testado |
| P29 | Leitura em voz alta (TTS) com velocidade e pausa | `window.speechSynthesis` com Play/Parar e velocidade `0.8x–1.5x` | `StudyPdfStage.tsx` | Destaque palavra-a-palavra sincronizado | `study-100-features.test.ts` | implementado e testado |
| P30 | Formatação acadêmica (citações, código, fórmulas) | Cópia de citação acadêmica + blocos de código/citação no editor | `StudyPdfStage.tsx`, `StudyNoteEditor.tsx` | Renderização KaTeX inline no editor | `study-100-features.test.ts` | parcial |
| P31 | Exportação gera PDF anotado sem alterar original | `exportAnnotatedPdfBytes` com `pdf-lib` (highlights, traços e resumo) | `study-export.utils.ts`, `StudyPreviewPage.tsx` | — | `study-100-features.test.ts` | implementado e testado |
| P32 | Exportação Markdown com links de páginas | `exportStudyAnnotationsMarkdown` com fonte e páginas | `study-export.utils.ts`, `StudyPreviewPage.tsx` | — | `study-100-features.test.ts` | implementado e testado |
| P33 | Exportação JSON estruturado | `exportStudyAnnotationsJson` (`schema: toffee.study-export.v1`) | `study-export.utils.ts`, `StudyPreviewPage.tsx` | — | `study-100-features.test.ts` | implementado e testado |
| P34 | Exportação compatível com Word (DOC/HTML) | `exportStudyAnnotationsDocHtml` preservando notas selecionadas | `study-export.utils.ts` | — | `study-100-matrix-verification.test.ts` | implementado e testado |
| P35 | Tarefa criada a partir de página ou seleção | Botão `Tarefa` no dock de seleção grava em `StudyTasksService` (Firestore) | `StudyPdfStage.tsx`, `study-tasks.service.ts` | — | `study-100-matrix-verification.test.ts` | implementado e testado |
| P36 | Tarefa ancorada com prazo, prioridade e energia | Modelo `StudyAnchoredTask` com `dueDate`, `priority`, `energyLevel` | `types.ts`, `study-tasks.service.ts` | — | `study-100-matrix-verification.test.ts` | implementado e testado |
| P37 | Tarefa com dependências e recorrência | Campos `dependsOnId` e `recurrence` + cálculo de bloqueio em `computeStudyRollup` | `types.ts`, `study-automation.utils.ts` | — | `study-100-matrix-verification.test.ts` | implementado e testado |
| P38 | Quadro Kanban derivado das tarefas/notas | Vista `Kanban` 4 colunas em Minhas Notas com persistência | `StudyNotesWorkspacePage.tsx` | — | `study-100-features.test.ts` | implementado e testado |
| P39 | Replanejamento sem perder vínculo à fonte | Troca de status/data preserva `source.materialId` e `pageNumber` | `StudyNotesWorkspacePage.tsx`, `study-tasks.service.ts` | — | `study-100-matrix-verification.test.ts` | implementado e testado |
| P40 | Thread de comentários vinculada ao item/página | `ItemInteractionDrawer` + compartilhamento explícito para a turma | `ItemInteractionDrawer.tsx`, `StudyPreviewPage.tsx` | — | `toffee-study-preview.test.ts` | implementado e testado |
| P41 | Aviso fixável na disciplina/margem | `DisciplineAnnouncementsBox` e `DisciplineHeaderNotificationsStrip` | `DisciplineAnnouncementsBox.tsx` | — | `discipline-social-and-cert-parity.test.ts` | implementado e testado |
| P42 | Audiência privada vs. turma explícita | Separação estrita `users/{uid}/*` vs. `disciplines/{id}/itemComments` | `firestore.rules`, `ItemInteractionDrawer.tsx` | — | `toffee-study-preview.test.ts` | implementado e testado |
| P43 | Pergunta privada ou publicada para a turma | Criação de dúvida privada + botão explícito `Turma` para compartilhar | `StudyRailAndPanels.tsx`, `StudyPreviewPage.tsx` | — | `toffee-study-preview.test.ts` | implementado e testado |
| P44 | Pergunta com estados aberta, resolvida e reaberta | Toggle `isResolved` no Preview e `Virar dúvida / Resolver dúvida` em Notas | `StudyRailAndPanels.tsx`, `StudyNoteEditor.tsx` | — | `study-trio-assistant.test.ts` | implementado e testado |
| P45 | Referências cruzadas nota, pergunta, tarefa e doc | Deep links unificados entre Disciplina, Preview, Notas e Toti | `toti-executor.ts`, `StudyNotesWorkspacePage.tsx` | — | `study-trio-assistant.test.ts` | implementado e testado |
| P46 | Progresso registra páginas, tempo e sessões | `studyProgress` + `studySessions` (tempo só conta com aba visível) | `StudyPreviewPage.tsx`, `study-preview.service.ts` | — | `toffee-study-preview.test.ts` | implementado e testado |
| P47 | Marcadores de revisão (Errei/Difícil/Lembrei/Fácil) | Recuperação ativa "Tentar lembrar antes de abrir" + 4 estados | `StudyRailAndPanels.tsx` | — | `toti-conversational.test.ts` | implementado e testado |
| P48 | Modo offline com fila de sincronização | `enqueueOfflineOp`, `flushOfflineQueue` e resolução por `updatedAt` | `study-preview.service.ts`, `study-notes.service.ts` | — | `toffee-study-preview.test.ts` | implementado e testado |
| P49 | Controle de versões / snapshots de anotações | `history` em `StudyDocumentAnnotation` + Snapshots nomeados em `StudyNoteEditor` | `types.ts`, `StudyNoteEditor.tsx` | Diff visual lado a lado | `study-100-features.test.ts` | implementado e testado |
| P50 | Regras de segurança bloqueiam vazamento privado | `firestore.rules` exige `isOwner(userId)` em todas as subcoleções de estudo | `firestore.rules` | — | `study-100-matrix-verification.test.ts` | implementado e testado |

---

## Parte B — Canvas de Minhas Notas (`N01` a `N50`)

| ID | Funcionalidade | Estado atual | Arquivos envolvidos | O que falta | Teste previsto | Status |
| --- | --- | --- | --- | --- | --- | --- |
| N01 | Canvas infinito com cartões e conexões | `SpatialNotesCanvas.tsx` com pan, zoom e persistência Firestore `studyCanvas` | `SpatialNotesCanvas.tsx`, `spatial-canvas.service.ts` | — | `study-100-features.test.ts` | implementado e testado |
| N02 | Cartões movíveis, coloridos e fixáveis | Drag X/Y livre, 6 cores semânticas, `isPinned` e persistência | `SpatialNotesCanvas.tsx`, `StudyNotesWorkspacePage.tsx` | Redimensionamento livre por alça de canto | `study-100-features.test.ts` | implementado e testado |
| N03 | Conexões com direção, rótulo e estilo visual | Setas SVG (`#toti-arrow`), rótulos manuais e estilo `solid`/`dashed` | `SpatialNotesCanvas.tsx` | — | `study-100-features.test.ts` | implementado e testado |
| N04 | Editor suporta texto, título, lista e citação | Barra de formatação Markdown em `StudyNoteEditor.tsx` | `StudyNoteEditor.tsx` | — | `toffee-minhas-notas.test.ts` | implementado e testado |
| N05 | Editor suporta código, tabela, link e separador | Snippets de código, citação, checklist e links `[[Nota]]` | `StudyNoteEditor.tsx` | Renderização visual LaTeX/tabela inline | `toffee-minhas-notas.test.ts` | parcial |
| N06 | Backlinks mostram quem referencia cada nota | Cálculo automático de backlinks clicáveis (`[[Título]]` e mesma fonte) | `StudyNoteEditor.tsx` | — | `study-100-features.test.ts` | implementado e testado |
| N07 | Menções criam ligação bidirecional | Inserção `+ apoia/contrasta/... [[Nota]]` + resolução nos backlinks | `StudyNoteEditor.tsx` | — | `toti-conversational.test.ts` | implementado e testado |
| N08 | Tags aplicadas à nota | Adição/remoção de tags + aplicação de tag em lote | `StudyNoteEditor.tsx`, `StudyNotesWorkspacePage.tsx` | — | `study-trio-assistant.test.ts` | implementado e testado |
| N09 | Propriedades tipadas (status, cor, data, origem) | Status, cor, revisão (`reviewAt`), grupo e origem estruturada | `types.ts`, `StudyNoteEditor.tsx` | Propriedades customizadas livres pelo usuário | `toffee-minhas-notas.test.ts` | parcial |
| N10 | Bases/tabelas filtráveis de notas | Vista `Lista` agrupável por data, status, origem e grupo | `StudyNotesWorkspacePage.tsx` | — | `toffee-minhas-notas.test.ts` | implementado e testado |
| N11 | Vistas Tabela/Lista, Galeria/Canvas, Mapa, Kanban e Calendário | 6 vistas integradas (`Canvas`, `Mapa`, `Lista`, `Kanban`, `Calendário`, `Ementa`) | `StudyNotesWorkspacePage.tsx` | — | `study-100-features.test.ts` | implementado e testado |
| N12 | Filtros combináveis (tags, status, disciplina, data) | `filterStudyNotes` + filtros por disciplina, status, origem, dúvidas e revisão | `study-notes.service.ts`, `StudyNotesWorkspacePage.tsx` | — | `toffee-minhas-notas.test.ts` | implementado e testado |
| N13 | Ordenação e agrupamento preservando contexto | `listGrouping` e `VIEW_PREF_KEY` persistidos | `StudyNotesWorkspacePage.tsx` | — | `toffee-minhas-notas.test.ts` | implementado e testado |
| N14 | Queries persistentes por regra | Espaços dedicados (`Entrada`, `Minhas notas`, `Revisar`, `Conexões`, `Dúvidas`, `Fixadas`) | `StudyNotesWorkspacePage.tsx` | Construtor visual de queries salvas customizadas | `toti-conversational.test.ts` | parcial |
| N15 | Relações ligam notas, tarefas, fontes e disciplinas | Vínculos `disciplineId`, `source.materialId`, `StudyAnchoredTask` | `types.ts`, `study-notes.service.ts` | — | `study-100-matrix-verification.test.ts` | implementado e testado |
| N16 | Rollups calculam progresso, contagem e datas | `computeStudyRollup` (domínio %, tarefas concluídas/bloqueadas, próximo prazo) | `study-automation.utils.ts` | — | `study-100-matrix-verification.test.ts` | implementado e testado |
| N17 | Templates (fichamento, resumo, revisão, prova) | `STUDY_NOTE_TEMPLATES` integrados ao editor e criação rápida | `study-notes.tokens.ts`, `StudyNoteEditor.tsx` | — | `toffee-minhas-notas.test.ts` | implementado e testado |
| N18 | Inbox / Entrada para captura rápida | Espaço `Entrada` + comando Toti `Anotar que ...` | `StudyNotesWorkspacePage.tsx`, `toti-executor.ts` | — | `toti-conversational.test.ts` | implementado e testado |
| N19 | Busca global em texto, tags e origens | `filterStudyNotes` + busca global `global_search` no Toti | `study-notes.service.ts`, `toti-executor.ts` | — | `study-100-features.test.ts` | implementado e testado |
| N20 | Histórico de atualização por nota | `updatedAt` + `history` + snapshots por nota | `StudyNoteEditor.tsx`, `types.ts` | — | `study-100-features.test.ts` | implementado e testado |
| N21 | Snapshots nomeados com restauração | `Salvar snapshot` e seletor `Restaurar versão...` com confirmação | `StudyNoteEditor.tsx` | — | `study-100-features.test.ts` | implementado e testado |
| N22 | Grupos e seções organizam o mural | `StudyNoteGroup` + drag-and-drop acessível + desfazer | `StudyNotesWorkspacePage.tsx`, `study-notes.service.ts` | — | `toffee-minhas-notas.test.ts` | implementado e testado |
| N23 | Modo Mindmap deriva hierarquia dos cartões | Botão `Mindmap` organiza nós a partir da nota raiz/fixada | `SpatialNotesCanvas.tsx` | — | `study-100-features.test.ts` | implementado e testado |
| N24 | Exportação Markdown com títulos e origens | `exportNoteAsMarkdown` e `exportDisciplineNotesAsMarkdown` | `study-notes.service.ts` | — | `toffee-minhas-notas.test.ts` | implementado e testado |
| N25 | Exportação JSON Canvas preservando X/Y e arestas | `exportNotesAsJsonCanvas` (`.canvas`) no `SpatialNotesCanvas.tsx` | `study-export.utils.ts`, `SpatialNotesCanvas.tsx` | — | `study-100-features.test.ts` | implementado e testado |
| N26 | Exportação PDF / impressão respeitando seleção | `window.print()` no editor + `exportAnnotatedPdfBytes` no Preview | `StudyNoteEditor.tsx`, `study-export.utils.ts` | Exportação PNG rasterizada do canvas espacial | `study-100-features.test.ts` | parcial |
| N27 | Pacote de anexos com manifesto de origem | Backup JSON estruturado (`toffee.study-export.v1`) com URLs de origem | `study-export.utils.ts` | Empacotamento ZIP binário com arquivos baixados | `study-100-features.test.ts` | parcial |
| N28 | Calendário de notas e revisões | Vista `Calendário` + `TotiPlannerPanel` (Time Blocking semanal) | `StudyNotesWorkspacePage.tsx`, `TotiPlannerPanel.tsx` | — | `study-100-features.test.ts` | implementado e testado |
| N29 | Kanban organiza cartões por etapa | Vista `Kanban` 4 colunas com alteração imediata persistida | `StudyNotesWorkspacePage.tsx` | — | `study-100-features.test.ts` | implementado e testado |
| N30 | Recorrência cria revisões futuras | `computeNextReviewTimestamp` (1d→3d→7d→14d→30d) + `recurrence` em tarefas | `study-assistant.rules.ts`, `types.ts` | — | `study-trio-assistant.test.ts` | implementado e testado |
| N31 | Rótulos e prioridades para triagem objetiva | Tags, cores, prioridade (`low`/`medium`/`high`) e espaços de triagem | `types.ts`, `StudyNotesWorkspacePage.tsx` | — | `study-100-matrix-verification.test.ts` | implementado e testado |
| N32 | Pomodoro / Sessão vinculada a nota ou disciplina | Cronômetro real em `/estudos` e `StudyRailAndPanels` salvando `StudySession` | `Estudos.tsx`, `StudyRailAndPanels.tsx` | — | `toti-conversational.test.ts` | implementado e testado |
| N33 | Hábitos registram sequência de leitura/revisão | `computeStudyStreakDays` calcula streak factual a partir de sessões reais | `study-automation.utils.ts` | — | `study-100-matrix-verification.test.ts` | implementado e testado |
| N34 | Automação simples (evento, condição, ação) | `evaluateStudyAutomations` (ex: dúvida -> agenda revisão amanhã / cor rosa) | `study-automation.utils.ts` | UI dedicada de editor de regras | `study-100-matrix-verification.test.ts` | implementado e testado |
| N35 | Planejamento por energia (leve, média, profunda) | `energyLevel: 'light' | 'medium' | 'deep'` em `StudyAnchoredTask` | `types.ts`, `study-tasks.service.ts` | — | `study-100-matrix-verification.test.ts` | implementado e testado |
| N36 | Dependências mostram tarefas bloqueadas | `dependsOnId` + contagem `blockedTasks` em `computeStudyRollup` | `types.ts`, `study-automation.utils.ts` | — | `study-100-matrix-verification.test.ts` | implementado e testado |
| N37 | Conclusão manual ou automática atualiza estado | Marcação `completed` manual (`manualOverride`) e automática ao fim do PDF | `StudyPreviewPage.tsx`, `Estudos.tsx` | — | `study-trio-assistant.test.ts` | implementado e testado |
| N38 | Coedição em tempo real multiusuário | `studySharedWorkspaces` com `onSnapshot`, merge 3-way por campo, RBAC (`owner`/`editor`/`commenter`/`viewer`), fila offline idempotente e auditoria | `shared-workspace.utils.ts`, `shared-workspace.service.ts`, `SharedWorkspaceBar.tsx`, `firestore.rules` | — | `shared-workspace-and-no-ocr.test.ts` | implementado e testado |
| N39 | Comentários/threads ancorados ao cartão/item | `ItemInteractionDrawer` + compartilhamento explícito | `ItemInteractionDrawer.tsx` | — | `toffee-study-preview.test.ts` | implementado e testado |
| N40 | Notificações configuráveis por evento | Central de notificações + preferências push por categoria | `Notificacoes.tsx`, `push.service.ts` | — | `push-notifications.test.ts` | implementado e testado |
| N41 | Permissões granulares (owner/editor/commenter/viewer) | `canPerformWorkspaceAction` + `firestore.rules` em `studySharedWorkspaces` e `isOwner` nas privadas | `shared-workspace.utils.ts`, `firestore.rules` | — | `shared-workspace-and-no-ocr.test.ts` | implementado e testado |
| N42 | Presença em espaços compartilhados | Heartbeat temporário em `presence/{userId}` (1 doc/usuário), estados `Online`/`Ausente`, expiração 60s, limpeza ao sair e ocultação total em notas privadas | `shared-workspace.utils.ts`, `shared-workspace.service.ts`, `SharedWorkspaceBar.tsx`, `firestore.rules` | — | `shared-workspace-and-no-ocr.test.ts` | implementado e testado |
| N43 | Auditoria registra ações críticas | `AssistantTrace` no Toti + `adminAuditLogs` no Firestore | `toti-machine.ts`, `firestore.rules` | — | `toti-conversational.test.ts` | implementado e testado |
| N44 | Comentários privados fora do espaço da turma | Coleções totalmente separadas (`users/{uid}/*` vs `disciplines/{id}/*`) | `firestore.rules`, `StudyPreviewPage.tsx` | — | `toffee-study-preview.test.ts` | implementado e testado |
| N45 | Arquivos anexados com referência persistente | `source.materialId`, `url` sanitizada e `docVersion` | `types.ts`, `study-preview.service.ts` | — | `study-100-matrix-verification.test.ts` | implementado e testado |
| N46 | Links e anexos preservam contexto da página | `source.pageNumber` e `source.selectedText` preservados no deep-link | `StudyNotesWorkspacePage.tsx`, `StudyPreviewPage.tsx` | — | `toffee-minhas-notas.test.ts` | implementado e testado |
| N47 | Busca filtra por estado, localização e disciplina | Filtros combinados + filtro global de disciplina em `/notas` | `StudyNotesWorkspacePage.tsx`, `study-notes.service.ts` | — | `study-trio-assistant.test.ts` | implementado e testado |
| N48 | Perguntas privadas/públicas resolvidas e reabertas | `isResolved` + conversão `Virar dúvida / Resolver dúvida` | `StudyNoteEditor.tsx`, `StudyRailAndPanels.tsx` | — | `study-trio-assistant.test.ts` | implementado e testado |
| N49 | Referências cruzadas Canvas ↔ Preview ↔ Disciplina | Botões `Abrir no Touch Preview`, `Abrir em Minhas Notas` e `Voltar ao feed` | `StudyNotesWorkspacePage.tsx`, `ItemInteractionDrawer.tsx` | — | `study-trio-assistant.test.ts` | implementado e testado |
| N50 | Formatação acadêmica (citações, código, referências) | Citação com página, snippets de código/citação e exportação com fonte | `StudyNoteEditor.tsx`, `study-export.utils.ts` | Suporte RTL dedicado e renderização LaTeX visual | `study-100-features.test.ts` | parcial |
