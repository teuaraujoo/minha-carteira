# Módulos de Amizades (`friendships`) e Grupos de Economia (`groups`)

> **Status da spec:** Aprovada para implementação E2E na branch `feat/friendships-and-groups` (criada a partir da `main`).

## Objetivo

Permitir que usuários autenticados estabeleçam conexões de amizade (`friendships`) e criem/participem de grupos de economia compartilhada (`groups`), com convites baseados em amizades aceitas, registro de contribuições vinculadas a uma conta financeira (`Account`) com geração automática de lançamento (`Transaction`), acompanhamento de progresso em relação ao objetivo (`goal`) e histórico de contribuições para visualização em gráficos/mapas no frontend.

## Dependência entre módulos

- O módulo **`friendships`** é o módulo principal de relacionamento entre usuários e serve de pré-requisito para convidar pessoas para um grupo.
- O módulo **`groups`** depende do contrato público de `friendships` (para validar se existe amizade `ACCEPTED` no momento do convite) e dos contratos de `accounts` / `transactions` (para debitar a conta escolhida e registrar a transação vinculada a cada contribuição).
- Os dois módulos serão implementados em conjunto na mesma entrega E2E (`backend` + `frontend`).

## Escopo

### Incluído nesta entrega (Backend)

- Modelagem no PostgreSQL via Prisma (`schema.prisma`) + migration SQL com `UP` (`migration.sql`), `DOWN` (`down.sql`), registro em `_prisma_migrations` e atualização dos scripts de seed/reset:
  - `Friendship` (`friendships`) e enum `FriendshipStatus` (`PENDING`, `ACCEPTED`, `DECLINED`, `BLOCKED`);
  - `Group` (`groups`) e enum `GroupStatus` (`ACTIVE`, `COMPLETED`, `CANCELLED`);
  - `GroupMember` (`group_members`) e enums `GroupMemberRole` (`OWNER`, `MEMBER`) e `GroupMemberStatus` (`PENDING`, `ACCEPTED`, `DECLINED`, `LEFT`, `REMOVED`);
  - `GroupContribution` (`group_contributions`).
- Módulo `friendships` (`domain`, `application`, `infrastructure`, `presentation`) sob `/api/v1/friendships`:
  - Buscar usuários para convite (expondo apenas dados públicos mínimos: `id`, `name`, `username`, sem expor dados financeiros);
  - Enviar solicitação de amizade;
  - Listar amigos aceitos, convites recebidos pendentes e convites enviados pendentes;
  - Aceitar, recusar ou cancelar solicitação;
  - Desfazer amizade (`unfriend`) e bloquear/desbloquear usuário.
- Módulo `groups` (`domain`, `application`, `infrastructure`, `presentation`) sob `/api/v1/groups`:
  - Criar grupo (individual ou coletivo, com `goal` e `targetDate` opcionais);
  - Listar grupos em que o usuário participa (`ACCEPTED`) e convites pendentes recebidos;
  - Consultar detalhes do grupo (incluindo `totalIntegrants` calculado, progresso, membros e contribuições);
  - Atualizar dados do grupo (`name`, `description`, `goal`, `targetDate`, `status`);
  - Convidar amigo (`ACCEPTED` em `friendships`), aceitar/recusar convite de grupo, sair do grupo (`LEFT`) e remover membro (`REMOVED`, apenas `OWNER`);
  - Registrar contribuição vinculada a uma `Account` do participante, debitando `Account.currentBalance`, criando uma `Transaction` vinculada (`transactionId`), somando em `Group.amount` e salvando em `group_contributions`;
  - Consultar série/histórico de contribuições para gráfico/mapa do grupo.

### Fora do escopo desta etapa

- Tabela dedicada de histórico de alterações do `goal` (`group_goal_histories`) — decidido não criar; alterações no objetivo usam o `updatedAt` do próprio grupo;
- Upload de imagem de capa do grupo (`StorageContextType.GROUP_COVER` permanece reservado no `storage` para evolução futura);
- Movimentação bancária real ou transferência automática entre contas de participantes.

## Decisões confirmadas

1. **Padrão monetário do projeto (`Decimal(14, 2)`):**
   - `Group.goal`, `Group.amount` e `GroupContribution.amount` utilizam `Decimal @db.Decimal(14, 2)` (mesmo padrão de `Account` e `Transaction` no `schema.prisma`), trafegando como `number` (até 2 casas decimais) nos DTOs JSON.
2. **Privacidade estrita em Amizades:**
   - Uma amizade nunca concede acesso a contas, saldos, receitas, despesas, categorias ou metas privadas do amigo.
3. **Modelagem de Amizades (`friendships`) com registro único por par:**
   - Campos: `id` (UUID), `requesterId`, `addresseeId`, `status` (`PENDING`, `ACCEPTED`, `DECLINED`, `BLOCKED`), `blockedById` (nullable), `acceptedAt` (nullable), `createdAt`, `updatedAt`.
   - Índice único normalizado no PostgreSQL: `UNIQUE (LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id))` para impedir duplicidade invertida (`A -> B` e `B -> A`).
   - Constraint `CHECK (requester_id <> addressee_id)` para impedir auto-amizade.
   - Se `B` já enviou pedido `PENDING` para `A` e `A` tentar adicionar `B`, a regra aceita automaticamente ou informa que há convite pendente.
   - Cancelamento de pedido `PENDING` ou remoção de amizade remove/libera o par para permitir novo envio futuro.
4. **Estrutura de Grupos (`groups`):**
   - Usa apenas `ownerId` (sem `createdById` duplicado).
   - `totalIntegrants` **não** é armazenado no banco; é calculado via `COUNT` de membros com `status = ACCEPTED` e retornado no contrato da resposta da API.
   - `goal` e `targetDate` são opcionais (`null` permitido).
   - `amount` representa o saldo acumulado atualizado no grupo.
   - Não há tabela de histórico de alterações de `goal`; o campo `updatedAt` do grupo reflete a última atualização.
5. **Integrantes do Grupo (`group_members`):**
   - Renomeado de `group_integrants` para `group_members`.
   - Inclui `role` (`OWNER`, `MEMBER`), `status` (`PENDING`, `ACCEPTED`, `DECLINED`, `LEFT`, `REMOVED`), `invitedById`, `enteredAt` e `leftAt`.
   - Constraint única em `(groupId, userId)` para evitar duplicidade no mesmo grupo (reativando o registro caso um membro que saiu/recusou seja convidado novamente).
6. **Contribuições (`group_contributions`) e vínculo com `Account` e `Transaction`:**
   - Cada contribuição exige `accountId` (pertencente ao usuário autenticado) e `amount > 0`.
   - Em uma única transação de banco (`prisma.$transaction`), o sistema:
     1. Verifica propriedade da conta e saldo disponível (ou regra de débito da conta);
     2. Debita `amount` de `Account.currentBalance`;
     3. Cria um registro em `transactions` (`type = EXPENSE`, `status = CONFIRMED`, vinculado ao `userId` e `accountId`);
     4. Cria o registro em `group_contributions` com `accountId` e `transactionId`;
     5. Incrementa `Group.amount` com `amount`.
   - Contribuições preservam o histórico completo para exibição em gráficos/mapas no grupo.
7. **Integração Amizades x Grupos:**
   - Só é permitido convidar um usuário para um grupo se existir amizade `ACCEPTED` entre quem convida e o convidado.
   - A entrada no grupo ocorre mediante aceitação do convite (`PENDING` -> `ACCEPTED`).
   - Se a amizade for desfeita posteriormente, os usuários **permanecem no grupo** (pessoas sem amizade podem coexistir no mesmo grupo), ficando apenas impedidos novos convites diretos enquanto não forem amigos.

## Critérios de aceite

- Usuário consegue buscar outros usuários, enviar pedido de amizade, aceitar/recusar/cancelar e desfazer amizade sem possibilidade de pares duplicados ou auto-amizade.
- Usuário consegue criar grupo (com ou sem `goal` e `targetDate`), convidar amigos aceitos, aceitar/recusar convites e gerenciar membros (`OWNER`).
- Usuário consegue registrar contribuição escolhendo uma de suas contas ativas, refletindo imediatamente no saldo da conta, em `transactions`, em `Group.amount` e no histórico para gráfico.
- Todas as rotas seguem o envelope `{ data, meta? }`, erros `AppError` em PT-BR, proteção CSRF e isolamento contra IDOR.
