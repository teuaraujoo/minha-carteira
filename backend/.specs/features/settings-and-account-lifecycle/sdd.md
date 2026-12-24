# SDD — Ajustes de Ciclo de Vida da Conta (Desativação e Reativação) — Backend

## 1. Arquivos Afetados

1. `backend/src/modules/users/presentation/controllers/users.controller.ts`
   - Importar `clearAuthenticationCookies` de `../../../auth/presentation/security/auth-cookies.js`.
   - Em `deactivateMyAccount`, chamar `clearAuthenticationCookies(response)` imediatamente após `await this.userService.deactivateMyAccount(userId)` e antes de `sendNoContent(response)`.

2. `backend/src/modules/users/domain/interfaces/users.interfaces.ts`
   - Ampliar `UserAuthEmailStatus` para incluir `inactivatedAt: Date | null`:
     ```ts
     export interface UserAuthEmailStatus {
       id: string;
       email: string;
       status: UserStatus;
       inactivatedAt: Date | null;
     }
     ```

3. `backend/src/modules/users/application/services/users.service.ts`
   - Em `findAuthStatusByEmail(email: string)`, retornar `{ id: user.id, email: user.email, status: user.status, inactivatedAt: user.inactivatedAt }`.

4. `backend/src/modules/auth/application/services/auth.service.ts` e `backend/src/modules/auth/presentation/routes/auth.routes.ts`
   - Em `AuthService.identifyEmail(input: IdentifyEmailInput)`, ao lançar o `AppError` `403` para `existingUser.status !== UserStatus.ACTIVE`, incluir `details`:
     ```ts
     throw new AppError({
       status: 403,
       code: ErrorCode.FORBIDDEN,
       message: "Sua conta está inativa. Reative-a para continuar.",
       details: {
         reason: "ACCOUNT_INACTIVE",
         inactivatedAt: existingUser.inactivatedAt ? existingUser.inactivatedAt.toISOString() : null,
       },
     });
     ```
   - Como `serializeError` (`backend/src/shared/presentation/http/error-response.ts`) omite `code` e `details` fora de `development`/`test` por segurança global, na rota `POST /identify` em `auth.routes.ts` interceptar especificamente o `AppError` `403` cujo `details` possua `reason === "ACCOUNT_INACTIVE"` e responder diretamente `403` com `{ status: 403, code: ErrorCode.FORBIDDEN, message: error.message, details: { reason: "ACCOUNT_INACTIVE", inactivatedAt } }`, preservando `serializeError` intacto para todos os demais erros da API.

5. `backend/src/shared/presentation/docs/paths/auth.paths.ts` e `backend/src/shared/presentation/docs/paths/users.paths.ts`
   - Atualizar a descrição de `POST /api/v1/users/me/deactivate` para mencionar limpeza dos cookies de sessão e `POST /api/v1/auth/identify` para documentar resposta `403` com `reason: "ACCOUNT_INACTIVE"` e `inactivatedAt` quando a conta estiver inativa (garantindo que os testes de Swagger continuem passando com 100%).

6. Testes automatizados:
   - Criar ou atualizar teste focado validando:
     - `UserController.deactivateMyAccount` (ou rota HTTP `POST /api/v1/users/me/deactivate`) limpa cookies HttpOnly de acesso e refresh via `Set-Cookie` ao responder `204`;
     - `AuthService.identifyEmail` retorna `AppError` `403` com `details: { reason: "ACCOUNT_INACTIVE", inactivatedAt: <ISO string | null> }` para contas inativas;
     - `UserService.findAuthStatusByEmail` propaga `inactivatedAt`;
     - `backend/test/docs/swagger.routes.test.ts` segue passando.

## 2. Contrato de Erro (Envelope HTTP)

Resposta `403 Forbidden` em `POST /api/v1/auth/identify` para conta inativa (garantida em `development`, `staging` e `production`):
```json
{
  "status": 403,
  "code": "FORBIDDEN",
  "message": "Sua conta está inativa. Reative-a para continuar.",
  "details": {
    "reason": "ACCOUNT_INACTIVE",
    "inactivatedAt": "2026-12-24T21:00:00.000Z"
  }
}
```

## 3. Verificações Esperadas

- Executar `yarn tsx --test` sobre os testes novos/atualizados de `users`, `auth` e `test/docs/swagger.routes.test.ts`.
- Garantir em teste HTTP que `POST /api/v1/auth/identify` retorna `details.reason === "ACCOUNT_INACTIVE"` e `details.inactivatedAt` mesmo quando `NODE_ENV === "production"`, sem alterar o comportamento restritivo de `serializeError` para outros erros.
