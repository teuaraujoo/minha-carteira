# Arquitetura — Minha Carteira

Este documento apresenta a arquitetura técnica do **Minha Carteira**, explicando como o frontend Next.js, a API Express, o PostgreSQL (via Prisma 7), o cache no navegador e as rotinas agendadas se conectam.

---

## 1. Visão geral do monorepo

O repositório organiza duas aplicações independentes sob **Yarn 4**, sem build acoplado entre si:

- **`backend/`** — API REST modular em **Node.js + Express 5 + TypeScript 6 + Prisma 7 + PostgreSQL**.
- **`frontend/`** — Aplicação web **Next.js 16 (App Router + Turbopack + React Compiler)** com **Tailwind CSS 4**, **Base UI / shadcn/ui** e **TanStack Query 5**.

```mermaid
flowchart TB
  subgraph Client["Navegador / PWA Instalável"]
    UI["App Router (Rotas estáticas + Client Views)"]
    Cache["TanStack Query (Cache por invalidação + prefetch silencioso)"]
    SW["Service Worker enxuto (sem cache de /api/v1/*)"]
    UI <--> Cache
  end

  subgraph Frontend["Frontend Server (Vercel / Next.js 16)"]
    Proxy["proxy.ts + rewrites /api/v1/*<br/>(Same-origin cookies + renovação transparente)"]
  end

  subgraph Backend["Backend API (Render / Express 5)"]
    Root["Composition Root<br/>(compositon-root.ts)"]
    Auth["Middlewares<br/>Helmet · CORS · Origin · CSRF · JWT Auth · RequireAdmin"]
    Modules["Módulos de Domínio<br/>(domain → application → infrastructure → presentation)"]
    Schedulers["Schedulers Internos<br/>Recorrências 03h · Orçamentos 00h · Expurgo 30d"]
    Root --> Auth --> Modules
    Root --> Schedulers --> Modules
  end

  subgraph Infra["Infraestrutura Externa"]
    PG[("PostgreSQL (Neon)")]
    R2["Cloudflare R2 (Avatares)"]
    Resend["Resend (E-mails)"]
    Google["Google OAuth 2.0 / JWKS"]
  end

  UI -->|"HTTPS Same-Origin"| Proxy
  Proxy -->|"HTTPS REST"| Auth
  Modules --> PG
  Modules --> R2
  Modules --> Resend
  Modules -.-> Google
```

---

## 2. Arquitetura do Backend (`backend/src/`)

Cada funcionalidade do domínio vive em seu próprio módulo sob `backend/src/modules/<modulo>/`, dividido em 4 camadas:

| Camada | Responsabilidade |
| :--- | :--- |
| `domain/` | Entidades com regras de integridade, enums, constantes e interfaces de repositório (cada entidade e interface em arquivo próprio). |
| `application/` | Serviços de aplicação, contratos, DTOs e mappers. Orquestra casos de uso e transações sem acoplamento ao Express. |
| `infrastructure/` | Implementações Prisma dos repositórios, clientes externos (Resend, Cloudflare R2, Google OIDC/JWKS), segurança (JWT, bcrypt, SHA-256) e schedulers. |
| `presentation/` | Rotas Express, controllers, schemas Zod `.strict()` e middlewares de autenticação, CSRF e autorização administrativa. |

A composição de todas as dependências acontece em um único ponto: `backend/src/app/compositon-root.ts`.

### Módulos de domínio
- **`auth`:** identificação de e-mail, login com senha + MFA por e-mail, Google OAuth 2.0 (OIDC + PKCE + JWKS RS256), política pública de acesso (`GET /api/v1/auth/access-policy`), refresh tokens revogáveis, recuperação de senha, reativação de conta, convites de acesso (`access_invites`) e CSRF.
- **`users`:** cadastro (tradicional e via onboarding OAuth sem senha), perfil (`hasPassword`, `authProviders`), foto de perfil, desativação reversível, onboarding híbrido (`user_onboardings`) e expurgo de contas inativas há 30+ dias.
- **`accounts`:** contas financeiras (corrente, digital, carteira, poupança, investimentos), separação entre saldo consolidado e investimentos, métricas mensais e exclusão condicionada.
- **`categories`:** categorias padrão e personalizadas agnósticas de tipo com 49 ícones e checagem de impacto.
- **`transactions`:** receitas, despesas e **transferências internas atômicas** (`TRANSFER`, com ordenação determinística de UUIDs anti-deadlock e exclusão contábil em relatórios/orçamentos), soft-delete com estorno automático de saldo e estorno atômico (`REVERSAL`) de contribuições de metas/grupos.
- **`recurring-transactions`:** regras recorrentes (`DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY`), processamento diário em lotes de 100 por cursor com idempotência (`UNIQUE`), ação manual `"Processar agora"` e status `CLOSED`.
- **`budgets`:** orçamentos mensais por categoria com renovação automática mensal (`autoRenew`, `autoRenewedToCompetence`), scheduler diário às `00h` e fallback sob demanda idempotente.
- **`dashboard`:** endpoint BFF `GET /api/v1/dashboard` agregando KPIs, fluxo mensal, saldos, orçamentos, pendentes e últimas movimentações em chamada única.
- **`goals`:** metas individuais com aportes híbridos (`EXPENSE`, `TRANSFER`, `RECORD_ONLY`), estorno direto para registros manuais, cálculo inclusivo de aporte mensal sugerido (`monthlyRequiredAmount`) e conversão atômica para grupo (`POST /api/v1/groups/from-goal`).
- **`friendships` e `groups`:** amizades com bloqueio privado, grupos compartilhados, convites, aportes e evolução gráfica sem expor saldos pessoais.
- **`notifications`:** notificações in-app em 4 categorias com deduplicação, ações inline para convites e preferências por usuário.
- **`storage`:** abstração S3 para Cloudflare R2 com geração de URLs assinadas para avatares.
- **`admin`:** painel operacional `/api/v1/admin/*` restrito a `UserRole.ADMIN`, central híbrida de falhas (`operational_failures`), auditoria (`admin_audit_logs`), gestão de convites, disparo manual de jobs e categorias padrão.

---

## 3. Arquitetura do Frontend (`frontend/`)

### Proxy same-origin e sessão (`frontend/proxy.ts` + `next.config.ts`)
- Todas as chamadas da interface vão para `/api/v1/*` no próprio domínio do frontend (via `rewrites` do Next.js). Isso mantém os cookies `HttpOnly` em contexto *same-origin*, evitando bloqueios de cookies de terceiros em navegadores como Safari/iOS.
- O middleware `proxy.ts` protege rotas autenticadas, libera rotas públicas (`/forgot-password`, `/reset-password`, `/reactivate-account`, `/offline`, `manifest.webmanifest`, `sw.js`), renova silenciosamente tokens expirados via `/api/v1/auth/refresh` e protege `/admin/*` contra usuários sem papel `ADMIN`.
- A tela `/login` consulta dinamicamente `GET /api/v1/auth/access-policy` no servidor para ocultar o botão do Google e o divisor de e-mail quando `invite_only_enabled` está ativo.

### Navegação instantânea e cache por invalidação
- As rotas autenticadas sob `app/(app)/` são pré-renderizadas sem bloqueio dinâmico de servidor na troca de página, enquanto `<OnboardingProvider>` e `<AppShell>` permanecem montados de forma persistente entre abas.
- O `QueryClient` do TanStack Query mantém dados pessoais com **`staleTime: Infinity`** e `gcTime` de 30 minutos: alternar entre telas não refaz requisições ao backend — os dados só são rebuscados quando uma mutação executa sua invalidação cruzada (`invalidateAfterTransactionMutation`, `invalidateAfterBudgetMutation`, etc.) ou quando a sessão é encerrada (`clearAppQueryCache()`).
- Dados compartilhados que podem mudar por ação de terceiros (`friends`, `groups` e convites) utilizam janela de **2 minutos** com exibição instantânea do cache (*stale-while-revalidate*), e o `AppShell` pré-aquece silenciosamente em tempo ocioso e em *hover/focus* as abas mais usadas.

---

## 4. Rotinas agendadas (Schedulers)

Todas as rotinas rodam no processo do backend com `JobExecutionLock` (evitando concorrência interna) e podem ser disparadas manualmente por administradores em `/admin/jobs` ou via scripts CLI:

| Rotina | Horário (`America/Sao_Paulo`) | Função |
| :--- | :--- | :--- |
| **Renovação automática de orçamentos** | `00:00` diário (+ fallback sob demanda) | Renova orçamentos elegíveis com `autoRenew = true` na virada do mês de forma idempotente. |
| **Processamento de recorrências** | `03:00` diário (`yarn recurring:process`) | Gera lançamentos pendentes de regras vencidas em lotes de 100 por cursor e encerra regras após `endDate`. |
| **Expurgo de contas inativas** | Diário (`yarn users:purge-inactive`) | Exclui definitivamente contas desativadas voluntariamente há mais de 30 dias (nunca expurga contas suspensas por admin). |
