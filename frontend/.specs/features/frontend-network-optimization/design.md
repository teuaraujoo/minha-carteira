# Design Técnico — Otimização de Requisições e Cache no Frontend

## 1. Arquitetura de Layout Persistente

Mover as 13 rotas autenticadas para o Route Group `frontend/app/(app)/`:

- `frontend/app/(app)/layout.tsx` — renderiza `<AppShell>{children}</AppShell>` (persistente entre todas as rotas autenticadas).
- Rotas movidas mantendo exatamente o mesmo path público:
  - `(app)/page.tsx` (`/`)
  - `(app)/accounts/page.tsx` e `(app)/accounts/[accountId]/page.tsx`
  - `(app)/budgets/page.tsx`
  - `(app)/categories/page.tsx`
  - `(app)/friends/page.tsx`
  - `(app)/goals/page.tsx` e `(app)/goals/[goalId]/page.tsx`
  - `(app)/groups/page.tsx` e `(app)/groups/[groupId]/page.tsx`
  - `(app)/recurring-transactions/page.tsx`
  - `(app)/settings/page.tsx`
  - `(app)/transactions/page.tsx`
- Rotas públicas/autenticação permanecem na raiz de `app/`: `/login`, `/login/mfa`, `/register`, `/forgot-password`, `/reset-password`, `/reactivate-account`, `not-found.tsx`.
- Remover a importação/wrapper `<AppShell>` de cada `page.tsx` dentro de `(app)/`.

## 2. Camada `@tanstack/react-query`

Criar `frontend/lib/query-client.ts` e `frontend/components/providers/query-provider.tsx`:

- `QueryClient` singleton no browser (`getBrowserQueryClient()`) com defaults seguros:
  - `staleTime: 60_000` (1 min padrão)
  - `gcTime: 10 * 60_000` (10 min em memória)
  - `refetchOnWindowFocus: false` (evita tempestade de chamadas ao trocar de janela/aba; notificações tratam foco explicitamente com throttle)
  - `retry`: não repetir erros `4xx` (`ApiClientError` com `status >= 400 && status < 500`), máximo 1 retry para erros transitórios.
- Função `clearAppQueryCache()` exportada de `frontend/lib/query-client.ts` para limpar o cache no `logout`, `deactivateMe` e em `redirectToLoginIfProtectedRoute()` no `api-client.ts`.
- Chaves centralizadas em `frontend/lib/query-keys.ts`:
  - `queryKeys.me` → `["users", "me"]` (`staleTime: 5 * 60_000`)
  - `queryKeys.accounts` → `["accounts", "list"]` (`staleTime: 2 * 60_000`, busca `pageSize: 100`; consumidores que precisam apenas de `ACTIVE` filtram via `useMemo`)
  - `queryKeys.categories` → `["categories", "list"]` (`staleTime: 5 * 60_000`, busca `pageSize: 100`)
  - `queryKeys.notificationPreferences` → `["notifications", "preferences"]` (`staleTime: 5 * 60_000`)
  - `queryKeys.dashboard(competence, months)` → `["dashboard", competence, months]` (`staleTime: 60_000`)
  - `queryKeys.friends` → `["friendships", "friends"]` (`staleTime: 2 * 60_000`)
  - `queryKeys.goals(status)` → `["goals", "list", status]` (`staleTime: 60_000`)
- Hooks reutilizáveis em `frontend/hooks/use-app-queries.ts`:
  - `useCurrentUserQuery()` (usado por `AppShell` e `SettingsView` — 1 única requisição compartilhada!)
  - `useAccountsQuery()` (retorna lista completa + helper `activeAccounts`)
  - `useCategoriesQuery()`
  - `useNotificationPreferencesQuery()`
  - `useFriendsQuery(enabled?)`
  - Helpers de invalidação (`invalidateAccountsAndDashboard`, `invalidateCategoriesAndDependents`, `invalidateGoalsAndDashboard`, `invalidateGroupsAndDashboard`, `invalidateTransactionsRelated`) para manter saldos, orçamentos, metas e dashboard sempre consistentes após mutações.

## 3. Notificações (`NotificationsProvider` + `NotificationsBell`)

- `NotificationsProvider` passa a ser montado dentro de `QueryProvider` (no `RootLayout` ou gerenciado via `AppShell`).
  - Melhor: manter `NotificationsProvider` no `RootLayout` para preservar compatibilidade caso qualquer componente fora de `(app)` use `useNotifications`, mas **mover o ciclo de polling/focus/visibility** para um único efeito controlado dentro de `AppShell` (ou um componente filho de `AppShell` que só existe em rotas autenticadas!).
  - Como `AppShell` agora vive em `(app)/layout.tsx`, esse efeito monta **uma única vez** ao entrar na área autenticada e desmonta ao sair (`/login`).
- Adicionar `lastFetchedAtRef` em `NotificationsProvider`:
  - `fetchNotifications({ silent = true, force = false })`: se `!force` e `Date.now() - lastFetchedAtRef.current < 20_000`, retorna imediatamente sem bater no backend.
  - Abertura do sino e eventos `focus`/`visibilitychange` chamam `fetchNotifications({ silent: true, force: false })` (respeitando o throttle de 20s).
  - Polling de 60s e pós-mutações (`resolveInlineAction`, erro em `markNotificationAsRead`) chamam com `force: true`.
- Preferências de notificação: `NotificationsProvider` lê e sincroniza via `queryClient.fetchQuery` / `queryKeys.notificationPreferences` (mesma chave usada por `NotificationPreferencesCard`), garantindo **1 única chamada** na sessão inteira.

## 4. Middleware `frontend/proxy.ts`

- Adicionar helper puro `hasNonExpiringAccessJwt(token: string, minRemainingSeconds = 30): boolean` que decodifica o payload base64url do JWT (sem biblioteca externa, seguro para Edge runtime) e verifica se `typeof payload.exp === "number"` e `payload.exp * 1000 > Date.now() + minRemainingSeconds * 1000`.
- Em `proxy(request)`:
  - Para rotas protegidas (`!AUTH_ENTRY_ROUTES.has(pathname)` e `!isRouteMatch(pathname, PUBLIC_ROUTES)`):
    - Detectar prefetch (`next-router-prefetch === "1"` ou `purpose === "prefetch"`) ou navegação RSC (`rsc === "1"`).
    - Se `isPrefetch || isRscNav` e `accessCookie` existir com `hasNonExpiringAccessJwt(accessCookie, 30)`: retornar `NextResponse.next()` imediatamente sem fazer round-trip síncrono para `GET /api/v1/auth/me`.
  - Em carregamentos completos de documento, rotas `/login`, `/login/mfa`, `/register`, ou quando o cookie de acesso estiver ausente ou a <= 30s de expirar: manter integralmente o fluxo atual `resolveUserAuthState` (incluindo refresh transparente).

## 5. Otimizações por Página

- **`/transactions`:** debounce de `300ms` para `searchTerm` (com `AbortController` implícito ou cancelamento via `active`), uso de `useAccountsQuery()` e `useCategoriesQuery()`, invalidação de contas/dashboard/orçamentos após criar/confirmar/excluir transação.
- **`/categories`:** debounce de `300ms` para `searchTerm`; invalidação do cache `queryKeys.categories` após criar/editar/desativar/reativar/excluir categoria.
- **`/budgets`:** usar `useCategoriesQuery()`; eliminar o segundo `useEffect` paralelo de `budgetsService.list({ pageSize: 100 })` derivando `budgetedCategoryIds` diretamente da resposta principal quando não houver filtro ativo (`alertFilter === "ALL" && !debouncedSearchTerm && meta.total <= PAGE_SIZE`) e buscando a lista completa sob demanda apenas ao abrir o modal de criação caso haja filtro ativo ou mais de 1 página.
- **`/accounts` e `AccountDetailView`:** usar `useAccountsQuery()` e `useCategoriesQuery()`; em `AccountDetailView`, separar a busca de `getAccountById(accountId, selectedMonth)` da busca de `listTransactions` (que não depende do mês selecionado) e consumir `categories` do cache compartilhado.
- **`/goals` e `/goals/[goalId]`:** em `/goals`, usar React Query para `ALL` e filtrar por status no cliente quando `meta.total <= 50`, evitando chamadas extras ao alternar abas; em `/goals/[goalId]`, reutilizar `useAccountsQuery()` (filtrando `ACTIVE` em memória).
- **`/groups/[groupId]`:** reutilizar `useAccountsQuery()` e carregar `useFriendsQuery(inviteOpen)` sob demanda (somente quando o usuário abrir o modal de convite, ou aproveitando o cache caso já tenha visitado `/friends`).
- **`/friends`:** substituir o `reloadAll()` indiscriminado por recargas direcionadas às listas afetadas por cada ação (ex.: aceitar pedido recarrega `friends` e `received`; recusar recarrega apenas `received`; enviar recarrega `sent` e, se aceito automaticamente, `friends`; desbloquear recarrega `blocked`), mantendo sincronia com `queryKeys.friends`.
- **`/` (Home):** usar `useQuery` com `queryKeys.dashboard(competenceParam, 6)` para que voltar à Home dentro de 1 minuto seja instantâneo e sem requisição duplicada, invalidando após mutações financeiras.
