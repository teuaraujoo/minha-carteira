import { Target, Users, type LucideIcon } from "lucide-react";
import { CATEGORY_ICON_OPTIONS } from "@/components/categories/category-catalog";
import type { IconPickerOption } from "@/components/ui/icon-picker";

export const GROUP_ICON_OPTIONS: readonly IconPickerOption[] = [
  { key: "users", label: "Grupo", icon: Users },
  { key: "target", label: "Objetivo", icon: Target },
  ...CATEGORY_ICON_OPTIONS,
];

const GROUP_ICON_BY_KEY = new Map<string, LucideIcon>(
  GROUP_ICON_OPTIONS.map((item) => [item.key, item.icon]),
);

export function resolveGroupIcon(iconName: string | null | undefined): LucideIcon {
  if (!iconName) return Users;
  return GROUP_ICON_BY_KEY.get(iconName.trim().toLowerCase()) ?? Users;
}
