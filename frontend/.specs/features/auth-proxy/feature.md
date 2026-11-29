# Proxy de Autenticação e Redirecionamento (`frontend/proxy.ts`)

> **Status da spec:** Proposta para revisão antes da implementação.

## Objetivo

Centralizar em `frontend/proxy.ts` (convenção nativa do Next.js 16) todas as regras de proteção de rotas e redirecionamento de acordo com o estado do usuário (logado, em onboarding ou anônimo), eliminando a lógica espalhada nos componentes de entrada e garantindo que usuários já autenticados não permaneçam em `/login`, `/login/mfa` ou `/register`.

## Classificação das rotas

1. **`PUBLIC_ROUTES` (`string[]`):**
   - Lista de rotas públicas onde o usuário permanece mesmo se já estiver logado (ex.: futura landing page ou termos de uso).
   - **Estado inicial:** lista vazia (`[]`), pois ainda não há rotas públicas na aplicação.
2. **`AUTH_ENTRY_ROUTES`:**
   - `/login`, `/login/mfa`, `/register`.
3. **Rotas protegidas:**
   - Todas as demais páginas da aplicação (`/`, `/accounts`, `/accounts/[accountId]`, `/categories`, `/transactions`, `/budgets`, `/profile`, `/settings`, `/recurring-transactions`).

## Regras de redirecionamento no `proxy.ts`

1. **Rota pertence a `PUBLIC_ROUTES`:** permite acesso direto sem redirecionar, independentemente do estado do usuário.
2. **Usuário autenticado** (`__Secure-mc_access` válido ou renovável via `__Secure-mc_refresh`):
   - Em `/login`, `/login/mfa` ou `/register` → redireciona para `/accounts`.
   - Em qualquer rota protegida → permite acesso.
3. **Usuário em onboarding** (`__Secure-mc_onboarding` válido e ainda não cadastrado):
   - Em `/register` → permite acesso.
   - Em `/login`, `/login/mfa` ou qualquer rota protegida → redireciona para `/register?email=<email>`.
4. **Usuário anônimo** (sem sessão e sem onboarding ativo):
   - Em `/login` ou `/login/mfa` → permite acesso.
   - Em `/register` ou qualquer rota protegida → redireciona para `/login`.

## Pré-requisito técnico (cookies `HttpOnly` + `Path`)

Em [auth-cookies.ts](file:///c:/Users/teco0/Documents/GitHub/minha-carteira/backend/src/modules/auth/presentation/security/auth-cookies.ts#L11-L16), os cookies do backend usam atualmente `path: "/api/v1"` (`access`) e `path: "/api/v1/auth"` (`refresh` e `onboarding`), e o frontend fala direto com outra porta/origem (`http://localhost:8080`).  
Por isso, o navegador **não envia** esses cookies nas requisições de página (`/`, `/accounts`, `/login`) ao servidor Next.js a menos que:

1. As chamadas `/api/v1/*` do frontend passem pela mesma origem via `rewrites` em [next.config.ts](file:///c:/Users/teco0/Documents/GitHub/minha-carteira/frontend/next.config.ts) (ou rotas proxy internas); **e**
2. O `path` dos cookies de sessão/onboarding no backend seja ajustado para `"/"` (mantendo `httpOnly: true`), permitindo que o `frontend/proxy.ts` leia os cookies e os encaminhe ao backend para validação.

## Escopo

### Incluído
- Criação de `frontend/proxy.ts` com `PUBLIC_ROUTES = []`, `AUTH_ENTRY_ROUTES` e matriz única de redirecionamento.
- Configuração de rewrite `/api/v1/:path*` em `frontend/next.config.ts` e fallback de `API_BASE_URL` em `frontend/services/api-client.ts` para funcionar na mesma origem.
- Ajuste do `Path` dos cookies em `backend/src/modules/auth/presentation/security/auth-cookies.ts` para `"/"` (com atualização dos testes de cookies correspondentes).
- Remoção dos checks/redirecionamentos duplicados de onboarding ao montar `SmokeLogin` e `SmokeMfaVerify`.

### Fora do escopo
- Criação de novas páginas públicas ou alteração nas regras de negócio do fluxo `email -> senha -> mfa`.
