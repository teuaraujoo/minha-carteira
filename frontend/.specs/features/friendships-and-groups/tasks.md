# Plano de Implementação Frontend — Amizades e Grupos

## Objetivo
Implementar os serviços, componentes e páginas de **Amizades (`/friends`)** e **Grupos (`/groups` e `/groups/[groupId]`)** conectados à API `/api/v1/friendships` e `/api/v1/groups`, seguindo o Design System (`DESIGN.md`) e os padrões de `accounts` e `transactions`.

## Restrições globais
- Usar exclusivamente `apiRequest` (`frontend/services/api-client.ts`) para chamadas HTTP.
- Reutilizar componentes de `frontend/components/ui/` e formatadores de `frontend/lib/formatters.ts`.
- Textos de interface, labels e mensagens de toast em português brasileiro.

---

## Task 1: Serviços de API (`friendships.service.ts` e `groups.service.ts`) e `AppShell`

**Arquivos:**
- Criar:
  - `frontend/services/friendships.service.ts`
  - `frontend/services/groups.service.ts`
- Modificar:
  - `frontend/components/app-shell.tsx`

**Passos:**
- [ ] Definir os DTOs e métodos em `friendships.service.ts` (buscar usuários, listar amigos, convites recebidos/enviados, enviar, aceitar, recusar, cancelar/remover, bloquear).
- [ ] Definir os DTOs e métodos em `groups.service.ts` (criar/editar grupo, listar grupos e convites, detalhar grupo, convidar amigo, aceitar/recusar convite, sair/remover membro, registrar contribuição, listar contribuições e série para gráfico).
- [ ] Atualizar `pageTitles` em `app-shell.tsx` para `/friends` e `/groups`.

**Pronto quando:**
- Tipagens dos serviços refletem exatamente os contratos do backend e `yarn tsc --noEmit` passa no frontend.

**Commit sugerido:**
`feat(frontend): add friendships and groups API services`

---

## Task 2: Página e Componentes de Amizades (`/friends`)

**Arquivos:**
- Criar:
  - `frontend/components/friends/friendship-catalog.ts`
  - `frontend/components/friends/friends-list.tsx`
  - `frontend/components/friends/friend-requests-list.tsx`
  - `frontend/components/friends/user-search-panel.tsx`
  - `frontend/app/friends/page.tsx`

**Passos:**
- [ ] Implementar abas de Meus Amigos, Convites Recebidos, Convites Enviados e Buscar Usuários.
- [ ] Integrar ações com feedback via `react-hot-toast` e atualização otimista/revalidação da listagem.

**Pronto quando:**
- Fluxo completo de busca, envio, aceite, recusa, cancelamento e remoção de amizade funciona ponta a ponta com o backend.

**Commit sugerido:**
`feat(frontend): implement friends page and friendship management components`

---

## Task 3: Páginas e Componentes de Grupos (`/groups` e `/groups/[groupId]`)

**Arquivos:**
- Criar:
  - `frontend/components/groups/group-catalog.ts`
  - `frontend/components/groups/group-card.tsx`
  - `frontend/components/groups/group-form-dialog.tsx`
  - `frontend/components/groups/group-invite-dialog.tsx`
  - `frontend/components/groups/group-contribution-dialog.tsx`
  - `frontend/components/groups/group-contributions-chart.tsx`
  - `frontend/components/groups/group-detail-view.tsx`
  - `frontend/app/groups/page.tsx`
  - `frontend/app/groups/[groupId]/page.tsx`

**Passos:**
- [ ] Implementar listagem de grupos e convites pendentes em `/groups`, com barra de progresso quando `goal` estiver definido e `totalIntegrants`.
- [ ] Implementar `/groups/[groupId]` com cards de métricas, gráfico de contribuições (`components/ui/chart.tsx`), abas de Contribuições e Integrantes, modal de convite (listando apenas amigos `ACCEPTED`) e modal de contribuição vinculado às contas ativas do usuário (`accountsService`).

**Pronto quando:**
- Usuário consegue criar grupo, convidar amigos, aceitar convite, registrar contribuição debitando da conta e visualizar o gráfico atualizado.

**Commit sugerido:**
`feat(frontend): implement groups pages, contribution flow and progress charts`

---

## Task 4: Verificação E2E e Build do Frontend

**Passos:**
- [ ] Validar `yarn lint` e `yarn build` no diretório `frontend/`.
- [ ] Testar fluxo E2E: Amizade -> Convite para Grupo -> Aceite -> Contribuição -> Conferência de saldo da conta, transação gerada e gráfico no grupo.

**Pronto quando:**
- Build do Next.js conclui sem erros e fluxo E2E validado com backend ativo.

**Commit sugerido:**
`chore(frontend): verify lint and build for friendships and groups`
