# Feature: Central de Notificações In-App (Sino no Cabeçalho) e Preferências — Frontend

## 1. Contexto e Objetivo

Substituir a lista estática de boas-vindas do sino no `AppShell` por uma central real de notificações in-app conectada à API, com atualização periódica leve (60s + foco de aba), ações rápidas inline (Aceitar/Recusar convites de amizade e de grupo), exclusão individual de notificações e controle de preferências por categoria na tela de **Configurações (`/settings`)**.

## 2. Requisitos Funcionais

### RF-01 — Dropdown do Sino no Cabeçalho (`NotificationsBell`)
- Substituir o `<details>` estático de notificações no `AppShell` por um componente cliente dedicado `NotificationsBell`:
  - **Badge de não lidas:** exibe a contagem real (`unreadCount`) quando `> 0` (limitada visualmente a `"99+"`); oculta o badge quando `unreadCount === 0`.
  - **Atualização automática (Polling leve + foco):**
    - Carrega na montagem (`GET /api/v1/notifications?page=1&pageSize=20`);
    - Revalida quando o usuário volta para a aba (`visibilitychange` com `document.visibilityState === "visible"` e `window.focus`);
    - Executa polling leve a cada **60 segundos** enquanto a aba estiver visível (pausando quando oculta e limpando timers no unmount);
    - Revalida também ao abrir o dropdown.
  - **Cabeçalho do popover:** título `"Notificações"`, contador de não lidas e botão **"Marcar todas como lidas"** (visível quando `unreadCount > 0`).
  - **Estado vazio:** mensagem limpa informando que está tudo em dia quando não há notificações.
  - **Cada item de notificação exibe:**
    - Ícone e cor contextual por tipo/categoria (ex.: vermelho/laranja/amarelo para prazos/estorno/orçamento estourado, verde para meta concluída/amizade aceita, petróleo/ciano para social/grupos, neutro para segurança);
    - Indicador visual de não lida (ponto colorido + fundo sutil destacado);
    - Título, mensagem descritiva e data relativa formatada em `pt-BR` (ex.: `"agora"`, `"há 5 min"`, `"há 2 h"`, `"ontem"` ou data);
    - **Clique no item:** se não lida, chama `PATCH /api/v1/notifications/:id/read` e navega para `actionUrl` (somente se for caminho interno seguro começando com `/` e não `//`), fechando o dropdown;
    - **Botão excluir/dispensar:** ícone discreto (`Trash2` ou `X`) com `aria-label="Excluir notificação"` que chama `DELETE /api/v1/notifications/:id` (sem disparar navegação do item) e remove o item da lista atualizando `unreadCount`;
    - **Ações rápidas inline (Opção B):**
      - Para `actionType === "FRIEND_REQUEST"` com `!actionResolved` e `actionEntityId`: botões **Aceitar** e **Recusar** chamando `friendshipsService.acceptRequest(actionEntityId)` / `declineRequest(actionEntityId)`, exibindo feedback em toast, marcando o item como resolvido/lido e recarregando as notificações;
      - Para `actionType === "GROUP_INVITE"` com `!actionResolved` e `actionEntityId`: botões **Aceitar** e **Recusar** chamando `groupsService.acceptInvite(actionEntityId)` / `declineInvite(actionEntityId)`, exibindo feedback em toast, marcando o item como resolvido/lido e recarregando as notificações;
      - Quando a ação inline falha com `404`/`409` (ex.: convite já respondido em outra aba), exibe o feedback apropriado e atualiza a lista.

### RF-02 — Preferências de Notificação em Configurações (`/settings`)
- Adicionar uma nova seção/cartão **"Preferências de notificações"** em `SettingsView` (`frontend/components/settings/settings-view.tsx`) com 4 interruptores acessíveis (`role="switch"`, `aria-checked`, `cursor-pointer`):
  1. **Social** — convites de amizade, aceites, convites de grupo e novos aportes em grupos compartilhados;
  2. **Metas e Grupos** — avisos de prazo próximo (30d, 15d, 7d), metas concluídas e estornos de contribuição;
  3. **Financeiro e Orçamentos** — alertas de orçamento em 80% ou 100% e compromissos pendentes vencendo;
  4. **Segurança** — avisos quando sua senha for alterada.
- Carrega via `GET /api/v1/notifications/preferences` ao abrir `/settings`.
- Ao alternar qualquer chave, aplica atualização otimista imediata, chama `PATCH /api/v1/notifications/preferences` e, em caso de erro, reverte o estado e exibe toast de erro.

### RF-03 — Serviço HTTP de Notificações
- Criar `frontend/services/notifications.service.ts` encapsulando todos os 6 endpoints via `apiRequest`.

## 3. Requisitos Não Funcionais

- Fechar o popover ao clicar fora ou pressionar `Escape`.
- Suporte completo a tema claro e escuro e responsividade mobile (`w-[min(23rem,calc(100vw-1.5rem))]` com scroll interno `max-h-[70dvh]`).
- Nunca usar `dangerouslySetInnerHTML`; validar `actionUrl` antes de `router.push` (apenas caminhos relativos iniciados por `/`, rejeitando `//` ou protocolos externos).
- Sem dependências externas novas.

## 4. Critérios de Aceitação

1. O sino no `AppShell` exibe notificações reais do usuário com badge dinâmico de não lidas e revalida a cada 60s e ao retornar foco à aba.
2. O usuário consegue marcar uma notificação como lida, marcar todas como lidas, excluir uma notificação individualmente e aceitar/recusar convites de amizade e grupo diretamente pelo dropdown.
3. Na tela `/settings`, o usuário visualiza e alterna as 4 preferências de notificação com persistência real no backend.
4. `yarn lint`, `yarn tsc --noEmit` e `yarn build` passam com exit code `0`.
