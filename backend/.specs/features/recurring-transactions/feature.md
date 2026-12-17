# Módulo de transações recorrentes (`recurring-transactions`)

> **Status da spec:** Proposta pronta para revisão e implementação (etapa 1 — CRUD completo no backend e frontend; processamento automático em background reservado para backlog).

## Objetivo

Permitir que cada usuário autenticado cadastre, liste, consulte, edite, ative/desative e exclua logicamente suas regras de receitas e despesas recorrentes (como salário, aluguel, assinaturas e parcelas fixas), com persistência no PostgreSQL via Prisma e interface responsiva em `/recurring-transactions`, já estruturado para suportar processamento automático performático em fila no backlog.

---

## Escopo

### Incluído nesta etapa (Etapa 1 — CRUD e Gestão de Regras)

- **Backend (`backend/src/modules/recurring-transactions/`):**
  - Modelagem no PostgreSQL/Prisma da tabela `recurring_transactions` e dos enums `RecurringFrequency` (`DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY`) e `RecurringTransactionStatus` (`ACTIVE`, `INACTIVE`);
  - Migration contendo também o índice parcial de vencimentos ativos (preparando a base para a futura leitura em lote do cron);
  - Endpoints autenticados em `/api/v1/recurring-transactions`:
    - `GET /api/v1/recurring-transactions` — listagem paginada com filtros (`status`, `type`, `accountId`, `categoryId`, `frequency`, `search`) e resumo agregado em `meta`;
    - `POST /api/v1/recurring-transactions` — criação de regra recorrente;
    - `GET /api/v1/recurring-transactions/:recurringId` — detalhe da regra;
    - `PATCH /api/v1/recurring-transactions/:recurringId` — edição de dados da regra;
    - `PATCH /api/v1/recurring-transactions/:recurringId/deactivate` e `.../reactivate` — desativação e reativação;
    - `DELETE /api/v1/recurring-transactions/:recurringId` — exclusão lógica via `deletedAt`.
- **Frontend (`frontend/app/recurring-transactions/` e `frontend/components/recurring-transactions/`):**
  - Serviço HTTP `recurringTransactionsService`;
  - Catálogo compartilhado com presets de periodicidade e formatação amigável;
  - Página `/recurring-transactions` com **listagem exclusivamente em formato de cards em todas as larguras de tela** (`320px` a `1280px+`), filtros, modal de criação/edição com seleção por presets + modo personalizado, alternância de status e exclusão lógica com confirmação.

### Backlog (Fora do escopo desta etapa)

Os itens abaixo ficam planejados e documentados para implementação futura, sem código de execução nesta entrega:

1. **Scheduler / Cron diário de varredura:**
   - Execução diária em lote utilizando o índice parcial `(next_run_date ASC, id ASC) WHERE status = 'ACTIVE' AND deleted_at IS NULL` com **paginação por keyset (cursor)** em uma única execução do cron (`LIMIT 500`), sem `OFFSET` nem `JOIN` pesado.
2. **Processamento assíncrono em fila / workers:**
   - Publicação de `{ recurringId, occurrenceDate }` em fila e consumo por workers com concorrência controlada para criação de `Transaction` com `status = PENDING`.
3. **Vínculo e idempotência na tabela `transactions`:**
   - Adição futura de `recurringTransactionId` e `recurrenceOccurrenceDate` com restrição única `UNIQUE (recurring_transaction_id, recurrence_occurrence_date)` para impedir lançamentos duplicados em execuções concorrentes ou reprocessamentos.
4. **Avanço automático de `nextRunDate` preservando âncora:**
   - Cálculo da próxima ocorrência após geração usando `startDate` como âncora (ex.: dia `31` ajustado para `28`/`29` em fevereiro e restaurado para `31` em março) e transição para encerramento quando ultrapassar `endDate`.
5. **Indicadores futuros no dashboard:**
   - Projeção de compromissos recorrentes no dashboard mensal.

---

## Decisões tomadas

1. **Separação entre `name` (visualização rápida) e `description` (detalhamento):**
   - `name` (`VarChar(80)`, obrigatório, `2..80` chars): título curto exibido em destaque nos cards e filtros (ex.: *"Salário mensal"*, *"Aluguel"*).
   - `description` (`VarChar(500)`, opcional): detalhamento adicional ou observações da recorrência (substitui `notes`, evitando campos redundantes).

2. **Direção financeira (`type`), valor (`amount`) e vínculos (`accountId`, `categoryId`):**
   - `type`: obrigatório (`TransactionType`: `INCOME` | `EXPENSE`).
   - `amount`: positivo (`Decimal(14, 2)`, `> 0` e `<= 999_999_999_999.99`); o sinal financeiro vem de `type`.
   - `accountId`: obrigatório na criação e na reativação (validando conta pertencente ao usuário e `ACTIVE`); no banco é nullable com `ON DELETE SET NULL` para permitir a exclusão física da conta sem perder a regra, desativando automaticamente as recorrências ativas vinculadas (`status = INACTIVE`, `inactivatedAt = now`, `accountId = null`).
   - `categoryId`: opcional, validando acesso (`isDefault = true` ou do próprio usuário) e `status = ACTIVE` na criação, edição e reativação; com `ON DELETE SET NULL`, excluir uma categoria personalizada desativa automaticamente as recorrências ativas vinculadas e limpa `categoryId`.

3. **Regra de periodicidade com `frequency` + `interval` e Presets no Frontend:**
   - O backend e o banco trabalham exclusivamente com o par estruturado:
     - `frequency` (`RecurringFrequency`: `DAILY` | `WEEKLY` | `MONTHLY` | `YEARLY`) — unidade do ciclo;
     - `interval` (`Int`, entre `1` e `365`, padrão `1`) — multiplicador ("de quantos em quantos ciclos se repete").
   - No frontend, para evitar complexidade técnica ao usuário e manter 100% de flexibilidade no código, o formulário e as exibições usam **presets pré-definidos** mapeados de forma bidirecional para `{ frequency, interval }`:

     | Preset no Frontend | `frequency` | `interval` |
     | --- | --- | --- |
     | **Semanal** | `WEEKLY` | `1` |
     | **Quinzenal** | `WEEKLY` | `2` |
     | **Mensal** *(padrão)* | `MONTHLY` | `1` |
     | **Bimestral** | `MONTHLY` | `2` |
     | **Trimestral** | `MONTHLY` | `3` |
     | **Semestral** | `MONTHLY` | `6` |
     | **Anual** | `YEARLY` | `1` |
     | **Personalizada...** | Selecionável (`DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY`) | Input numérico (`1..365`) |

   - Ao selecionar **"Personalizada..."**, o formulário exibe inline os controles **"A cada `[ N ]` `[ dias | semanas | meses | anos ]`"**.
   - Na listagem, cards e detalhes, o helper `formatRecurrenceCadence(frequency, interval)` exibe o rótulo do preset quando existir correspondência exata ou monta o texto dinâmico em português (ex.: `"A cada 4 meses"`, `"A cada 10 dias"`).

4. **Datas civis (`@db.Date`) em `startDate`, `endDate` e `nextRunDate`:**
   - Todas as datas da regra recorrente usam formato civil `YYYY-MM-DD` (`@db.Date`), evitando desvios de fuso horário UTC.
   - `startDate` (obrigatório): data inicial e âncora de dia do mês/ciclo escolhida pelo usuário.
   - `endDate` (opcional): se informada, deve ser maior ou igual a `startDate`.
   - `nextRunDate` (obrigatório, substituindo o `settlementAt` inicial): calculada automaticamente na criação (`nextRunDate = startDate`), recalculada quando o usuário edita `startDate` (ou editável explicitamente), sempre respeitando `startDate <= nextRunDate` e, quando `endDate` estiver definida, `nextRunDate <= endDate`.
   - No frontend, se o dia de `startDate` for `29`, `30` ou `31` em periodicidade mensal, exibir nota informativa: *"Em meses mais curtos, o vencimento ajusta para o último dia do mês."*

5. **Ciclo de vida (`status`, `inactivatedAt`) e exclusão lógica (`deletedAt`):**
   - `status` (`RecurringTransactionStatus`: `ACTIVE` | `INACTIVE`), com `inactivatedAt DateTime?` sincronizado automaticamente.
   - Exclusão via `DELETE` preenche `deletedAt` (`soft delete`), removendo da listagem ativa e preservando o histórico para quando houver transações vinculadas no futuro.
   - Regras com `deletedAt !== null` não podem ser editadas, desativadas ou reativadas.
6. **Listagem exclusivamente em formato de cards em todas as larguras de tela (R3):**
   - Decisão conjunta entre Backend e Frontend: diferente de `categories` e `transactions` (que usam tabela no desktop e cards no mobile), a tela `/recurring-transactions` adota **exclusivamente grade responsiva de cards** (`RecurringTransactionsGrid`) em todos os viewports (`1` coluna no mobile, `2` no tablet/desktop médio e `3` em telas largas), sem tabela desktop nem componente `recurring-transactions-list.tsx`.

---

## Critérios de aceite

- [x] Schema Prisma e migration válidos (`yarn prisma:validate` e `yarn prisma:generate`), incluindo o índice parcial de vencimentos ativos.
- [x] CRUD completo no backend protegido por autenticação, CSRF e isolamento estrito por `userId` (anti-IDOR).
- [x] Validação de `frequency`, `interval` (`1..365`), datas civis (`endDate >= startDate`, `nextRunDate >= startDate` e `nextRunDate <= endDate`), `amount > 0`, conta ativa e categoria ativa acessível.
- [x] Tela `/recurring-transactions` responsiva (`320px`–`1280px+`) com seleção de periodicidade por presets + opção personalizada e formatação legível na listagem.
- [x] Testes unitários e HTTP no backend passando + `yarn lint` e `yarn build` no frontend sem erros.
