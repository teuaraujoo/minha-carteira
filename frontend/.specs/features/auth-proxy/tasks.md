# Tasks — Proxy de Autenticação (`frontend/proxy.ts`)

## 1. Pré-requisito de Cookies e Rewrite

- [ ] Atualizar `AUTH_COOKIE_PATHS` em `backend/src/modules/auth/presentation/security/auth-cookies.ts` para `"/"` (e ajustar as asserções de `Path=` nos testes em `backend/test/auth/auth.routes.test.ts` e `auth-routes-mfa.test.ts`).
- [ ] Configurar `rewrites` para `/api/v1/:path*` em `frontend/next.config.ts` e ajustar `API_BASE_URL` em `frontend/services/api-client.ts` para usar mesma origem no cliente.

## 2. Implementação do `frontend/proxy.ts`

- [ ] Criar `frontend/proxy.ts` com `export const PUBLIC_ROUTES: readonly string[] = []` e `AUTH_ENTRY_ROUTES`.
- [ ] Implementar `resolveUserAuthState(request)` consultando `/api/v1/auth/me`, `/api/v1/auth/refresh` e `/api/v1/auth/onboarding` apenas quando houver cookies relevantes presentes.
- [ ] Aplicar a matriz de redirecionamento (públicas -> mantém; autenticado em auth -> `/accounts`; onboarding fora de `/register` -> `/register?email=...`; anônimo em protegida ou `/register` -> `/login`) e configurar `config.matcher`.

## 3. Limpeza dos Componentes e Verificação

- [ ] Remover as verificações redundantes de `getOnboardingStatus()` na montagem de `frontend/components/ui/smoke-login.tsx` e `frontend/components/ui/smoke-mfa-verify.tsx`.
- [ ] Rodar testes de auth no backend (`yarn tsx --test test/auth/*.test.ts` ou testes de rotas afetados).
- [ ] Rodar `yarn lint` e `yarn build` no frontend e testar os cenários no navegador:
  - Usuário logado acessando `/login`, `/login/mfa` ou `/register` -> cai em `/accounts`;
  - Usuário com cookie de onboarding acessando `/login`, `/login/mfa` ou `/accounts` -> cai em `/register?email=...`;
  - Usuário anônimo acessando `/`, `/accounts` ou `/register` -> cai em `/login`;
  - Rota adicionada em `PUBLIC_ROUTES` -> acessível para usuário logado sem redirecionamento.
