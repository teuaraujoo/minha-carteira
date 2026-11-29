# Auditoria de Responsividade Mobile — Minha Carteira (Frontend)

> **Escopo:** Revisão estática das páginas e componentes do frontend para viewports mobile (`320px` a `640px`).  
> **Arquivos sem ocorrências próprias:** `frontend/app/layout.tsx`, `frontend/app/globals.css`, `frontend/app/budgets/page.tsx`, `frontend/app/profile/page.tsx`, `frontend/app/settings/page.tsx` e `frontend/app/recurring-transactions/page.tsx` (estas 4 últimas são placeholders simples dentro do `AppShell`).

---

## Resumo Executivo

Os principais fatores que degradam a experiência mobile atual concentram-se em quatro padrões recorrentes:

1. **Navegação mobile em fluxo normal (`app-shell.tsx`):** o menu lateral mobile é renderizado *acima* do cabeçalho no fluxo do documento, abrindo fora da tela quando há scroll e empurrando o botão de fechar (`X`) para baixo da dobra em telas pequenas.
2. **Tabelas largas sem fallback em cards (`account-detail-view.tsx`, `categories-table.tsx`, `transactions-table.tsx`):** `min-w-[540px]`, `min-w-[700px]` e `min-w-[780px]` forçam rolagem horizontal intensa em toda a faixa mobile (`320px–640px`).
3. **Espaçamentos e larguras rígidas em containers estreitos (`account-wallet-card.tsx`, `dialog.tsx`, `account-metric-card.tsx`):** em `320px`, paddings acumulados e `pr-40` reduzem a área útil do texto para menos de `100px` ou causam vazamento de valores com `whitespace-nowrap`.
4. **Alvos de toque reduzidos (`24px`–`36px`) e inputs com `15px`:** botões `xs` / `icon-xs` (`24px`), `size-8` (`32px`) e links sem altura mínima ficam abaixo dos `44px` recomendados, enquanto inputs `text-[15px]` disparam zoom automático no iOS Safari.

---

## 1. Navegação e Layout Global

### 1.1 Menu lateral mobile fora da viewport e sem backdrop (`frontend/components/app-shell.tsx`)
- **Linhas:** 155, 166–175
- **Código observado:**
  ```tsx
  <div className="min-h-dvh bg-background md:flex">
    <aside
      id="app-navigation"
      className={cn(
        "border-b border-sidebar-border bg-sidebar text-sidebar-foreground",
        "md:sticky md:top-0 md:flex md:h-dvh md:shrink-0 md:flex-col md:overflow-x-hidden md:overflow-y-auto md:border-b-0 md:border-r",
        mobileOpen ? "block" : "hidden",
        collapsed ? "md:w-16" : "md:w-60",
      )}
    >
  ```
- **Impacto mobile:** Abaixo de `768px`, o `<aside>` fica no fluxo normal acima do `<header>`. Se o usuário rolar a página e abrir o menu, ele abre fora da tela; em viewports como `320×568` ou `375×667`, os 10 itens + `WhatsappSupportCard` empurram o `<header>` (onde está o botão de fechar) para fora da tela, sem backdrop.
- **Correção sugerida:** Converter o `<aside>` em drawer fixo no mobile com scroll interno e backdrop:
  ```tsx
  "fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] overflow-y-auto md:sticky md:top-0 md:z-auto md:h-dvh md:max-w-none"
  ```

### 1.2 Alvos de toque abaixo de 44px no cabeçalho e navegação
- **Arquivos e linhas:**
  - `frontend/components/app-shell.tsx`: linhas 228–235 (`min-h-9` = `36px` nos links do `<nav>`), 261–271 (`size="icon-sm"` = `32×32px` no botão do menu), 307–314 e 352–359 (`size-9` = `36×36px` em notificações e perfil), 378–412 (`py-2` ≈ `36px` nos itens do dropdown)
  - `frontend/components/theme-toggle.tsx`: linhas 72–80 (`size="icon-sm"` = `32×32px`)
  - `frontend/components/whatsapp-support-card.tsx`: linhas 96–107 (`size: "sm"` = `32px`)
- **Impacto mobile:** Controles frequentes do cabeçalho e menu ficam abaixo de `44×44px`.
- **Correção sugerida:** Aplicar `min-h-11 md:min-h-9` nos links/itens de menu, `size-11 md:size-8` / `size-11 md:size-9` nos botões de ícone mobile e `min-h-11 md:min-h-8` no CTA do `WhatsappSupportCard`.

---

## 2. Primitivas de UI Compartilhadas (`frontend/components/ui/`)

### 2.1 `dialog.tsx` — Largura interna apertada e alvo de fechar pequeno
- **Linhas:** 51–56, 69–72
- **Código observado:** `p-4 sm:p-6` no viewport, `p-6` no `DialogPrimitive.Popup`, `size-8` no botão fechar.
- **Impacto mobile:** Em `320px`, `p-4` (`32px`) + `p-6` (`48px`) deixam apenas **`240px`** úteis para formulários e grades; `items-center` dificulta o scroll pelo topo quando o teclado virtual está aberto; o botão fechar tem `32×32px`.
- **Correção sugerida:** `p-3 sm:p-6 items-start sm:items-center` no viewport, `p-4 sm:p-6` no popup e `size-9 sm:size-8` no botão fechar.

### 2.2 `select.tsx` — Altura fixa e ausência de limite lateral
- **Linha:** 73 (`max-h-72 min-w-[var(--anchor-width)] overflow-y-auto`)
- **Impacto mobile:** `max-h-72` (`288px`) pode extrapolar telas baixas ou com teclado aberto; itens longos podem vazar sem `max-w`.
- **Correção sugerida:** `max-h-[min(18rem,50dvh)] min-w-[var(--anchor-width)] max-w-[calc(100vw-2rem)] overflow-y-auto`.

### 2.3 `chart.tsx` — Altura baixa via `aspect-video` e tooltip sem `max-w`
- **Linhas:** 61 (`aspect-video`), 185 (`min-w-36`), 242 (`gap-4`)
- **Impacto mobile:** Em `320px`, `aspect-video` gera ~`144px` de altura para gráficos com eixos; o tooltip sem `max-w` pode cortar nas bordas.
- **Correção sugerida:** `min-h-[200px] sm:aspect-video` no `ChartContainer` e `max-w-[calc(100vw-2rem)] gap-2 sm:gap-4` no `ChartTooltipContent`.

### 2.4 `color-palette-picker.tsx` — Quebra estreita e swatches de `32px`
- **Linhas:** 52, 67 (`size-8`), 93–111 (`<div className="flex items-center gap-2">` com `Input w-28` + texto auxiliar)
- **Impacto mobile:** Dentro de um modal em `320px` (`240px` úteis), o texto ao lado do input `w-28` (`112px`) fica espremido em ~`90px`.
- **Correção sugerida:** `flex-wrap` na linha 93 e `size-9 sm:size-8` nos swatches.

### 2.5 `button.tsx` — Variantes `xs` e `icon-xs` de `24px`
- **Linhas:** 24 (`xs: "h-6 ..."`), 28 (`"icon-xs": "size-6 ..."`)
- **Impacto mobile:** Botões de `24×24px` (usados em ações de tabelas) são difíceis de tocar com o dedo.
- **Correção sugerida:** `xs: "h-8 sm:h-6 ..."` e `"icon-xs": "size-8 sm:size-6 ..."` (ou uso de `sm` / `icon-sm` no mobile).

---

## 3. Autenticação e Onboarding

### 3.1 `auth-smoke-shell.tsx` — Zoom no iOS (`15px`), painel `38vh` vazio e `ThemeSwitch` de `36px`
- **Linhas:** 112 (`text-[15px]` em `AUTH_FIELD_CLASS`), 189 (`min-h-[38vh]`), 237 (`hidden sm:block`), 250 (`px-5 py-16`), 278 (`h-9`)
- **Impacto mobile:**
  - `font-size < 16px` dispara zoom automático no iOS Safari ao focar inputs;
  - Abaixo de `640px`, o texto do painel esquerdo fica oculto e sobram `38vh` de shader quase vazio somados a `py-16`, empurrando o formulário para baixo da dobra;
  - `ThemeSwitch` tem `36px` de altura.
- **Correção sugerida:** `text-base sm:text-[15px]` no input; `min-h-28 sm:min-h-[38dvh] lg:min-h-0` no painel do shader; `px-4 py-12 pt-14 sm:px-10 sm:py-16` na área do formulário; e `h-11 sm:h-9` no `ThemeSwitch`.

### 3.2 `smoke-login.tsx` — Título comprimido e alvos `< 44px`
- **Linhas:** 213 (`text-[34px] leading-none`), 286 (botão `"Alterar"` ~`18px`), 316 (botão de olho da senha sem área de toque adequada)
- **Correção sugerida:** `text-[28px] leading-[1.08] sm:text-[34px] sm:leading-none` no `<h1>`, `min-h-11 px-2 -my-2` no botão `"Alterar"` e `right-1 size-10 sm:size-9` no botão de senha.

### 3.3 `smoke-mfa-verify.tsx` — Campos OTP de `36px` em `320px` e alvos `< 44px`
- **Linhas:** 336 (link voltar), 345 (`<h1>`), 377 (`grid-cols-6 gap-2`), 400 (`h-12`), 463 (botão reenviar)
- **Impacto mobile:** Em `320px`, 6 colunas com `gap-2` resultam em ~`36px` de largura por dígito; links de voltar e reenviar têm ~`20px` de altura.
- **Correção sugerida:** `gap-1.5 sm:gap-2.5` na grade OTP + `px-4` no container pai; `min-h-11 inline-flex items-center` nos botões de voltar e reenviar; `text-[28px] leading-[1.08] sm:text-[34px] sm:leading-none` no título.

### 3.4 `smoke-register.tsx` — Zoom no telefone (`15px`) e alvos `< 44px`
- **Linhas:** 268–281 (link da logo `size-6`), 307–311 (`ThemeSwitch h-9`), 474 (input de telefone `text-[15px]`), 587–599 (botão voltar sem `min-h`), 662 (`PasswordField` com botão `size-8`)
- **Correção sugerida:** `text-base sm:text-[15px]` no telefone; `min-h-11 min-w-11` no link da marca; `min-h-11 px-3` no botão voltar; `size-10 sm:size-8` no botão de visibilidade da senha.

---

## 4. Módulo de Contas

### 4.1 `frontend/app/accounts/page.tsx` — Barra de filtros e botão `"Nova conta"` desalinhados
- **Linhas:** 215–292 (`flex flex-wrap items-center gap-2.5`)
- **Impacto mobile:** Em `320px–375px`, os dois grupos de toggle + `"Nova conta"` quebram em linhas assimétricas.
- **Correção sugerida:** `flex-col items-stretch sm:flex-row sm:flex-wrap sm:items-center` e `w-full sm:w-auto` no botão `"Nova conta"`.

### 4.2 `account-wallet-card.tsx` — `pr-40` e `h-[218px]` esmagam o cartão em `320px`
- **Linhas:** 88 (`h-[218px] overflow-hidden`), 162, 193 (`hasNotch && "pr-40"`)
- **Impacto mobile:** Em `320px`, `p-4` (`32px`) + `pr-40` (`160px`) deixam menos de `96px` para o nome da conta, truncando nomes comuns logo no início; `h-[218px]` fixo pode cortar conteúdo se a linha central quebrar.
- **Correção sugerida:** Usar `min-h-[218px] h-auto @[310px]:h-[218px]` e reduzir ou reposicionar o notch em containers abaixo de `@[310px]` (evitando `pr-40` em `320px`).

### 4.3 `account-wallet-stack.tsx` — Chips de seleção rápida baixos
- **Linha:** 186 (`px-3 py-1 text-xs` ≈ `26px`)
- **Correção sugerida:** `px-3 py-2 sm:py-1`.

### 4.4 `account-metric-card.tsx` — Vazamento horizontal com `whitespace-nowrap`
- **Linhas:** 56, 61 (`whitespace-nowrap` sem `overflow-hidden` / `truncate`)
- **Impacto mobile:** Em grids de 2 colunas no mobile, valores longos com número secundário vazam para fora da borda direita do card.
- **Correção sugerida:** `overflow-hidden` no card, `truncate` no label e `flex-wrap` / ajuste de fonte no valor quando houver `secondaryNumber`.

### 4.5 `account-preview-panel.tsx` — Ações do rodapé sem largura total
- **Linhas:** 252–268 (`flex flex-wrap items-center justify-between gap-2.5`)
- **Correção sugerida:** `flex-col items-stretch sm:flex-row sm:items-center sm:justify-between` com `w-full sm:w-auto justify-center` nos links.

### 4.6 `account-form-dialog.tsx` — Chips e bandeiras pequenos e modal alto
- **Linhas:** 235, 327 (`py-0.5`), 349, 370 (`py-1.5`)
- **Correção sugerida:** `py-1.5 sm:py-0.5` nos chips, `py-2 sm:py-1.5` nas bandeiras e ocultar/colapsar a prévia do cartão em viewports muito baixos (`hidden sm:block` ou `<details>`).

### 4.7 `account-detail-view.tsx` — Header espremido, gráfico apertado e tabela sem fallback
- **Linhas:**
  - 544: `grid gap-6 lg:grid-cols-[1.35fr_1fr]` (sem `[&>*]:min-w-0`)
  - 553: `h-[270px]` com `<YAxis width={54} />`
  - 616: `h-[270px]` no estado vazio
  - 704: `<CardHeader className="flex flex-row items-center justify-between gap-3">`
  - 734–735: `<table className="w-full min-w-[540px] ...">`
- **Impacto mobile:** Header de movimentações esmaga descrição ao lado de `"Ver todas"`; `YAxis width={54}` aperta as 12 barras de 6 meses em `320px`; tabela exige scroll horizontal sem visão em cards.
- **Correção sugerida:** `[&>*]:min-w-0` no grid; `h-[220px] sm:h-[270px]` e `YAxis width={42}`; `flex-col items-start gap-3 sm:flex-row sm:items-center` no `CardHeader`; e cards mobile (`sm:hidden`) + tabela (`hidden sm:block`).

---

## 5. Módulo de Categorias

### 5.1 `frontend/app/categories/page.tsx` — Cabeçalho e barra de filtros
- **Linhas:** 168–207, 257–281
- **Impacto mobile:** Botão `"Nova categoria"` e controles de contagem/limpeza ficam desalinhados ou apertados em `320px`.
- **Correção sugerida:** `flex-col items-stretch sm:flex-row sm:items-center` com `w-full sm:w-auto` no CTA principal.

### 5.2 `categories-table.tsx` — `min-w-[700px]` e botões de `24px`
- **Linhas:** 70–71 (`min-w-[700px]`), 158, 169, 194 (`size="icon-xs"` / `size="xs"`)
- **Impacto mobile:** Força rolagem horizontal em todo viewport de `320px–640px`, escondendo status e ações; botões com `24px` de altura.
- **Correção sugerida:** Lista em cards para `sm:hidden` com ações `size="sm"` / `size="icon-sm"`, mantendo a tabela em `hidden sm:block overflow-x-auto`.

### 5.3 `category-form-dialog.tsx` — Prévia sem `min-w-0` e `truncate`
- **Linhas:** 181–208
- **Impacto mobile:** Nomes longos na prévia podem empurrar o `Badge` ou estourar a largura em `320px`.
- **Correção sugerida:** `gap-2` na linha 181, `min-w-0 flex-1` nas linhas 182 e 196, e `truncate` no título da prévia.

---

## 6. Módulo de Transações

### 6.1 `frontend/app/transactions/page.tsx` — Botões do topo, 6 filtros e `w-52`
- **Linhas:** 348–367 (botões `"Lançar receita"` e `"Lançar despesa"`), 419 (grade de 6 filtros), 506–521 (`Input type="date"` sem label visível), 556 (`w-52` na ordenação)
- **Impacto mobile:** Botões quebram de forma desigual em `320px`; 6 filtros empilhados consomem muita altura vertical; datas sem rótulo ficam ambíguas; `w-52` deixa espaço sobrando ao quebrar linha.
- **Correção sugerida:** `grid grid-cols-1 gap-2 min-[380px]:grid-cols-2 sm:flex sm:items-center` nos botões; `w-full sm:w-52` na ordenação; adicionar rótulos curtos e agrupar as duas datas em `grid-cols-2` no mobile.

### 6.2 `transactions-table.tsx` — `min-w-[780px]` e botões de `24px`
- **Linhas:** 118–119 (`min-w-[780px]`), 310 (`size="xs"`), 326 (`size="icon-xs"`)
- **Impacto mobile:** Scroll horizontal severo em `320px–640px` ocultando data, valor e ações; botões de `24px`.
- **Correção sugerida:** Visão em cards no mobile (`sm:hidden`) com descrição, valor, data, conta/categoria, status e botões `size="sm"` / `size="icon-sm"`, mantendo a tabela em `hidden sm:block overflow-x-auto`.

### 6.3 `transaction-detail-dialog.tsx` — `DialogTitle` sem quebra de palavra e `<div />` vazio
- **Linhas:** 100 (`<DialogTitle className="pt-1 text-xl">`), 199–231 (`<div />` vazio no `DialogFooter`)
- **Impacto mobile:** Palavras longas estouram o modal em `320px`; `<div />` gera espaçamento fantasma no footer empilhado.
- **Correção sugerida:** `break-words` no `DialogTitle`, remoção do `<div />` vazio (usando `sm:ml-auto` no botão `"Fechar"`) e `w-full sm:w-auto` nos botões no mobile.

### 6.4 `transaction-form-dialog.tsx` — Seletor Receita/Despesa quebrando em 2 linhas
- **Linhas:** 284–320 (`grid-cols-2 gap-2` dentro do modal de `240px` úteis em `320px`)
- **Impacto mobile:** `"Receita (Entrada)"` e `"Despesa (Saída)"` quebram em duas linhas dentro dos botões em `320px`.
- **Correção sugerida:** `px-2 py-2 text-xs sm:px-3 sm:text-sm` ou ocultar o sufixo entre parênteses abaixo de `sm` (`<span className="hidden sm:inline">(Entrada)</span>`).

---

## 7. Ordem Sugerida de Correção

1. **Fase 1 (Impacto estrutural imediato):** `app-shell.tsx` (drawer mobile fixo), `dialog.tsx` e `select.tsx` (paddings/alturas em `320px`), `button.tsx` / alvos de toque.
2. **Fase 2 (Listagens e métricas principais):** visão em cards mobile para `transactions-table.tsx`, `categories-table.tsx` e `account-detail-view.tsx`, além do `account-wallet-card.tsx` e `account-metric-card.tsx`.
3. **Fase 3 (Polimento de formulários e autenticação):** `auth-smoke-shell.tsx`, `smoke-login.tsx`, `smoke-mfa-verify.tsx`, `smoke-register.tsx` (`text-base` para evitar zoom iOS e ajuste de OTP/títulos) e filtros/modais de contas, categorias e transações.
