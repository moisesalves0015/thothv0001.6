import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const readRepoFile = (relPath: string) => fs.readFileSync(path.join(root, relPath), 'utf8');

test('Certificados no Perfil: 100% fidelidade via CertificateDocumentView compartilhado com o Editor', () => {
  const docViewSrc = readRepoFile('components/shared/CertificateDocumentView.tsx');
  assert.ok(docViewSrc.includes('signatureDataUrl'), 'CertificateDocumentView deve renderizar assinaturas reais');
  assert.ok(docViewSrc.includes('visibleLogos'), 'CertificateDocumentView deve renderizar logos institucionais');
  assert.ok(docViewSrc.includes('memberChips'), 'CertificateDocumentView deve renderizar palestrantes e organizadores');
  assert.ok(docViewSrc.includes('showParticipantPhoto'), 'CertificateDocumentView deve suportar foto do participante');
  assert.ok(docViewSrc.includes('Participe do THOTH'), 'CertificateDocumentView deve renderizar link de incentivo THOTH');

  const issuerSrc = readRepoFile('pages/Eventos/components/CertificateIssuer.tsx');
  assert.ok(issuerSrc.includes('CertificateDocumentView'), 'CertificateIssuer deve usar o mesmo CertificateDocumentView na prévia');
  assert.ok(issuerSrc.includes('participantPhotoURL'), 'CertificateIssuer deve persistir participantPhotoURL ao emitir');

  const cardSrc = readRepoFile('components/shared/CertificatePreviewCard.tsx');
  assert.ok(cardSrc.includes('CertificateDocumentView'), 'CertificatePreviewCard deve usar CertificateDocumentView para 100% de fidelidade');
  assert.ok(cardSrc.includes('isLightboxOpen'), 'CertificatePreviewCard deve permitir visualização ampliada fiel + download PDF');

  const profileSrc = readRepoFile('pages/Profile/Profile.tsx');
  assert.ok(profileSrc.includes('certificateTemplate'), 'Profile deve hidratar certificados legados a partir do modelo salvo no evento');
  assert.ok(profileSrc.includes('participantPhotoURL'), 'Profile deve repassar foto do participante ao card de certificado');
});

test('Disciplina Social: cards estilo rede social, ConnectionCard em Participantes, Ciente nos Lembretes e inputs 16px', () => {
  const subjectSrc = readRepoFile('pages/Disciplinas/SubjectDetail.tsx');
  assert.ok(subjectSrc.includes("import ConnectionCard from '../../components/shared/ConnectionCard'"), 'Participantes da disciplina devem herdar ConnectionCard');
  assert.ok(subjectSrc.includes('<ConnectionCard'), 'Participantes devem renderizar ConnectionCard no carrossel');
  assert.ok(subjectSrc.includes('DisciplineSocialCard'), 'SubjectDetail deve usar DisciplineSocialCard padronizado em todas as caixas');
  assert.ok(subjectSrc.includes('handleToggleItemReaction'), 'Cards da disciplina devem suportar curtidas e reações sociais');
  assert.ok(subjectSrc.includes('commentCounts'), 'Cards da disciplina devem exibir contador de comentários');
  assert.ok(subjectSrc.includes("itemType: 'assignment'"), 'Entregas de trabalho devem abrir comentários e notas privadas');
  assert.ok(subjectSrc.includes("itemType: 'evaluation'"), 'Avaliações devem abrir comentários e notas de estudo');
  assert.ok(subjectSrc.includes("itemType: 'faq'"), 'Dúvidas frequentes devem suportar reação Útil e comentários');
  assert.ok(subjectSrc.includes('text-[16px]'), 'Inputs e textareas de SubjectDetail devem ter no mínimo 16px');

  const tokensSrc = readRepoFile('pages/Disciplinas/components/discipline-ui.tokens.ts');
  assert.ok(tokensSrc.includes('CARD_WIDTH_MAIN'), 'Tokens devem definir largura única previsível CARD_WIDTH_MAIN');
  assert.ok(tokensSrc.includes('min-w-[36px] min-h-[36px]'), 'Tokens devem garantir área clicável mínima de 36x36px');
  assert.ok(tokensSrc.includes('rounded-[22px]'), 'Superfície de card deve manter o mesmo raio editorial do PostCard');
  assert.ok(tokensSrc.includes('snap-x snap-mandatory'), 'Carrossel padronizado deve aplicar snap horizontal');

  const socialCardSrc = readRepoFile('pages/Disciplinas/components/DisciplineSocialCard.tsx');
  assert.ok(socialCardSrc.includes('DisciplineCardActions'), 'DisciplineSocialCard deve delegar ações ao componente DisciplineCardActions');
  assert.ok(socialCardSrc.includes('PersonalStudyBadge'), 'DisciplineSocialCard deve exibir status pessoal privado via PersonalStudyBadge');

  const actionsSrc = readRepoFile('pages/Disciplinas/components/DisciplineCardActions.tsx');
  assert.ok(actionsSrc.includes('bg-slate-100/80 dark:bg-slate-900/70'), 'DisciplineCardActions deve espelhar o dock flutuante em pílula do PostCard da Home');
  assert.ok(actionsSrc.includes('CheckCircle2') && actionsSrc.includes('Lightbulb') && actionsSrc.includes('MessageCircle') && actionsSrc.includes('NotebookPen'), 'Taxonomia deve usar CheckCircle2 (Ciente universal), Lightbulb (Útil), MessageCircle (Comentar) e NotebookPen (Nota)');
  assert.ok(actionsSrc.includes('overflow-hidden'), 'Barra de ações deve prevenir overflow para fora da margem do card');

  const carouselSrc = readRepoFile('pages/Disciplinas/components/DisciplineCarousel.tsx');
  assert.ok(carouselSrc.includes('canScrollLeft') && carouselSrc.includes('canScrollRight'), 'DisciplineCarousel deve desabilitar setas no início e fim do scroll');
  assert.ok(carouselSrc.includes('ArrowRight') && carouselSrc.includes('ArrowLeft'), 'DisciplineCarousel deve suportar navegação por teclado');
  assert.ok(carouselSrc.includes('LayoutList') && carouselSrc.includes('LayoutGrid'), 'Cada caixa deve permitir ao usuário alternar entre Lista e Cards');

  const remindersSrc = readRepoFile('pages/Disciplinas/components/DisciplineAutoRemindersBox.tsx');
  assert.ok(remindersSrc.includes('Ciente'), 'Lembretes da disciplina devem ter botão Ciente');
  assert.ok(remindersSrc.includes('defaultViewMode="list"'), 'Lembretes devem iniciar no modo lista por padrão');
  assert.ok(remindersSrc.includes('DisciplineSocialCard') && remindersSrc.includes('DisciplineCarousel'), 'Lembretes na disciplina devem usar DisciplineSocialCard + DisciplineCarousel');

  const announcementsSrc = readRepoFile('pages/Disciplinas/components/DisciplineAnnouncementsBox.tsx');
  assert.ok(announcementsSrc.includes('defaultViewMode="list"'), 'Avisos devem iniciar no modo lista por padrão');
  assert.ok(announcementsSrc.includes('DisciplineSocialCard') && announcementsSrc.includes('DisciplineCarousel'), 'Avisos na disciplina devem usar o mesmo sistema de card social');
  assert.ok(announcementsSrc.includes('text-[16px]'), 'Inputs do criador de avisos devem ter 16px para evitar auto-zoom mobile');

  const drawerSrc = readRepoFile('pages/Disciplinas/components/ItemInteractionDrawer.tsx');
  assert.ok(drawerSrc.includes('text-[16px]'), 'Inputs e textarea do ItemInteractionDrawer devem ter no mínimo 16px');
  assert.ok(drawerSrc.includes('onCommentAdded') && drawerSrc.includes('onNoteSaved'), 'ItemInteractionDrawer deve notificar comentários e notas salvas sem reload');
  assert.ok(drawerSrc.includes("e.key === 'Escape'"), 'ItemInteractionDrawer deve fechar com Escape');
  assert.ok(drawerSrc.includes('Minha organização'), 'ItemInteractionDrawer deve expor a aba Minha organização');
  assert.ok(drawerSrc.includes('divide-y divide-slate-100'), 'Comentários devem fluir de ponta a ponta sem caixas aninhadas');

  const cssSrc = readRepoFile('index.css');
  assert.ok(cssSrc.includes('prefers-reduced-motion: reduce'), 'index.css deve suportar prefers-reduced-motion');
});

test('Gerenciador da Disciplina (RoadmapManager): responsivo com ThothModalShell, 8 abas e inputs 16px', () => {
  const managerSrc = readRepoFile('pages/Disciplinas/components/RoadmapManager.tsx');
  assert.ok(managerSrc.includes('ThothModalShell'), 'RoadmapManager deve usar ThothModalShell responsivo e centralizado');
  assert.ok(managerSrc.includes("id: 'announcement'"), 'RoadmapManager deve incluir aba de Avisos');
  assert.ok(managerSrc.includes("id: 'settings'"), 'RoadmapManager deve incluir aba de Configurações da Disciplina');
  assert.ok(managerSrc.includes('handleDeleteExisting'), 'RoadmapManager deve permitir gerenciar/remover itens existentes');
  assert.ok(managerSrc.includes('resolveMemberUid'), 'RoadmapManager deve aceitar @username além de UID para matricular');
  assert.ok(managerSrc.includes('text-[16px]'), 'Todos os inputs do RoadmapManager devem ter 16px para evitar auto-zoom mobile');
});

test('Convite multi-seleção com aceite do aluno, busca de disciplinas e layout fino de listas/carrosséis', () => {
  const managerSrc = readRepoFile('pages/Disciplinas/components/RoadmapManager.tsx');
  assert.ok(managerSrc.includes('selectedNewMembers'), 'RoadmapManager deve manter lista persistente de alunos selecionados');
  assert.ok(managerSrc.includes('SearchService.searchUsers'), 'RoadmapManager deve buscar alunos ao digitar');
  assert.ok(managerSrc.includes('DisciplineService.inviteMembers'), 'RoadmapManager deve enviar convites (sem matricular à força)');
  assert.ok(managerSrc.includes('Selecionados para convidar'), 'RoadmapManager deve exibir os alunos selecionados sem sumir ao mudar a busca');
  assert.ok(managerSrc.includes('Convite enviado'), 'RoadmapManager deve sinalizar alunos que já possuem convite pendente');

  const notifsSrc = readRepoFile('pages/Notificacoes/Notificacoes.tsx');
  assert.ok(notifsSrc.includes("kind === 'discipline_invite'"), 'Notificações devem exibir convites de disciplina com Aceitar/Recusar');
  assert.ok(notifsSrc.includes('acceptDisciplineInvite'), 'Notificações devem permitir aceitar convite de disciplina');

  const rulesSrc = readRepoFile('firestore.rules');
  assert.ok(rulesSrc.includes("'invitedMembers'"), 'Firestore Rules devem permitir ao convidado aceitar/recusar em invitedMembers');

  const tokensSrc = readRepoFile('pages/Disciplinas/components/discipline-ui.tokens.ts');
  assert.ok(tokensSrc.includes('scroll-pl-4'), 'Carrosséis devem preservar a margem esquerda do primeiro card');

  const actionsSrc = readRepoFile('pages/Disciplinas/components/DisciplineCardActions.tsx');
  assert.ok(!actionsSrc.includes('-ml-1.5'), 'Botão Ciente não pode ter margem negativa que cause corte à esquerda');

  const socialCardSrc = readRepoFile('pages/Disciplinas/components/DisciplineSocialCard.tsx');
  assert.ok(socialCardSrc.includes('StatusSignal'), 'Cards e listas devem usar selos editoriais finos (StatusSignal)');
  assert.ok(socialCardSrc.includes('onPanEnd') && socialCardSrc.includes('bg-white dark:bg-slate-900'), 'Cards e listas devem ter menu deslizante 100% opaco estilo Home');
  assert.ok(!socialCardSrc.includes('Deslize para ações') && !socialCardSrc.includes('Deslize para opções'), 'Cards não devem exibir texto redundante Deslize para ações');
  assert.ok(socialCardSrc.includes('flex flex-wrap items-center'), 'Menu em lista deve quebrar em linhas sem cortar botões na borda');

  const lessonBoxSrc = readRepoFile('pages/Disciplinas/components/LessonRoadmapBox.tsx');
  assert.ok(lessonBoxSrc.includes('voteItemComment') && lessonBoxSrc.includes('ChevronUp') && lessonBoxSrc.includes('ChevronDown'), 'Roteiro de Aulas deve suportar comentários expansíveis com votação ↑/↓');
  assert.ok(lessonBoxSrc.includes("useState<DisciplineViewMode>('list')"), 'Roteiro de Aulas deve priorizar modo Lista');
  assert.ok(lessonBoxSrc.includes('Presente'), 'Roteiro de Aulas deve permitir marcar Presente para controle de presença');
  assert.ok(lessonBoxSrc.includes('updateItemComment') && lessonBoxSrc.includes('deleteItemComment'), 'Roteiro de Aulas deve permitir editar e excluir comentários próprios');

  const schedulerSrc = readRepoFile('pages/Disciplinas/components/UnifiedScheduler.tsx');
  assert.ok(schedulerSrc.includes('compactDesktop') && schedulerSrc.includes('lg:max-h-[364px]'), 'Cronograma deve suportar altura compacta no desktop até os números do calendário');
  assert.ok(schedulerSrc.includes('syncedEvents') && schedulerSrc.includes('normalizeDateToIso'), 'Cronograma deve sincronizar aulas, entregas e avaliações reais da disciplina');

  const thermoSrc = readRepoFile('pages/Disciplinas/components/DisciplineThermometerBox.tsx');
  assert.ok(thermoSrc.includes('Qual o principal motivo?') && thermoSrc.includes('O que mais ajudaria agora?'), 'Termômetro deve conduzir fluxo de 3 etapas para o aluno');
  assert.ok(thermoSrc.includes('Principais motivos') && thermoSrc.includes('O que mais ajudaria'), 'Termômetro deve exibir gráficos agrupados de motivos e pedidos para o professor');

  const subjectDetailSrc = readRepoFile('pages/Disciplinas/SubjectDetail.tsx');
  assert.ok(subjectDetailSrc.includes('LessonRoadmapBox') && subjectDetailSrc.includes('DisciplineHeaderNotificationsStrip'), 'SubjectDetail deve integrar notificações ultra-finas dentro do cabeçalho e Roteiro de Aulas em 3 colunas');
  assert.ok(subjectDetailSrc.includes('aria-label="Gerenciar disciplina"'), 'Botão Gerenciar deve ficar só com ícone no topo alinhado ao botão Voltar e Turma ativa');

  const headerNotifSrc = readRepoFile('pages/Disciplinas/components/DisciplineHeaderNotificationsStrip.tsx');
  assert.ok(headerNotifSrc.includes('NotificationService.getDisciplineNotifications') && headerNotifSrc.includes('maskImage'), 'Notificações da disciplina devem unificar com notificações gerais/push e destacar o item central com fade');
  assert.ok(notifsSrc.includes('handleAcknowledgeNotif') && notifsSrc.includes('Ciente'), 'Página geral de Notificações deve possuir botão Ciente sincronizado');
  assert.ok(subjectDetailSrc.includes('chatScrollRef') && subjectDetailSrc.includes('el.scrollTop = el.scrollHeight'), 'Chat da Turma deve abrir sempre rolado na última mensagem');
  assert.ok(subjectDetailSrc.includes('DisciplineThermometerBox'), 'SubjectDetail deve usar o novo Termômetro em 3 etapas');
  assert.ok(
    subjectDetailSrc.indexOf('<UnifiedScheduler') < subjectDetailSrc.indexOf('<LessonRoadmapBox'),
    'Roteiro de Aulas deve ficar abaixo do Cronograma e Avisos'
  );
  assert.ok(
    subjectDetailSrc.includes("label: 'Feed da turma'") &&
      subjectDetailSrc.includes("label: 'Minhas notas'") &&
      !subjectDetailSrc.includes("label: 'Pendentes'"),
    'Barra principal da disciplina deve ter apenas Feed da turma e Minhas notas'
  );

  const notesWorkspaceSrc = readRepoFile('pages/Disciplinas/components/DisciplineMyNotesWorkspace.tsx');
  assert.ok(notesWorkspaceSrc.includes('Reorder.Group') && notesWorkspaceSrc.includes('Reorder.Item'), 'Minhas notas deve suportar arrastar para reordenar');
  assert.ok(notesWorkspaceSrc.includes('handleTogglePriority') && notesWorkspaceSrc.includes('handleCreateSubnote'), 'Minhas notas deve suportar priorização e criação de subnotas (notas das notas)');
  assert.ok(notesWorkspaceSrc.includes('savePersonalNotesOrder') && notesWorkspaceSrc.includes('deletePersonalNote'), 'Minhas notas deve persistir ordem e permitir excluir notas');
  assert.ok(notesWorkspaceSrc.includes('filtersOpen') && notesWorkspaceSrc.includes('isFocusExpanded'), 'Minhas notas deve ter filtros retráteis e Modo Foco expansível');
  assert.ok(notesWorkspaceSrc.includes('scheduleAutosave') && notesWorkspaceSrc.includes('insertFormatSnippet'), 'Minhas notas deve ter autosave e formatação rápida editorial');

  const bookCardSrc = readRepoFile('pages/Disciplinas/components/MaterialBookCard.tsx');
  assert.ok(bookCardSrc.includes('extractPdfFirstPageCover') && bookCardSrc.includes('preserve-3d'), 'MaterialBookCard deve renderizar livro 3D com capa extraída do PDF e fallback capa-dura');
  assert.ok(subjectDetailSrc.includes('MaterialBookCard'), 'SubjectDetail deve exibir Materiais em formato de livro 3D');

  const pdfCoverSrc = readRepoFile('modules/discipline/pdf-cover.utils.ts');
  assert.ok(pdfCoverSrc.includes('pdfjs-dist') && pdfCoverSrc.includes('extractPdfFirstPageCover'), 'Extrator de capa PDF deve usar pdfjs-dist sob demanda com cache');

  const searchServiceSrc = readRepoFile('modules/search/search.service.ts');
  assert.ok(searchServiceSrc.includes('normalizeSearchText'), 'SearchService deve normalizar acentos e maiúsculas na busca');
  assert.ok(searchServiceSrc.includes('getSuggestedUsers'), 'SearchService deve fornecer sugestões iniciais de usuários ativos');
  assert.ok(searchServiceSrc.includes('isAccountHidden'), 'SearchService deve filtrar contas excluídas e suspensas');

  const discServiceSrc = readRepoFile('modules/discipline/discipline.service.ts');
  assert.ok(discServiceSrc.includes('normalizeCodeToken'), 'DisciplineService deve localizar código mesmo sem hífen/maiúscula (ex: hbr254)');
  assert.ok(discServiceSrc.includes('joinCodeCompact'), 'DisciplineService deve permitir encontrar disciplina também pelo joinCode');
  assert.ok(discServiceSrc.includes('static async inviteMembers'), 'DisciplineService deve suportar envio de convites em lote (inviteMembers)');
  assert.ok(discServiceSrc.includes('static async acceptDisciplineInvite'), 'DisciplineService deve suportar aceite de convite');

  const joinModalSrc = readRepoFile('pages/Disciplinas/components/JoinDisciplineModal.tsx');
  assert.ok(joinModalSrc.includes('listDiscoverableDisciplines'), 'JoinDisciplineModal deve exibir disciplinas ativas ao abrir');
  assert.ok(joinModalSrc.includes('term.length >= 1'), 'JoinDisciplineModal deve sugerir disciplinas assim que o usuário começar a digitar');

  const searchPageSrc = readRepoFile('pages/Search/SearchPage.tsx');
  assert.ok(searchPageSrc.includes("activeTab === 'disciplines'"), 'SearchPage deve incluir aba Disciplinas');
  assert.ok(searchPageSrc.includes('DisciplineService.searchDisciplines'), 'SearchPage deve buscar disciplinas por nome e código na busca global');
});

test('Capa real de Livro 3D (sem travar, título 1 linha) e Thoth Preview in-app com fichamento e marcações', () => {
  const proxySrc = readRepoFile('api/pdf-proxy.ts');
  assert.ok(proxySrc.includes('isAllowedStorageUrl') && proxySrc.includes('thothv0001-4'), 'api/pdf-proxy deve aceitar apenas URLs do bucket oficial do projeto');

  const viteCfgSrc = readRepoFile('vite.config.ts');
  assert.ok(viteCfgSrc.includes('thothPdfProxyPlugin') && viteCfgSrc.includes('/api/pdf-proxy'), 'vite.config.ts deve expor /api/pdf-proxy em dev e preview para eliminar CORS localmente');

  const pdfCoverSrc = readRepoFile('modules/discipline/pdf-cover.utils.ts');
  assert.ok(pdfCoverSrc.includes('renderPdfFileFirstPageBlob'), 'pdf-cover.utils deve gerar miniatura local da 1ª página do PDF no upload');
  assert.ok(pdfCoverSrc.includes('fetchPdfBytesWithFallback') && pdfCoverSrc.includes('/api/pdf-proxy'), 'pdf-cover.utils deve carregar bytes de PDF via proxy seguro sem bloqueio de CORS');
  assert.ok(pdfCoverSrc.includes('buildDocumentEmbedUrl'), 'pdf-cover.utils deve fornecer embed in-app para PDF/Word/Slides/Excel');
  assert.ok(pdfCoverSrc.includes('withTimeout'), 'pdf-cover.utils deve aplicar timeout estrito para nunca travar carregando');

  const annotateSrc = readRepoFile('modules/discipline/pdf-annotate.utils.ts');
  assert.ok(annotateSrc.includes("import('pdf-lib')") && annotateSrc.includes('exportAnnotatedPdfBlob'), 'pdf-annotate.utils deve gravar marcações e exportar PDF editado usando pdf-lib');

  const managerSrc = readRepoFile('pages/Disciplinas/components/RoadmapManager.tsx');
  assert.ok(managerSrc.includes('renderPdfFileFirstPageBlob') && managerSrc.includes('coverUrl'), 'RoadmapManager deve gerar e persistir coverUrl da 1ª página no upload de PDF');

  const bookCardSrc = readRepoFile('pages/Disciplinas/components/MaterialBookCard.tsx');
  assert.ok(!bookCardSrc.includes('<iframe'), 'MaterialBookCard não deve carregar o PDF completo em iframe na capa (apenas 1ª página renderizada)');
  assert.ok(bookCardSrc.includes('object-cover object-top'), 'Capa da 1ª página deve preencher 100% do card sem encolher no celular');
  assert.ok(bookCardSrc.includes('w-[118px] sm:w-[152px]') && bookCardSrc.includes('aspect-[3/4]'), 'MaterialBookCard deve ser compacto no celular e preencher 100% da capa');
  assert.ok(!bookCardSrc.includes('-right-[7px]'), 'MaterialBookCard não deve exibir a faixa lateral artificial saindo à direita');
  assert.ok(bookCardSrc.includes('truncate'), 'Título abaixo do livro deve ficar em 1 única linha com reticências (truncate)');
  assert.ok(bookCardSrc.includes('onOpenPreview'), 'Clique no livro deve abrir o Thoth Preview dentro da aplicação');

  const previewSrc = readRepoFile('pages/Disciplinas/components/ThothPreviewModal.tsx');
  assert.ok(previewSrc.includes('Thoth Preview'), 'ThothPreviewModal deve exibir identidade Thoth Preview');
  assert.ok(previewSrc.includes('z-[9999] w-screen h-[100dvh]'), 'ThothPreviewModal deve abrir em tela cheia total acima da Topbar');
  assert.ok(previewSrc.includes('ResizeObserver') && previewSrc.includes("fitMode === 'width'"), 'ThothPreviewModal deve ajustar o PDF automaticamente à largura da tela');
  assert.ok(previewSrc.includes('exportAnnotatedPdfBlob') && previewSrc.includes('Grifar') && previewSrc.includes('Caneta') && previewSrc.includes('Texto'), 'ThothPreviewModal deve oferecer ferramentas de marca-texto, caneta, texto e exportação pdf-lib');
  assert.ok(previewSrc.includes('PageAnnotation') && previewSrc.includes('handleAddAnnotation'), 'ThothPreviewModal deve permitir marcações por página');
  assert.ok(previewSrc.includes('savePersonalNote') && previewSrc.includes('onNoteSaved'), 'ThothPreviewModal deve salvar fichamento no Firestore e sincronizar com Minhas notas');
  assert.ok(previewSrc.includes('buildDocumentEmbedUrl'), 'ThothPreviewModal deve suportar fallback in-app sem redirecionar para navegador nativo');
  assert.ok(previewSrc.includes('text-[16px]'), 'Inputs e textarea do ThothPreviewModal devem ter no mínimo 16px');

  const subjectSrc = readRepoFile('pages/Disciplinas/SubjectDetail.tsx');
  assert.ok(subjectSrc.includes('<ThothPreviewModal'), 'SubjectDetail deve manter suporte ao ThothPreviewModal');
  assert.ok(subjectSrc.includes('/estudar/'), 'SubjectDetail deve abrir livros de Materiais e anexos no Toffee Study Preview');

  const lessonBoxSrc = readRepoFile('pages/Disciplinas/components/LessonRoadmapBox.tsx');
  assert.ok(lessonBoxSrc.includes('onOpenFilePreview'), 'LessonRoadmapBox deve delegar clique em anexos para o Thoth Preview');
});
