import { Target, type LucideIcon } from "lucide-react";
import { CATEGORY_ICON_OPTIONS } from "@/components/categories/category-catalog";
import type { IconPickerOption } from "@/components/ui/icon-picker";
import type { GoalStatus } from "@/services/goals.service";

export const GOAL_STATUS_LABEL: Record<GoalStatus, string> = {
  ACTIVE: "Ativa",
  PAUSED: "Pausada",
  COMPLETED: "Concluída",
  CONVERTED: "Convertida",
};

export const GOAL_STATUS_BADGE_VARIANT: Record<
  GoalStatus,
  "success" | "warning" | "outline"
> = {
  ACTIVE: "success",
  PAUSED: "warning",
  COMPLETED: "outline",
  CONVERTED: "outline",
};

export const GOAL_STATUS_BADGE_CLASS: Partial<Record<GoalStatus, string>> = {
  COMPLETED:
    "border-sky-500/30 bg-sky-500/15 text-sky-700 dark:text-sky-300",
  CONVERTED:
    "border-[#015363]/30 bg-teal-500/15 text-[#015363] dark:border-[#00C7C4]/35 dark:text-[#00C7C4]",
};

export const GOAL_COLOR_OPTIONS = [
  { label: "Ciano", value: "#00C7C4" },
  { label: "Petróleo", value: "#015363" },
  { label: "Marinho", value: "#012048" },
  { label: "Esmeralda", value: "#16A34A" },
  { label: "Âmbar", value: "#F59E0B" },
  { label: "Coral", value: "#EF4444" },
  { label: "Índigo", value: "#6366F1" },
  { label: "Rosa", value: "#EC4899" },
] as const;

export const GOAL_ICON_OPTIONS: readonly IconPickerOption[] = [
  { key: "target", label: "Objetivo", icon: Target },
  ...CATEGORY_ICON_OPTIONS,
];

const GOAL_ICON_BY_KEY = new Map<string, LucideIcon>(
  GOAL_ICON_OPTIONS.map((item) => [item.key, item.icon]),
);

export function resolveGoalIcon(iconName: string | null | undefined): LucideIcon {
  if (!iconName) return Target;
  return GOAL_ICON_BY_KEY.get(iconName.trim().toLowerCase()) ?? Target;
}
