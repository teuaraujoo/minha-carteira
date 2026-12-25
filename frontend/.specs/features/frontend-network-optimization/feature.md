# Otimização de Requisições e Cache no Frontend

## 1. Contexto e Problema

Uma auditoria via Google Chrome DevTools (`Network` domain) percorrendo o fluxo completo autenticado do Minha Carteira identificou **143 chamadas HTTP (`/api/v1/*`) no navegador** e **19 chamadas server-side extras (`GET /api/v1/auth/me`)** via `proxy.ts` em uma única sessão de navegação, com alto índice de redundância:

- **`GET /api/v1/users/me` (34x no DevTools em `dev` / ~17x em produção):** o `AppShell` era instanciado dentro de cada `page.tsx`, remontando a cada navegação e refazendo `/users/me` (que consulta banco e gera nova URL assinada do avatar). Na tela `/settings`, `AppShell` e `SettingsView` chamavam `/users/me` em paralelo.
- **`GET /api/v1/auth/me` via `proxy.ts` (19x server-side):** toda navegação RSC e prefetch `<Link>` executava uma validação síncrona contra o backend mesmo com cookie JWT recém-emitido.
- **`GET /api/v1/notifications` (18x) e `/notifications/preferences` (5x):** o `NotificationsBell` desmontava/remontava junto ao `AppShell`, disparando buscas a cada troca de página e sem throttle em cliques no sino ou eventos `focus`/`visibilitychange`. O card de preferências em `/settings` ignorava as preferências já carregadas pelo `NotificationsProvider`.
- **Catálogos compartilhados sem cache (`accounts` 12x, `categories` 15x):** re-buscados do zero em quase todas as telas operacionais, com parâmetros inconsistentes (`pageSize=100` vs. `pageSize=50&status=ACTIVE`).
- **Buscas sem debounce:** `/transactions` e `/categories` disparavam uma requisição por tecla digitada (8 chamadas por termo buscado).
- **Chamadas redundantes por tela:** `/budgets` disparava 2 chamadas paralelas a `GET /api/v1/budgets` em todo mount/troca de mês; `AccountDetailView` re-buscava transações e categorias ao trocar o mês de competência; `/groups/[groupId]` e `/goals/[goalId]` buscavam contas e amigos antecipadamente; `/friends` recarregava os 4 endpoints em qualquer ação; `/goals` refazia chamadas ao alternar abas de status.
- **`@tanstack/react-query` ocioso:** a biblioteca já estava instalada em `frontend/package.json` sem nenhum uso no código.

## 2. Objetivos e Requisitos Funcionais

1. **Layout autenticado persistente:** manter `AppShell` e `NotificationsBell` montados entre navegações de rotas autenticadas via Route Group `app/(app)/layout.tsx`, preservando 100% das URLs atuais.
2. **Camada centralizada de cache com `@tanstack/react-query`:**
   - Compartilhar e deduplicar `users/me`, `notifications/preferences`, `accounts`, `categories`, `dashboard`, `goals` e `friendships` entre componentes e telas.
   - Garantir atualização imediata ou invalidação seletiva após toda mutação (perfil, avatar, contas, categorias, transações, recorrências, orçamentos, metas, grupos, amizades, logout e desativação de conta) para impedir dados obsoletos.
   - Limpar o cache completo do `QueryClient` no logout, na desativação de conta e em falhas `401` após refresh malsucedido.
3. **Notificações com polling único e throttle:**
   - Centralizar o agendamento de polling (60s) e listeners de foco/visibilidade no `NotificationsProvider`, evitando disparo a cada troca de rota.
   - Aplicar janela mínima de frescor (`staleTime` / cooldown de 20s) para revalidação em abertura do sino ou retorno de foco/visibilidade, mantendo atualização imediata após ações do usuário (aceitar/recusar convite, marcar lida, excluir).
   - Reaproveitar as preferências de notificações em cache entre `NotificationsProvider` e `NotificationPreferencesCard`.
4. **Otimização segura do `proxy.ts`:**
   - Manter validação completa contra `/api/v1/auth/me` em carregamentos de documento, rotas de entrada (`/login`, `/login/mfa`, `/register`) e quando o token de acesso estiver ausente ou próximo de expirar (`<= 30s`).
   - Evitar ida redundante ao backend em requisições de prefetch (`Next-Router-Prefetch` / `Purpose: prefetch`) e navegações RSC (`RSC: 1`) para rotas autenticadas quando já houver cookie de acesso com `exp` válido além da margem de segurança (lembrando que toda API de dados continua validando JWT e revogação no backend).
5. **Debounces e eliminação de chamadas redundantes por tela:**
   - Adicionar debounce de `300ms` na busca de `/transactions` e `/categories`.
   - Em `/budgets`, derivar `budgetedCategoryIds` da lista principal quando não houver filtro ativo e a lista couber na página, ou carregar sob demanda apenas quando necessário (ex.: ao abrir o modal com filtros ativos).
   - Em `AccountDetailView`, separar o `useEffect` / query de competência (`getAccountById(accountId, selectedMonth)`) para não re-buscar transações nem categorias ao trocar o mês.
   - Em `/groups/[groupId]` e `/goals/[goalId]`, reutilizar os caches compartilhados de `accounts` e `friendships` (ou carregá-los apenas quando necessário), evitando chamadas duplicadas.
   - Em `/friends`, invalidar/recarregar apenas as abas afetadas pela ação executada em vez de sempre disparar os 4 endpoints.
   - Em `/goals`, aproveitar o cache de metas e filtrar localmente por status quando a listagem completa (`ALL`) já tiver sido carregada dentro da página (`total <= pageSize`), evitando chamadas extras ao alternar abas.

## 3. Critérios de Aceite

- `GET /api/v1/users/me` chamado **1 única vez** durante toda a navegação autenticada (inclusive ao entrar e sair de `/settings`).
- `GET /api/v1/notifications` não disparado ao trocar de rota; abertura repetida do sino dentro de 20s reaproveita os dados em memória.
- `GET /api/v1/notifications/preferences` chamado **1 única vez** na sessão, reaproveitado entre sino e Configurações.
- `GET /api/v1/accounts` e `GET /api/v1/categories` reaproveitados entre `/accounts`, `/transactions`, `/recurring-transactions`, `/budgets`, `/goals/[id]` e `/groups/[id]`, invalidados corretamente após qualquer criação, edição, exclusão ou movimentação financeira.
- Digitar uma palavra em `/transactions` ou `/categories` dispara no máximo 1 busca após `300ms` de pausa.
- `GET /api/v1/budgets` disparado apenas 1 vez ao abrir `/budgets` sem filtros.
- Trocar o mês em `/accounts/[accountId]` dispara apenas `GET /api/v1/accounts/:id?competence=...`.
- `yarn next typegen`, `yarn tsc --noEmit`, `yarn lint` e `yarn build` passam com exit code `0`.
- Reauditoria no Chrome DevTools confirma redução expressiva no total de chamadas sem erros de console nem regressões funcionais.
