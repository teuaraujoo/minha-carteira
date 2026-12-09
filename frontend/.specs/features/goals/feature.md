# Frontend — Metas Individuais (`/goals`)

> **Status da spec:** Aprovada para implementação E2E na branch `feat/goals` (worktree `minha-carteira-goals`), consumindo os endpoints `/api/v1/goals` do backend e reutilizando integralmente o Design System e os componentes `shadcn/ui` existentes.

## Objetivo

Construir as interfaces e fluxos completos no frontend para **Metas Individuais (`/goals` e `/goals/[goalId]`)**: criar metas com `name`, `description`, `targetAmount`, `targetDate`, `color` e `icon`; filtrar e acompanhar progresso (`progressPercentage` e `remainingAmount`); pausar, concluir, reabrir e editar metas respeitando as regras de objetivo; registrar contribuições vinculadas a uma conta financeira ativa (`accountsService`); visualizar o gráfico/histórico de contribuições; e excluir metas com aviso explícito de perda do histórico de contribuições.

## Navegação e Integração Existente

- A rota `/goals` já está mapeada em `navigationItems` de `frontend/components/app-shell.tsx` (`{ label: "Metas", href: "/goals", icon: Goal }`).
- Atualizar `pageTitles` em `frontend/components/app-shell.tsx` para incluir `"/goals": "Metas"`.
- Toda comunicação HTTP passa por `apiRequest` em `frontend/services/api-client.ts` (mesmo padrão de `accounts.service.ts` e `transactions.service.ts`).

## Critérios de aceite

- Todas as ações expostas pelo backend em `/api/v1/goals` possuem fluxo correspondente na UI.
- A exclusão de uma meta sempre exige confirmação em um dialog informando claramente que o histórico de contribuições da meta será perdido permanentemente.
- Metas concluídas podem ser reabertas na UI orientando o usuário a informar um novo `targetAmount` maior que o valor já acumulado.
- Feedbacks de erro e sucesso utilizam `react-hot-toast` com mensagens em português brasileiro.
- Valores monetários usam `font-variant-numeric: tabular-nums` e formatadores existentes em `frontend/lib/formatters.ts`.
- Responsividade garantida para desktop e mobile dentro do `AppShell`.
