# Design Técnico Frontend — Módulo de Administração (`admin-module`)

## 1. Camada de Dados e Cache

- **`frontend/services/admin.service.ts` *(novo)*:**
  - DTOs e métodos tipados usando `apiRequest` para todos os endpoints `/api/v1/admin/*`:
    - `getOverview()`
    - `getSettings()`, `updateInviteOnly(enabled)`
    - `listInvites(params)`, `createInvite(email)`, `resendInvite(inviteId)`, `revokeInvite(inviteId)`
    - `listUsers(params)`, `getUserDetail(userId)`, `deactivateUser(userId, reason?)`, `reactivateUser(userId)`, `revokeUserSessions(userId)`, `updateUserCapabilities(userId, capabilities)`
    - `listFailures(params)`, `getFailureDetail(failureId)`, `resolveFailure(failureId, note?)`, `reopenFailure(failureId)`
    - `listRecurringHealth(params)`, `runRecurringJob()`, `runPurgeInactiveJob()`
    - `listDefaultCategories(params)`, `createDefaultCategory(payload)`, `updateDefaultCategory(categoryId, payload)`, `updateDefaultCategoryStatus(categoryId, status)`
    - `listAuditLogs(params)`
- **`frontend/lib/query-keys.ts`:**
  - Adicionar namespace `admin`: `overview`, `settings`, `invites(params)`, `users(params)`, `userDetail(userId)`, `failures(params)`, `failureDetail(id)`, `recurringHealth(params)`, `defaultCategories(params)`, `auditLogs(params)` (tudo limpo automaticamente por `clearAppQueryCache()` no logout/desativação).
- **`frontend/hooks/use-admin-queries.ts` *(novo)*:**
  - Hooks TanStack Query com `staleTime` equilibrado e helpers de invalidação seletiva pós-mutação.

---

## 2. Proteção de Rotas e Transição Modo Admin

- **`frontend/proxy.ts`:**
  - Para rotas iniciadas em `/admin` (`/admin` ou `/admin/...`), nunca usar atalho RSC sem checar `role`: consultar `GET /api/v1/auth/me` no backend (que retorna `role`) e redirecionar imediatamente para `/` quando `role !== "ADMIN"`.
- **`frontend/app/(app)/admin/layout.tsx` *(novo)*:**
  - Guard client-side usando `useCurrentUserQuery()`: enquanto carrega exibe skeleton discreto; se `currentUser && currentUser.role !== "ADMIN"`, redireciona para `/` sem renderizar conteúdo admin.
- **`frontend/components/app-shell.tsx`:**
  - Detectar `isAdminUser = currentUser?.role === "ADMIN"` e `isAdminMode = pathname === "/admin" || pathname.startsWith("/admin/")`;
  - Salvar em ref/state a última rota da carteira (`lastUserRouteRef`) e a última rota admin (`lastAdminRouteRef`) para alternância natural;
  - Renderizar o componente `AdminModeToggle` exclusivamente quando `isAdminUser === true` (no topo da sidebar expandida/recolhida e no cabeçalho/drawer mobile);
  - Trocar `navigationItems` entre o menu da Carteira e o menu do Painel Admin (`Visão Geral`, `Usuários`, `Lançamento & Convites`, `Central de Falhas`, `Recorrências & Jobs`, `Categorias Padrão`, `Auditoria`);
  - Aplicar transição suave em fade via `AnimatePresence mode="wait"` + `motion.div` (`key={isAdminMode ? "admin" : "user"}`, `initial={{ opacity: 0 }}`, `animate={{ opacity: 1 }}`, `exit={{ opacity: 0 }}`, `transition={{ duration: prefersReducedMotion ? 0 : 0.2, ease: "easeOut" }}`) na lista de navegação e no contêiner de página;
  - Ocultar `OnboardingChecklistCard` / tour quando em `/admin/*`.
- **`frontend/components/ui/smoke-login.tsx`:**
  - Tratar `403` com `details.reason === "ACCOUNT_SUSPENDED_BY_ADMIN"` exibindo banner `role="alert"` específico de suspensão administrativa, sem redirecionar para `/reactivate-account`.

---

## 3. Componentes e Rotas (`frontend/app/(app)/admin/` e `frontend/components/admin/`)

- **`frontend/components/admin/admin-mode-toggle.tsx`:** controle segmentado/toggle `Carteira` ⇄ `Admin` com `ShieldCheck`, acessibilidade completa e `cursor-pointer`.
- **`frontend/app/(app)/admin/page.tsx` + `admin-overview-view.tsx`:** KPIs, status de `invite_only_enabled`, resumo por origem de falha e links rápidos.
- **`frontend/app/(app)/admin/users/page.tsx` + `admin-users-view.tsx` + `admin-user-detail-dialog.tsx` + `admin-deactivate-user-dialog.tsx`:** busca com debounce, filtros, detalhe operacional, suspensão com motivo, reativação, revogação de sessões e capabilities.
- **`frontend/app/(app)/admin/invites/page.tsx` + `admin-invites-view.tsx`:** toggle `invite_only_enabled`, formulário de convite e tabela/cards de `access_invites` com reenviar e revogar.
- **`frontend/app/(app)/admin/failures/page.tsx` + `admin-failures-view.tsx` + `admin-failure-detail-dialog.tsx`:** filtros por origem/status/busca, detalhe completo, resolver (com nota) e reabrir.
- **`frontend/app/(app)/admin/jobs/page.tsx` + `admin-jobs-view.tsx`:** tabela/cards de recorrências com falha + cards de execução manual protegida (modal de confirmação + resumo da execução).
- **`frontend/app/(app)/admin/categories/page.tsx` + `admin-default-categories-view.tsx`:** CRUD de categorias padrão reaproveitando o catálogo de ícones/cores já existente.
- **`frontend/app/(app)/admin/audit/page.tsx` + `admin-audit-view.tsx`:** histórico paginado e filtrável de auditoria administrativa.

---

## 4. Plano de Blocos Frontend

- **Bloco D (`T-FE-01`):** `proxy.ts` (`/admin` guard), `app/(app)/admin/layout.tsx`, `admin.service.ts`, `queryKeys.admin`, `use-admin-queries.ts`, `smoke-login.tsx` (`ACCOUNT_SUSPENDED_BY_ADMIN`) e `AdminModeToggle` com transição em fade no `AppShell`.
- **Bloco E (`T-FE-02`):** Telas `/admin` (Overview), `/admin/users` e `/admin/invites`.
- **Bloco F (`T-FE-03`):** Telas `/admin/failures`, `/admin/jobs`, `/admin/categories`, `/admin/audit` + validação final (`yarn next typegen`, `yarn tsc --noEmit`, `yarn lint`, `yarn build`).
