# Design — Amizades e Grupos de Economia

## Alinhamento com o Design System (`DESIGN.md`)

- **Cores:** `primary` (`#012048`), `secondary` (`#015363`), `accent` (`#00C7C4`), `background` (`#F8FAFC`), `surface` (`#FFFFFF`), `border` (`#E2E8F0`), `text` (`#0F172A`), `text-muted` (`#64748B`), além dos tokens de estado (`success` `#16A34A`, `warning` `#F59E0B`, `error` `#DC2626`).
- **Tipografia:** `Space Grotesk` + `Poppins`, valores monetários com `tabular-nums` (`24px–36px`, peso `600–700`).
- **Componentes reutilizados (`frontend/components/ui/`):**
  - `card`, `button`, `badge`, `tabs`, `dialog`, `input`, `label`, `select`, `empty`, `chart`, `animated-metric-number`.

---

## 1. Página `/friends` (`app/friends/page.tsx`)

### Estrutura visual
- **Cabeçalho:** Título `"Amigos"`, subtítulo explicando que amizades facilitam convites em grupos sem expor dados financeiros privados, e botão primário `"Adicionar amigo"` (abre busca ou foca na aba de busca).
- **Abas (`Tabs`):**
  1. **Meus Amigos:** lista paginada com nome, `@username`, data de início da amizade (`acceptedAt`) e ação `"Desfazer amizade"` (com confirmação) ou `"Bloquear"`.
  2. **Convites Recebidos:** badge com contagem pendente; ações `"Aceitar"` (`success`) e `"Recusar"`.
  3. **Convites Enviados:** lista de solicitações `PENDING` com ação `"Cancelar pedido"`.
  4. **Buscar Usuários:** campo de busca (`GET /api/v1/friendships/users/search?q=...`) exibindo estado da relação (`Adicionar`, `Pendente`, `Já é amigo`).
- **Estado vazio:** usar `Empty` quando não houver amigos ou convites.

---

## 2. Página `/groups` (`app/groups/page.tsx`)

### Estrutura visual
- **Cabeçalho:** Título `"Grupos"`, resumo rápido e botão primário `"Novo grupo"` (abre `GroupFormDialog`).
- **Seção de Convites Pendentes (condicional):** cards/faixa no topo quando houver convites `PENDING` em `GET /api/v1/groups/invites`, com botões `"Aceitar"` e `"Recusar"`.
- **Grid de Grupos:** cards (`Card`) exibindo:
  - Nome do grupo, badge de status (`ACTIVE`, `COMPLETED`, `CANCELLED`) e papel do usuário (`OWNER` / `MEMBER`);
  - Valor acumulado (`amount`) e, quando houver `goal`, barra de progresso com percentual (`progressPercentage`) e valor restante (`remainingAmount`);
  - Data-alvo (`targetDate`, quando definida), `totalIntegrants` (calculado pela API) e `updatedAt` indicando última atualização;
  - Ação de clique para abrir `/groups/[groupId]`.

---

## 3. Página de Detalhe `/groups/[groupId]` (`app/groups/[groupId]/page.tsx`)

### Estrutura visual
- **Cabeçalho:** Nome do grupo, descrição, badge de status, `updatedAt`, botões de ação:
  - Todos membros `ACCEPTED`: `"Contribuir"` (botão destaque `#00C7C4` / `#015363`) e `"Sair do grupo"` (exceto `OWNER`).
  - Somente `OWNER`: `"Editar grupo"`, `"Convidar amigo"`, `"Encerrar/Concluir grupo"`.
- **Cards de Métricas:**
  - Total acumulado (`AnimatedMetricNumber`), Meta (`goal` ou `"Sem meta definida"`), Restante / Progresso `%` e Total de integrantes (`totalIntegrants`).
- **Gráfico / Mapa de Contribuições (`components/ui/chart.tsx`):**
  - Gráfico de evolução das contribuições ao longo do tempo e/ou comparativo por participante, alimentado por `GET /api/v1/groups/:groupId/contributions`.
- **Tabs Inferiores:**
  1. **Contribuições:** tabela/lista cronológica com participante, valor (`tabular-nums`), descrição e data (`contributedAt`).
  2. **Integrantes:** lista com `role` (`OWNER`/`MEMBER`), `status` (`ACCEPTED`/`PENDING`), total contribuído pelo participante, `enteredAt` e ação `"Remover"` (visível apenas para `OWNER`).
- **Modais (`Dialog`):**
  - `GroupContributionDialog`: campo de valor, seleção de **Conta financeira ativa** (carregada via `accountsService.list`), descrição opcional e data; informa claramente que o valor será debitado da conta selecionada e gerará uma transação.
  - `GroupInviteDialog`: lista amigos `ACCEPTED` (via `friendshipsService`) filtrando quem já está no grupo para envio do convite.
  - `GroupFormDialog`: criação e edição de `name`, `description`, `goal` (opcional), `targetDate` (opcional) e `status` (na edição).
