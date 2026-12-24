# Feature: Tela de Configurações, Desativação de Conta e Fluxo de Reativação — Frontend

## 1. Contexto e Objetivo

Atualmente as rotas `/settings` e `/profile` são apenas placeholders sem funcionalidade, e o frontend ainda não oferece meios para o usuário gerenciar seus dados, alterar foto de perfil, desativar a própria conta ou reativar uma conta desativada.

Esta entrega:
1. Consolida toda a gestão do usuário na nova tela **Configurações (`/settings`)**;
2. Remove a tela **Perfil (`/profile`)** e suas referências de navegação;
3. Implementa a **desativação de conta** com confirmação explícita por palavra-chave (`DESATIVAR`);
4. Implementa o fluxo completo de **Conta Desativada e Reativação por e-mail** integrado ao login (`/login` → `/reactivate-account` → confirmação por link com token).

## 2. Requisitos Funcionais

### RF-01 — Remoção da rota `/profile` e consolidação em `/settings`
- Excluir a página `frontend/app/profile/page.tsx`.
- Remover `"/profile": "Perfil"` de `pageTitles` e o link `"Meu Perfil"` do menu suspenso do avatar em `frontend/components/app-shell.tsx`, mantendo apenas `"Configurações"` (`/settings`) e `"Sair"`.
- Quando `currentUser.profileImage?.url` estiver disponível, exibir a foto do usuário no botão de avatar do cabeçalho do `AppShell` (com fallback automático para o ícone padrão caso falhe o carregamento).
- Permitir sincronização do perfil atualizado no `AppShell` quando o usuário alterar nome ou foto em `/settings` (via evento customizado no `window`, ex.: `"mc:user-profile-updated"`).

### RF-02 — Tela de Configurações (`/settings`)
A página `/settings` deve carregar os dados atuais via `GET /api/v1/users/me` (exibindo skeleton durante o carregamento e estado de erro com retry em caso de falha) e apresentar as seguintes seções:

1. **Foto de perfil (Avatar):**
   - Exibe a foto atual (`profileImage.url`) ou iniciais do nome em avatar circular.
   - Permite selecionar imagem local (`accept="image/jpeg,image/png,image/webp"`), validando no cliente tipo permitido (`JPEG`, `PNG`, `WebP`) e tamanho máximo de **10 MiB** antes do envio.
   - Envia via `POST /api/v1/users/me/profile-image` (`multipart/form-data`, campo `profileImage`), exibe estado de envio, feedback em toast e atualiza a foto na tela e no cabeçalho.

2. **Dados pessoais:**
   - Exibe campos editáveis:
     - **Nome completo** (obrigatório, mínimo 5 caracteres);
     - **Telefone celular** (obrigatório, formato brasileiro com máscara amigável de exibição/edição e normalização para `+55DD9XXXXXXXX` antes de enviar ao backend).
   - Exibe informações somente leitura da conta:
     - **Nome de usuário** (`@username`);
     - **E-mail**;
     - **Status da conta** (badge `Ativa`);
     - **Membro desde** (data formatada em `pt-BR`, quando `createdAt` disponível).
   - Salva alterações via `PATCH /api/v1/users/me`, enviando apenas campos alterados (`name` e/ou `phone`), desabilitando o botão quando não houver alterações válidas e exibindo mensagens claras do backend (incluindo `409 Conflict` para telefone já em uso).

3. **Aparência (Preferências):**
   - Permite alternar explicitamente entre **Tema Claro** e **Tema Escuro**, persistindo em `mc-theme` e sincronizando imediatamente com `document.documentElement` e com o `ThemeToggle` do cabeçalho.

4. **Segurança e Acesso:**
   - Ação **"Enviar link para redefinir senha"**: aciona `POST /api/v1/auth/password-reset` com o e-mail do usuário autenticado, exibindo confirmação via toast e texto informativo.
   - Ação **"Sair da conta"**: aciona `POST /api/v1/auth/logout`, limpa cache CSRF e redireciona para `/login`.

5. **Zona de Perigo — Desativar conta:**
   - Cartão destacado em vermelho/destrutivo explicando claramente:
     - todas as sessões ativas serão encerradas imediatamente;
     - o acesso à plataforma ficará bloqueado enquanto a conta estiver inativa;
     - os dados financeiros permanecem preservados e a conta pode ser reativada futuramente por e-mail.
   - Botão **"Desativar conta"** abre modal de confirmação (`DeactivateAccountDialog`) que exige:
     - leitura do aviso de impacto;
     - digitação exata da palavra **`DESATIVAR`** (case-insensitive no trim ou exatamente `DESATIVAR` — padronizar comparação após `.trim().toUpperCase() === "DESATIVAR"` com instrução explícita para digitar `DESATIVAR`);
     - botão destrutivo **"Confirmar desativação"** habilitado somente quando a palavra corresponder e não estiver enviando.
   - Ao confirmar: chama `POST /api/v1/users/me/deactivate`, limpa cache CSRF (`clearCsrfTokenCache()`), exibe toast informativo e redireciona com `window.location.replace("/login")` (ou `router.replace("/login")` após cookies limpos pelo backend).

### RF-03 — Integração no Login para Conta Desativada (`/login`)
- Quando o usuário informar o e-mail no `/login` e `POST /api/v1/auth/identify` retornar `403` indicando conta inativa (`details.reason === "ACCOUNT_INACTIVE"` ou mensagem contendo `"inativa"`):
  - Redirecionar automaticamente para `/reactivate-account`, passando `email` (e `deactivatedAt`, quando presente em `details.inactivatedAt`) via `sessionStorage` ou query params seguros (ex.: `/reactivate-account?email=...&deactivatedAt=...` — validando `deactivatedAt` como data ISO válida ao exibir).

### RF-04 — Tela de Conta Desativada e Reativação (`/reactivate-account`)
A rota `/reactivate-account` deve ser **pública** (sem exigir sessão autenticada) e seguir o mesmo padrão visual e tema claro/escuro de `/login`, `/forgot-password` e `/reset-password` (`AuthSmokeShell`):

1. **Modo A — Sem `?token=...` (Conta desativada / Solicitar reativação):**
   - **Quando vinda do login (com e-mail pré-preenchido e/ou `deactivatedAt` válido):**
     - Exibe destaque visual explicando claramente que a conta foi **desativada**;
     - Quando `deactivatedAt` estiver presente e for uma data válida, exibe exatamente **quando a conta foi desativada** (data e hora formatadas em `pt-BR`, ex.: `"Desativada em 24/12/2026 às 18:30"`);
     - Explica que os dados continuam preservados e que o usuário pode reativar a conta recebendo um link de confirmação válido por 15 minutos no seu e-mail.
   - Exibe campo de e-mail (pré-preenchido se veio via query param `?email=...`, editável caso deseje corrigir) e botão principal **"Enviar link de reativação"**.
   - Ao enviar: chama `POST /api/v1/auth/account-reactivation` (`skipAuthRefresh: true`) e muda para estado de sucesso exibindo a mensagem neutra de envio, instrução para verificar caixa de entrada/spam, botão **"Reenviar link"** e link **"Voltar para o login"**.

2. **Modo B — Com `?token={challengeId}.{secret}` (Confirmação via link do e-mail):**
   - Valida formato plausível do token (`2` segmentos não vazios separados por `.`).
   - Se o token for malformado: exibe alerta de link inválido e botão para solicitar novo link (`/reactivate-account`).
   - Se o token tiver formato válido: exibe explicação breve e botão explícito **"Confirmar reativação da conta"** (não disparar `POST` automaticamente no `useEffect`, prevenindo consumo involuntário por scanners de links de e-mail).
   - Ao clicar: chama `POST /api/v1/auth/account-reactivation/confirm` (`skipAuthRefresh: true`).
   - **Sucesso (`204`):** exibe mensagem de conta reativada com sucesso informando que o usuário já pode acessar normalmente e botão principal **"Ir para o login"** (`/login`).
   - **Erro (`400` / token expirado ou usado / erro de rede):** exibe a mensagem de erro retornada e atalho direto **"Solicitar novo link de reativação"** (`/reactivate-account`).

### RF-05 — Infraestrutura HTTP e Proxy
- Em `frontend/proxy.ts`: adicionar `"/reactivate-account"` em `PUBLIC_ROUTES`.
- Em `frontend/services/api-client.ts`:
  - Adicionar `"/api/v1/auth/account-reactivation"` e `"/api/v1/auth/account-reactivation/confirm"` em `AUTH_PUBLIC_PATHS`;
  - Permitir `currentPath === "/reactivate-account"` em `redirectToLoginIfProtectedRoute()`;
  - Suportar `body instanceof FormData` em `apiRequest` sem forçar `Content-Type: application/json` nem aplicar `JSON.stringify`, mantendo `credentials: "include"`, `x-csrf-token` e renovação `401`.
- Em `frontend/services/users.service.ts`:
  - Tipar `createdAt`, `updatedAt`, `inactivatedAt` em `UserProfileDto`;
  - Adicionar `updateMe(payload: { name?: string; phone?: string })`, `uploadProfileImage(file: File)` e `deactivateMe()`.
- Em `frontend/services/auth.service.ts`:
  - Adicionar `requestAccountReactivation(payload: { email: string })` e `confirmAccountReactivation(payload: { token: string })`.

## 3. Requisitos Não Funcionais

- Responsividade completa (mobile e desktop) e suporte total a tema claro e escuro.
- Acessibilidade: labels associados (`htmlFor`), `role="alert"` / `role="status"`, foco visível, estados `disabled` e feedback claro em botões.
- Avatar remoto (`profileImage.url`) deve ser renderizado com elemento `<img>` padrão + `referrerPolicy="no-referrer"` + fallback para iniciais/ícone (não usar `next/image` para URLs pré-assinadas externas).
- Nenhuma dependência externa nova necessária.

## 4. Critérios de Aceitação

1. A rota `/profile` não existe mais e o menu do usuário no `AppShell` exibe apenas **Configurações** e **Sair**.
2. Em `/settings`, o usuário visualiza seus dados, consegue atualizar foto de perfil, editar nome e telefone, alternar tema claro/escuro, disparar link de redefinição de senha, encerrar sessão e desativar a conta mediante digitação da palavra `DESATIVAR`.
3. Ao confirmar a desativação em `/settings`, o usuário é redirecionado para `/login` sem loop de redirecionamento.
4. Ao digitar o e-mail de uma conta desativada em `/login`, o usuário é direcionado para `/reactivate-account` visualizando a explicação de conta desativada, a data/hora de desativação e o botão para enviar o link de reativação por e-mail.
5. Ao abrir `/reactivate-account?token={challengeId}.{secret}` e clicar em **"Confirmar reativação da conta"**, a conta é reativada e o usuário consegue retornar ao `/login` e acessar novamente.
6. `yarn lint`, `yarn tsc --noEmit` e `yarn build` passam com exit code `0`.
