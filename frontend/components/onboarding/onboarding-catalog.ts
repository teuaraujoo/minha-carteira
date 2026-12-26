import {
  CalendarClock,
  ChartPie,
  PiggyBank,
  Users,
  type LucideIcon,
} from "lucide-react";

import type { AccountType } from "@/components/accounts/account-catalog";
import type { OnboardingGoal } from "@/services/onboarding.service";

export interface OnboardingGoalOption {
  value: OnboardingGoal;
  title: string;
  description: string;
  homeSummary: string;
  icon: LucideIcon;
}

export const ONBOARDING_GOAL_OPTIONS: readonly OnboardingGoalOption[] = [
  {
    value: "CONTROL_SPENDING",
    title: "Controlar gastos do mês",
    description: "Organize transações, categorias e limites mensais por orçamento.",
    homeSummary: "Priorizamos orçamentos e controle mensal na sua trilha inicial.",
    icon: ChartPie,
  },
  {
    value: "TRACK_FIXED_BILLS",
    title: "Não esquecer contas fixas",
    description: "Automatize salários, aluguel e assinaturas recorrentes sem surpresas.",
    homeSummary: "Destacamos o cadastro de recorrências para seus compromissos fixos.",
    icon: CalendarClock,
  },
  {
    value: "SAVE_FOR_GOAL",
    title: "Juntar para uma meta",
    description: "Defina objetivos pessoais com prazo e acompanhe cada aporte.",
    homeSummary: "Priorizamos metas financeiras pessoais logo nos seus primeiros passos.",
    icon: PiggyBank,
  },
  {
    value: "SHARED_GROUPS",
    title: "Economizar em grupo",
    description: "Divida metas e vaquinhas com amigos mantendo seus saldos privados.",
    homeSummary: "Preparamos o atalho de grupos compartilhados e conexões na sua trilha.",
    icon: Users,
  },
] as const;

export const ONBOARDING_GOAL_BY_VALUE = new Map<OnboardingGoal, OnboardingGoalOption>(
  ONBOARDING_GOAL_OPTIONS.map((option) => [option.value, option]),
);

export interface QuickAccountPreset {
  key: string;
  label: string;
  name: string;
  type: AccountType;
  institution: string | null;
  color: string;
}

export const QUICK_ACCOUNT_PRESETS: readonly QuickAccountPreset[] = [
  {
    key: "nubank",
    label: "Nubank",
    name: "Nubank",
    type: "DIGITAL",
    institution: "Nubank",
    color: "#8A05BE",
  },
  {
    key: "inter",
    label: "Inter",
    name: "Inter",
    type: "DIGITAL",
    institution: "Banco Inter",
    color: "#FF7A00",
  },
  {
    key: "itau",
    label: "Itaú",
    name: "Itaú",
    type: "CHECKING",
    institution: "Itaú",
    color: "#EC7000",
  },
  {
    key: "santander",
    label: "Santander",
    name: "Santander",
    type: "CHECKING",
    institution: "Santander",
    color: "#CC0000",
  },
  {
    key: "cash",
    label: "Carteira",
    name: "Carteira",
    type: "CASH",
    institution: null,
    color: "#0F766E",
  },
] as const;

export interface OnboardingTourStep {
  targetId: "nav-home" | "nav-accounts" | "nav-recurring" | "nav-goals";
  title: string;
  description: string;
  routeHref: string;
}

export const ONBOARDING_TOUR_STEPS: readonly OnboardingTourStep[] = [
  {
    targetId: "nav-home",
    title: "Visão Geral da sua carteira",
    description:
      "Aqui você acompanha saldo consolidado, fluxo de caixa mensal, orçamentos e compromissos pendentes por competência.",
    routeHref: "/",
  },
  {
    targetId: "nav-accounts",
    title: "Contas bancárias e carteiras",
    description:
      "Centralize bancos digitais, contas correntes e dinheiro físico. Cada lançamento confirmado atualiza o saldo automaticamente.",
    routeHref: "/accounts",
  },
  {
    targetId: "nav-recurring",
    title: "Contas fixas e recorrências",
    description:
      "Cadastre salário, aluguel ou assinaturas uma única vez e acompanhe vencimentos futuros sem depender de memória.",
    routeHref: "/recurring-transactions",
  },
  {
    targetId: "nav-goals",
    title: "Metas pessoais e grupos",
    description:
      "Crie reservas individuais com prazo e evolua qualquer meta para um grupo compartilhado com amigos mantendo seus dados privados.",
    routeHref: "/goals",
  },
] as const;
