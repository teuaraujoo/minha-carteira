"use client";

import { createElement } from "react";
import { resolveGoalIcon } from "@/components/goals/goal-catalog";

export function GoalIcon({
  name,
  className,
}: {
  name: string | null | undefined;
  className?: string;
}) {
  return createElement(resolveGoalIcon(name), {
    className,
    "aria-hidden": true,
  });
}
