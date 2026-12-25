# SDD — Acesso Somente para Convidados (`invite-only-access`)

## 1. Modelo de Dados (Prisma + PostgreSQL)

### 1.1. Enum e Tabelas (`backend/prisma/schema.prisma`)

```prisma
enum AccessInviteStatus {
  PENDING
  USED
  REVOKED
}

model SystemSetting {
  key       String   @id @db.VarChar(80)
  value     String   @db.VarChar(255)
  updatedAt DateTime @updatedAt @map("updated_at")

  @@map("system_settings")
}

model AccessInvite {
  id              String             @id @default(uuid()) @db.Uuid
  email           String             @db.VarChar(255)
  status          AccessInviteStatus @default(PENDING)
  invitedByUserId String?            @map("invited_by_user_id") @db.Uuid
  usedByUserId    String?            @map("used_by_user_id") @db.Uuid
  expiresAt       DateTime           @map("expires_at")
  usedAt          DateTime?          @map("used_at")
  revokedAt       DateTime?          @map("revoked_at")
  createdAt       DateTime           @default(now()) @map("created_at")
  updatedAt       DateTime           @updatedAt @map("updated_at")
  invitedBy       User?              @relation("AccessInviteInvitedBy", fields: [invitedByUserId], references: [id], onDelete: SetNull)
  usedBy          User?              @relation("AccessInviteUsedBy", fields: [usedByUserId], references: [id], onDelete: SetNull)

  @@index([email, status, expiresAt])
  @@index([email], map: "uq_access_invites_pending_email", where: raw("(status = 'PENDING'::\"AccessInviteStatus\")"))
  @@map("access_invites")
}
```

> Nota: no SQL da migration, `uq_access_invites_pending_email` deve ser criado como **`CREATE UNIQUE INDEX IF NOT EXISTS uq_access_invites_pending_email ON access_invites (email) WHERE status = 'PENDING';`** (índice parcial único real no PostgreSQL).

Em `User`, adicionar as relações inversas:
- `sentAccessInvites AccessInvite[] @relation("AccessInviteInvitedBy")`
- `usedAccessInvites AccessInvite[] @relation("AccessInviteUsedBy")`

### 1.2. Migration SQL e Manutenção
- Criar enum `AccessInviteStatus` idempotente, tabelas `system_settings` e `access_invites`, FKs (`ON DELETE SET NULL`), índices e inserir o registro inicial idempotente:
  ```sql
  INSERT INTO system_settings ("key", "value", "updated_at")
  VALUES ('invite_only_enabled', 'false', NOW())
  ON CONFLICT ("key") DO NOTHING;
  ```
- Criar `down.sql` correspondente.
- Atualizar `backend/prisma/scripts/database-maintenance.ts`:
  - Adicionar `"system_settings"` e `"access_invites"` em `REQUIRED_TABLES`;
  - Adicionar `"access_invites"` e `"system_settings"` em `RESET_TABLES` (antes de `"users"`).
  - *Nota:* No `resetApplicationData` ou `seed`, garantir consistência nos testes de `database-maintenance.test.ts`.

---

## 2. Regras de Domínio e Repositórios (`backend/src/modules/auth/`)

### 2.1. Constantes (`domain/constants/auth.constants.ts`)
- `INVITE_ONLY_SETTING_KEY = "invite_only_enabled"`
- `ACCESS_INVITE_TTL_HOURS = 24`
- `ACCESS_INVITE_TTL_MS = 24 * 60 * 60 * 1000`

### 2.2. Contrato de Acesso por Convite (`domain/interfaces/access-invite-repository.interface.ts`)
```ts
export interface AccessInviteRecord {
  id: string;
  email: string;
  status: AccessInviteStatus;
  invitedByUserId: string | null;
  usedByUserId: string | null;
  expiresAt: Date;
  usedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IAccessInviteRepository {
  isInviteOnlyEnabled(): Promise<boolean>;
  findLatestPendingByEmail(email: string): Promise<AccessInviteRecord | null>;
  replacePendingInvite(input: {
    id: string;
    email: string;
    invitedByUserId: string;
    expiresAt: Date;
    now: Date;
  }): Promise<AccessInviteRecord>;
  markRevoked(inviteId: string, revokedAt: Date): Promise<void>;
  markUsedByEmail(email: string, usedByUserId: string, usedAt: Date): Promise<number>;
}
```
- `isInviteOnlyEnabled()`: consulta `system_settings` por `key = 'invite_only_enabled'` e retorna `row?.value.trim().toLowerCase() === "true"`.
- `replacePendingInvite`: dentro de transação, marca qualquer convite `PENDING` anterior daquele `email` como `REVOKED` (`revokedAt = now`) e cria o novo registro `PENDING` com `expiresAt = now + 24h`.

### 2.3. Validação Centralizada no `AuthService`
Criar método `assertEmailAllowedForRegistration(normalizedEmail: string, now: Date = new Date()): Promise<void>`:
1. Se `accessInviteRepository` não estiver configurado (compatibilidade com testes unitários legados) ou `!(await isInviteOnlyEnabled())`, retorna sem bloquear.
2. Busca `pending = await findLatestPendingByEmail(normalizedEmail)`.
3. Se `!pending`:
   - Lança `AppError` `403 FORBIDDEN`:
     - `message`: `"Acesso restrito apenas a convidados neste momento."`
     - `details`: `{ reason: "INVITE_ONLY" }`
4. Se `pending.expiresAt <= now`:
   - Lança `AppError` `403 FORBIDDEN`:
     - `message`: `"Seu convite expirou após 24 horas. Solicite um novo convite para acessar o Minha Carteira."`
     - `details`: `{ reason: "INVITE_EXPIRED" }`
5. Caso contrário (`pending.status === PENDING && pending.expiresAt > now`), permite prosseguir.

**Pontos onde `assertEmailAllowedForRegistration` é chamado:**
- `AuthService.identifyEmail`: somente quando `!existingUser` (usuários já cadastrados seguem normalmente).
- `AuthService.requestMfa`: somente quando `!existingUser`.
- `AuthService.validateMfa`: no ramo de onboarding (`!existingUser`) antes de emitir o cookie/token de onboarding.
- `POST /api/v1/auth/register` (via método `AuthService.registerWithInviteGuard` ou validação antes + consumo de convite após `userService.registerUser`):
  - Valida `assertEmailAllowedForRegistration(normalizedEmail)` antes de criar o usuário (se já existir usuário, `registerUser` devolve `409` normalmente);
  - Após criar o usuário com sucesso, chama `accessInviteRepository.markUsedByEmail(user.email, user.id, new Date())` (tanto com flag ativa quanto desativada, para limpar convites pendentes já utilizados).

### 2.4. Criação e Envio de Convite (`AuthService.sendAccessInvite`)
- Assinatura: `sendAccessInvite(input: { actorUserId: string; email: string }): Promise<SendAccessInviteOutput>`
- Fluxo:
  1. Verifica `actor = await userService.findActiveUserById(input.actorUserId)` e exige `actor && actor.role === UserRoles.ADMIN` (senão `403 Forbidden`: *"Apenas administradores podem enviar convites de acesso."*).
  2. Normaliza `normalizedEmail = input.email.trim().toLowerCase()`.
  3. Verifica `existingUser = await userService.findAuthStatusByEmail(normalizedEmail)`; se existir, lança `409 Conflict` (*"Este e-mail já possui uma conta cadastrada."*).
  4. Cria/substitui o convite `PENDING` com `expiresAt = new Date(now.getTime() + ACCESS_INVITE_TTL_MS)` via `replacePendingInvite`.
  5. Monta `loginUrl = new URL("/login", dependencies.frontendUrl)` com `loginUrl.searchParams.set("email", normalizedEmail)`.
  6. Chama `dependencies.emailProvider.sendAccessInvite({ email: normalizedEmail, loginUrl: loginUrl.toString(), expiresInHours: 24 })`.
  7. Se o envio falhar: chama `markRevoked(invite.id, new Date())` em `try/catch`, loga o erro e relança o `AppError` (`502`).
  8. Loga evento estruturado `auth.access-invite.sent` (sem expor e-mail em claro no campo de contexto sensível, mantendo padrão do sanitizer) e retorna `{ id, email, status, expiresAt, createdAt }`.

---

## 3. E-mail de Convite (`ResendEmailProvider` + `AuthEmailTemplates`)

- Adicionar `AccessInviteEmail` em `auth-emails.interfaces.ts`:
  ```ts
  export interface AccessInviteEmail {
    email: string;
    loginUrl: string;
    expiresInHours: number;
  }
  ```
- Adicionar `sendAccessInvite(input: AccessInviteEmail): Promise<void>` em `EmailProvider` e `ResendEmailProvider`:
  - Assunto: `"Você foi convidado para o Minha Carteira"`
- Criar template HTML `backend/src/shared/infrastructure/providers/email/templates/access-invite.html` no mesmo layout visual dos demais e-mails (`layout.html` + logo inline):
  - Mensagem de boas-vindas ao acesso exclusivo do Minha Carteira;
  - Botão principal CTA `"Acessar Minha Carteira"` apontando para `{{LOGIN_URL}}` (que abre `/login?email=...` com o e-mail já preenchido);
  - Aviso em destaque: **"Este convite é válido por 24 horas."** (usando `{{EXPIRES_IN_HOURS}}`);
  - Fallback em texto puro com o link e a validade de 24 horas.

---

## 4. Rota HTTP e OpenAPI 3.1

- **`POST /api/v1/auth/invites`** em `auth.routes.ts`:
  - Middlewares: `authenticate`, `validateCsrf`.
  - Schema Zod `.strict()` (`createAccessInviteSchema`): `{ email: z.string().trim().email("Informe um e-mail válido.").max(255) }`.
  - Resposta `201 Created` (`sendCreated`).
- **Propagação estruturada de `403` em `auth.routes.ts`:**
  - Generalizar o helper `isAccountAccessRestrictedAppError(error)` para propagar `{ status: 403, code: "FORBIDDEN", message, details }` quando `details.reason` for `"ACCOUNT_INACTIVE"`, `"INVITE_ONLY"` ou `"INVITE_EXPIRED"` nas rotas `/identify`, `/mfa/request`, `/mfa/validate` e `/register`, preservando `serializeError` restritivo globalmente para todos os demais erros.
- **OpenAPI 3.1 (`backend/src/shared/presentation/docs/paths/auth.paths.ts`):**
  - Documentar `POST /api/v1/auth/invites` (tag `Auth`, `cookieAuth` + `csrfHeader`, body `{ email }`, respostas `201`, `400`, `401`, `403`, `409`, `502`);
  - Atualizar descrições de `403` em `/identify`, `/mfa/request`, `/mfa/validate` e `/register` e atualizar contagem em `test/docs/swagger.routes.test.ts`.

---

## 5. Plano de Testes (Backend)

1. **`test/auth/invite-only-access.test.ts`:**
   - Flag `invite_only_enabled = false`: novos e-mails seguem normalmente em `identify`, `mfa/request` e `register`.
   - Flag `invite_only_enabled = true`:
     - Usuário já cadastrado (`ACTIVE`) faz `identify`, `login` e `mfa` normalmente;
     - E-mail não convidado recebe `403` com `details.reason === "INVITE_ONLY"` em `identify`, `mfa/request`, `mfa/validate` (onboarding) e `register` (inclusive em `NODE_ENV=production`);
     - E-mail com convite expirado (>24h) recebe `403` com `details.reason === "INVITE_EXPIRED"`;
     - E-mail com convite `PENDING` válido passa em `identify` → `mfa` → `register` e tem o convite marcado como `USED` (`usedByUserId` preenchido);
     - `POST /api/v1/auth/invites`: rejeita usuário não-admin (`403`), rejeita e-mail já cadastrado (`409`), cria convite válido por 24h, revoga pendente anterior no reenvio, envia e-mail com `/login?email=...` e texto de 24h, e revoga o convite se o Resend falhar (`502`).
2. **Testes existentes:**
   - `test/auth/resend-email.provider.test.ts` (cobertura de `sendAccessInvite`);
   - `test/prisma/database-maintenance.test.ts` (novas tabelas `access_invites` e `system_settings`);
   - `test/docs/swagger.routes.test.ts` (integridade OpenAPI + nova rota).
