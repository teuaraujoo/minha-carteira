# Feature Frontend — PWA Instalável com Ação em Configurações (`pwa-installable`)

> **Status da spec:** Aprovada para implementação.
> **Branch:** `feat/pwa-installable`
> **Escopo:** 100% Frontend (`frontend/`). Nenhuma alteração em backend, banco de dados ou fluxo de autenticação.

## 1. Objetivo

Transformar o **Minha Carteira** em um **Progressive Web App (PWA)** instalável em Android, iOS e Desktop, reduzindo o atrito de uso diário (ícone na tela inicial, abertura em modo `standalone` sem barra de endereço, barra de status alinhada ao tema claro/escuro, fallback amigável quando sem conexão e card dedicado de instalação em **Configurações**), preservando integralmente a segurança de um aplicativo financeiro autenticado por cookies `HttpOnly`.

---

## 2. Requisitos Funcionais

### 2.1. Manifesto Web (`app/manifest.ts`)
- Expor `/manifest.webmanifest` via suporte nativo do Next.js 16 (`frontend/app/manifest.ts`):
  - `name`: `"Minha Carteira"`
  - `short_name`: `"Minha Carteira"`
  - `description`: `"Controle de finanças pessoais, transações, categorias, recorrências, metas e orçamentos"`
  - `lang`: `"pt-BR"`
  - `start_url`: `"/"`
  - `scope`: `"/"`
  - `display`: `"standalone"`
  - `orientation`: `"portrait-primary"`
  - `background_color`: `"#F8FAFC"`
  - `theme_color`: `"#012048"`
  - `icons`: `192x192` e `512x512` em versões `purpose: "any"` e `purpose: "maskable"`
  - `shortcuts`: atalhos rápidos para **Transações** (`/transactions`) e **Contas** (`/accounts`).

### 2.2. Ícones Oficiais de PWA e iOS
- Gerar ícones PNG válidos e nítidos a partir de `frontend/app/icon.png` (`512x512`):
  - `frontend/public/icons/icon-192.png` (`192x192`, `any`)
  - `frontend/public/icons/icon-512.png` (`512x512`, `any`)
  - `frontend/public/icons/icon-192-maskable.png` (`192x192`, `maskable`, com padding seguro ≥ 15% sobre fundo sólido da marca para recorte seguro no Android)
  - `frontend/public/icons/icon-512-maskable.png` (`512x512`, `maskable`, com padding seguro ≥ 15% sobre fundo sólido da marca)
  - `frontend/app/apple-icon.png` (`180x180`, Apple Touch Icon servido automaticamente pelo Next.js).

### 2.3. Metadados Mobile, Viewport e Tema Dinâmico
- Exportar `viewport` no `RootLayout` (`frontend/app/layout.tsx`) com:
  - `viewportFit: "cover"`
  - `themeColor` para claro (`#F8FAFC`) e escuro (`#07111E`).
- Configurar `appleWebApp` em `metadata` (`capable: true`, `title: "Minha Carteira"`, `statusBarStyle: "default"`).
- Sincronizar `meta[name="theme-color"]` no script inicial de tema (`layout.tsx`) e nas alternâncias de tema (`theme-toggle.tsx` e `settings-view.tsx`) para `#F8FAFC` no modo claro e `#07111E` no modo escuro.

### 2.4. Liberação no Proxy (`frontend/proxy.ts`)
- Garantir que `manifest.webmanifest`, `sw.js` e `apple-icon.png` não passem pelo redirecionamento de autenticação no `matcher` do `proxy.ts`, permitindo instalação mesmo a partir da tela `/login`.
- Adicionar `/offline` em `PUBLIC_ROUTES` no `proxy.ts`.

### 2.5. Service Worker Seguro (`frontend/public/sw.js`), Headers e Página `/offline`
- Criar `frontend/public/sw.js` próprio e enxuto (compatível com Next.js 16 Turbopack, sem plugins webpack):
  - **Regra rígida de segurança financeira:** **nunca** fazer cache de `/api/v1/*`, requisições não-`GET`, nem páginas HTML autenticadas (`NetworkOnly`).
  - Fazer precache apenas da rota pública `/offline` e dos ícones públicos (`/icons/icon-192.png`, `/icons/icon-512.png`).
  - Quando uma navegação (`request.mode === "navigate"`) falhar por falta de conexão, responder com a página `/offline` em cache.
  - Limpar caches antigos no evento `activate` e assumir controle limpo.
- Configurar `headers()` em `frontend/next.config.ts` para servir `/sw.js` com `Content-Type: application/javascript; charset=utf-8` e `Cache-Control: no-cache, no-store, must-revalidate` (evitando usuários presos em SW desatualizado) e `Content-Security-Policy` compatível se necessário, sem quebrar rotas existentes.
- Criar página pública `frontend/app/offline/page.tsx`: visual limpo com logo/identidade do Minha Carteira, mensagem clara em português (*"Você está sem conexão"*) e botão **"Tentar novamente"** (`window.location.reload()`).
- Registrar o Service Worker no cliente via provider/componente dedicado montado no `RootLayout` (com fallback silencioso caso o navegador não suporte SW ou bloqueie).

### 2.6. Ajustes de Safe-Area para Modo `standalone`
- Ajustar `frontend/app/globals.css` e `frontend/components/app-shell.tsx` para respeitar `env(safe-area-inset-top)` e `env(safe-area-inset-bottom)` no cabeçalho fixo, drawer mobile e conteúdo principal, evitando sobreposição com notch e barra de gestos em iOS/Android quando aberto em `display-mode: standalone`.

### 2.7. Card "Instalar aplicativo" em Configurações (`/settings`)
- Adicionar um card discreto e claro **"Instalar aplicativo"** em `frontend/components/settings/settings-view.tsx` (alinhado ao layout em duas colunas da tela, mantendo equilíbrio visual):
  - **Já instalado (`standalone` / `navigator.standalone`):** exibe badge/estado positivo (*"Aplicativo instalado neste dispositivo"*) sem botão redundante.
  - **Android / Chrome / Edge com `beforeinstallprompt` capturado:** exibe botão principal **"Instalar Minha Carteira"** (`cursor-pointer`) que dispara `deferredPrompt.prompt()`, trata o aceite/recusa com feedback em toast e atualiza o estado após `appinstalled`.
  - **iOS Safari (não instalado, sem `beforeinstallprompt`):** exibe instruções curtas e objetivas em 2 passos (*"Toque no botão Compartilhar do Safari e escolha 'Adicionar à Tela de Início'"*).
  - **Outros navegadores desktop/mobile sem prompt disponível ainda:** exibe orientação discreta informando como instalar pelo menu do navegador (sem quebrar layout nem gerar erros).
- Capturar o evento `beforeinstallprompt` em um provider global leve montado no `RootLayout` para que o evento não seja perdido antes de o usuário navegar até `/settings`.

---

## 3. Critérios de Aceite

- [ ] `/manifest.webmanifest` retorna JSON válido (`200 OK`) mesmo sem autenticação, com nome, `display: "standalone"`, cores, ícones (`any` e `maskable`) e `shortcuts`.
- [ ] Todos os ícones referenciados no manifesto e `apple-icon.png` existem com dimensões corretas (`192x192`, `512x512`, `180x180`).
- [ ] `public/sw.js` é servido com `Cache-Control: no-cache, no-store, must-revalidate`, nunca faz cache de `/api/v1/*` ou páginas autenticadas e entrega `/offline` em falhas de navegação offline.
- [ ] `/offline` é pública (não redireciona para `/login`), responsiva e possui ação funcional para tentar novamente.
- [ ] Alternância de tema Claro/Escuro atualiza `meta[name="theme-color"]` sem regressões.
- [ ] Safe-areas respeitadas no `AppShell` em mobile e modo `standalone`.
- [ ] Card **"Instalar aplicativo"** em `/settings` trata corretamente os 4 cenários (instalado, prompt nativo disponível, iOS Safari e fallback informativo), preservando equilíbrio visual das colunas em desktop e mobile (`360px+`).
- [ ] `yarn next typegen`, `yarn tsc --noEmit`, `yarn lint` (0 erros e 0 warnings) e `yarn build` passando no worktree.
