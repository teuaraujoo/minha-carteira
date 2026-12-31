# Feature Backend — Renovação Automática de Orçamentos (`budget-auto-renewal`)

> **Status da spec:** Aprovada para implementação bloco a bloco (Opção C — Combinada).
> **Branch:** `feat/budget-auto-renewal`
> **Worktree:** `C:\Users\teco0\Documents\GitHub\minha-carteira-budget-auto-renewal`

## 1. Objetivo

Permitir que o usuário marque individualmente quais orçamentos mensais devem **se repetir automaticamente na virada de cada mês** (`autoRenew`), garantindo a renovação por dois mecanismos complementares e totalmente idempotentes (Opção C):
1. **Agendador automático (`BudgetAutoRenewalScheduler`)** rodando diariamente na virada do dia (`00h America/Sao_Paulo`) para usuários ativos;
2. **Fallback sob demanda no acesso** ao listar orçamentos da competência atual (`GET /api/v1/budgets` e `GET /api/v1/dashboard`), garantindo a materialização imediata mesmo se o servidor tiver dormido no plano gratuito do Render durante a virada do mês — sem jamais recriar um orçamento que o usuário tenha excluído manualmente no mês atual.

---

## 2. Regras de Negócio

### 2.1. Configuração por Orçamento (`autoRenew`)
- Cada orçamento (`budgets`) passa a possuir:
  - `autoRenew` (`BOOLEAN NOT NULL DEFAULT false`): indica se o orçamento deve ser renovado automaticamente para a próxima competência;
  - `autoRenewedToCompetence` (`VARCHAR(7)`, formato `"YYYY-MM"`, interno — não exposto no DTO HTTP): registra para qual competência aquele orçamento de origem já foi renovado.
- **Retrocompatibilidade:** `autoRenew` é opcional em `POST /api/v1/budgets` (padrão `false`) e opcional em `PATCH /api/v1/budgets/:budgetId` (podendo ser enviado isoladamente para ativar ou desativar a repetição sem alterar limite ou observação).
- **`BudgetResponseDto`:** passa a retornar `autoRenew: boolean`.
- **Cópia manual (`POST /api/v1/budgets/copy-previous`):** preserva o valor de `autoRenew` dos orçamentos copiados do mês anterior (`autoRenewedToCompetence` do novo registro sempre inicia `null`).

### 2.2. Regras de Elegibilidade e Idempotência na Renovação Automática
Para um usuário ativo e uma competência-alvo `(targetYear, targetMonth)` igual ao **mês corrente em `America/Sao_Paulo`**:
1. **Somente mês atual:** o fallback sob demanda (`GET /api/v1/budgets` e `GET /api/v1/dashboard`) **só executa** quando `(year, month)` solicitado coincide com o mês corrente em `America/Sao_Paulo`. Navegar para meses futuros (ex.: próximo mês) ou meses passados **nunca** materializa orçamentos antecipada nem retroativamente.
2. **Categoria ativa:** apenas orçamentos vinculados a categorias com `status = ACTIVE` são elegíveis para renovação.
3. **Último orçamento anterior da categoria manda:** para cada categoria candidata que possua ao menos um orçamento anterior com `autoRenew = true` e `autoRenewedToCompetence IS NULL`, o sistema verifica qual é o orçamento **mais recente** daquela categoria estritamente anterior a `(targetYear, targetMonth)`. A renovação só ocorre se **esse** orçamento mais recente tiver `autoRenew = true` e `autoRenewedToCompetence IS NULL`.
   - Se o usuário desmarcou `autoRenew` no mês mais recente, orçamentos mais antigos não ressuscitam a cadeia.
   - Se o servidor dormiu e o usuário não acessou durante um mês inteiro, o orçamento mais recente ainda não renovado (`autoRenewedToCompetence IS NULL`) é capturado automaticamente no mês seguinte em que houver execução ou acesso.
4. **Respeito absoluto à exclusão manual:** ao renovar um orçamento de origem para `targetCompetence` (`"YYYY-MM"`), o registro de origem é marcado atomicamente com `autoRenewedToCompetence = targetCompetence` dentro da mesma transação de banco que cria o novo registro. Assim, se o usuário excluir o orçamento recém-criado no mês atual, ele **não** será recriado em acessos posteriores nem em execuções seguintes do cron.
5. **Respeito a orçamento pré-existente:** se o usuário já criou manualmente um orçamento para aquela categoria na competência-alvo antes da virada do mês, a criação usa `skipDuplicates: true` (preservando o orçamento manual intacto) e marca o orçamento de origem com `autoRenewedToCompetence = targetCompetence`.
6. **Cadeia contínua:** o orçamento recém-criado na competência-alvo nasce com `limitAmount` e `notes` copiados da origem, `autoRenew = true` e `autoRenewedToCompetence = null`, permanecendo apto para o mês seguinte.
7. **Concorrência segura:** requisições paralelas (ex.: Home e `/budgets` abrindo juntas ou cron simultâneo ao acesso do usuário) serializam a reivindicação do marcador `autoRenewedToCompetence: null -> targetCompetence` dentro de `$transaction` em ordem determinística por `id`, com `createMany({ skipDuplicates: true })`, eliminando race conditions e erros `P2002`.
8. **Isolamento de falhas no caminho quente:** no fallback sob demanda dentro de `BudgetsService.listBudgets`, caso não haja candidatos elegíveis, o retorno acontece em uma única consulta indexada rápida; se ocorrer qualquer falha inesperada na renovação sob demanda, ela é registrada em log sem impedir o carregamento da listagem de orçamentos nem do Dashboard.

### 2.3. Agendador Automático (`BudgetAutoRenewalScheduler`)
- Executa diariamente na janela `00h` (`America/Sao_Paulo`), com verificação a cada 15 minutos (`CHECK_INTERVAL_MS = 15 * 60 * 1000`), controle `lastRunDateKey` (máximo 1 execução por dia civil) e lock compartilhado `JobExecutionLock`.
- Processa apenas usuários com `status = ACTIVE` em lotes (batches), isolando falhas por usuário com log estruturado em português brasileiro.
- É iniciado no startup do servidor (`server.ts`) e encerrado corretamente no `SIGINT`/`SIGTERM` e em erro fatal do servidor.

---

## 3. Critérios de Aceite

- [ ] Schema Prisma e migration SQL idempotente (`BEGIN; ... COMMIT;`, registro em `_prisma_migrations` com `checksum` ≤ 64 caracteres e `down.sql`) adicionando `auto_renew`, `auto_renewed_to_competence` e índice de busca.
- [ ] `POST /api/v1/budgets`, `PATCH /api/v1/budgets/:budgetId`, `POST /api/v1/budgets/copy-previous`, `GET /api/v1/budgets` e `GET /api/v1/budgets/:budgetId` suportam e retornam `autoRenew`.
- [ ] Renovação automática funciona tanto pelo agendador diário (`BudgetAutoRenewalScheduler`) quanto sob demanda em `BudgetsService.listBudgets` (cobrindo automaticamente `GET /api/v1/dashboard`), respeitando mês atual (`America/Sao_Paulo`), categorias ativas, exclusão manual, orçamento pré-existente, desativação de `autoRenew` e concorrência.
- [ ] OpenAPI 3.1 atualizado (`Budget` schema e `budgets.paths.ts`) com `swagger.routes.test.ts` e suítes unitárias/HTTP de `budgets` e `dashboard` passando sem falhas.
