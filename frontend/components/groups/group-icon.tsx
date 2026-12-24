"use client";

import { createElement } from "react";
import { resolveGroupIcon } from "@/components/groups/group-catalog";

export function GroupIcon({
  name,
  className,
}: {
  name: string | null | undefined;
  className?: string;
}) {
  return createElement(resolveGroupIcon(name), {
    className,
    "aria-hidden": true,
  });
}
