# Design Técnico — Central de Notificações In-App e Preferências — Frontend

## 1. Arquivos Criados e Modificados

### Criados
- `frontend/services/notifications.service.ts` — DTOs (`NotificationCategory`, `NotificationType`, `NotificationActionType`, `NotificationDto`, `NotificationPreferencesDto`) e chamadas HTTP (`listNotifications`, `markAsRead`, `markAllAsRead`, `deleteNotification`, `getPreferences`, `updatePreferences`).
- `frontend/components/notifications/notifications-bell.tsx` — popover controlado do sino (estado `open`, fechamento por `Escape` e clique fora, polling 60s pausado quando `document.hidden`, revalidação em `focus`/`visibilitychange`, ações inline de amizade/grupo, marcar como lida, marcar todas como lidas e exclusão individual).
- `frontend/components/settings/notification-preferences-card.tsx` — cartão isolado de preferências de notificações com os 4 switches acessíveis (`role="switch"`, `aria-checked`) e atualização otimista + rollback.

### Modificados
- `frontend/components/app-shell.tsx` — remover constante estática `recentNotifications` e o `<details>` fixo; renderizar `<NotificationsBell />` no cabeçalho.
- `frontend/components/settings/settings-view.tsx` — incorporar `<NotificationPreferencesCard />` entre as seções de Aparência e Segurança e Acesso.

## 2. Detalhes Técnicos

### 2.1 Polling Leve (60s) e Controle de Concorrência
- `POLL_INTERVAL_MS = 60_000`.
- Evitar chamadas paralelas duplicadas com `inFlightRef` (`useRef(false)`).
- Ignorar erros silenciosamente no polling de background para não disparar spam de toasts; exibir toast apenas em erros de ações explícitas do usuário (marcar lida, excluir, aceitar/recusar convite).
- Limpar `setInterval` e listeners de `focus` / `visibilitychange` no cleanup do `useEffect`.

### 2.2 Sanitização de `actionUrl`
```ts
function isSafeInternalPath(url: string | null | undefined): url is string {
  return typeof url === "string" && url.startsWith("/") && !url.startsWith("//");
}
```
Somente navegar via `router.push(url)` quando `isSafeInternalPath(notification.actionUrl)` for verdadeiro.

### 2.3 Ações Rápidas Inline (Convites de Amizade e Grupo)
- Impedir propagação de clique (`event.stopPropagation()`) nos botões **Aceitar**, **Recusar** e **Excluir** para que não disparem o clique de navegação do cartão da notificação.
- Estado `busyActionId` por notificação para desabilitar os botões durante a requisição e mostrar feedback visual (`Loader2`).
- Para `FRIEND_REQUEST`: chama `friendshipsService.acceptRequest(id)` ou `friendshipsService.declineRequest(id)`.
- Para `GROUP_INVITE`: chama `groupsService.acceptInvite(groupId)` ou `groupsService.declineInvite(groupId)`.
- Após sucesso, atualiza o item localmente (`actionResolved: true`, `readAt: now`) e agenda recarga silenciosa da lista.

### 2.4 Formatação de Data Relativa (`pt-BR`)
- Helper puro `formatRelativeNotificationTime(isoDate: string)`:
  - `< 1 min` → `"agora"`
  - `< 60 min` → `"há X min"`
  - `< 24 h` → `"há X h"`
  - `< 7 dias` → `"ontem"` ou `"há X dias"`
  - demais → `DD/MM/YYYY` via `Intl.DateTimeFormat("pt-BR")`.
