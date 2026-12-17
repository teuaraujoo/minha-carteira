# Módulo de orçamentos por categoria (`budgets`)

> **Status da spec:** Aprovada pelo usuário para implementação na branch `feat/budgets` (Etapa 1 — Orçamento mensal por categoria com cálculo dinâmico de consumo, cópia do mês anterior e alerta de impacto na exclusão de categorias).

## Objetivo

Permitir que cada usuário autenticado defina tetos mensais de despesas por categoria (`year` + `month`), acompanhe em tempo real o valor já gasto (`CONFIRMED`) e pendente (`PENDING`), receba alertas visuais a partir de `80%` de consumo e copie rapidamente os orçamentos ativos do mês anterior para novas competências, mantendo isolamento estrito por `userId` e histórico fiel por competência.

---

## Escopo

### Incluído nesta etapa

- **Backend (`backend/src/modules/budgets/` e ajuste em `categories`):**
  - Modelagem no PostgreSQL/Prisma da tabela `budgets` com chave única composta `(user_id, category_id, year, month)`, `CHECK` constraints de domínio e FKs `ON DELETE CASCADE` para `users` e `categories`;
  - Atualização de `backend/prisma/scripts/database-maintenance.ts` incluindo `budgets` em `REQUIRED_TABLES` e `RESET_TABLES` (antes de `categories` e `users`);
  - Endpoints autenticados em `/api/v1/budgets`:
    - `GET /api/v1/budgets` — listagem por competência (`year` + `month`, padrão mês/ano atual) com métricas calculadas dinamicamente (`spentAmount`, `pendingAmount`, `remainingAmount`, `usagePercentage`, `alertStatus`), filtros (`alertStatus`, `search`), ordenação, paginação global e resumo consolidado em `meta`;
    - `POST /api/v1/budgets` — criação de orçamento para `(categoryId, year, month)`;
    - `POST /api/v1/budgets/copy-previous` — cópia idempotente dos orçamentos ativos do mês anterior para a competência destino sem sobrescrever existentes;
    - `GET /api/v1/budgets/:budgetId` — detalhe de um orçamento com métricas calculadas;
    - `PATCH /api/v1/budgets/:budgetId` — edição exclusivamente de `limitAmount` e/ou `notes`;
    - `DELETE /api/v1/budgets/:budgetId` — exclusão física do orçamento.
  - Extensão no módulo `categories`:
    - `GET /api/v1/categories/:categoryId/deletion-impact` — consulta autenticada do impacto da exclusão de uma categoria personalizada retornando contagens exatas (`linkedTransactionsCount`, `linkedBudgetsCount`, `linkedActiveRecurringCount`, `canDelete`).
- **Frontend (`frontend/app/budgets/`, `frontend/components/budgets/` e ajuste em `/categories`):**
  - Serviço HTTP `budgetsService` + método `getCategoryDeletionImpact` em `categoriesService`;
  - Página `/budgets` com navegador mensal, métricas consolidadas, ação **"Copiar mês anterior"**, filtros, grade responsiva de cards (`@container`) com barra de progresso, indicador separado de despesas pendentes e modal de criação/edição com `react-number-format`;
  - Modal de confirmação na exclusão de categoria em `/categories` exibindo o alerta explícito dos efeitos colaterais com as contagens exatas de orçamentos e recorrências afetados.

### Fora do escopo (Backlog futuro)

1. **Planejamento salarial / regra de envelopes (50/30/20)** baseado em receita estimada.
2. **Teto global mensal independente de categorias** ou orçamentos por conta financeira.
3. **Limiar de alerta configurável por orçamento** (nesta etapa o alerta é fixo em `80%`).
4. **Notificações automáticas por e-mail/push/Telegram** quando um orçamento atingir `80%` ou `100%`.
5. **Gráficos comparativos históricos de orçamentos no Dashboard (`/`)**.

---

## Decisões tomadas

1. **Vigência por competência mensal (`year` + `month`) com cópia do mês anterior:**
   - Cada orçamento pertence a um único mês (`UNIQUE(user_id, category_id, year, month)`).
   - Alterar ou excluir um orçamento em `01/2027` **nunca** distorce o histórico de `12/2026`.
   - Para evitar retrabalho todo mês, `POST /api/v1/budgets/copy-previous` replica os orçamentos do mês anterior cuja categoria continua `ACTIVE`, ignorando categorias já orçadas na competência destino.

2. **Cálculo dinâmico do realizado (`spentAmount` apenas `CONFIRMED`, `pendingAmount` separado):**
   - Nenhum total gasto é armazenado na tabela `budgets`.
   - Em cada consulta, o backend agrega as transações do usuário naquela categoria e competência (`type = EXPENSE`, `deletedAt = null`, `transactionDate` dentro do mês):
     - `spentAmount`: soma de `status = CONFIRMED`;
     - `pendingAmount`: soma de `status = PENDING`;
     - `remainingAmount`: `limitAmount - spentAmount` *(negativo quando estourado)*;
     - `usagePercentage`: `(spentAmount / limitAmount) * 100` *(arredondado para 1 casa decimal)*.

3. **Limiar de alerta fixo em `80%` (`BUDGET_WARNING_THRESHOLD_PERCENT = 80`):**
   - `usagePercentage >= 100` → `EXCEEDED` (*Estourado*);
   - `usagePercentage >= 80` → `WARNING` (*Atenção*);
   - `usagePercentage < 80` → `ON_TRACK` (*Dentro do limite*).

4. **Edição restrita a `limitAmount` e `notes`:**
   - `categoryId`, `year` e `month` compõem a identidade do orçamento e são imutáveis após a criação.
   - `PATCH /api/v1/budgets/:budgetId` aceita apenas `limitAmount` (`> 0`, até `999_999_999_999.99`, máximo 2 casas decimais) e `notes` (`0..300` caracteres ou `null`), exigindo ao menos 1 campo.

5. **Exclusão física de `Budget` e cascata com alerta na exclusão de `Category`:**
   - Orçamentos são metas de planejamento (não possuem saldo contábil), portanto `DELETE /api/v1/budgets/:budgetId` realiza exclusão física (`204`).
   - A FK `budgets.category_id` usa `ON DELETE CASCADE`: se o usuário excluir uma categoria personalizada (sem transações vinculadas), os orçamentos vinculados a ela são removidos automaticamente.
   - Antes de confirmar a exclusão de uma categoria em `/categories`, a interface consulta `GET /api/v1/categories/:categoryId/deletion-impact` e apresenta um alerta explícito com as contagens exatas de orçamentos que serão removidos e recorrências ativas que serão desativadas.

---

## Critérios de aceite

- [x] Schema Prisma e migration válidos (`yarn prisma:validate` e `yarn prisma:generate`), incluindo `UNIQUE(user_id, category_id, year, month)`, `CHECK` constraints e `ON DELETE CASCADE`.
- [x] `database-maintenance.ts` atualizado com `budgets` e testes de manutenção passando.
- [x] CRUD completo de `/api/v1/budgets` + `POST /api/v1/budgets/copy-previous` protegidos por autenticação, CSRF e anti-IDOR.
- [x] Cálculo correto de `spentAmount` (`CONFIRMED`), `pendingAmount` (`PENDING`), `remainingAmount`, `usagePercentage` e `alertStatus` (`ON_TRACK` / `WARNING` ≥ 80% / `EXCEEDED` ≥ 100%).
- [x] `PATCH /api/v1/budgets/:budgetId` rejeita campos extras (`.strict()`), permitindo apenas `limitAmount` e `notes`.
- [x] `GET /api/v1/categories/:categoryId/deletion-impact` retorna contagens exatas e modal de exclusão em `/categories` exibe o alerta de efeitos colaterais antes da confirmação.
- [x] Tela `/budgets` responsiva (`320px`–`1280px+`) com navegador mensal, cópia do mês anterior, cards em `@container` com barra de progresso, `react-number-format` no modal e testes/lint/build passando sem erros.
