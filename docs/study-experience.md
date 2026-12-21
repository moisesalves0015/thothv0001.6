# Trio Acadêmico Toffee — Contrato Técnico e Arquitetura (`001-6`)

Este documento registra a auditoria e a arquitetura do trio integrado de experiências de estudo do Toffee/Thoth:
1. **Touch Preview** (Toffee Study Preview) — leitura, marcação, perguntas, recuperação ativa e retomada exata.
2. **Central Minhas Notas** — organização privada, revisão, filtros avançados, ações em lote e vínculo com a ementa.
3. **Assistente de Estudos** — algoritmo determinístico interno (sem IA generativa) baseado em regras, datas, estados e vínculos reais.

---

## 1. Rotas Canônicas e Aliases

| Experiência | Rota Canônica | Aliases Suportados |
|---|---|---|
| **Touch Preview** | `/disciplinas/:disciplineId/estudar/:materialId` | `/disciplinas/:disciplineId/preview/:materialId`, `/disciplinas/:disciplineId/touch-preview/:materialId`, `/touch-preview/:materialId`, `/toti-preview/:materialId` |
| **Central Minhas Notas (Global)** | `/notas` | — |
| **Minhas Notas (Disciplina)** | `/disciplinas/:disciplineId/notas` | — |
| **Assistente de Estudos** | `/estudos` | — |
| **Disciplina (Hub Social)** | `/disciplinas/:id` | — |

Todas as rotas de estudo são protegidas por `ProtectedRoute` e escopadas pelo `user.uid` autenticado.

---

## 2. Fontes de Dados (Firestore + Cache Offline)

Todos os dados privados de estudo vivem sob `users/{userId}/*` com regras Firestore `allow read, write: if isOwner(userId);`:
- `users/{userId}/studyProgress/{disciplineId__materialId}` — página atual, scroll ratio, progresso confiável, status (`not_started`, `in_progress`, `review`, `completed`), tempo focado e última abertura.
- `users/{userId}/studyAnnotations/{annotationId}` — destaques, notas por página, dúvidas (`question` com `isResolved`), marcadores, conceitos de glossário e cartões de revisão.
- `users/{userId}/studySessions/{sessionId}` — sessões reais registradas com início, fim, duração real em segundos, página inicial/final, meta e resultado (`partial`, `completed`, `paused`, `not_recorded`).
- `users/{userId}/studyNotes/{noteId}` e `users/{userId}/studyNoteGroups/{groupId}` — caderno vivo e canvas acadêmico privado.
- `users/{userId}/studyPreferences/default` — preferências de leitura e estado de adiamento/dispensa do Assistente.

Dados públicos/compartilhados da turma (separados do privado):
- `disciplines/{disciplineId}`, `materials`, `lessons`, `evaluations`, `assignments`, `itemComments`, `itemReactions`.

---

## 3. Separação Privado vs. Público

| Conceito | Visibilidade | Onde vive |
|---|---|---|
| **Nota Privada / Fichamento** | 100% privada ao aluno | `users/{uid}/studyNotes` + espelho legado `disciplines/{id}/personalNotes` |
| **Comentário Público** | Visível à turma | `disciplines/{id}/itemComments` |
| **Destaque (Highlight)** | 100% privado ao aluno | `users/{uid}/studyAnnotations` (`kind: 'highlight'`) |
| **Pergunta / Dúvida** | Privada por padrão (compartilhamento apenas por ação explícita) | `users/{uid}/studyAnnotations` (`kind: 'question'`) ou `studyNotes` (`hasDoubt: true`) |
| **Resumo / Conceito** | 100% privado | `studyNotes` / `studyAnnotations` (`kind: 'concept'`) |
| **Sessão de Estudo** | 100% privada | `users/{uid}/studySessions` |

---

## 4. Migração Segura de Dados Legados

- Notas criadas anteriormente no `ItemInteractionDrawer` (`disciplines/{id}/personalNotes`) são importadas de forma não-destrutiva por `StudyNotesService.syncLegacyPersonalNotes` com IDs determinísticos `legacy_{disciplineId}_{itemId}`.
- Status salvos apenas em `localStorage` (`thoth_study_status_*`) são lidos como fallback de transição e migrados gradualmente para Firestore quando o usuário autenticado salva qualquer alteração, sem apagar dados antigos.
- Os mocks anteriormente presentes em `pages/Estudos/Estudos.tsx` (materiais fictícios, barra fixa `75%`, timer estático `50:00` e texto "Excelente desempenho hoje!") foram removidos em definitivo e substituídos por leitura real das coleções do usuário.

---

## 5. Estados de Sincronização

Todas as telas do trio exibem estados explícitos:
- `saved` (`Salvo agora`) — confirmado no Firestore e em cache local.
- `saving` (`Salvando...`) — escrita em andamento com debounce.
- `pending` (`Sincronização pendente`) — preservado na fila offline local (`localStorage`), aguardando envio.
- `offline` (`Offline`) — sem conexão; alterações continuam seguras localmente e drenam ao reconectar.

---

## 6. Fundação Visual Compartilhada

Os componentes base em `components/study/StudyDesignSystem.tsx` padronizam as três experiências:
- `StudySurface`, `StudyIconButton`, `StudySegmentedControl`, `StudyStatusPill`, `StudyProgressBar`, `StudyEmptyState`, `StudyLoadingState`, `StudyErrorState`, `StudyDrawer`.
- Reaproveitam `.thoth-card-surface`, `.thoth-kinetic-card`, `ThothModalShell`, verde institucional `#006c55`, suporte a dark mode, áreas de toque confortáveis (`>= 44px` no mobile) e `prefers-reduced-motion`.
