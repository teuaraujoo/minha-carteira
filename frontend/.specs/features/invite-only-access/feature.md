# Feature Frontend — Fluxo de Acesso para Convidados (`/login` e `/register`)

> **Status da spec:** Pronta para revisão e aprovação antes da implementação.
> **Branch:** `feat/invite-only-access`

## 1. Objetivo

Adaptar exclusivamente as telas públicas de acesso (`/login` e `/register`) para suportar o modo somente convidados de lançamento:
1. Pré-preencher automaticamente o campo de e-mail em `/login` quando o usuário abrir o link vindo do e-mail de convite (`/login?email=...`), deixando-o apenas clicar no botão para continuar;
2. Exibir uma mensagem clara e bem destacada quando o backend responder `403` por acesso restrito a convidados (`INVITE_ONLY`) ou convite expirado (`INVITE_EXPIRED`), sem confundir com o fluxo de conta inativa (`ACCOUNT_INACTIVE`).

Não há tela de administração no frontend nesta entrega (a gestão visual de convites e flags será construída futuramente no módulo de administrador).

---

## 2. Comportamento Esperado

### 2.1. Pré-preenchimento de e-mail via link de convite (`/login?email=...`)
- Ao acessar `/login?email=usuario%40exemplo.com`:
  - O formulário de login já inicia com o campo de e-mail preenchido com `usuario@exemplo.com` (sanitizado com trim e limite razoável de tamanho, apenas se parecer um valor textual válido);
  - Não dispara envio automático em `useEffect` (preserva segurança contra pré-carregamento de links e mantém controle explícito do usuário: basta apertar o botão principal **Continuar**).
  - Se o usuário alterar o e-mail manualmente ou voltar da etapa de senha, o formulário funciona normalmente.

### 2.2. Tratamento de erro `403` (`INVITE_ONLY` e `INVITE_EXPIRED`) em `/login` e `/register`
- Em `/login` (`SmokeLogin`):
  - Ao receber `ApiClientError` `403` em `POST /api/v1/auth/identify`:
    - Se `details.reason === "ACCOUNT_INACTIVE"` → mantém redirecionamento atual para `/reactivate-account`;
    - Se `details.reason === "INVITE_ONLY"` → exibe aviso visual destacado (título **"Apenas convidados"** + mensagem amigável retornada pelo backend, ex.: *"Acesso restrito apenas a convidados neste momento."*), permanecendo na etapa de e-mail para o usuário poder tentar outro e-mail se desejar;
    - Se `details.reason === "INVITE_EXPIRED"` → exibe aviso visual destacado (título **"Convite expirado"** + mensagem amigável informando que o convite venceu após 24 horas e orientando a solicitar um novo convite).
- Em `/register` (`SmokeRegister`):
  - Se o envio do cadastro receber `403` com `INVITE_ONLY` ou `INVITE_EXPIRED` (por exemplo, se o convite venceu enquanto o usuário preenchia o formulário), exibe a mensagem de erro clara no formulário sem redirecionar indevidamente.

---

## 3. Critérios de Aceite

- [ ] `/login?email=pessoa%40exemplo.com` abre com o campo de e-mail pré-preenchido pronto para clicar em continuar (sem submit automático).
- [ ] Resposta `403` com `reason: "INVITE_ONLY"` exibe aviso claro `"Apenas convidados"` no `/login` (sem acionar o fluxo de conta inativa).
- [ ] Resposta `403` com `reason: "INVITE_EXPIRED"` exibe aviso claro `"Convite expirado"` no `/login`.
- [ ] Resposta `403` `INVITE_ONLY` / `INVITE_EXPIRED` em `/register` exibe a mensagem amigável claramente.
- [ ] `yarn next typegen`, `yarn tsc --noEmit`, `yarn lint` e `yarn build` passando com zero erros.
