"use client";

import { useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Sparkles,
  X,
} from "lucide-react";
import toast from "react-hot-toast";

import { ONBOARDING_GOAL_BY_VALUE } from "@/components/onboarding/onboarding-catalog";
import { useOnboarding } from "@/components/onboarding/onboarding-provider";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useOnboardingQuery } from "@/hooks/use-app-queries";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import { ApiClientError } from "@/services/api-client";
import { onboardingService } from "@/services/onboarding.service";

export function OnboardingChecklistCard() {
  const queryClient = useQueryClient();
  const { startTour } = useOnboarding();
  const { data: onboarding } = useOnboardingQuery();
  const [collapsed, setCollapsed] = useState(false);
  const [dismissing, setDismissing] = useState(false);

  if (!onboarding || !onboarding.shouldShowChecklist) {
    return null;
  }

  const allDone = onboarding.completedCount === onboarding.totalCount;
  const primaryGoal = onboarding.primaryGoals[0];
  const primaryGoalMeta = primaryGoal
    ? ONBOARDING_GOAL_BY_VALUE.get(primaryGoal)
    : undefined;

  const handleDismiss = async () => {
    if (dismissing) return;
    setDismissing(true);
    try {
      const updated = await onboardingService.updateMyOnboarding({
        dismissChecklist: true,
      });
      queryClient.setQueryData(queryKeys.onboarding, updated);
    } catch (error) {
      toast.error(
        error instanceof ApiClientError
          ? error.message
          : "Não foi possível ocultar o guia inicial.",
      );
    } finally {
      setDismissing(false);
    }
  };

  return (
    <Card size="sm" className="border-primary/25 bg-card">
      <CardHeader className="gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="gap-1 border-primary/35 text-primary">
                <Sparkles className="size-3" aria-hidden="true" />
                Primeiros passos
              </Badge>
              <span className="text-xs font-semibold text-foreground tabular-nums">
                {onboarding.completedCount} de {onboarding.totalCount}
              </span>
            </div>
            <CardTitle className="text-base">
              {allDone
                ? "Você dominou o essencial do Minha Carteira!"
                : "Configure sua carteira do seu jeito"}
            </CardTitle>
            <CardDescription>
              {allDone
                ? "Todos os passos iniciais recomendados foram concluídos com dados reais."
                : (primaryGoalMeta?.homeSummary ??
                  "Complete os passos abaixo para aproveitar o acompanhamento financeiro completo.")}
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!onboarding.tourCompletedAt && !allDone ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={startTour}
                className="cursor-pointer gap-1.5"
              >
                <Compass className="size-3.5" aria-hidden="true" />
                Tour rápido
              </Button>
            ) : null}

            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-expanded={!collapsed}
              aria-label={collapsed ? "Expandir passos iniciais" : "Recolher passos iniciais"}
              className="cursor-pointer"
            >
              {collapsed ? (
                <ChevronDown className="size-4" aria-hidden="true" />
              ) : (
                <ChevronUp className="size-4" aria-hidden="true" />
              )}
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              loading={dismissing}
              loadingText="Ocultando..."
              onClick={() => void handleDismiss()}
              className="cursor-pointer gap-1 text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" aria-hidden="true" />
              Dispensar
            </Button>
          </div>
        </div>

        {/* Barra de progresso suave */}
        <div
          role="progressbar"
          aria-valuenow={onboarding.progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Progresso dos primeiros passos"
          className="h-2 w-full overflow-hidden rounded-full bg-muted"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-300"
            style={{ width: `${onboarding.progressPercent}%` }}
          />
        </div>
      </CardHeader>

      {!collapsed ? (
        <CardContent className="space-y-3">
          {allDone ? (
            <div className="flex flex-col gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <CheckCircle2
                  className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <p className="text-xs leading-relaxed text-foreground">
                  Sua base financeira está configurada. Você pode ocultar este guia e reexibi-lo
                  quando quiser em Configurações.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                loading={dismissing}
                loadingText="Ocultando..."
                onClick={() => void handleDismiss()}
                className="shrink-0 cursor-pointer"
              >
                Concluir e ocultar
              </Button>
            </div>
          ) : null}

          <ul className="divide-y divide-border/70 rounded-xl border border-border/80 bg-background/60">
            {onboarding.steps.map((step, index) => (
              <li
                key={step.key}
                className="flex flex-col gap-2.5 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  {step.completed ? (
                    <CheckCircle2
                      className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border border-border bg-muted/50 text-[11px] font-semibold text-muted-foreground">
                      {index + 1}
                    </span>
                  )}

                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p
                        className={cn(
                          "text-sm font-medium",
                          step.completed
                            ? "text-muted-foreground line-through"
                            : "text-foreground",
                        )}
                      >
                        {step.title}
                      </p>
                      {step.highlighted && !step.completed ? (
                        <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                          Recomendado para você
                        </Badge>
                      ) : null}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {step.description}
                    </p>
                  </div>
                </div>

                {!step.completed ? (
                  <Link
                    href={step.actionHref}
                    className={cn(
                      buttonVariants({
                        variant: step.highlighted ? "default" : "outline",
                        size: "xs",
                      }),
                      "shrink-0 cursor-pointer gap-1 self-start sm:self-center",
                    )}
                  >
                    {step.actionLabel}
                    <ArrowRight className="size-3" aria-hidden="true" />
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        </CardContent>
      ) : null}
    </Card>
  );
}
