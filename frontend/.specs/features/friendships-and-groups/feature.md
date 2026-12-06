# Frontend — Amizades (`/friends`) e Grupos de Economia (`/groups`)

> **Status da spec:** Aprovada para implementação E2E na branch `feat/friendships-and-groups`, consumindo os endpoints `/api/v1/friendships` e `/api/v1/groups` do backend e reutilizando integralmente o Design System e os componentes `shadcn/ui` existentes.

## Objetivo

Construir as interfaces e fluxos completos no frontend para:
1. **Amizades (`/friends`):** buscar usuários, enviar solicitações, aceitar/recusar/cancelar convites, listar amigos e desfazer amizades.
2. **Grupos de Economia (`/groups` e `/groups/[groupId]`):** criar grupos (com ou sem `goal` e `targetDate`), gerenciar convites de grupo, visualizar membros (`totalIntegrants`, `role`, `status`), convidar amigos aceitos, registrar contribuições selecionando uma conta financeira ativa do usuário (`accountsService`) e acompanhar o histórico em gráfico/mapa de contribuições.

## Navegação e Integração Existente

- As rotas `/groups` e `/friends` já estão mapeadas na barra lateral em `frontend/components/app-shell.tsx` (`navigationItems`).
- Atualizar `pageTitles` em `frontend/components/app-shell.tsx` para incluir `/friends`: `"Amigos"` e `/groups`: `"Grupos"`.
- Toda comunicação HTTP passa por `apiRequest` em `frontend/services/api-client.ts` (mesmo padrão de `accounts.service.ts` e `transactions.service.ts`).

## Critérios de aceite

- Todas as ações expostas pelo backend em `/api/v1/friendships` e `/api/v1/groups` possuem fluxo correspondente na UI.
- Feedbacks de erro e sucesso utilizam `react-hot-toast` com mensagens em português brasileiro.
- Valores monetários usam `font-variant-numeric: tabular-nums` e formatadores existentes em `frontend/lib/formatters.ts`.
- Responsividade garantida para desktop e mobile dentro do `AppShell`.
