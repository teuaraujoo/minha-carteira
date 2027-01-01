# Guia da API REST e OpenAPI — Minha Carteira

A API do **Minha Carteira** segue o padrão REST sob o prefixo `/api/v1/*` e mantém uma especificação **OpenAPI 3.1** como fonte oficial de contrato, cobrindo **123 operações** geradas a partir dos schemas reais em Zod 4.

---

## 1. Documentação interativa (Swagger / OpenAPI 3.1)

Em ambientes de desenvolvimento (`NODE_ENV=development`) e homologação (`NODE_ENV=staging`), a documentação interativa fica disponível automaticamente em:

- **Swagger UI:** `GET /api/docs`
- **Especificação JSON:** `GET /api/docs/openapi.json` (`Cache-Control: no-store`)

> Em produção (`NODE_ENV=production`), ambas as rotas retornam **`404 Not Found`** por segurança.

O Swagger UI já inclui suporte a cookies (`withCredentials`) e injeção automática do cabeçalho `x-csrf-token` para testar rotas mutáveis diretamente pelo navegador.

---

## 2. Autenticação, cookies e proteção CSRF

Todas as rotas autenticadas esperam os cookies `HttpOnly` emitidos no login (`/api/v1/auth/validate-mfa`, `/api/v1/auth/register` com onboarding verificado ou `/api/v1/auth/oauth/google/callback`):

- **Cookie de acesso:** `__Secure-mc_access` (JWT HS256, TTL de 15 minutos)
- **Cookie de renovação:** `__Secure-mc_refresh` (TTL de 5 dias, hash SHA-256 no banco)
- **Cookie CSRF:** `__Secure-mc_csrf`

### Como enviar requisições mutáveis (`POST`, `PUT`, `PATCH`, `DELETE`)
1. Obtenha um token CSRF chamando `GET /api/v1/auth/csrf` (com o cabeçalho `Origin` presente em `FRONTEND_ORIGINS`).
2. Envie o valor retornado no cabeçalho **`x-csrf-token`** junto com os cookies da sessão (`credentials: "include"`).
3. Quando o access token expirar (`401`), chame `POST /api/v1/auth/refresh` (com `x-csrf-token`) para emitir um novo `__Secure-mc_access` sem deslogar o usuário.

---

## 3. Envelope padrão de respostas e erros

### Sucesso
```json
{
  "data": { "...": "..." },
  "meta": { "page": 1, "pageSize": 20, "total": 42, "totalPages": 3 }
}
```
*(O campo `meta` aparece apenas em endpoints paginados ou agregados; rotas sem conteúdo retornam `204 No Content`.)*

### Erro padronizado
Todas as mensagens de erro são retornadas em **português brasileiro**:

```json
{
  "status": 400,
  "code": "VALIDATION_ERROR",
  "message": "Os dados informados são inválidos."
}
```

Em `production`, `stack` e detalhes internos são omitidos (exceto códigos estruturados de restrição de acesso em autenticação, como `ACCOUNT_INACTIVE`, `ACCOUNT_SUSPENDED_BY_ADMIN`, `INVITE_ONLY` e `INVITE_EXPIRED`).

---

## 4. Mapa resumido dos grupos de endpoints

| Prefixo | Responsabilidade principal |
| :--- | :--- |
| `/health` | Health check público da API e banco |
| `/api/v1/auth/*` | CSRF, política pública de acesso (`/access-policy`), identificação, login, MFA, Google OAuth (`/oauth/google/start` e `/callback`), onboarding, registro, refresh, logout, recuperação de senha, reativação e envio de convites |
| `/api/v1/users/me/*` | Perfil do usuário (`hasPassword`, `authProviders`), upload de foto de perfil (`multipart/form-data`), onboarding híbrido e desativação voluntária |
| `/api/v1/accounts/*` | CRUD de contas, desativação/reativação, exclusão condicional e detalhes com métricas mensais |
| `/api/v1/categories/*` | Categorias padrão e personalizadas, status e checagem de impacto |
| `/api/v1/transactions/*` | Receitas, despesas e transferências internas (`TRANSFER`), confirmação de pendências, checagem de impacto e soft-delete com estorno |
| `/api/v1/recurring-transactions/*` | Regras recorrentes (incluindo transferências), ativação/desativação e processamento manual (`process-now`) |
| `/api/v1/budgets/*` | Orçamentos mensais por categoria, renovação automática (`autoRenew`) e cópia do mês anterior |
| `/api/v1/dashboard` | Endpoint BFF consolidado da Home por competência (`YYYY-MM`) |
| `/api/v1/goals/*` | Metas individuais, aporte mensal sugerido, contribuições híbridas (`EXPENSE`, `TRANSFER`, `RECORD_ONLY`), estorno direto (`/reverse`) e histórico |
| `/api/v1/friendships/*` | Busca de usuários, solicitações, aceite/recusa, remoção e bloqueio |
| `/api/v1/groups/*` | Grupos compartilhados, convites, aportes, conversão a partir de meta (`from-goal`), saída/remoção de membros e encerramento |
| `/api/v1/notifications/*` | Listagem, leitura, exclusão e preferências de notificações in-app |
| `/api/v1/admin/*` | Painel administrativo restrito a `ADMIN`: visão geral operacional, usuários, convites, categorias padrão, central de falhas, jobs manuais e auditoria |

---

## 5. Validando alterações na API

Sempre que adicionar ou alterar rotas, atualize os arquivos em `backend/src/shared/presentation/docs/paths/` e valide a integridade do documento OpenAPI 3.1:

```bash
cd backend
yarn tsx --test test/docs/swagger.routes.test.ts
```
