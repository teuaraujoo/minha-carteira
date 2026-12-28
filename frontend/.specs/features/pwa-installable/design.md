# Design Técnico Frontend — PWA Instalável (`pwa-installable`)

## 1. Arquitetura e Arquivos Novos

1. **`frontend/app/manifest.ts` *(novo)*:**
   - Exporta `default function manifest(): MetadataRoute.Manifest` com configuração completa do PWA (`name`, `short_name`, `description`, `start_url`, `scope`, `display: "standalone"`, `orientation`, `background_color`, `theme_color`, `lang`, `icons` e `shortcuts`).
2. **`frontend/public/icons/` *(novos)* + `frontend/app/apple-icon.png` *(novo)*:**
   - Gerados a partir de `frontend/app/icon.png` (`512x512`) usando script Node/Canvas/Sharp ou utilitário determinístico de redimensionamento PNG (sem adicionar dependências permanentes ao `package.json`):
     - `icon-192.png` (`192x192`)
     - `icon-512.png` (`512x512`)
     - `icon-192-maskable.png` (`192x192` com safe zone centralizada em fundo `#012048`)
     - `icon-512-maskable.png` (`512x512` com safe zone centralizada em fundo `#012048`)
     - `frontend/app/apple-icon.png` (`180x180`).
3. **`frontend/public/sw.js` *(novo)*:**
   - Cache versionado apenas para casca offline (`const CACHE_NAME = "mc-offline-v1";`).
   - `PRECACHE_URLS = ["/offline", "/icons/icon-192.png", "/icons/icon-512.png"]`.
   - `install`: abre cache, salva `PRECACHE_URLS` e chama `self.skipWaiting()`.
   - `activate`: remove versões antigas de `mc-offline-*` e chama `self.clients.claim()`.
   - `fetch`:
     - Ignora qualquer requisição que não seja `GET`, que seja cross-origin, ou cujo `pathname` comece com `/api/` (`return;` direto para a rede — zero interferência em cookies/API).
     - Para `event.request.mode === "navigate"`: tenta `fetch(event.request)` na rede (`NetworkOnly` sem gravar HTML autenticado em cache) e, somente em `catch`, responde `caches.match("/offline")`.
     - Para ícones pré-cacheados (`/icons/...`): `cache-first` com fallback de rede.
4. **`frontend/app/offline/page.tsx` *(novo)* + `frontend/components/pwa/offline-retry-button.tsx` *(novo)*:**
   - Página pública minimalista (Server Component + botão client de reload), responsiva e compatível com tema claro/escuro.
5. **`frontend/components/pwa/pwa-provider.tsx` *(novo)*:**
   - Client Component montado no `RootLayout` (`frontend/app/layout.tsx`):
     - Registra `/sw.js` (`navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" })`) quando `"serviceWorker" in navigator` (e ignora silenciosamente se indisponível).
     - Escuta `beforeinstallprompt` (guardando o evento em estado/ref com `event.preventDefault()`), `appinstalled` e `matchMedia("(display-mode: standalone)")` + `navigator.standalone` (iOS).
     - Expõe hook `usePwaInstall()` com:
       - `isInstalled: boolean`
       - `canPromptInstall: boolean`
       - `isIosSafari: boolean`
       - `isInstalling: boolean`
       - `promptInstall: () => Promise<"accepted" | "dismissed" | "unavailable">`.
6. **`frontend/components/settings/install-app-card.tsx` *(novo)*:**
   - Card `"Instalar aplicativo"` integrado em `frontend/components/settings/settings-view.tsx` (na coluna esquerda, abaixo de `SettingsOnboardingGuideCard`, mantendo o equilíbrio visual das duas colunas).
   - Exibe estado apropriado para:
     - Já instalado (`Badge` verde *"Instalado"*);
     - Prompt nativo pronto (botão *"Instalar Minha Carteira"* + feedback via `toast`);
     - iOS Safari (passo a passo curto com ícones de Compartilhar / Tela de Início);
     - Fallback informativo para demais navegadores.

---

## 2. Alterações em Arquivos Existentes

- **`frontend/proxy.ts`:**
  - Adicionar `"/offline"` em `PUBLIC_ROUTES`;
  - Atualizar `config.matcher` para excluir explicitamente `manifest.webmanifest`, `sw.js` e `apple-icon.png` (além de `webmanifest` na lista de extensões estáticas).
- **`frontend/next.config.ts`:**
  - Adicionar `async headers()` configurando `/sw.js` com `Content-Type: application/javascript; charset=utf-8` e `Cache-Control: no-cache, no-store, must-revalidate`.
- **`frontend/app/layout.tsx`:**
  - Exportar `viewport: Viewport` (`viewportFit: "cover"`, `themeColor: [{ media: "(prefers-color-scheme: light)", color: "#F8FAFC" }, { media: "(prefers-color-scheme: dark)", color: "#07111E" }]`);
  - Adicionar `appleWebApp: { capable: true, statusBarStyle: "default", title: "Minha Carteira" }` em `metadata`;
  - Incluir `<meta name="theme-color" content="#F8FAFC" />` e sincronizá-lo no `themeInitScript` (`#07111E` em dark, `#F8FAFC` em light);
  - Envolver a árvore no `<PwaProvider>`.
- **`frontend/components/theme-toggle.tsx` e `frontend/components/settings/settings-view.tsx`:**
  - Ao alternar tema Claro/Escuro, atualizar também `meta[name="theme-color"]` (`#07111E` / `#F8FAFC`).
  - Renderizar `<InstallAppCard />` na coluna esquerda de `SettingsView`.
- **`frontend/app/globals.css` e `frontend/components/app-shell.tsx`:**
  - Adicionar suporte a `env(safe-area-inset-top)` e `env(safe-area-inset-bottom)` no header/drawer/main quando em modo mobile/standalone sem quebrar espaçamentos atuais no navegador desktop.
  - Aproveitar para garantir 0 warnings no `app-shell.tsx` durante o lint.

---

## 3. Segurança e Validação

- **Segurança:** Service Worker restrito estritamente à mesma origem, sem `eval`, sem interceptação de `/api/v1/*`, sem cache de HTML autenticado ou dados financeiros; cookies `HttpOnly` e proteção CSRF permanecem intactos.
- **Validação obrigatória:**
  - `yarn next typegen`
  - `yarn tsc --noEmit`
  - `yarn lint` (0 erros, 0 warnings)
  - `yarn build` (Next.js 16 Turbopack com todas as rotas compiladas, incluindo `/manifest.webmanifest` e `/offline`).
