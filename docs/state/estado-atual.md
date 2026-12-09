# Estado atual e ponto de retomada

Registro atualizado em **09 de dezembro de 2026**, refletindo o estado integrado da branch **`staging`** (base `main` + entregas integradas dos PRs #8 a #13 e melhorias do PR #14).

Este documento resume o que já está implementado e validado em `staging`, o estado dos PRs abertos para `main` e o backlog remanescente. As specs de cada módulo em `backend/.specs/features/` e `frontend/.specs/features/` continuam sendo a referência detalhada de contratos e critérios de aceite.

---

## 1. Módulos implementados na `staging`

### Backend (`backend/src/modules/` — 12 módulos ativos)

| Módulo | Rotas base | Estado na `staging` |
|---|---|---|
| `auth` | `/api/v1/auth` | Login com senha + MFA por e-mail (6 dígitos, OTP fixo `000000` fora de `production`), onboarding, refresh, logout, recuperação de senha, reativação, CSRF e cooldown MFA corrigido (ignora `FAILED` e `COMPLETED`). |
| `users` | `/api/v1/users` | Cadastro público, perfil, upload de avatar (via `storage`), desativação/reativação e unicidade de `phone` (`+55DD9XXXXXXXX`) para novos cadastros e trocas de telefone (trigger `enforce_unique_user_phone` compatível com registros legados). |
| `storage` | *(interno)* | Entidade `StoredFile` + adapter Cloudflare R2 + URL pré-assinada (30 min). |
| `accounts` | `/api/v1/accounts` | CRUD, desativação/reativação, exclusão condicional, saldo calculado e métricas de detalhe por conta. |
| `categories` | `/api/v1/categories` | Categorias padrão e personalizadas **agnósticas de tipo** (sem campo `type`), desativação/reativação e `GET /:categoryId/deletion-impact`. |
| `transactions` | `/api/v1/transactions` | Criação, listagem paginada com filtros, confirmação de pendência (`PATCH /:id/confirm`), soft delete e atualização atômica de saldo. |
| `recurring-transactions` | `/api/v1/recurring-transactions` | CRUD de regras recorrentes (`DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY`), desativação/reativação e desvinculação em transação ao excluir conta/categoria. |
| `budgets` | `/api/v1/budgets` | Orçamentos mensais por categoria (`year` + `month`), agregação dinâmica via `groupBy`, alertas `80%`/`100%` e cópia idempotente do mês anterior (`POST /copy-previous`). |
| `dashboard` | `/api/v1/dashboard` | Endpoint BFF orquestrado por `DashboardService` (6 blocos: KPIs + `MoM`, fluxo mensal de 6 meses, contas ativas, orçamentos, pendentes gerais e últimas movimentações). |
| `goals` | `/api/v1/goals` | Metas individuais com valor/data-alvo opcionais, status (`ACTIVE`/`PAUSED`/`COMPLETED`) e contribuições vinculadas a contas. |
| `friendships` | `/api/v1/friendships` | Busca de usuários, convites recebidos/enviados, aceite automático em convite cruzado, e-mail de notificação em novos convites `PENDING` (Resend), bloqueio/desbloqueio com `GET /blocked` restrito ao bloqueador. |
| `groups` | `/api/v1/groups` | Grupos individuais ou coletivos, convites entre amigos, gestão de integrantes e contribuições com série histórica. |

### Frontend (`frontend/app/` — 17 rotas compilando em Next.js 16)
- **Autenticação e onboarding:** `/login`, `/login/mfa` (cooldown sincronizado com `nextAttemptAt`), `/register` (aviso de telefone exclusivo e feedback visual de erro) e `frontend/proxy.ts` (rewrite `/api/v1/*` + guarda de rotas privadas).
- **Área autenticada (`AppShell`):** `/` (Home Dashboard), `/accounts`, `/accounts/[accountId]`, `/categories` (ícones expandidos + modal de impacto de exclusão), `/transactions`, `/recurring-transactions`, `/budgets`, `/goals`, `/goals/[goalId]`, `/friends` (aba Bloqueados + cores semânticas), `/groups`, `/groups/[groupId]`, `/profile` (placeholder) e `/settings` (placeholder).

### Banco de dados (Homologação)
- **15/15 migrations** aplicadas no banco de homologação (`yarn prisma:show` → `Database schema is up to date!`), incluindo `20261209000000_enforce_unique_user_phone`.
- `backend/prisma/scripts/database-maintenance.ts` atualizado com todas as 15 tabelas do schema em `REQUIRED_TABLES` e `RESET_TABLES`.

---

## 2. Estado de branches e Pull Requests

- **`staging`:** contém todas as entregas integradas e testadas em conjunto (PRs #8 a #13 já `MERGED` em `staging` + alterações do PR #14 mergeadas).
- **PRs abertos aguardando merge na `main`:**
  - `#2` — `feat/recurring-transactions`
  - `#3` — `feat/friendships-and-groups`
  - `#4` — `feat/budgets`
  - `#5` — `feat/category-icons`
  - `#6` — `feat/goals`
  - `#7` — `feat/home-dashboard`
  - `#14` — `feat/friends-groups-ui-enhancements` (bloqueados, cores semânticas, correções MFA, e-mail de convite de amizade, unicidade de telefone e sincronização da documentação)

---

## 3. Backlog e pendências conhecidas

1. **Deduplicação de telefones legados em homologação:** existem 2 usuários legados compartilhando o mesmo telefone no banco; a migration atual protege novos cadastros e trocas via trigger sem quebrar esses registros. Antes de ativar a integração com o Telegram, ajustar o número de um deles (e opcionalmente converter o trigger para `UNIQUE INDEX`).
2. **Integração com Telegram (`MessagingIdentity`):** tabela `messaging_identities` e módulo `messaging` ainda não foram implementados.
3. **Processos agendados (schedulers/cron):**
   - Geração automática de lançamentos a partir das regras em `recurring_transactions`;
   - Limpeza definitiva de contas inativas há mais de 30 dias (`Users T10`);
   - Expiração em lote de `challenges` vencidos (`Auth T16`).
4. **Telas ainda em placeholder:** `/profile` e `/settings` (no frontend).
5. **Testes legados no backend:** arquivos antigos em `backend/test/auth/`, `backend/test/users/` e `backend/test/logging/` possuem erros pré-existentes de `tsc --noEmit` (os testes dos módulos financeiros, MFA, friendships, groups, unique-phone e manutenção passam sem erros).
6. **Validação E2E integrada em navegador:** validar visualmente em browser real na `staging` as entregas mais recentes (`/`, `/budgets`, `/goals`, `/friends`, `/groups` e fluxo MFA/cadastro).
