"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Play,
  Repeat,
  Search,
  Trash2,
  Wrench,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  AdminConfirmDialog,
  AdminErrorState,
  AdminPageHeader,
  AdminPaginationBar,
  AdminStatusBadge,
  RECURRING_FREQUENCY_LABELS,
  formatAdminDate,
  formatAdminDateTime,
  getAdminErrorMessage,
  useDebouncedValue,
} from "@/components/admin/admin-shared";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import {
  invalidateAdminJobsAndOverview,
  useAdminRecurringHealthQuery,
} from "@/hooks/use-admin-queries";
import { cn } from "@/lib/utils";
import {
  adminService,
  type ProcessDueRecurringResultDto,
  type PurgeInactiveAccountsSummaryDto,
} from "@/services/admin.service";

export function AdminJobsView() {
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [onlyFailing, setOnlyFailing] = useState(true);
  const [searchInput, setSearchInput] = useState("");
  const [confirmJob, setConfirmJob] = useState<"recurring" | "purge" | null>(
    null,
  );
  const [isRunningJob, setIsRunningJob] = useState(false);
  const [lastRecurringResult, setLastRecurringResult] =
    useState<ProcessDueRecurringResultDto | null>(null);
  const [lastPurgeResult, setLastPurgeResult] =
    useState<PurgeInactiveAccountsSummaryDto | null>(null);

  const debouncedSearch = useDebouncedValue(searchInput.trim(), 300);

  const { data, isLoading, isFetching, error, refetch } =
    useAdminRecurringHealthQuery({
      page,
      pageSize: 15,
      onlyFailing,
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
    });

  const rules = data?.items ?? [];

  async function handleConfirmRunJob() {
    if (!confirmJob) return;
    setIsRunningJob(true);
    try {
      if (confirmJob === "recurring") {
        const result = await adminService.runRecurringJob();
        setLastRecurringResult(result);
        toast.success(
          `Recorrências processadas: ${result.transactionsCreated} transação(ões) gerada(s).`,
        );
      } else {
        const result = await adminService.runPurgeInactiveJob();
        setLastPurgeResult(result);
        toast.success(
          `Expurgo concluído: ${result.deletedCount} conta(s) excluída(s).`,
        );
      }
      await invalidateAdminJobsAndOverview(queryClient);
      setConfirmJob(null);
    } catch (err) {
      toast.error(
        getAdminErrorMessage(
          err,
          "Não foi possível executar o job administrativo.",
        ),
      );
    } finally {
      setIsRunningJob(false);
    }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Jobs & Saúde das Recorrências"
        description="Execute rotinas operacionais manualmente e acompanhe regras recorrentes com falhas consecutivas."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Repeat
                className="size-4 text-[#015363] dark:text-[#00C7C4]"
                aria-hidden="true"
              />
              Processar Recorrências Pendentes
            </CardTitle>
            <CardDescription>
              Avalia regras ativas com data de execução vencida e gera as transações correspondentes.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button
              type="button"
              disabled={isRunningJob}
              onClick={() => setConfirmJob("recurring")}
              className="cursor-pointer"
            >
              <Play className="size-4" aria-hidden="true" />
              Executar job de recorrências
            </Button>

            {lastRecurringResult ? (
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-muted/30 p-3 text-xs sm:grid-cols-3">
                <div>
                  <span className="text-muted-foreground">Data base</span>
                  <p className="font-medium text-foreground">
                    {formatAdminDate(lastRecurringResult.referenceDate)}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Avaliadas</span>
                  <p className="font-semibold text-foreground tabular-nums">
                    {lastRecurringResult.rulesScanned}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Transações criadas</span>
                  <p className="font-semibold text-foreground tabular-nums">
                    {lastRecurringResult.transactionsCreated}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Encerradas</span>
                  <p className="font-medium text-foreground tabular-nums">
                    {lastRecurringResult.rulesClosed}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Ignoradas</span>
                  <p className="font-medium text-foreground tabular-nums">
                    {lastRecurringResult.rulesSkippedLocked +
                      lastRecurringResult.rulesSkippedInactiveEntity}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Com falha</span>
                  <p className="font-semibold text-destructive tabular-nums">
                    {lastRecurringResult.rulesFailed}
                  </p>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Trash2
                className="size-4 text-destructive"
                aria-hidden="true"
              />
              Expurgo de Contas Inativas
            </CardTitle>
            <CardDescription>
              Processa a exclusão definitiva de contas inativas que ultrapassaram o período de retenção.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button
              type="button"
              variant="destructive"
              disabled={isRunningJob}
              onClick={() => setConfirmJob("purge")}
              className="cursor-pointer"
            >
              <Play className="size-4" aria-hidden="true" />
              Executar expurgo manual
            </Button>

            {lastPurgeResult ? (
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-muted/30 p-3 text-xs sm:grid-cols-3">
                <div>
                  <span className="text-muted-foreground">Data de corte</span>
                  <p className="font-medium text-foreground">
                    {formatAdminDate(lastPurgeResult.cutoffDate)}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Processadas</span>
                  <p className="font-semibold text-foreground tabular-nums">
                    {lastPurgeResult.processedCount}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Excluídas</span>
                  <p className="font-semibold text-foreground tabular-nums">
                    {lastPurgeResult.deletedCount}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Adiadas</span>
                  <p className="font-medium text-foreground tabular-nums">
                    {lastPurgeResult.deferredCount}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Grupos transferidos</span>
                  <p className="font-medium text-foreground tabular-nums">
                    {lastPurgeResult.transferredGroupsCount}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Falhas</span>
                  <p className="font-semibold text-destructive tabular-nums">
                    {lastPurgeResult.failedCount}
                  </p>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Saúde das Regras Recorrentes</CardTitle>
              <CardDescription>
                Acompanhe execuções, últimas datas processadas e mensagens de erro sem exposição de valores.
              </CardDescription>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={onlyFailing}
              onClick={() => {
                setOnlyFailing((prev) => !prev);
                setPage(1);
              }}
              className="inline-flex cursor-pointer items-center gap-2 self-start rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted sm:self-auto"
            >
              <span
                className={cn(
                  "inline-flex h-5 w-9 items-center rounded-full p-0.5 transition-colors",
                  onlyFailing ? "bg-[#015363] dark:bg-[#00C7C4]" : "bg-muted-foreground/30",
                )}
              >
                <span
                  className={cn(
                    "size-4 rounded-full bg-white shadow-xs transition-transform",
                    onlyFailing ? "translate-x-4" : "translate-x-0",
                  )}
                />
              </span>
              Somente com falha
            </button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="relative max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={searchInput}
              onChange={(event) => {
                setSearchInput(event.target.value);
                setPage(1);
              }}
              placeholder="Buscar regra, erro ou usuário..."
              aria-label="Buscar regras recorrentes"
              className="pl-9"
            />
          </div>

          {error ? (
            <AdminErrorState
              description={getAdminErrorMessage(
                error,
                "Não foi possível carregar a saúde das recorrências.",
              )}
              onRetry={() => void refetch()}
            />
          ) : isLoading ? (
            <div className="space-y-2.5" aria-busy="true">
              {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="h-16 animate-pulse rounded-xl bg-muted" />
              ))}
            </div>
          ) : rules.length === 0 ? (
            <Empty className="border-border py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Wrench className="size-5" aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle>Nenhuma recorrência encontrada</EmptyTitle>
                <EmptyDescription>
                  {onlyFailing
                    ? "Nenhuma regra recorrente apresenta erro no momento."
                    : "Não há regras recorrentes compatíveis com a busca."}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="space-y-3 md:hidden">
                {rules.map((rule) => (
                  <div
                    key={rule.id}
                    className="space-y-2.5 rounded-xl border border-border bg-card p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {rule.name}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {rule.user.name} ({rule.user.email})
                        </p>
                      </div>
                      <AdminStatusBadge
                        variant={
                          rule.consecutiveFailures > 0
                            ? "destructive"
                            : rule.status === "ACTIVE"
                              ? "success"
                              : "muted"
                        }
                      >
                        {rule.consecutiveFailures > 0
                          ? `${rule.consecutiveFailures} falha(s)`
                          : rule.status}
                      </AdminStatusBadge>
                    </div>

                    <div className="space-y-1 text-xs text-muted-foreground">
                      <p>
                        Frequência: {RECURRING_FREQUENCY_LABELS[rule.frequency]} (a
                        cada {rule.interval})
                      </p>
                      <p>Próxima execução: {formatAdminDate(rule.nextRunDate)}</p>
                      <p>
                        Último processamento:{" "}
                        {formatAdminDateTime(rule.lastProcessedAt)}
                      </p>
                      {rule.lastErrorMessage ? (
                        <p className="rounded-lg bg-destructive/10 p-2 text-destructive">
                          {rule.lastErrorMessage}
                        </p>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                      <th className="py-3 pr-4">Regra &amp; Usuário</th>
                      <th className="px-4 py-3">Frequência</th>
                      <th className="px-4 py-3">Status / Falhas</th>
                      <th className="px-4 py-3">Próxima execução</th>
                      <th className="px-4 py-3">Último erro</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {rules.map((rule) => (
                      <tr key={rule.id} className="hover:bg-muted/30">
                        <td className="py-3.5 pr-4">
                          <p className="font-medium text-foreground">
                            {rule.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {rule.user.name} • {rule.user.email}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-muted-foreground">
                          {RECURRING_FREQUENCY_LABELS[rule.frequency]} (a cada{" "}
                          {rule.interval})
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <AdminStatusBadge
                              variant={
                                rule.status === "ACTIVE" ? "success" : "muted"
                              }
                            >
                              {rule.status}
                            </AdminStatusBadge>
                            {rule.consecutiveFailures > 0 ? (
                              <AdminStatusBadge variant="destructive">
                                {rule.consecutiveFailures} falha(s)
                              </AdminStatusBadge>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-muted-foreground tabular-nums">
                          {formatAdminDate(rule.nextRunDate)}
                        </td>
                        <td className="max-w-xs px-4 py-3.5">
                          {rule.lastErrorMessage ? (
                            <div>
                              <p className="truncate text-xs text-destructive">
                                {rule.lastErrorMessage}
                              </p>
                              <p className="text-[11px] text-muted-foreground">
                                {formatAdminDateTime(rule.lastErrorAt)}
                              </p>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              Sem erro recente
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <AdminPaginationBar
                pagination={data?.pagination}
                onPageChange={setPage}
                isFetching={isFetching}
              />
            </>
          )}
        </CardContent>
      </Card>

      <AdminConfirmDialog
        open={Boolean(confirmJob)}
        onOpenChange={(open) => {
          if (!open) setConfirmJob(null);
        }}
        title={
          confirmJob === "recurring"
            ? "Executar job de recorrências"
            : "Executar expurgo de contas inativas"
        }
        description={
          confirmJob === "recurring"
            ? "O backend processará imediatamente todas as regras recorrentes vencidas em lote."
            : "Contas inativas elegíveis pela política de retenção serão permanentemente excluídas agora."
        }
        confirmLabel={
          confirmJob === "recurring" ? "Executar agora" : "Confirmar expurgo"
        }
        confirmVariant={confirmJob === "purge" ? "destructive" : "default"}
        isPending={isRunningJob}
        onConfirm={handleConfirmRunJob}
      />
    </div>
  );
}
