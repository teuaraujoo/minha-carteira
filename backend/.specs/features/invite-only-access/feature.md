# Feature — Acesso Somente para Convidados no Lançamento (`invite-only-access`)

> **Status da spec:** Pronta para revisão e aprovação antes da implementação.
> **Branch:** `feat/invite-only-access`

## 1. Objetivo

Permitir controlar o acesso de novos usuários durante o lançamento fechado do **Minha Carteira** por meio de uma flag persistida diretamente no banco de dados (`invite_only_enabled`):
- **Quando ativada (`true`):** apenas contas já cadastradas conseguem fazer login e apenas e-mails com convite válido (dentro de 24 horas) conseguem iniciar e concluir o cadastro; qualquer outro e-mail recebe `403 Forbidden` com motivo estruturado para exibição clara no frontend (`"Apenas convidados"`).
- **Quando desativada (`false`):** o cadastro público volta a funcionar normalmente sem necessidade de reiniciar ou redeployar o servidor.

O painel administrativo no frontend fica reservado para uma entrega futura; nesta etapa, a flag é alternada diretamente no banco de dados e os convites são emitidos por um endpoint autenticado exclusivo para `ADMIN` que já libera o e-mail e envia o e-mail de convite com link direto para o login pré-preenchido.

---

## 2. Decisões Fechadas

1. **Controle por flag no banco de dados (`system_settings`):**
   - Tabela genérica `system_settings` (`key` PK, `value`, `updated_at`), iniciada com a chave `invite_only_enabled` (valor padrão `"false"` na migration para não quebrar testes/ambientes existentes; ativável instantaneamente via `UPDATE system_settings SET value = 'true' WHERE key = 'invite_only_enabled'`).
   - Leitura direta do banco sem cache rígido em memória, garantindo efeito imediato ao alterar no banco sem reiniciar o servidor.

2. **Convites por e-mail com validade de 24 horas (`access_invites`):**
   - Tabela `access_invites` com `email` (normalizado trim + lowercase), `status` (`PENDING` | `USED` | `REVOKED`), `invitedByUserId` (`ON DELETE SET NULL`), `usedByUserId` (`ON DELETE SET NULL`), `expiresAt` (`createdAt + 24h`), `usedAt`, `revokedAt`, `createdAt`, `updatedAt`.
   - Índice parcial único `UNIQUE (email) WHERE status = 'PENDING'` garantindo no máximo 1 convite pendente por e-mail; reenviar convite para o mesmo e-mail revoga o pendente anterior e cria um novo com novo prazo de 24h.

3. **Endpoint de envio de convite (`POST /api/v1/auth/invites`):**
   - Protegido por `authenticate` + `validateCsrf` + validação estrita `actor.role === UserRoles.ADMIN` (`403 Forbidden` para usuários comuns).
   - Body (`.strict()`): `{ email: string }`.
   - Rejeita com `409 Conflict` se o e-mail já estiver cadastrado em `users`.
   - Cria o convite `PENDING` válido por **24 horas** (liberando imediatamente o e-mail) e envia e-mail pelo Resend contendo:
     - Link direto para `${frontendUrl}/login?email=${encodeURIComponent(email)}` (com o e-mail já preenchido na tela de login);
     - Aviso explícito de que o convite é válido por **24 horas**.
   - Se o envio pelo Resend falhar, revoga o convite recém-criado e propaga o erro `502` (mantendo o `error.cause` detalhado nos logs internos).

4. **Contas já existentes nunca são bloqueadas:**
   - Usuários já cadastrados em `users` (`ACTIVE` ou fluxo de reativação de `INACTIVE`) continuam entrando normalmente com `invite_only_enabled = true`.

5. **Proteção completa contra bypass nos endpoints de entrada de novos usuários:**
   - Quando `invite_only_enabled = true` e o e-mail ainda não pertence a nenhum usuário cadastrado:
     - `POST /api/v1/auth/identify` → bloqueia com `403 Forbidden` se não houver convite `PENDING` válido;
     - `POST /api/v1/auth/mfa/request` → bloqueia com `403 Forbidden` (impede solicitar MFA de onboarding sem convite);
     - `POST /api/v1/auth/mfa/validate` (fluxo de onboarding sem usuário) → bloqueia com `403 Forbidden` se o convite tiver expirado/revogado antes da validação;
     - `POST /api/v1/auth/register` → bloqueia com `403 Forbidden` se não houver convite `PENDING` válido e, ao cadastrar com sucesso, marca o convite como `USED` (`usedAt`, `usedByUserId`) na mesma operação.
   - Em `auth.routes.ts`, erros `INVITE_ONLY` e `INVITE_EXPIRED` retornam `{ status: 403, code: "FORBIDDEN", message, details: { reason: "INVITE_ONLY" | "INVITE_EXPIRED" } }` em todos os ambientes (seguindo exatamente o padrão já usado para `ACCOUNT_INACTIVE`, sem relaxar `serializeError` globalmente).
   - Mesmo quando `invite_only_enabled = false`, se o e-mail recém-cadastrado possuir um convite `PENDING`, marca-o como `USED` para manter histórico consistente.

6. **Fora de escopo nesta entrega:**
   - Tela ou módulo de administração no frontend (ficará para módulo de admin futuro).

---

## 3. Critérios de Aceite

- [ ] Migration SQL idempotente (com `down.sql`) criando `AccessInviteStatus`, `system_settings` (com seed da chave `invite_only_enabled = 'false'`) e `access_invites` (com índice parcial único de `PENDING` por e-mail).
- [ ] `database-maintenance.ts` (`REQUIRED_TABLES` e `RESET_TABLES`) e `test/prisma/database-maintenance.test.ts` atualizados incluindo `access_invites` e `system_settings` na ordem segura de FKs.
- [ ] `POST /api/v1/auth/invites` restrito a `ADMIN` + CSRF, rejeitando e-mail já cadastrado (`409`), criando convite válido por 24h, revogando pendente anterior no reenvio, enviando e-mail pelo Resend com link `/login?email=...` e aviso de 24h, e revogando em caso de falha do provedor.
- [ ] Bloqueio `403` (`INVITE_ONLY` / `INVITE_EXPIRED`) em `identify`, `mfa/request`, `mfa/validate` (onboarding) e `register` quando `invite_only_enabled = true`, preservando acesso normal de usuários já cadastrados.
- [ ] Consumo automático do convite (`USED`, `usedAt`, `usedByUserId`) ao concluir `register`.
- [ ] Template HTML + texto `access-invite.html` integrado em `AuthEmailTemplates` e `ResendEmailProvider.sendAccessInvite`.
- [ ] OpenAPI 3.1 atualizado (`auth.paths.ts` incluindo `POST /api/v1/auth/invites` e respostas `403`) e `swagger.routes.test.ts` passando.
- [ ] Testes unitários e HTTP completos passando + `yarn tsc --noEmit` limpo nos arquivos tocados.
