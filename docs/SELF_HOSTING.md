# Guia de Self-Hosting e Deploy — Minha Carteira

Este guia mostra como hospedar sua própria instância completa do **Minha Carteira** em produção ou em servidor próprio. A arquitetura de referência usada na instância oficial combina **PostgreSQL (Neon)**, **Backend (Render)**, **Frontend (Vercel)**, **Cloudflare R2** e **Resend**, mas você pode substituir qualquer camada por infraestrutura equivalente (Docker, VPS, AWS S3, SMTP/Resend, etc.).

---

## 1. Pré-requisitos de infraestrutura

| Componente | Obrigatório? | Observação |
| :--- | :--- | :--- |
| **Node.js 22+ e Yarn 4** | Sim | Ative via `corepack enable`. |
| **PostgreSQL 16+** | Sim | Qualquer instância PostgreSQL compatível com Prisma 7 (ex.: Neon, Supabase, RDS ou Docker local). |
| **Resend** | Sim | Usado para enviar códigos MFA, redefinição de senha, convites e reativação de conta. |
| **Cloudflare R2 (ou S3)** | Sim (para foto de perfil) | Armazenamento de avatares via URLs assinadas. |
| **Google Cloud OAuth 2.0** | Opcional | Necessário apenas se você quiser habilitar o botão *"Entrar com Google"*. |

---

## 2. Variáveis de ambiente

### Backend (`backend/.env`)

Consulte o modelo completo em [`backend/.env.example`](../backend/.env.example).

| Variável | Obrigatória | Descrição |
| :--- | :---: | :--- |
| `PORT` | Sim | Porta HTTP do servidor Express (ex.: `8080` ou a porta injetada pelo Render). |
| `NODE_ENV` | Sim | `development`, `staging` ou `production` (em `production`, o Swagger `/api/docs` retorna `404` e o MFA gera códigos aleatórios reais). |
| `DATABASE_URL` | Sim | String de conexão PostgreSQL única do ambiente. |
| `JWT_SECRET` | Sim | Chave secreta forte (mínimo recomendado: 32+ bytes aleatórios) para assinatura HS256 dos tokens de sessão, onboarding e estado OAuth. |
| `JWT_ISSUER` | Não | Emissor dos tokens JWT (padrão: `minha-carteira-api`). |
| `BCRYPT_SALT_ROUNDS` | Não | Custo do hash bcrypt (padrão: `12`). |
| `FRONTEND_URL` | Sim | **Exatamente uma URL HTTPS** do frontend principal (ex.: `https://minhacart.vercel.app`), **sem vírgula**. Usada para montar links de e-mail e redirecionamentos OAuth. |
| `FRONTEND_ORIGINS` | Sim | Origens permitidas para CORS/CSRF, separadas por vírgula se houver mais de uma (ex.: `https://minhacart.vercel.app`). |
| `RESEND_API_KEY` | Sim | Chave de API do Resend. |
| `RESEND_FROM_EMAIL` | Sim | Remetente verificado no Resend (ex.: `Minha Carteira <no-reply@seudominio.com>`). |
| `CLOUDFLARE_R2_BUCKET_NAME` | Sim | Nome do bucket R2/S3 para fotos de perfil. |
| `CLOUDFLARE_R2_ACCESS_KEY_ID` | Sim | Access Key ID do bucket R2/S3. |
| `CLOUDFLARE_R2_SECRET_ID` | Sim | Secret Access Key do bucket R2/S3. |
| `CLOUDFLARE_R2_ENDPOINT` | Sim | Endpoint S3 do Cloudflare R2 (`https://<account-id>.r2.cloudflarestorage.com`). |
| `GOOGLE_OAUTH_CLIENT_ID` | Não | Client ID criado no Google Cloud Console (Google Auth Platform). |
| `GOOGLE_OAUTH_CLIENT_SECRET` | Não | Client Secret do aplicativo OAuth no Google Cloud. |
| `GOOGLE_OAUTH_REDIRECT_URI` | Não | URL de callback apontando para o **domínio do frontend** (ex.: `https://minhacart.vercel.app/api/v1/auth/oauth/google/callback`). |

> **Atenção:** nunca coloque múltiplas URLs separadas por vírgula em `FRONTEND_URL` — use `FRONTEND_ORIGINS` para listas de origens.

### Frontend (`frontend/.env`)

Consulte o modelo em [`frontend/.env.example`](../frontend/.env.example).

| Variável | Obrigatória | Descrição |
| :--- | :---: | :--- |
| `BACKEND_INTERNAL_URL` | Sim | URL base da API backend usada pelo proxy same-origin do Next.js (ex.: `https://sua-api.onrender.com`). |
| `NEXT_PUBLIC_API_URL` | Recomendada | URL pública da API usada como fallback quando `BACKEND_INTERNAL_URL` não estiver definida. |

---

## 3. Configurando o Login com Google (opcional)

1. Acesse o **Google Cloud Console → Google Auth Platform** e crie um aplicativo OAuth do tipo **Aplicativo da Web**.
2. Em **URIs de redirecionamento autorizados**, cadastre a URL de callback passando pelo domínio do **frontend**:
   - Local: `http://localhost:3000/api/v1/auth/oauth/google/callback`
   - Produção: `https://seu-dominio-frontend/api/v1/auth/oauth/google/callback`
3. Preencha `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` e `GOOGLE_OAUTH_REDIRECT_URI` nas variáveis do backend.
4. Quando o modo **somente convidados (`invite_only_enabled`)** estiver ativo no banco, o botão *"Entrar com Google"* é automaticamente ocultado na tela de login.

---

## 4. Deploy de referência (Neon + Render + Vercel)

### Passo 1 — Banco de dados e migrations
Aplique as migrations versionadas contra o banco PostgreSQL antes de subir a nova versão da API:

```bash
cd backend
yarn prisma:generate
yarn prisma:apply
```

### Passo 2 — Backend no Render
- **Root Directory:** `backend`
- **Build Command:** `corepack yarn install --immutable && corepack yarn prisma:generate`
- **Start Command:** `corepack yarn start`
- **Health Check Path:** `/health`
- **Reduzindo cold start no plano gratuito:** configure um ping externo leve (ex.: `cron-job.org`) chamando `GET https://<sua-api>.onrender.com/health` a cada 10 minutos no horário de uso (por exemplo, `*/10 6-20 * * *` em `America/Sao_Paulo`).

### Passo 3 — Frontend na Vercel
- **Root Directory:** `frontend`
- **Framework Preset:** Next.js
- Configure `BACKEND_INTERNAL_URL` e `NEXT_PUBLIC_API_URL` apontando para a URL HTTPS do seu backend no Render.
- Garanta que o domínio publicado na Vercel esteja exatamente igual em `FRONTEND_URL` e incluído em `FRONTEND_ORIGINS` no backend.

---

## 5. Acesso somente para convidados e primeiro administrador

- O controle do modo somente para convidados vive na tabela `system_settings` (`key = 'invite_only_enabled'`, valor `'true'` ou `'false'`) e pode ser alternado em tempo real pelo painel `/admin/invites` sem precisar reiniciar o servidor.
- Para promover uma conta existente a administrador na sua instância própria, atualize `role = 'ADMIN'` na tabela `users` do PostgreSQL.

---

## 6. Checklist rápido pós-deploy

1. `GET https://<sua-api>/health` retorna `200 OK`.
2. Acesso a `https://<seu-frontend>/login` carrega sem erros de CORS e `GET /api/v1/auth/csrf` grava o cookie `__Secure-mc_csrf`.
3. Login + MFA (ou Google OAuth) conclui e redireciona para `/` com os cookies `__Secure-mc_access` e `__Secure-mc_refresh` ativos.
4. Em `NODE_ENV=production`, `GET /api/docs` retorna `404`.
