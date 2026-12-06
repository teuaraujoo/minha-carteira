# Módulo de Metas Individuais (`goals`)

> **Status da spec:** Aprovada para implementação E2E na branch `feat/goals` (worktree `minha-carteira-goals`, criada a partir da `main`).

## Objetivo

Permitir que usuários autenticados criem e gerenciem **metas financeiras individuais e privadas** (`goals`), definindo opcionalmente valor-alvo (`targetAmount`), prazo (`targetDate`) e identidade visual (`color`, `icon`), registrando contribuições manuais vinculadas a uma conta financeira (`Account`) com geração automática de lançamento (`Transaction`), acompanhando progresso, valor restante e histórico de contribuições.

## Dependência entre módulos

- O módulo **`goals`** depende dos contratos de **`accounts`** e **`transactions`** para validar a propriedade e o saldo da conta de origem, debitar `Account.currentBalance` e registrar a `Transaction` (`type = EXPENSE`, `status = CONFIRMED`) vinculada a cada contribuição.
- Não possui dependência com `friendships` ou `groups`: toda meta individual é estritamente privada ao `userId` proprietário.

## Escopo

### Incluído nesta entrega (Backend)

- Modelagem no PostgreSQL via Prisma (`schema.prisma`) + migration SQL com `UP` (`migration.sql`), `DOWN` (`down.sql`), registro em `_prisma_migrations` e atualização dos scripts de seed/reset:
  - Enum `GoalStatus` (`ACTIVE`, `PAUSED`, `COMPLETED`);
  - Model `Goal` (`goals`);
  - Model `GoalContribution` (`goal_contributions`);
  - Relações em `User`, `Account` e `Transaction`.
- Módulo `goals` (`domain`, `application`, `infrastructure`, `presentation`) sob `/api/v1/goals`:
  - Criar meta individual (com ou sem `targetAmount`, `targetDate`, `color` e `icon`);
  - Listar metas do usuário com filtro opcional por `status` e paginação padrão (`{ data, meta }`);
  - Consultar detalhes da meta (incluindo `progressPercentage` e `remainingAmount` calculados no domínio);
  - Atualizar dados da meta (`name`, `description`, `color`, `icon`, `targetAmount`, `targetDate`) e transições de status (`ACTIVE`, `PAUSED`, `COMPLETED`);
  - Excluir meta removendo em cascata seu histórico em `goal_contributions` (preservando os lançamentos financeiros já debitados em `transactions`);
  - Registrar contribuição vinculada a uma `Account` ativa do usuário em transação atômica (`prisma.$transaction`);
  - Listar histórico e série agregada de contribuições da meta para gráfico no frontend.

### Fora do escopo desta etapa (Backlog)

- Promover/converter uma meta individual em grupo de economia (`Group`) ou criar um grupo com base em uma meta existente;
- Resgate/retirada de valores da meta de volta para uma conta financeira;
- Movimentação bancária real ou aporte automático agendado.

## Decisões confirmadas

1. **Padrão monetário (`Decimal(14, 2)`):**
   - `Goal.targetAmount`, `Goal.currentAmount` e `GoalContribution.amount` utilizam `Decimal @db.Decimal(14, 2)` (mesmo padrão de `Account` e `Transaction`), trafegando como `number` nos DTOs JSON.
   - A validação de até 2 casas decimais nos schemas Zod deve evitar comparação direta de ponto flutuante (`val * 100 === Math.round(val * 100)`), utilizando tolerância/arredondamento seguro para centavos (ex.: `19.99`).
2. **Estados da meta (`GoalStatus`):**
   - Apenas 3 estados: `ACTIVE`, `PAUSED` e `COMPLETED`.
   - Metas `PAUSED` ou `COMPLETED` não aceitam novas contribuições até retornarem ao estado `ACTIVE`.
3. **Conclusão automática ao atingir o objetivo:**
   - Sempre que uma contribuição fizer `currentAmount >= targetAmount` (quando `targetAmount !== null`), a meta é atualizada automaticamente para `status = COMPLETED` e `completedAt = now()` dentro da mesma transação de banco.
4. **Reabertura e edição de `targetAmount`:**
   - Se a meta **já foi batida** (estiver `COMPLETED` ou com `currentAmount >= targetAmount` atual), o usuário pode reabri-la (`ACTIVE`, limpando `completedAt`), porém ao informar um novo `targetAmount` ele deve ser **estritamente maior** que `currentAmount`.
   - Se a meta **ainda não foi batida**, o usuário pode alterar `targetAmount` para um valor maior ou menor. Caso o novo `targetAmount` seja **menor ou igual a `currentAmount`**, a meta deve ser marcada automaticamente como `COMPLETED` (`completedAt = now()`) imediatamente.
5. **Exclusão da meta:**
   - Excluir uma meta apaga o registro em `goals` e todo o histórico em `goal_contributions` (`onDelete: Cascade`).
   - Os registros correspondentes em `transactions` (e os débitos já efetuados em `accounts`) permanecem preservados (`onDelete: Restrict` na relação `GoalContribution -> Transaction`).
6. **Campos visuais:**
   - `color` (`#RRGGBB`, `VarChar(7)`) e `icon` (`VarChar(40)`) opcionais, seguindo o padrão de `Account` e `Category`.

## Critérios de aceite

- Usuário autenticado consegue criar, listar, detalhar, editar, pausar, concluir, reabrir e excluir apenas as próprias metas (isolamento contra IDOR).
- Contribuições só ocorrem em metas `ACTIVE` e contas `ACTIVE` do próprio usuário com saldo suficiente, atualizando `Account.currentBalance`, `Transaction`, `GoalContribution` e `Goal.currentAmount` de forma atômica.
- A conclusão automática ao atingir/ultrapassar `targetAmount` e as regras de reabertura/edição de `targetAmount` funcionam conforme especificado.
- Todas as rotas seguem o envelope `{ data, meta? }`, erros `AppError` em português brasileiro e proteção CSRF nas operações de escrita.
