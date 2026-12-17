"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  RotateCcw,
} from "lucide-react";

import { AppShell } from "@/components/app-shell";
import {
  formatCompetenceLabel,
  shiftCompetence,
} from "@/components/budgets/budget-catalog";
import { DashboardAccountsCard } from "@/components/dashboard/dashboard-accounts-card";
import { DashboardBudgetsCard } from "@/components/dashboard/dashboard-budgets-card";
import { formatCompetenceParam } from "@/components/dashboard/dashboard-catalog";
import { DashboardKpiCards } from "@/components/dashboard/dashboard-kpi-cards";
import { DashboardMonthlyFlowChart } from "@/components/dashboard/dashboard-monthly-flow-chart";
import { DashboardPendingCard } from "@/components/dashboard/dashboard-pending-card";
import { DashboardRecentTransactionsCard } from "@/components/dashboard/dashboard-recent-transactions-card";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  toggleHideValuesPreference,
  useHideValuesPreference,
} from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { ApiClientError } from "@/services/api-client";
import {
  dashboardService,
  type DashboardResponseDto,
} from "@/services/dashboard.service";

const DASHBOARD_MONTHS_WINDOW = 6;

function getCurrentUtcCompetence(): { year: number; month: number } {
  const now = new Date();
  return {
    year: now.getUTCFullYear(),
    month: now.getUTCMonth() + 1,
  };
}

export default function Home() {
  const hideValues = useHideValuesPreference();
  const currentCompetence = useMemo(() => getCurrentUtcCompetence(), []);

  const [competence, setCompetence] = useState(currentCompetence);
  const [dashboard, setDashboard] = useState<DashboardResponseDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const competenceParam = useMemo(
    () => formatCompetenceParam(competence.year, competence.month),
    [competence.year, competence.month],
  );

  const isCurrentCompetence =
    competence.year === currentCompetence.year &&
    competence.month === currentCompetence.month;

  useEffect(() => {
    let active = true;

    dashboardService
      .getDashboard({
        competence: competenceParam,
        months: DASHBOARD_MONTHS_WINDOW,
      })
      .then((data) => {
        if (!active) return;
        setDashboard(data);
        setErrorMessage(null);
      })
      .catch((error) => {
        if (!active) return;
        if (error instanceof ApiClientError && error.status === 401) {
          return;
        }
        const message =
          error instanceof Error
            ? error.message
            : "Não foi possível carregar os dados do dashboard.";
        setErrorMessage(message);
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [competenceParam, refreshTick]);

  const handleShiftCompetence = useCallback((deltaMonths: number) => {
    setIsLoading(true);
    setErrorMessage(null);
    setCompetence((prev) => shiftCompetence(prev.year, prev.month, deltaMonths));
  }, []);

  const handleResetCompetence = useCallback(() => {
    setIsLoading(true);
    setErrorMessage(null);
    setCompetence(currentCompetence);
  }, [currentCompetence]);

  const handleRetry = useCallback(() => {
    setIsLoading(true);
    setErrorMessage(null);
    setRefreshTick((prev) => prev + 1);
  }, []);

  return (
    <AppShell>
      <section
        aria-label="Visão Geral Financeira"
        className="@container space-y-6 page-fade-in"
      >
        {/* Cabeçalho compacto com navegador de competência e toggle de privacidade */}
        <Card size="sm">
          <CardContent className="flex flex-col gap-3 @[640px]:flex-row @[640px]:items-center @[640px]:justify-between">
            <div className="min-w-0 space-y-0.5">
              <h2 className="text-base font-semibold tracking-tight text-foreground">
                Resumo da competência
              </h2>
              <p className="text-xs text-muted-foreground">
                Acompanhe saldos, fluxo mensal, orçamentos e compromissos da sua carteira.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center rounded-xl border border-border bg-muted/30 p-0.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Mês anterior"
                  onClick={() => handleShiftCompetence(-1)}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </Button>
                <span className="min-w-32 px-2 text-center text-sm font-semibold text-foreground tabular-nums">
                  {formatCompetenceLabel(competence.year, competence.month)}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Próximo mês"
                  onClick={() => handleShiftCompetence(1)}
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
              </div>

              {!isCurrentCompetence ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleResetCompetence}
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  Mês atual
                </Button>
              ) : null}

              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label={
                  hideValues
                    ? "Exibir valores financeiros"
                    : "Ocultar valores financeiros"
                }
                aria-pressed={hideValues}
                onClick={toggleHideValuesPreference}
              >
                {hideValues ? (
                  <EyeOff className="size-4" aria-hidden="true" />
                ) : (
                  <Eye className="size-4" aria-hidden="true" />
                )}
              </Button>
            </div>
          </CardContent>
        </Card>

        {errorMessage ? (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive @[560px]:flex-row @[560px]:items-center @[560px]:justify-between"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">
                  Não foi possível carregar a visão geral
                </p>
                <p className="text-xs text-destructive/90">{errorMessage}</p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRetry}
              className="shrink-0 self-start border-destructive/40 bg-background text-destructive hover:bg-destructive/10 @[560px]:self-auto"
            >
              Tentar novamente
            </Button>
          </div>
        ) : null}

        {isLoading && !dashboard ? (
          <DashboardSkeleton />
        ) : dashboard ? (
          <div
            className={cn(
              "space-y-6 transition-opacity duration-200",
              isLoading && "opacity-70",
            )}
          >
            {/* 1. KPIs Principais */}
            <DashboardKpiCards
              summary={dashboard.summary}
              hideValues={hideValues}
            />

            {/* 2. Linha Analítica: Fluxo Mensal (8 cols) + Saldo por Conta (4 cols) */}
            <div className="grid grid-cols-1 gap-6 @[960px]:grid-cols-12">
              <div className="min-w-0 @[960px]:col-span-8">
                <DashboardMonthlyFlowChart
                  monthlyFlow={dashboard.monthlyFlow}
                  monthlyResult={dashboard.summary.monthlyResult}
                  hideValues={hideValues}
                />
              </div>
              <div className="min-w-0 @[960px]:col-span-4">
                <DashboardAccountsCard
                  accounts={dashboard.accounts}
                  hideValues={hideValues}
                />
              </div>
            </div>

            {/* 3. Linha Operacional: Orçamentos do Mês (6 cols) + Compromissos Pendentes (6 cols) */}
            <div className="grid grid-cols-1 gap-6 @[960px]:grid-cols-12">
              <div className="min-w-0 @[960px]:col-span-6">
                <DashboardBudgetsCard
                  budgets={dashboard.budgets}
                  hideValues={hideValues}
                />
              </div>
              <div className="min-w-0 @[960px]:col-span-6">
                <DashboardPendingCard
                  pending={dashboard.pendingTransactions}
                  hideValues={hideValues}
                />
              </div>
            </div>

            {/* 4. Últimas Movimentações */}
            <DashboardRecentTransactionsCard
              transactions={dashboard.recentTransactions}
              hideValues={hideValues}
            />
          </div>
        ) : null}
      </section>
    </AppShell>
  );
}
