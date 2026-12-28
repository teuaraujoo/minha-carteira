# Feature Frontend — Módulo de Administração e Toggle "Modo Admin" (`admin-module`)

> **Status da spec:** Aprovada para implementação bloco a bloco.
> **Branch:** `feat/admin-module`
> **Worktree:** `C:\Users\teco0\Documents\GitHub\minha-carteira-admin-module`

## 1. Objetivo

Entregar o **Painel Administrativo (`/admin/*`)** completo no frontend do **Minha Carteira**, acessível exclusivamente a usuários com `role === "ADMIN"` por meio de um **Toggle "Modo Admin"** com **transição suave em fade** integrado ao `AppShell`, além de atualizar o fluxo de `/login` para contas suspensas pela administração (`ACCOUNT_SUSPENDED_BY_ADMIN`).

---

## 2. Experiência do Usuário

### 2.1. Toggle "Modo Admin" com Transição em Fade (`AppShell`)
- **Visibilidade exclusiva:** aparece **apenas** quando `currentUser?.role === "ADMIN"`. Usuários com `role === "USER"` não veem o controle em nenhum ponto da interface.
- **Interação:** controle segmentado/toggle limpo (`Carteira` ⇄ `Admin`, ícone `ShieldCheck`, `cursor-pointer`, acessível com `role="switch"` / `aria-checked`) visível no cabeçalho/topo da sidebar (desktop e mobile).
- **Transição suave em fade:**
  - Ao ativar o Modo Admin, navega para `/admin` (ou última sub-rota admin visitada na sessão); ao desativar, retorna para `/` (ou última rota da carteira);
  - A troca de navegação da sidebar, indicação visual do cabeçalho e conteúdo principal ocorre com transição suave de **fade (`opacity: 0 → 1`)** via `motion/react` respeitando `useReducedMotion()`;
  - Quando em Modo Admin, a sidebar exibe os 7 itens administrativos com destaque visual discreto ("Modo Admin") e badge de contagem de falhas em aberto (quando `> 0`).

### 2.2. Tratamento de Conta Suspensa por Admin no `/login`
- Quando `POST /api/v1/auth/identify` retornar `403` com `details.reason === "ACCOUNT_SUSPENDED_BY_ADMIN"`, o `/login` **não** redireciona para `/reactivate-account`: exibe um alerta claro (`role="alert"`) informando que a conta foi suspensa pela administração e orientando contato com o suporte, sem botão de auto-reativação.

### 2.3. Telas do Painel Administrativo (`/admin/*`)
Todas responsivas (`360px` a `1440px+`), compatíveis com modo claro e escuro, utilizando tabelas no desktop e cartões limpos no mobile:
1. **`/admin` — Visão Geral Operacional:** KPIs de usuários, acesso/convites, falhas abertas por origem, saúde de recorrências e atalhos rápidos.
2. **`/admin/users` — Gestão de Usuários:** busca com debounce, filtros (`status`, `role`, origem da desativação `SELF` / `ADMIN`), detalhe operacional (sem valores financeiros), modal **Suspender usuário** (com campo de motivo), botão **Reativar**, **Encerrar sessões** e gestão de **Capabilities** (`TELEGRAM_TRANSACTIONS`).
3. **`/admin/invites` — Lançamento & Convites:** switch para ligar/desligar `invite_only_enabled` (com confirmação), formulário para enviar novo convite por e-mail e lista paginada de convites com status (`Pendente`, `Usado`, `Revogado`, `Expirado`) e ações **Reenviar** e **Revogar**.
4. **`/admin/failures` — Central de Falhas:** filtros por origem (`E-mail`, `Notificação`, `Recorrência`, `Expurgo`), status (`Em aberto` / `Resolvidas`) e busca; modal com detalhes completos do erro e ações **Marcar como resolvida** (com nota opcional) e **Reabrir**.
5. **`/admin/jobs` — Recorrências & Jobs:** listagem de recorrências com falha (`consecutiveFailures`, `lastErrorAt`, `lastErrorMessage`) + cartões operacionais com confirmação para disparar manualmente o processamento de recorrências e o expurgo de contas inativas, exibindo o resumo retornado.
6. **`/admin/categories` — Categorias Padrão:** listagem das categorias globais (`isDefault = true`), modal de criação/edição reaproveitando o catálogo de 49 ícones e seletor de cores, e ação para ativar/desativar.
7. **`/admin/audit` — Trilha de Auditoria:** histórico paginado e filtrável de ações administrativas (ator, ação, alvo, motivo, data/hora e metadados).

---

## 3. Critérios de Aceite

- [ ] Toggle "Modo Admin" só é renderizado para `role === "ADMIN"` e realiza transição em fade suave respeitando `prefers-reduced-motion`.
- [ ] Usuários não-admin que acessarem `/admin` ou `/admin/*` diretamente são bloqueados no `proxy.ts` e redirecionados para `/`.
- [ ] `/login` exibe aviso dedicado para `ACCOUNT_SUSPENDED_BY_ADMIN` sem oferecer auto-reativação e preservando o fluxo atual de `ACCOUNT_INACTIVE`, `INVITE_ONLY` e `INVITE_EXPIRED`.
- [ ] Todas as 7 telas do painel `/admin/*` funcionam ponta a ponta com a API `/api/v1/admin/*`, sem overflow horizontal em `360px+` e sem chamadas redundantes ao backend.
- [ ] `yarn next typegen`, `yarn tsc --noEmit`, `yarn lint` (0 erros e 0 warnings) e `yarn build` passando.
