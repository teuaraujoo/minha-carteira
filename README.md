<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="/frontend/public/logo.png">
    <img alt="Símbolo Minha Carteira" src="/frontend/public/logo.png" width="220" height="80">
  </picture>
</p>

<p align="center">
  <a href="https://nextjs.org/">
    <img src="https://img.shields.io/badge/Next.js-16-000000?style=flat&logo=next.js&logoColor=white" alt="Next.js">
  </a>
  <a href="https://www.typescriptlang.org/">
    <img src="https://img.shields.io/badge/TypeScript-5%2F6-3178C6?style=flat&logo=typescript&logoColor=white" alt="TypeScript">
  </a>
  <a href="https://expressjs.com/">
    <img src="https://img.shields.io/badge/Express.js-5-000000?style=flat&logo=express&logoColor=white" alt="Express">
  </a>
  <a href="https://www.postgresql.org/">
    <img src="https://img.shields.io/badge/PostgreSQL-18-4169E1?style=flat&logo=postgresql&logoColor=white" alt="PostgreSQL">
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-blue?style=flat" alt="MIT License">
  </a>
</p>

# Minha Carteira

Minha Carteira é uma aplicação web Full Stack de gestão financeira pessoal criada para centralizar contas, movimentações, orçamentos, metas e grupos de economia compartilhados em um único ambiente.

## Funcionalidades implementadas (estado da `staging`)

- **Autenticação, cadastro público e segurança:** login com senha + MFA por e-mail (6 dígitos), pré-cadastro com onboarding via cookie `HttpOnly`, recuperação de senha, reativação de conta, proteção CSRF e proxy de autenticação no frontend (`proxy.ts`).
- **Usuários e perfil:** cadastro com `email`, `username` e `phone` exclusivos por conta (`+55DD9XXXXXXXX`), gerenciamento de perfil e upload de avatar via Cloudflare R2 (`storage`).
- **Contas financeiras (`/accounts`):** criação, edição, desativação/reativação, exclusão condicional, saldo atual calculado e detalhamento com métricas mensais.
- **Categorias (`/categories`):** categorias padrão e personalizadas **agnósticas de tipo** (usáveis tanto em receitas quanto em despesas), catálogo expandido de ícones e cores, e consulta de impacto antes da exclusão.
- **Movimentações (`/transactions`):** registro de receitas e despesas (`CONFIRMED` e `PENDING`), confirmação de pendências, exclusão lógica e atualização atômica de saldos.
- **Recorrências (`/recurring-transactions`):** CRUD de receitas e despesas recorrentes (`DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY`), desativação/reativação e desvinculação segura ao excluir contas ou categorias.
- **Orçamentos mensais (`/budgets`):** teto mensal por categoria (`year` + `month`), cálculo dinâmico de realizado e pendentes, alertas em `80%` e `100%`, e cópia idempotente do mês anterior.
- **Dashboard financeiro Home (`/`):** BFF consolidado (`GET /api/v1/dashboard`) com cards de Saldo/Receita/Despesa (`MoM`), Fluxo Mensal (6 meses), Saldo por Conta, Orçamentos do Mês, Compromissos Pendentes e Últimas Movimentações.
- **Metas individuais (`/goals`):** criação, acompanhamento de progresso, prazo e registro de contribuições vinculadas a contas financeiras.
- **Amizades (`/friends`) e Grupos de Economia (`/groups`):** busca de usuários, envio de convites (com notificação por e-mail via Resend), aceite/recusa, bloqueio visível apenas ao bloqueador e grupos coletivos com aportes e evolução gráfica.

> **Em backlog (pós-staging):** integração com Telegram Bot API (`messaging_identities`), scheduler automático de recorrências e rotinas agendadas de limpeza/expiração.

## Stack

- **Frontend:** Next.js 16 (App Router + React Compiler), React 19, TypeScript, Tailwind CSS 4, shadcn/ui (`@base-ui/react`), Recharts e `react-number-format`
- **Backend:** Node.js, Express 5, TypeScript, Zod 4, Pino, Resend (e-mails) e Cloudflare R2 (arquivos)
- **Banco de dados & ORM:** PostgreSQL + Prisma 7 (`@prisma/adapter-pg`)
- **Gerenciador de pacotes:** Yarn 4

## Instalação

Clone o repositório e instale as dependências de cada pacote:

```bash
git clone <URL_DO_REPOSITORIO>
cd minha-carteira

cd backend
yarn install

cd ../frontend
yarn install
```

Configure `backend/.env` e `frontend/.env` com as variáveis de ambiente do ambiente local/homologação (PostgreSQL, JWT, Resend, Cloudflare R2 e origens permitidas). Nunca versione arquivos `.env`.

## Execução local

### Backend (`http://localhost:8080`)

```bash
cd backend
yarn prisma:generate
yarn prisma:apply   # aplica migrations no banco configurado em STG_DATABASE_URL
yarn dev
```

Scripts principais do backend:

```bash
yarn dev                    # servidor em modo watch (tsx)
yarn start                  # inicialização padrão
yarn prisma:validate        # valida prisma/schema.prisma
yarn prisma:generate        # gera Prisma Client
yarn prisma:show            # verifica status das migrations
yarn prisma:apply           # aplica migrations (prisma migrate deploy)
yarn prisma:seed            # popula dados de demonstração (somente dev/test/staging)
yarn prisma:reset           # limpa dados de demonstração (somente dev/test/staging)
yarn prisma:test-maintenance
```

### Frontend (`http://localhost:3000`)

```bash
cd frontend
yarn dev
```

Scripts principais do frontend:

```bash
yarn dev
yarn build
yarn start
yarn lint
```

## Documentação completa

- Especificação geral do produto, regras de negócio, arquitetura e rotas: [`docs/Gerenciador de Finanças - Minha Carteira.md`](docs/Gerenciador%20de%20Finan%C3%A7as%20-%20Minha%20Carteira.md)
- Estado atual e ponto de retomada: [`docs/state/estado-atual.md`](docs/state/estado-atual.md)
- Design System: [`DESIGN.md`](DESIGN.md)
- Seed e reset de homologação: [`docs/config/database/banco-seed-reset.md`](docs/config/database/banco-seed-reset.md)
- Specs por módulo: `backend/.specs/features/` e `frontend/.specs/features/`
