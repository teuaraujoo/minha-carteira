# Requirements — Frontend Login Social com Google OAuth

## 1. Requisitos Funcionais (EARS)
- **RF-FE-01 (Botão Google em `/login` sem alteração visual):** O botão `Entrar com Google` (`ProviderButton`) já existente em `frontend/components/ui/smoke-login.tsx` SHALL manter exatamente sua aparência, ícone, espaçamento e layout atuais, conectando apenas o clique ao redirecionamento para `/api/v1/auth/oauth/google/start`.
- **RF-FE-02 (Erros e restrições no retorno de `/login`):** WHEN o callback OAuth redirecionar para `/login` com querystring (`oauthError` ou `reason=INVITE_ONLY|INVITE_EXPIRED|ACCOUNT_SUSPENDED_BY_ADMIN`), `SmokeLogin` SHALL exibir feedback claro em português brasileiro (usando o bloco de erro ou o card de restrição de acesso já existente) e limpar o estado de carregamento.
- **RF-FE-03 (Identificação de conta somente Google em `/login`):** WHEN `POST /api/v1/auth/identify` retornar `isRegistered: true` e `hasPassword: false`, `SmokeLogin` SHALL informar ao usuário que aquela conta utiliza login com Google (orientando a clicar em "Entrar com Google" ou definir uma senha em "Esqueci minha senha") em vez de avançar para o campo de senha.
- **RF-FE-04 (Cadastro simplificado em `/register` para onboarding Google):** WHEN `GET /api/v1/auth/onboarding` retornar `active: true` e `oauthProvider: "GOOGLE"`, `SmokeRegister` SHALL:
  - Pré-preencher o campo `name` com `suggestedName` (quando disponível, editável pelo usuário) e usar o `email` verificado;
  - Exibir indicação discreta de que o cadastro está vinculado ao Google;
  - Ocultar a etapa 2 de criação de senha, transformando a ação final da etapa 1 em **"Concluir cadastro"**;
  - Enviar `POST /api/v1/auth/register` **sem** `password`, invalidar/limpar caches de autenticação e redirecionar para `/`.
- **RF-FE-05 (Exibição em `/settings`):** Na seção *Segurança e Acesso* de `frontend/components/settings/settings-view.tsx`:
  - WHEN `profile.authProviders` incluir `"GOOGLE"`, exibir um selo discreto indicando `"Conectado com Google"`.
  - WHEN `profile.hasPassword === false`, exibir o rótulo `"Enviar link para definir senha"` no botão de senha.
- **RF-FE-06 (Proxy e Serviços):** Garantir que `/api/v1/auth/oauth/*` passe pelo proxy same-origin normalmente e atualizar tipagens em `frontend/services/auth.service.ts` e `frontend/services/users.service.ts`.
