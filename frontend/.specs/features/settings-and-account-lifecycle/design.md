# Design Técnico — Configurações, Desativação e Reativação de Conta — Frontend

## 1. Arquitetura de Arquivos

### Criados
- `frontend/app/reactivate-account/page.tsx` — página pública que lê `searchParams` (`token`, `email`, `deactivatedAt`) via `Promise` (padrão Next.js 16 igual a `forgot-password` e `reset-password`) e renderiza `SmokeReactivateAccount`.
- `frontend/components/ui/smoke-reactivate-account.tsx` — componente de interface com `AuthSmokeShell` cobrindo:
  - Modo de conta desativada / solicitação de link (sem `token`);
  - Modo de confirmação por token (com `?token=...`);
  - Estados de validação, envio, sucesso e erro.
- `frontend/components/settings/deactivate-account-dialog.tsx` — modal de confirmação destrutiva com campo para digitar `DESATIVAR` antes de habilitar a confirmação final.
- `frontend/components/settings/settings-view.tsx` — componente cliente principal da tela `/settings` contendo os cartões: Foto de perfil, Dados pessoais, Aparência, Segurança e Acesso, e Zona de Perigo.

### Modificados
- `frontend/app/settings/page.tsx` — renderiza `<AppShell><SettingsView /></AppShell>`.
- `frontend/components/app-shell.tsx` — remove `/profile` de `pageTitles` e do menu do usuário; exibe foto do usuário no avatar quando disponível (com fallback em caso de erro) e ouve evento `"mc:user-profile-updated"` para refletir alterações imediatamente.
- `frontend/components/ui/smoke-login.tsx` — ao capturar `ApiClientError` com `status === 403` em `identifyEmail` (checando `reason === "ACCOUNT_INACTIVE"` em `error.details` ou mensagem de conta inativa), redireciona para `/reactivate-account?email=...` (e `&deactivatedAt=...` se presente).
- `frontend/proxy.ts` — inclui `"/reactivate-account"` em `PUBLIC_ROUTES`.
- `frontend/services/api-client.ts` — inclui rotas de reativação em `AUTH_PUBLIC_PATHS` e `redirectToLoginIfProtectedRoute()`; adiciona suporte a `FormData` em `apiRequest`; ajusta `parseApiError` para ler `code` e `details` tanto no formato aninhado (`json.error?.code` / `json.error?.details`) quanto no formato top-level retornado pelo backend (`json.code` / `json.details`).
- `frontend/services/auth.service.ts` — adiciona `requestAccountReactivation` e `confirmAccountReactivation`.
- `frontend/services/users.service.ts` — completa `UserProfileDto` (`createdAt`, `updatedAt`, `inactivatedAt`) e adiciona `updateMe`, `uploadProfileImage` e `deactivateMe`.

### Removidos
- `frontend/app/profile/page.tsx`.

## 2. Detalhes de Implementação e Padrões

### 2.1 Upload de foto de perfil (`apiRequest` + `FormData`)
Em `frontend/services/api-client.ts`:
```ts
const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
if (options.body !== undefined && !isFormData) {
  headers["Content-Type"] = "application/json";
}
...
...(options.body !== undefined
  ? { body: isFormData ? (options.body as FormData) : JSON.stringify(options.body) }
  : {}),
```
Em `usersService.uploadProfileImage(file: File)`:
```ts
const formData = new FormData();
formData.append("profileImage", file);
const { data } = await apiRequest<{ url: string; expiresAt: string }>(
  "/api/v1/users/me/profile-image",
  { method: "POST", body: formData },
);
return data;
```

### 2.2 Normalização e formatação de telefone brasileiro
- No backend, `updateUserProfileSchema` exige regex `/^\+55\d{2}9\d{8}$/`.
- Na tela de Configurações, exibir o telefone de forma legível (ex.: `+55 (11) 99999-9999` ou máscara brasileira) e converter para `+55DD9XXXXXXXX` ao submeter, validando no cliente antes do `PATCH`.

### 2.3 Sincronização de tema em `/settings`
- Reutilizar a mesma chave `mc-theme` (`"light"` | `"dark"`) de `ThemeToggle`, atualizando `document.documentElement.classList`, `<meta name="color-scheme">` e disparando evento para manter o botão do cabeçalho sincronizado.

### 2.4 Modal de desativação (`DeactivateAccountDialog`)
- Palavra de confirmação: `DESATIVAR`.
- Estado `confirmationText` resetado sempre que o modal abre/fecha.
- Botão destrutivo habilitado somente quando `confirmationText.trim().toUpperCase() === "DESATIVAR" && !submitting`.
- Ao concluir `usersService.deactivateMe()`, chamar `clearCsrfTokenCache()`, exibir toast de confirmação e redirecionar com `window.location.replace("/login")`.

### 2.5 Tela `/reactivate-account` (`SmokeReactivateAccount`)
- Reutilizar `AuthSmokeShell`, `AUTH_FIELD_CLASS`, `AUTH_PRIMARY_BUTTON_CLASS`, `AuthLabel` e `createRiseMotion` para manter identidade visual idêntica ao login e à redefinição de senha.
- Validação de `deactivatedAt`: usar `Date.parse(deactivatedAt)` com verificação `Number.isFinite(...)`; formatar com `Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeStyle: "short" })` (ou `toLocaleString("pt-BR")`), evitando exibir `"Invalid Date"` caso um parâmetro inválido seja passado na URL.
- Token: validar `parts.length === 2 && parts[0].length > 0 && parts[1].length > 0` antes de habilitar o botão de confirmação.
- Nunca usar `dangerouslySetInnerHTML` nem interpolar HTML bruto.
