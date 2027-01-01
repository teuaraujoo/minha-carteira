# Tasks — Frontend Google OAuth

## Bloco C (`T-FE-01`) — Serviços, Login, Register Simplificado, Settings e Build
1. Atualizar `frontend/services/auth.service.ts` e `frontend/services/users.service.ts`.
2. Atualizar `frontend/app/login/page.tsx` e `frontend/components/ui/smoke-login.tsx` conectando o botão existente `Entrar com Google` (sem mudar seu layout), tratando querystring de erro/restrição e `hasPassword === false` no `/identify`.
3. Atualizar `frontend/components/ui/smoke-register.tsx` para detectar onboarding Google (`oauthProvider === "GOOGLE"`), pré-preencher nome, ocultar etapa de senha e submeter `POST /api/v1/auth/register` sem `password`.
4. Atualizar `frontend/components/settings/settings-view.tsx` para mostrar selo `"Conectado com Google"` e adaptar rótulo do botão de senha quando `hasPassword === false`.
5. Validar `yarn next typegen`, `yarn tsc --noEmit`, `yarn lint` e `yarn build` no worktree dedicado.
