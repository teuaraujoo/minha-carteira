import {
  Car,
  GraduationCap,
  Heart,
  Home,
  Laptop,
  PiggyBank,
  Plane,
  ShieldCheck,
  Sparkles,
  Target,
  type LucideIcon,
} from "lucide-react";
import type { GoalStatus } from "@/services/goals.service";

export const GOAL_STATUS_LABEL: Record<GoalStatus, string> = {
  ACTIVE: "Ativa",
  PAUSED: "Pausada",
  COMPLETED: "Concluída",
  CONVERTED: "Convertida",
};

export const GOAL_STATUS_BADGE_VARIANT: Record<GoalStatus, "default" | "secondary" | "outline"> = {
  ACTIVE: "default",
  PAUSED: "outline",
  COMPLETED: "secondary",
  CONVERTED: "outline",
};

export const GOAL_STATUS_BADGE_CLASS: Partial<Record<GoalStatus, string>> = {
  CONVERTED: "border-[#00C7C4]/50 bg-[#00C7C4]/10 text-[#015363] dark:text-[#00C7C4]",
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

export const GOAL_ICON_OPTIONS: Array<{ value: string; label: string; Icon: LucideIcon }> = [
  { value: "target", label: "Objetivo", Icon: Target },
  { value: "piggy-bank", label: "Cofrinho", Icon: PiggyBank },
  { value: "shield-check", label: "Reserva", Icon: ShieldCheck },
  { value: "plane", label: "Viagem", Icon: Plane },
  { value: "home", label: "Casa", Icon: Home },
  { value: "car", label: "Veículo", Icon: Car },
  { value: "laptop", label: "Tecnologia", Icon: Laptop },
  { value: "graduation-cap", label: "Educação", Icon: GraduationCap },
  { value: "heart", label: "Saúde", Icon: Heart },
  { value: "sparkles", label: "Projeto", Icon: Sparkles },
];

export function resolveGoalIcon(iconName: string | null): LucideIcon {
  return GOAL_ICON_OPTIONS.find((item) => item.value === iconName)?.Icon ?? Target;
}
