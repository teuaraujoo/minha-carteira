# Feature Frontend — Onboarding Moderno Híbrido e Personalizado (`user-onboarding`)

> **Status da spec:** Pronta para revisão e aprovação antes da implementação.
> **Branch:** `feat/user-onboarding`

## 1. Objetivo

Construir uma experiência de introdução moderna, leve e útil no **Minha Carteira** que ensina o usuário na prática e adapta o fluxo inicial às respostas dele, sem bloquear nem gerar chamadas redundantes ao backend.

---

## 2. Experiência do Usuário (3 Camadas Coordenadas)

### 2.1. Camada 1 — Modal Guiado de 1º Acesso (`OnboardingWelcomeModal`)
Exibido automaticamente **apenas quando `shouldShowWelcome === true`** (usuário novo que ainda não concluiu nem pulou o guia inicial):
- **Passo 1 — Boas-vindas + Pergunta rápida de objetivo:**
  - Cumprimento personalizado com o primeiro nome do usuário (*"Olá, {nome}! Como você quer usar o Minha Carteira?"*);
  - 4 cards clicáveis (seleção múltipla, com ao menos 1 selecionado para destacar a trilha — ou botão **"Pular por enquanto"** sempre visível):
    1. **Controlar gastos do mês** *(Transações, categorias e orçamentos)*
    2. **Não esquecer contas fixas** *(Recorrências automáticas e lembretes)*
    3. **Juntar para uma meta** *(Objetivos individuais com acompanhamento)*
    4. **Economizar em grupo** *(Metas compartilhadas com amigos)*
- **Passo 2 — Crie sua 1ª conta financeira (em segundos):**
  - Chips de preenchimento rápido em 1 clique (**Nubank**, **Inter**, **Itaú**, **Santander**, **Carteira**) que preenchem nome, tipo (`DIGITAL` / `CHECKING` / `CASH`), instituição e cor sugerida — totalmente editável;
  - Campos simples: Nome da conta, Tipo e Saldo inicial (`R$ 0,00` opcional);
  - Chama o endpoint real `accountsService.createAccount(...)` e invalida `queryKeys.accounts.all`, `queryKeys.dashboard.all` e `queryKeys.onboarding`;
  - Permite pular a criação da conta se quiser só explorar primeiro (`"Criar depois"`).
- **Passo 3 — Resumo personalizado + Próximo passo direto:**
  - Confirma que a carteira está pronta e mostra **dois botões claros**:
    - CTA principal adaptado ao objetivo escolhido (ex.: **"Fazer tour rápido (45s)"** ou ir direto ao módulo prioritário);
    - CTA secundário **"Ir para minha Home"**.
  - Ao finalizar ou pular, chama `PATCH /api/v1/users/me/onboarding` salvando `primaryGoals` e `markWelcomeCompleted: true`.

### 2.2. Camada 2 — Card Recolhível "Primeiros Passos" na Home (`OnboardingChecklistCard`)
Exibido no topo da Home (`/`) enquanto `shouldShowChecklist === true`:
- Cabeçalho com título contextual (adaptado ao objetivo escolhido), contador `X de 5`, barra de progresso suave, botão de recolher/expandir, botão discreto **"Tour rápido"** (se ainda não fez o tour) e botão **"Dispensar"** (`dismissChecklist: true`);
- Lista os 5 passos personalizados vindos do backend, com:
  - Passo prioritário (escolhido no Passo 1) recebendo selo discreto **"Recomendado para você"**;
  - Deep-link direto clicável para a rota de cada passo;
  - Estado visual claro de concluído (`✓` + riscado sutil) atualizado automaticamente via TanStack Query quando o usuário cria contas, transações, recorrências, orçamentos, metas ou grupos;
- Quando `completedCount === totalCount` (`5/5`), exibe um estado comemorativo elegante (*"Você dominou o essencial do Minha Carteira!"*) com botão **"Concluir e ocultar"** (`dismissChecklist: true`).

### 2.3. Camada 3 — Tour Spotlight Interativo Sob Demanda (`OnboardingSpotlightTour`) + Configurações
- **Tour leve de 4 passos** construído nativamente com Tailwind + `motion/react` (zero biblioteca externa pesada!), posicionado sobre elementos reais da interface via atributos `data-onboarding-target="..."`:
  1. **Visão Geral (Home / Navegação)** — onde acompanhar saldo, fluxo e pendências;
  2. **Contas** — gestão de bancos, carteiras e cartões sincronizados;
  3. **Transações & Recorrências** — lançamentos manuais e contas fixas automáticas;
  4. **Metas & Grupos** — objetivos pessoais que podem evoluir para grupos compartilhados.
- Funciona tanto no desktop quanto no mobile (`360px+` — no mobile, caso o elemento alvo esteja na sidebar recolhida, posiciona o card limpo centralizado/inferior sem quebrar layout!), suporta tecla `Esc`, clique fora ou botão **"Pular tour"**, e salva `markTourCompleted: true` no backend.
- **Em `/settings` (`SettingsView`):** novo card discreto **"Guia inicial"** com dois botões (`cursor-pointer`):
  - **"Refazer tour rápido"** (dispara o spotlight imediatamente navegando para `/`);
  - **"Reexibir primeiros passos na Home"** (chama `PATCH` com `restoreChecklist: true`, útil para quem dispensou ou usuários antigos).

### 2.4. Toasts Dispensáveis Globalmente (`AppShell` / `react-hot-toast`)
- Todos os avisos temporários no canto superior direito (**Toasts**, via `react-hot-toast`) passam a exibir um botão discreto de fechar (`X`, com `cursor-pointer` e `aria-label="Fechar aviso"`) usando `ToastBar` + `toast.dismiss(t.id)` (exceto no estado `loading`), permitindo ao usuário recolher o aviso imediatamente sem precisar esperar o tempo automático expirar.

---

## 3. Critérios de Aceite

- [ ] Modal inicial de 3 passos abre automaticamente apenas para usuários novos (`shouldShowWelcome === true`), nunca para usuários antigos (`isVeteranUser === true`).
- [ ] Seleção de objetivos no Passo 1 personaliza visivelmente o checklist na Home (passos 4 e 5 e selo `"Recomendado para você"`).
- [ ] Passo 2 cria uma conta financeira real com chips rápidos de 1 clique e invalida caches (`accounts`, `dashboard`, `onboarding`).
- [ ] Card "Primeiros passos" na Home é responsivo (`360px`–`1280px+`), recolhível, dispensável e atualiza progresso automaticamente via cache compartilhado do TanStack Query sem gerar chamadas redundantes.
- [ ] Tour Spotlight de 4 passos funciona no desktop e mobile sem overflow, com `Esc` / `"Pular tour"`, e persistência no backend.
- [ ] Seção `"Guia inicial"` em `/settings` permite refazer o tour e reexibir o checklist na Home.
- [ ] Toasts globais (`react-hot-toast`) exibem botão acessível `X` para fechamento imediato pelo usuário.
- [ ] `yarn next typegen`, `yarn tsc --noEmit`, `yarn lint` (0 erros, 0 warnings) e `yarn build` passando.
