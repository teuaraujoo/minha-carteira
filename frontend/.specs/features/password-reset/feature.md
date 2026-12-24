# Feature (Frontend): Redefinição de Senha

## Objetivo
Disponibilizar no frontend o fluxo completo de recuperação e redefinição de senha conectado aos endpoints já existentes no backend (`POST /api/v1/auth/password-reset` e `POST /api/v1/auth/password-reset/confirm`), mantendo a identidade visual das telas de autenticação (`AuthSmokeShell`).

## Requisitos Funcionais

### RF-01 — Acesso e Roteamento Público
- Liberar `/forgot-password` e `/reset-password` em `frontend/proxy.ts` (`PUBLIC_ROUTES`) para que usuários anônimos (ou acessando o link de e-mail diretamente) não sejam redirecionados pelo proxy.
- Adicionar `/api/v1/auth/password-reset` e `/api/v1/auth/password-reset/confirm` em `AUTH_PUBLIC_PATHS` e incluir `/forgot-password` e `/reset-password` em `redirectToLoginIfProtectedRoute()` no `api-client.ts`.

### RF-02 — Solicitação de Recuperação de Senha (`/forgot-password`)
- Exibir link **"Esqueci minha senha"** na etapa de senha da tela de login (`/login`), levando o e-mail já preenchido via query string (`/forgot-password?email=...`), além de acesso discreto na etapa de e-mail.
- Página `/forgot-password` com formulário validado (`email` válido obrigatório) chamando `authService.requestPasswordReset({ email })`.
- Em sucesso (`202 Accepted`), exibir a mensagem neutra retornada pela API sem revelar se o e-mail existe, informando a validade de 15 minutos do link, permitindo enviar novamente ou voltar ao `/login`.

### RF-03 — Confirmação de Nova Senha (`/reset-password?token=...`)
- Página `/reset-password` lê `token` da query string (`{challengeId}.{secret}`, mesmo formato gerado pelo backend).
- Quando o token estiver ausente ou malformado (sem `.`), exibir estado de link inválido com atalho direto para `/forgot-password`.
- Formulário com **Nova senha** (mínimo 8 caracteres) e **Confirmar nova senha** (igual à nova senha), ambos com botão para exibir/ocultar senha, chamando `authService.confirmPasswordReset({ token, password, passwordConfirmation })`.
- Em erro da API (ex.: token expirado ou já utilizado), exibir o erro com atalho para solicitar um novo link em `/forgot-password`.
- Em sucesso (`204 No Content`), exibir confirmação informando que a senha foi redefinida e que sessões anteriores foram encerradas, com botão para retornar ao `/login`.

## Critérios de Aceite
- [ ] `authService.requestPasswordReset` e `authService.confirmPasswordReset` implementados com `skipAuthRefresh: true`.
- [ ] `/forgot-password` e `/reset-password` acessíveis sem autenticação via `proxy.ts`.
- [ ] Link `"Esqueci minha senha"` integrado no `/login` pré-preenchendo o e-mail.
- [ ] `yarn lint`, `yarn tsc --noEmit` e `yarn build` passam sem erros nem warnings.
