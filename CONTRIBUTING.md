# Contribuindo com o Minha Carteira

Obrigado pelo interesse em contribuir com o **Minha Carteira**! Este guia reúne tudo o que você precisa para configurar o ambiente local, seguir os padrões do repositório e abrir um Pull Request com qualidade.

Ao participar deste projeto, você concorda em respeitar o nosso [Código de Conduta](CODE_OF_CONDUCT.md).

---

## Estrutura do repositório

O Minha Carteira é um monorepo com dois pacotes independentes gerenciados com **Yarn 4**:

```text
minha-carteira/
├── backend/                  # API REST (Node.js + Express 5 + TypeScript 6 + Prisma 7)
│   ├── prisma/               # schema.prisma, migrations reversíveis e scripts de seed/reset
│   ├── src/
│   │   ├── app/              # Express app e composition root (injeção de dependências)
│   │   ├── modules/          # Domínios: auth, users, accounts, categories, transactions,
│   │   │                     # recurring-transactions, budgets, dashboard, goals,
│   │   │                     # friendships, groups, notifications, storage, admin
│   │   └── shared/           # Erros HTTP, logs Pino, OpenAPI 3.1, locks e infraestrutura
│   └── test/                 # Testes nativos via `node:test` + `tsx`
├── frontend/                 # Aplicação web (Next.js 16 App Router + Tailwind 4 + TanStack Query)
│   ├── app/                  # Rotas públicas e grupo autenticado `(app)/`
│   ├── components/           # Componentes de domínio e UI (Base UI / shadcn/ui)
│   ├── hooks/                # Hooks compartilhados do TanStack Query e invalidações
│   ├── lib/                  # Formatação, query keys, tema e utilitários
│   ├── services/             # Cliente HTTP (`api-client.ts`) e serviços por módulo
│   └── proxy.ts              # Proteção de rotas e handoff de sessão no Next.js
└── docs/                     # Documentação técnica, self-hosting, FAQ e documentos jurídicos
```

> **Atenção:** o frontend **não** utiliza diretório `frontend/src/`; o código fica diretamente em `frontend/app`, `frontend/components`, `frontend/hooks`, `frontend/lib` e `frontend/services`.

---

## Rodando em desenvolvimento

### Pré-requisitos
- Node.js 22+ com `corepack enable` (Yarn 4 é resolvido automaticamente pelo campo `packageManager`).
- PostgreSQL 16+ acessível via `DATABASE_URL`.

### Setup passo a passo

```bash
# 1. Instale as dependências dentro de cada pacote (sempre com Yarn 4)
cd backend && yarn install --immutable
cd ../frontend && yarn install --immutable

# 2. Crie os arquivos .env a partir dos modelos
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Preencha `backend/.env` e `frontend/.env` com suas credenciais locais e rode:

```bash
# Terminal 1 — Backend (http://localhost:8080)
cd backend
yarn prisma:generate
yarn prisma:apply
yarn dev

# Terminal 2 — Frontend (http://localhost:3000)
cd frontend
yarn dev
```

Consulte [`docs/config/database/banco-seed-reset.md`](docs/config/database/banco-seed-reset.md) se quiser popular dados de demonstração em ambiente local (`yarn prisma:seed`).

---

## Diretrizes de código e convenções

### Idioma
- **Código, identificadores e mensagens de commit:** **inglês** (seguindo [Conventional Commits](https://www.conventionalcommits.org/), ex.: `feat(budgets): add monthly auto-renewal`).
- **Mensagens de erro da API, logs, comentários no código, interface e títulos/descrições de Pull Request:** **português brasileiro (pt-BR)**.

### Nomenclatura e arquitetura
- Funções e variáveis: `camelCase` (`getMonthlySummary`).
- Classes, interfaces e tipos: `PascalCase` (`TransactionRepository`).
- Constantes globais: `UPPER_SNAKE_CASE` (`MAX_PAGE_SIZE`).
- Arquivos e pastas do backend: `kebab-case` (`create-transaction.use-case.ts`).
- Entidades de domínio e interfaces de repositório devem ficar em arquivos dedicados, separados da implementação Prisma.
- Reaproveite contratos globais existentes (erros `AppError`, paginação, logging Pino, middlewares de autenticação/CSRF) em vez de duplicar utilitários por módulo.

### Regras para migrations Prisma
Toda nova migration em `backend/prisma/migrations/<timestamp>_<nome>/` deve obrigatoriamente conter:
1. `migration.sql` encapsulado em `BEGIN; ... COMMIT;` (exceto comandos PostgreSQL que exigem execução fora de transação, como `ALTER TYPE ... ADD VALUE`) e registro idempotente em `_prisma_migrations` com `checksum` de até 64 caracteres;
2. `down.sql` na mesma pasta para reverter com segurança as alterações de schema e remover o registro de `_prisma_migrations`.

> Nunca execute migrations ou scripts de seed/reset apontando para um banco de produção.

### Dependências e segredos
- Não adicione novas dependências npm sem justificar claramente no PR (ou discutir antes em uma issue).
- Nunca inclua credenciais, tokens, arquivos `.env` ou dados privados em commits ou documentação.

---

## Uso de ferramentas de IA

Contribuições feitas com apoio de assistentes de IA são bem-vindas, desde que você:
- Revise e compreenda cada linha enviada no Pull Request;
- Valide localmente os testes, tipagem, lint e build antes de abrir o PR;
- Mantenha o escopo focado no problema descrito (evitando refatorações não solicitadas ou alterações fora de escopo).

---

## Verificações antes de abrir um Pull Request

Execute sempre dentro do pacote alterado:

### Backend (`backend/`)
```bash
yarn prisma:validate
yarn prisma:generate
yarn tsx --test test/docs/swagger.routes.test.ts test/prisma/database-maintenance.test.ts
# Execute também os testes dos módulos alterados, ex.:
yarn tsx --test test/auth/*.test.ts
```

> Se você adicionar ou alterar rotas/contratos HTTP, atualize a especificação OpenAPI 3.1 em `backend/src/shared/presentation/docs/` e valide com `test/docs/swagger.routes.test.ts`.

### Frontend (`frontend/`)
```bash
yarn next typegen
yarn tsc --noEmit
yarn lint
yarn build
```

---

## Fluxo de branches e Pull Requests

1. Crie uma branch a partir da `main` (ex.: `feat/nome-da-feature` ou `fix/descricao-curta`). Nunca faça push direto na `main`.
2. Faça commits pequenos, atômicos e em inglês seguindo Conventional Commits.
3. Abra o Pull Request para `main` preenchendo o template com **título e descrição em português brasileiro**, informando o que mudou, por quê e como foi validado.
4. Após o merge, a branch de origem deve ser removida (mantendo apenas branches permanentes no remoto).

---

## Reportando bugs e vulnerabilidades

- **Bugs e sugestões:** abra uma issue usando os formulários em [GitHub Issues](https://github.com/teuaraujoo/minha-carteira/issues).
- **Vulnerabilidades de segurança:** **não** abra issue pública. Envie o relato de forma privada seguindo [`SECURITY.md`](SECURITY.md).
