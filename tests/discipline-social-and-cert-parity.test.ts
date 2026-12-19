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
