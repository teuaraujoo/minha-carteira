# Feature — Onboarding Moderno Híbrido e Personalizado (`user-onboarding`)

> **Status da spec:** Pronta para revisão e aprovação antes da implementação.
> **Branch:** `feat/user-onboarding`

## 1. Objetivo

Oferecer uma primeira experiência moderna, acolhedora e orientada a valor no **Minha Carteira**, seguindo o **Modelo Híbrido Enxuto + Personalizado**:
1. **Fluxo inicial guiado (Boas-vindas + Pergunta rápida de objetivo + Criação da 1ª conta em ~60s)** com opção de pular, eliminando o impacto de uma Home completamente vazia;
2. **Checklist vivo "Primeiros passos" na Home**, personalizado dinamicamente de acordo com os objetivos escolhidos pelo usuário e com **conclusão auto-detectada pelos dados reais no PostgreSQL** (sem marcação manual desatualizada);
3. **Mini-tour Spotlight sob demanda (4 passos)** sincronizado com o banco de dados entre dispositivos e reexecutável em `/settings`.

---

## 2. Decisões Fechadas

### 2.1. Persistência Enxuta e Sincronizada (`user_onboardings`, 1:1 com `users`)
- Em vez de depender de `localStorage` (que reabre o onboarding toda vez que o usuário troca entre computador e celular), o estado é persistido na tabela **`user_onboardings`** (1:1 com `users`, `ON DELETE CASCADE`):
  - `primaryGoals` (`OnboardingGoal[]` — 0 a 4 objetivos):
    - `CONTROL_SPENDING` (Controlar gastos e orçamentos mensais)
    - `TRACK_FIXED_BILLS` (Não esquecer contas fixas / recorrências)
    - `SAVE_FOR_GOAL` (Juntar dinheiro para metas pessoais)
    - `SHARED_GROUPS` (Economizar em grupo com amigos)
  - `welcomeCompletedAt` (`DateTime?`): preenchido ao concluir ou pular o modal inicial de boas-vindas (impede reabertura em outros dispositivos).
  - `tourCompletedAt` (`DateTime?`): preenchido ao concluir ou pular o tour spotlight de 4 passos.
  - `checklistDismissedAt` (`DateTime?`): preenchido caso o usuário dispense manualmente o card "Primeiros passos" da Home.
  - `completedAt` (`DateTime?`): preenchido automaticamente quando todos os passos do checklist forem concluídos pela primeira vez.
- **Não** são armazenadas colunas booleanas redundantes por tarefa (`hasAccount`, `hasTransaction`, etc.): o progresso é sempre derivado em tempo real das tabelas reais do usuário (`accounts`, `transactions`, `recurring_transactions`, `budgets`, `goals`, `groups` e `friendships`).

### 2.2. Proteção para Usuários Já Existentes
- Contas antigas (criadas antes desta entrega) que ainda não possuam registro em `user_onboardings`, mas **já tenham** ao menos 1 conta financeira ou 1 transação cadastrada, recebem `shouldShowWelcome = false` (não têm o modal inicial jogado na tela de surpresa), podendo ainda acessar o guia ou o tour manualmente por `/settings` se quiserem.

### 2.3. Personalização Real do Checklist pelo Objetivo Escolhido
- O checklist devolve sempre **5 passos ordenados e acionáveis**, sendo:
  1. `ACCOUNT_REGISTERED` — *"Criar sua conta no Minha Carteira"* (sempre concluído — *quick win* inicial);
  2. `FIRST_FINANCIAL_ACCOUNT` — *"Adicionar sua 1ª conta financeira"* (`/accounts`, concluído quando `accountsCount > 0`);
  3. `FIRST_TRANSACTION` — *"Registrar sua 1ª movimentação"* (`/transactions`, concluído quando `transactionsCount > 0`);
  4. **Passo 4 (Prioritário conforme `primaryGoals`):**
     - Se `TRACK_FIXED_BILLS` é o 1º objetivo → `FIRST_RECURRING` (*"Cadastrar sua 1ª recorrência fixa"*, `/recurring-transactions`);
     - Se `SAVE_FOR_GOAL` é o 1º objetivo → `FIRST_GOAL` (*"Criar sua 1ª meta financeira"*, `/goals`);
     - Se `SHARED_GROUPS` é o 1º objetivo → `FIRST_SOCIAL_GROUP` (*"Criar um grupo ou convidar um amigo"*, `/groups`, concluído se `groupsCount > 0 || acceptedOrSentFriendsCount > 0`);
     - Padrão / `CONTROL_SPENDING` → `FIRST_BUDGET` (*"Definir seu 1º orçamento mensal"*, `/budgets`).
  5. **Passo 5 (Complementar conforme 2º objetivo selecionado ou trilha complementar):**
     - Seleciona o próximo passo distinto entre `FIRST_BUDGET`, `FIRST_RECURRING`, `FIRST_GOAL` e `FIRST_SOCIAL_GROUP` conforme os demais objetivos marcados pelo usuário (ou um complemento padrão coerente se marcou apenas 1 objetivo).

### 2.4. Endpoints HTTP (`/api/v1/users/me/onboarding`)
- **`GET /api/v1/users/me/onboarding`** (`authenticate`):
  - Retorna estado persistido + flags derivadas (`shouldShowWelcome`, `shouldShowChecklist`, `isVeteranUser`) + lista ordenada e personalizada dos 5 `steps` com `key`, `title`, `description`, `actionLabel`, `actionHref`, `completed`, `highlighted` + `completedCount`, `totalCount`, `progressPercent`.
- **`PATCH /api/v1/users/me/onboarding`** (`authenticate`, `validateCsrf`):
  - Atualiza de forma parcial e idempotente (`primaryGoals`, `markWelcomeCompleted`, `markTourCompleted`, `dismissChecklist`, `restoreChecklist`, `resetTour`), retornando o estado completo atualizado.

---

## 3. Critérios de Aceite

- [ ] Migration SQL idempotente (com `down.sql`) criando enum `OnboardingGoal` e tabela `user_onboardings` (`user_id` PK/FK `ON DELETE CASCADE`), além da atualização de `database-maintenance.ts` (`REQUIRED_TABLES` e `RESET_TABLES` antes de `users`).
- [ ] `GET /api/v1/users/me/onboarding` calculando progresso real em paralelo (`Promise.all`) sobre as tabelas do usuário sem colunas duplicadas de progresso, respeitando proteção para usuários antigos (`isVeteranUser`).
- [ ] Personalização determinística dos passos 4 e 5 conforme `primaryGoals` coberta por testes unitários.
- [ ] `PATCH /api/v1/users/me/onboarding` protegido por `authenticate` + `validateCsrf` + Zod `.strict()`, suportando conclusão/pulo do welcome, conclusão/reset do tour e dispensa/reexibição do checklist.
- [ ] Auto-marcação de `completedAt` quando `completedCount === totalCount` pela primeira vez.
- [ ] OpenAPI 3.1 (`users.paths.ts`) e `swagger.routes.test.ts` atualizados (novas 2 operações).
- [ ] Testes unitários e HTTP passando + `yarn tsc --noEmit` limpo nos arquivos da entrega.
