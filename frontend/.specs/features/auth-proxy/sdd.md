# SDD — Proxy de Autenticação (`frontend/proxy.ts`)

## Fluxo de decisão do `proxy.ts`

```mermaid
flowchart TD
    A["Requisição de página (NextRequest)"] --> B{"Está em PUBLIC_ROUTES?"}
    B -->|Sim| Z["NextResponse.next()"]
    B -->|Não| C["Consulta estado no backend com os cookies"]
    C --> D{"Sessão autenticada válida?"}
    D -->|Sim| E{"Rota em AUTH_ENTRY_ROUTES?"}
    E -->|Sim| R1["Redirect -> /accounts"]
    E -->|Não| Z1["NextResponse.next() (+ Set-Cookie se houve refresh)"]
    D -->|Não| F{"Onboarding ativo?"}
    F -->|Sim| G{"Pathname === /register?"}
    G -->|Sim| Z
    G -->|Não| R2["Redirect -> /register?email=..."]
    F -->|Não| H{"Pathname em /login ou /login/mfa?"}
    H -->|Sim| Z
    H -->|Não| R3["Redirect -> /login"]
```

## 1. Arquitetura de Cookies e Mesma Origem

1. **`frontend/next.config.ts`:**
   - Adicionar `rewrites()` encaminhando `/api/v1/:path*` para a URL do backend (`process.env.BACKEND_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080"`).
2. **`frontend/services/api-client.ts`:**
   - Usar URL relativa (`""`) no navegador quando operando via rewrite na mesma origem (ou configurar `NEXT_PUBLIC_API_URL` vazia / opcional), mantendo compatibilidade com `API_BASE_URL`.
3. **`backend/src/modules/auth/presentation/security/auth-cookies.ts`:**
   - Alterar `AUTH_COOKIE_PATHS` de `access`, `refresh` e `onboarding` (ou ao menos `access`, `refresh`, `onboarding` e `csrf`) para `"/"` (ou `access`/`onboarding` para `"/"`, mantendo `refresh` em `"/"` para que o `proxy.ts` possa acionar `/api/v1/auth/refresh` quando apenas o refresh token estiver presente).
   - **Nota sobre HTTP local (LAN / celular):** cookies com prefixo `__Secure-` e `secure: true` funcionam em `localhost` e `HTTPS`, mas navegadores bloqueiam `Secure` em IPs HTTP da rede local (ex.: `http://192.168.x.x:3000`). Em ambiente de desenvolvimento não-HTTPS, se for necessário testar em celular na rede local, pode ser avaliado tornar `secure` / prefixo condicional ao ambiente.

## 2. Estrutura de `frontend/proxy.ts`

- **Matcher (`export const config`):**
  Ignorar assets internos e rotas da API para evitar overhead desnecessário:
  `"/((?!api/|_next/static|_next/image|favicon.ico|icon.png|logo.png|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"`
- **Constantes:**
  ```ts
  export const PUBLIC_ROUTES: readonly string[] = [];
  const AUTH_ENTRY_ROUTES = new Set(["/login", "/login/mfa", "/register"]);
  ```
- **Helper `resolveUserAuthState(request)`:**
  1. Se houver cookie `access`: faz `GET ${BACKEND_URL}/api/v1/auth/me` encaminhando o header `cookie`.
     - Se `200`: retorna `{ kind: "authenticated" }`.
  2. Se não validou e houver cookie `refresh` e `csrf`: tenta `POST ${BACKEND_URL}/api/v1/auth/refresh` encaminhando `cookie` + `x-csrf-token` (ou `GET /api/v1/auth/csrf` antes se não houver CSRF).
     - Se `200`: retorna `{ kind: "authenticated", setCookies }`, repassando os novos `Set-Cookie` na resposta do Next.js.
  3. Se houver cookie `onboarding`: faz `GET ${BACKEND_URL}/api/v1/auth/onboarding` encaminhando `cookie`.
     - Se `200` e `data.active === true`: retorna `{ kind: "onboarding", email: data.email }`.
  4. Caso contrário: retorna `{ kind: "anonymous" }`.

> **Otimização:** Se nenhum dos cookies (`access`, `refresh`, `onboarding`) estiver presente em `request.cookies`, o `proxy.ts` retorna `{ kind: "anonymous" }` imediatamente **sem fazer nenhuma chamada HTTP ao backend**.

## 3. Limpeza nos Componentes

- **`SmokeLogin` (`frontend/components/ui/smoke-login.tsx`):** remover o `useEffect` de `getOnboardingStatus()` e o estado `checkingOnboarding` (o `proxy.ts` já redireciona antes mesmo da renderização).
- **`SmokeMfaVerify` (`frontend/components/ui/smoke-mfa-verify.tsx`):** remover o `useEffect` de `getOnboardingStatus()`.
- **`api-client.ts`:** manter `redirectToLoginIfProtectedRoute()` apenas como rede de segurança caso a sessão expire durante uma ação do usuário com a aba já aberta.
