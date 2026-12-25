# Design Técnico Frontend — Onboarding Moderno Híbrido (`user-onboarding`)

## 1. Camada de Dados e Cache (TanStack Query)

- **`frontend/services/onboarding.service.ts` *(novo)*:**
  - Tipos `OnboardingGoal`, `OnboardingStepKey`, `OnboardingStepDto`, `UserOnboardingDto`, `UpdateUserOnboardingPayload`;
  - Métodos `getMyOnboarding()` (`GET /api/v1/users/me/onboarding`) e `updateMyOnboarding(payload)` (`PATCH /api/v1/users/me/onboarding`).
- **`frontend/lib/query-keys.ts`:**
  - Adicionar `onboarding: ["users", "me", "onboarding"] as const`.
- **`frontend/hooks/use-app-queries.ts`:**
  - Adicionar `useOnboardingQuery()` (`staleTime: 5 * 60 * 1000`);
  - Adicionar helper `invalidateOnboarding(queryClient)` e chamá-lo também nos helpers existentes de invalidação pós-mutação (`invalidateAfterAccountChange`, `invalidateAfterTransactionChange`, `invalidateAfterGoalChange`, `invalidateAfterGroupChange`, `invalidateAfterBudgetChange`, `invalidateAfterFriendChange` — e após criação de recorrência), mantendo o checklist sempre sincronizado sem polling!

---

## 2. Componentes Novos (`frontend/components/onboarding/`)

1. **`onboarding-catalog.ts`:**
   - Metadados dos 4 objetivos (`ONBOARDING_GOAL_OPTIONS`: título, descrição, ícone Lucide, mensagem personalizada para a Home);
   - Presets rápidos de 1 clique para criação da 1ª conta (`QUICK_ACCOUNT_PRESETS`: Nubank, Inter, Itaú, Santander, Carteira — usando valores reais de `AccountType`: `DIGITAL`, `CHECKING`, `CASH` e cores hexadecimais válidas);
   - Definição dos 4 passos do tour spotlight (`ONBOARDING_TOUR_STEPS`: `targetId`, `title`, `description`, `routeHref`).
2. **`onboarding-provider.tsx`:**
   - Contexto montado uma única vez dentro do `frontend/app/(app)/layout.tsx` (persistente entre navegações!);
   - Expõe `startTour()`, `openWelcomeModal()` e coordena o estado local do modal e do spotlight sem gerar chamadas duplicadas (consome `useOnboardingQuery()`).
3. **`onboarding-welcome-modal.tsx`:**
   - Modal responsivo de 3 passos (barra de progresso segmentada no topo, transições suaves via `motion/react` respeitando `useReducedMotion`, `cursor-pointer` em todos os controles, rodapé limpo sem esmagar em `360px`).
4. **`onboarding-checklist-card.tsx`:**
   - Card recolhível renderizado no topo de `frontend/app/(app)/page.tsx` quando `onboarding?.shouldShowChecklist` for `true`;
   - Mostra progresso (`X de 5`), barra de progresso, badge `"Recomendado para você"` no passo `highlighted`, botões `"Tour rápido"` e `"Dispensar"`, e estado comemorativo em `5/5`.
5. **`onboarding-spotlight-tour.tsx`:**
   - Overlay acessível (`role="dialog"`, `aria-modal="true"`, listener `Escape`) que localiza `[data-onboarding-target="..."]` via `getBoundingClientRect()` (com fallback responsivo para card ancorado na parte inferior no mobile caso o alvo esteja oculto na sidebar recolhida);
   - Destaca o elemento alvo com anel suave e exibe popover com contador `Passo X de 4`, Anterior / Próximo / Pular tour.

---

## 3. Pontos de Integração em Arquivos Existentes

- **`frontend/app/(app)/layout.tsx`:** envolver o conteúdo autenticado com `<OnboardingProvider>` renderizando `OnboardingWelcomeModal` e `OnboardingSpotlightTour`.
- **`frontend/components/app-shell.tsx`:**
  - Adicionar atributos `data-onboarding-target` discretos nos links principais da sidebar (`nav-home`, `nav-accounts`, `nav-recurring`, `nav-goals`) sem alterar estilos nem comportamento existente;
  - Customizar o `<Toaster position="top-right">` com `ToastBar` do `react-hot-toast`, adicionando botão `X` (`onClick={() => toast.dismiss(t.id)}`, `aria-label="Fechar aviso"`, `cursor-pointer`) para todos os toasts não-`loading`.
- **`frontend/app/(app)/page.tsx`:** renderizar `<OnboardingChecklistCard />` logo acima do resumo da competência quando elegível.
- **`frontend/components/settings/settings-view.tsx`:** adicionar card **"Guia inicial"** com ações `"Refazer tour rápido"` (`resetTour` + `startTour` na Home) e `"Reexibir primeiros passos na Home"` (`restoreChecklist`).
- **Empty states educativos pontuais:** refinar microcopy de 1 linha nos empty states de `/recurring-transactions`, `/budgets`, `/goals` e `/groups` (se necessário, sem alterar layout ou quebrar testes).
