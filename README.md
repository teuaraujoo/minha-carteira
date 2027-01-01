<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="/frontend/public/logo.png">
    <img alt="Símbolo Minha Carteira" src="/frontend/public/logo.png" width="220" height="80">
  </picture>
</p>

<p align="center">
  <strong>Gestão financeira pessoal open-source, clara e privada — no navegador e como PWA instalável no celular.</strong>
</p>

<p align="center">
  <a href="https://minhacart.vercel.app/">
    <img src="https://img.shields.io/badge/App_Online-minhacart.vercel.app-00C7C4?style=flat&logo=vercel&logoColor=012048" alt="App Online">
  </a>
  <a href="https://nextjs.org/">
    <img src="https://img.shields.io/badge/Next.js-16-000000?style=flat&logo=next.js&logoColor=white" alt="Next.js 16">
  </a>
  <a href="https://expressjs.com/">
    <img src="https://img.shields.io/badge/Express-5-000000?style=flat&logo=express&logoColor=white" alt="Express 5">
  </a>
  <a href="https://www.postgresql.org/">
    <img src="https://img.shields.io/badge/PostgreSQL-Prisma_7-4169E1?style=flat&logo=postgresql&logoColor=white" alt="PostgreSQL + Prisma 7">
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/Licença-MIT-015363?style=flat" alt="Licença MIT">
  </a>
</p>

<p align="center">
  <a href="#funcionalidades">Funcionalidades</a> ·
  <a href="#início-rápido">Início rápido</a> ·
  <a href="#documentação">Documentação</a> ·
  <a href="docs/PRIVACY.md">Privacidade</a> ·
  <a href="docs/TERMS.md">Termos de Uso</a> ·
  <a href="CONTRIBUTING.md">Contribuir</a>
</p>

---

## Por que o Minha Carteira

A maioria dos apps financeiros ou exige conectar sua conta bancária a terceiros, ou esconde recursos básicos atrás de assinaturas caras, ou sacrifica a privacidade dos seus dados.

O **Minha Carteira** nasceu para ser uma alternativa **100% open-source, sem vínculo bancário obrigatório e com privacidade por padrão**. Você controla contas, cartões, transferências internas, contas fixas, orçamentos mensais, metas individuais e grupos de economia com amigos em uma interface moderna (desktop e mobile), podendo usar a instância oficial em **[minhacart.vercel.app](https://minhacart.vercel.app/)** ou hospedar o sistema em infraestrutura própria (*self-hosting*).

---

## Funcionalidades

### Finanças pessoais completas
- **Visão Geral (Home):** painel consolidado por competência (`YYYY-MM`) via BFF único (`GET /api/v1/dashboard`), separando **Saldo Consolidado** e **Saldo em Investimentos**, receitas e despesas confirmadas com comparativo mensal, fluxo dos últimos 6 meses, saldo por conta, resumo de orçamentos, compromissos pendentes e últimas movimentações.
- **Contas financeiras (`/accounts`):** suporte a conta corrente, conta digital, carteira, poupança e investimentos, cartões estilizados com bandeira/cor, desativação reversível, exclusão protegida para contas sem lançamentos e tela de detalhes com métricas e gráficos por conta.
- **Transações e Transferências Internas (`/transactions`):** receitas, despesas e **transferências internas entre contas** (operação atômica com proteção anti-deadlock e isolamento contábil para não inflar receitas, despesas nem orçamentos), confirmação de pendências, filtros avançados e estorno atômico ao excluir lançamentos ligados a metas ou grupos.
- **Recorrências automáticas (`/recurring-transactions`):** regras diárias, semanais, mensais e anuais (incluindo transferências internas), processamento diário automático via scheduler (`03h America/Sao_Paulo`), ação manual **"Processar agora"** e encerramento automático (`CLOSED`) ao atingir a data final.
- **Orçamentos mensais com renovação automática (`/budgets`):** limites mensais por categoria com alertas visuais e notificações em `80%` e `100%`, cópia do mês anterior e opção **"Repetir todo mês"** (renovação idempotente via scheduler diário + fallback sob demanda).
- **Categorias (`/categories`):** categorias padrão e personalizadas agnósticas de tipo com 49 ícones e cores hexadecimais.

### Metas, colaboração e experiência
- **Metas individuais híbridas (`/goals`):** aportes em 3 modos (**Despesa em conta**, **Transferência entre contas** ou **Somente registro na meta** com estorno direto), cálculo automático de **quanto juntar por mês** até o prazo, alertas de proximidade de prazo (30, 15 e 7 dias) e conversão atômica de meta individual em grupo compartilhado.
- **Amigos e Grupos de Economia (`/friends` e `/groups`):** convites por nome ou `@username`, controle de privacidade para recebimento de solicitações, grupos compartilhados com evolução gráfica dos aportes e **sigilo total sobre contas e saldos pessoais** de cada participante.
- **Notificações in-app e preferências:** sino de notificações com 4 categorias configuráveis, efeito sonoro opcional e ações inline (*Aceitar/Recusar*) para convites.
- **PWA instalável e Onboarding guiado:** instalável direto no Android, iOS e Desktop, barra de navegação mobile estilo *liquid glass*, modo claro/escuro, ocultação global de valores sensíveis e guia inicial interativo com checklist vivo e tour guiado.

### Segurança e administração
- **Autenticação moderna:** e-mail + senha com MFA por e-mail (6 dígitos), **Login Social com Google OAuth 2.0 (OIDC + PKCE + JWKS RS256)** com vinculação automática por e-mail verificado, recuperação de senha com bloqueio de reutilização, desativação reversível e expurgo automático após 30 dias.
- **Proteção em camadas:** cookies `HttpOnly` + `Secure` (`__Secure-mc_*`), refresh tokens revogáveis em hash SHA-256, proteção CSRF (*double-submit* + validação de `Origin`), proxy same-origin no Next.js e sanitização automática de logs.
- **Painel Administrativo (`/admin`) e Modo Somente Convidados:** visível apenas para `ADMIN`, com métricas operacionais (sem acesso a saldos/extratos privados), gestão de convites de 24h (`invite_only_enabled`), central de falhas, disparo manual de jobs, categorias padrão e trilha de auditoria.

---

## Início rápido

### Pré-requisitos
- **Node.js 22+** (com `corepack enable` para usar **Yarn 4**)
- **PostgreSQL 16+** (local via Docker ou banco gerenciado como [Neon](https://neon.tech/))

### 1. Clone o repositório e instale as dependências

```bash
git clone https://github.com/teuaraujoo/minha-carteira.git
cd minha-carteira

cd backend && yarn install --immutable
cd ../frontend && yarn install --immutable
```

### 2. Configure as variáveis de ambiente

Copie os arquivos de exemplo e preencha os valores do seu ambiente local (nunca versione arquivos `.env`):

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Consulte a tabela completa de variáveis e provedores externos em [`docs/SELF_HOSTING.md`](docs/SELF_HOSTING.md).

### 3. Prepare o banco e suba os servidores

**Backend (`http://localhost:8080`):**

```bash
cd backend
yarn prisma:generate
yarn prisma:apply
yarn dev
```

**Frontend (`http://localhost:3000`):**

```bash
cd frontend
yarn dev
```

> **Dica de desenvolvimento:** fora de `production`, o código MFA por e-mail aceita `000000` para agilizar testes locais e a documentação interativa OpenAPI 3.1 (Swagger) fica disponível em `http://localhost:8080/api/docs`.

---

## Aplicativo mobile (PWA)

O Minha Carteira funciona como **Progressive Web App (PWA)** sem depender de loja de aplicativos:
- **Android / Desktop (Chrome, Edge):** acesse **Configurações → Instalar aplicativo** ou use o ícone de instalação da barra do navegador.
- **iOS (Safari):** toque em **Compartilhar → Adicionar à Tela de Início** (o próprio app exibe um guia passo a passo em Configurações).
- Por segurança financeira, o Service Worker não armazena respostas de `/api/v1/*` nem páginas autenticadas em cache de disco.

---

## Como funciona e seus dados

```mermaid
flowchart LR
  Browser["Navegador / PWA"] -->|"Same-origin HTTPS + Cookies HttpOnly"| Next["Frontend (Next.js 16)<br/>Proxy /api/v1/* + TanStack Query"]
  Next -->|"REST + CSRF + Origin"| Express["Backend (Express 5 + Prisma 7)"]
  Express --> PG[("PostgreSQL / Neon")]
  Express --> R2["Cloudflare R2<br/>(Foto de perfil)"]
  Express --> Resend["Resend<br/>(E-mails transacionais)"]
  Express -.->|"Opcional (OIDC + PKCE)"| Google["Google OAuth 2.0"]
```

- **Seus dados são seus:** nenhuma credencial bancária é coletada; contas e saldos permanecem privados mesmo em grupos compartilhados; contas desativadas voluntariamente podem ser reativadas em até 30 dias e são expurgadas definitivamente após esse prazo.
- Leia os detalhes completos na [Política de Privacidade](docs/PRIVACY.md), nos [Termos de Uso](docs/TERMS.md) e na [Política de Segurança](SECURITY.md).

---

## Documentação

O índice completo está organizado em [`docs/README.md`](docs/README.md):

| Documento | Quando ler |
| :--- | :--- |
| [**Guia da documentação**](docs/README.md) | Mapa completo da documentação organizado por perfil |
| [**Arquitetura**](docs/ARCHITECTURE.md) | Estrutura do monorepo, módulos de domínio, proxy, cache e fluxos |
| [**Self-Hosting e Deploy**](docs/SELF_HOSTING.md) | Como configurar e hospedar sua própria instância (Render, Vercel, Neon, R2, Resend, Google OAuth) |
| [**API REST e OpenAPI**](docs/API.md) | Contrato de autenticação por cookies/CSRF, erros padronizados e Swagger (123 operações) |
| [**Perguntas Frequentes (FAQ)**](docs/FAQ.md) | Dúvidas comuns sobre segurança, privacidade, PWA, grupos e self-hosting |
| [**Política de Privacidade**](docs/PRIVACY.md) | Tratamento de dados, cookies essenciais, suboperadores e direitos sob a LGPD |
| [**Termos e Condições de Uso**](docs/TERMS.md) | Regras de uso da plataforma, limitações e licença |
| [**Segurança**](SECURITY.md) | Modelo de segurança e como reportar vulnerabilidades com responsabilidade |
| [**Como Contribuir**](CONTRIBUTING.md) | Setup de desenvolvimento, padrões de código, migrations e fluxo de PR |

---

## Stack técnica

| Camada | Tecnologias |
| :--- | :--- |
| **Frontend** | Next.js 16 (App Router + Turbopack + React Compiler), React 19, TypeScript, Tailwind CSS 4, Base UI / shadcn/ui, TanStack Query 5, React Hook Form, Zod 4, Recharts, Motion |
| **Backend** | Node.js, Express 5, TypeScript 6, Prisma 7 (`@prisma/adapter-pg`), Zod 4, Pino, bcrypt, JWT, Resend, AWS SDK S3 (Cloudflare R2) |
| **Banco de dados** | PostgreSQL (hospedagem gerenciada no Neon) |
| **Gerenciador de pacotes** | Yarn 4 (independente em `backend/` e `frontend/`) |

---

## Comunidade e contribuição

Contribuições, relatos de bug e sugestões de melhoria são muito bem-vindos:
- Leia o guia [`CONTRIBUTING.md`](CONTRIBUTING.md) e o [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) antes de abrir seu primeiro Pull Request.
- Para bugs ou ideias de funcionalidades, utilize os formulários em [Issues](https://github.com/teuaraujoo/minha-carteira/issues).
- Para vulnerabilidades de segurança, **não abra issue pública** — siga as instruções em [`SECURITY.md`](SECURITY.md).

---

## Licença

Este projeto é distribuído sob a **Licença MIT**. Consulte o arquivo [`LICENSE`](LICENSE) para o texto completo.
