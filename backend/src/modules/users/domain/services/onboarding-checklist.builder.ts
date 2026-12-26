import { OnboardingGoal, OnboardingStepKey } from "../enums/users.enums.js";
import type { OnboardingProgressCounts } from "../interfaces/user-onboarding-repository.interface.js";

export interface OnboardingStepItem {
  key: OnboardingStepKey;
  title: string;
  description: string;
  actionLabel: string;
  actionHref: string;
  completed: boolean;
  highlighted: boolean;
}

export interface PersonalizedOnboardingChecklist {
  steps: OnboardingStepItem[];
  completedCount: number;
  totalCount: number;
  progressPercent: number;
}

type TrackableStepKey =
  | OnboardingStepKey.FIRST_BUDGET
  | OnboardingStepKey.FIRST_RECURRING
  | OnboardingStepKey.FIRST_GOAL
  | OnboardingStepKey.FIRST_SOCIAL_GROUP;

const GOAL_TO_STEP_KEY: Record<OnboardingGoal, TrackableStepKey> = {
  [OnboardingGoal.CONTROL_SPENDING]: OnboardingStepKey.FIRST_BUDGET,
  [OnboardingGoal.TRACK_FIXED_BILLS]: OnboardingStepKey.FIRST_RECURRING,
  [OnboardingGoal.SAVE_FOR_GOAL]: OnboardingStepKey.FIRST_GOAL,
  [OnboardingGoal.SHARED_GROUPS]: OnboardingStepKey.FIRST_SOCIAL_GROUP,
};

const COMPLEMENTARY_FALLBACK_ORDER: readonly TrackableStepKey[] = [
  OnboardingStepKey.FIRST_RECURRING,
  OnboardingStepKey.FIRST_GOAL,
  OnboardingStepKey.FIRST_BUDGET,
  OnboardingStepKey.FIRST_SOCIAL_GROUP,
];

function buildTrackableStep(
  key: TrackableStepKey,
  counts: OnboardingProgressCounts,
  highlighted: boolean,
): OnboardingStepItem {
  switch (key) {
    case OnboardingStepKey.FIRST_BUDGET:
      return {
        key,
        title: "Definir seu 1º orçamento mensal",
        description: "Estabeleça um limite por categoria para acompanhar gastos sem surpresas.",
        actionLabel: "Criar orçamento",
        actionHref: "/budgets",
        completed: counts.budgetsCount > 0,
        highlighted,
      };
    case OnboardingStepKey.FIRST_RECURRING:
      return {
        key,
        title: "Cadastrar sua 1ª recorrência fixa",
        description: "Automatize receitas ou contas fixas como salário, aluguel e assinaturas.",
        actionLabel: "Criar recorrência",
        actionHref: "/recurring-transactions",
        completed: counts.recurringCount > 0,
        highlighted,
      };
    case OnboardingStepKey.FIRST_GOAL:
      return {
        key,
        title: "Criar sua 1ª meta financeira",
        description: "Acompanhe reservas e conquistas pessoais com prazo e valor-alvo.",
        actionLabel: "Criar meta",
        actionHref: "/goals",
        completed: counts.goalsCount > 0,
        highlighted,
      };
    case OnboardingStepKey.FIRST_SOCIAL_GROUP:
      return {
        key,
        title: "Criar um grupo ou convidar um amigo",
        description: "Economize de forma colaborativa com amigos mantendo seus saldos privados.",
        actionLabel: "Abrir grupos",
        actionHref: "/groups",
        completed: counts.groupsOrFriendsCount > 0,
        highlighted,
      };
  }
}

/** Constrói de forma determinística os 5 passos personalizados do checklist de onboarding. */
export function buildPersonalizedOnboardingChecklist(
  primaryGoals: readonly OnboardingGoal[],
  counts: OnboardingProgressCounts,
): PersonalizedOnboardingChecklist {
  const firstGoal = primaryGoals[0] ?? OnboardingGoal.CONTROL_SPENDING;
  const primaryStepKey = GOAL_TO_STEP_KEY[firstGoal];

  let secondaryStepKey: TrackableStepKey | undefined;
  for (const goal of primaryGoals.slice(1)) {
    const candidate = GOAL_TO_STEP_KEY[goal];
    if (candidate !== primaryStepKey) {
      secondaryStepKey = candidate;
      break;
    }
  }
  if (!secondaryStepKey) {
    secondaryStepKey = COMPLEMENTARY_FALLBACK_ORDER.find(
      (candidate) => candidate !== primaryStepKey,
    )!;
  }

  const steps: OnboardingStepItem[] = [
    {
      key: OnboardingStepKey.ACCOUNT_REGISTERED,
      title: "Criar seu cadastro no Minha Carteira",
      description: "Seu acesso seguro já está ativo para organizar suas finanças.",
      actionLabel: "Ver configurações",
      actionHref: "/settings",
      completed: true,
      highlighted: false,
    },
    {
      key: OnboardingStepKey.FIRST_FINANCIAL_ACCOUNT,
      title: "Adicionar sua 1ª conta financeira",
      description: "Cadastre sua conta bancária ou carteira para centralizar o saldo.",
      actionLabel: "Adicionar conta",
      actionHref: "/accounts",
      completed: counts.accountsCount > 0,
      highlighted: false,
    },
    {
      key: OnboardingStepKey.FIRST_TRANSACTION,
      title: "Registrar sua 1ª movimentação",
      description: "Lance uma receita ou despesa para começar a ver seu fluxo mensal.",
      actionLabel: "Registrar transação",
      actionHref: "/transactions",
      completed: counts.transactionsCount > 0,
      highlighted: false,
    },
    buildTrackableStep(primaryStepKey, counts, true),
    buildTrackableStep(secondaryStepKey, counts, false),
  ];

  const totalCount = steps.length;
  const completedCount = steps.filter((step) => step.completed).length;
  const progressPercent = Math.round((completedCount / totalCount) * 100);

  return {
    steps,
    completedCount,
    totalCount,
    progressPercent,
  };
}
