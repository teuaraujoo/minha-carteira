"use client";

import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export function OfflineRetryButton() {
  return (
    <Button
      type="button"
      onClick={() => window.location.reload()}
      className="w-full cursor-pointer gap-2 sm:w-auto"
    >
      <RefreshCw className="size-4" aria-hidden="true" />
      Tentar novamente
    </Button>
  );
}
