"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  RotateCcw,
  Search,
} from "lucide-react";
import toast from "react-hot-toast";
import { AdminFailureDetailDialog } from "@/components/admin/admin-failure-detail-dialog";
import {
  AdminErrorState,
  AdminPageHeader,
  AdminPaginationBar,
  AdminStatusBadge,
  FAILURE_SEVERITY_META,
  FAILURE_SOURCE_LABELS,
  formatAdminDateTime,
  getAdminErrorMessage,
  useDebouncedValue,
} from "@/components/admin/admin-shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  invalidateAdminFailuresAndOverview,
  useAdminFailuresQuery,
} from "@/hooks/use-admin-queries";
import {
  adminService,
  type AdminFailureItemDto,
  type AdminFailureResolvedFilter,
  type AdminOperationalFailureSeverity,
  type AdminOperationalFailureSource,
} from "@/services/admin.service";

const SOURCE_FILTER_ITEMS = {
  ALL: "Todas as origens",
  EMAIL: FAILURE_SOURCE_LABELS.EMAIL,
  NOTIFICATION: FAILURE_SOURCE_LABELS.NOTIFICATION,
  RECURRING_PROCESSING: FAILURE_SOURCE_LABELS.RECURRING_PROCESSING,
  ACCOUNT_PURGE: FAILURE_SOURCE_LABELS.ACCOUNT_PURGE,
} as const;

const SEVERITY_FILTER_ITEMS = {
  ALL: "Todas as severidades",
  ERROR: "Erro",
  WARNING: "Alerta",
} as const;

const RESOLVED_FILTER_ITEMS = {
  open: "Em aberto",
  resolved: "Resolvidas",
  all: "Todas",
} as const;

export function AdminFailuresView() {
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [sourceFilter, setSourceFilter] = useState<
    "ALL" | AdminOperationalFailureSource
  >("ALL");
  const [severityFilter, setSeverityFilter] = useState<
    "ALL" | AdminOperationalFailureSeverity
  >("ALL");
  const [resolvedFilter, setResolvedFilter] =
    useState<AdminFailureResolvedFilter>("open");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [selectedFailureId, setSelectedFailureId] = useState<string | null>(
    null,
  );
  const [isMutating, setIsMutating] = useState(false);

  const debouncedSearch = useDebouncedValue(searchInput.trim(), 300);

  const { data, isLoading, isFetching, error, refetch } = useAdminFailuresQuery({
    page,
    pageSize: 15,
    resolved: resolvedFilter,
    ...(sourceFilter !== "ALL" ? { source: sourceFilter } : {}),
    ...(severityFilter !== "ALL" ? { severity: severityFilter } : {}),
    ...(debouncedSearch ? { search: debouncedSearch } : {}),
    ...(dateFrom ? { dateFrom } : {}),
    ...(dateTo ? { dateTo } : {}),
  });

  const failures = data?.items ?? [];

  async function handleResolve(failure: AdminFailureItemDto, note: string | null) {
    setIsMutating(true);
    try {
      await adminService.resolveFailure(failure.id, note);
      await invalidateAdminFailuresAndOverview(queryClient, failure.id);
      toast.success("Falha marcada como resolvida.");
    } catch (err) {
      toast.error(
        getAdminErrorMessage(err, "Não foi possível resolver esta falha."),
      );
    } finally {
      setIsMutating(false);
    }
  }

  async function handleReopen(failure: AdminFailureItemDto) {
    setIsMutating(true);
    try {
      await adminService.reopenFailure(failure.id);
      await invalidateAdminFailuresAndOverview(queryClient, failure.id);
      toast.success("Falha reaberta para acompanhamento.");
    } catch (err) {
      toast.error(
        getAdminErrorMessage(err, "Não foi possível reabrir esta falha."),
      );
    } finally {
      setIsMutating(false);
    }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Central de Falhas Operacionais"
        description="Inspecione ocorrências de e-mail, notificações, recorrências e expurgo, resolvendo ou reabrindo incidentes."
      />

      <Card>
        <CardContent className="space-y-4 pt-5">
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-6">
            <div className="relative md:col-span-2">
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
                placeholder="Buscar operação, código ou erro..."
                aria-label="Buscar falhas"
                className="pl-9"
              />
            </div>

            <Select
              items={SOURCE_FILTER_ITEMS}
              value={sourceFilter}
              onValueChange={(value) => {
                setSourceFilter(
                  (value as "ALL" | AdminOperationalFailureSource) ?? "ALL",
                );
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filtrar por origem">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(SOURCE_FILTER_ITEMS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              items={SEVERITY_FILTER_ITEMS}
              value={severityFilter}
              onValueChange={(value) => {
                setSeverityFilter(
                  (value as "ALL" | AdminOperationalFailureSeverity) ?? "ALL",
                );
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filtrar por severidade">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(SEVERITY_FILTER_ITEMS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              items={RESOLVED_FILTER_ITEMS}
              value={resolvedFilter}
              onValueChange={(value) => {
                setResolvedFilter(
                  (value as AdminFailureResolvedFilter) ?? "open",
                );
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filtrar por resolução">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(RESOLVED_FILTER_ITEMS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
              <Input
                type="date"
                value={dateFrom}
                onChange={(event) => {
                  setDateFrom(event.target.value);
                  setPage(1);
                }}
                aria-label="Data inicial"
                title="Data inicial"
              />
              <Input
                type="date"
                value={dateTo}
                onChange={(event) => {
                  setDateTo(event.target.value);
                  setPage(1);
                }}
                aria-label="Data final"
                title="Data final"
              />
            </div>
          </div>

          {error ? (
            <AdminErrorState
              description={getAdminErrorMessage(
                error,
                "Não foi possível carregar as falhas operacionais.",
              )}
              onRetry={() => void refetch()}
            />
          ) : isLoading ? (
            <div className="space-y-2.5" aria-busy="true">
              {Array.from({ length: 5 }, (_, index) => (
                <div key={index} className="h-16 animate-pulse rounded-xl bg-muted" />
              ))}
            </div>
          ) : failures.length === 0 ? (
            <Empty className="border-border py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <AlertTriangle className="size-5" aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle>Nenhuma falha encontrada</EmptyTitle>
                <EmptyDescription>
                  Não existem ocorrências compatíveis com os filtros selecionados.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="space-y-3 md:hidden">
                {failures.map((failure) => {
                  const severityMeta = FAILURE_SEVERITY_META[failure.severity];
                  return (
                    <div
                      key={failure.id}
                      className="space-y-3 rounded-xl border border-border bg-card p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <AdminStatusBadge variant="outline">
                            {FAILURE_SOURCE_LABELS[failure.source]}
                          </AdminStatusBadge>
                          <AdminStatusBadge variant={severityMeta.variant}>
                            {severityMeta.label}
                          </AdminStatusBadge>
                        </div>
                        <AdminStatusBadge
                          variant={failure.resolvedAt ? "success" : "warning"}
                        >
                          {failure.resolvedAt ? "Resolvida" : "Aberta"}
                        </AdminStatusBadge>
                      </div>

                      <div className="space-y-1">
                        <p className="font-mono text-xs font-medium text-foreground">
                          {failure.operation}
                        </p>
                        <p className="line-clamp-2 text-xs text-muted-foreground">
                          {failure.errorMessage}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                        <span>{failure.user?.email || "Sistema"}</span>
                        <span>{formatAdminDateTime(failure.createdAt)}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setSelectedFailureId(failure.id)}
                          className="cursor-pointer"
                        >
                          <Eye className="size-3.5" aria-hidden="true" />
                          Inspecionar
                        </Button>
                        {failure.resolvedAt ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isMutating}
                            onClick={() => void handleReopen(failure)}
                            className="cursor-pointer"
                          >
                            <RotateCcw className="size-3.5" aria-hidden="true" />
                            Reabrir
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="default"
                            size="sm"
                            disabled={isMutating}
                            onClick={() => void handleResolve(failure, null)}
                            className="cursor-pointer"
                          >
                            <CheckCircle2
                              className="size-3.5"
                              aria-hidden="true"
                            />
                            Resolver
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                      <th className="py-3 pr-4">Origem / Severidade</th>
                      <th className="px-4 py-3">Operação &amp; Mensagem</th>
                      <th className="px-4 py-3">Usuário</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Data</th>
                      <th className="py-3 pl-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {failures.map((failure) => {
                      const severityMeta =
                        FAILURE_SEVERITY_META[failure.severity];
                      return (
                        <tr key={failure.id} className="hover:bg-muted/30">
                          <td className="py-3.5 pr-4">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <AdminStatusBadge variant="outline">
                                {FAILURE_SOURCE_LABELS[failure.source]}
                              </AdminStatusBadge>
                              <AdminStatusBadge variant={severityMeta.variant}>
                                {severityMeta.label}
                              </AdminStatusBadge>
                            </div>
                          </td>
                          <td className="max-w-sm px-4 py-3.5">
                            <p className="truncate font-mono text-xs font-medium text-foreground">
                              {failure.operation}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {failure.errorMessage}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-muted-foreground">
                            {failure.user ? failure.user.email : "Sistema"}
                          </td>
                          <td className="px-4 py-3.5">
                            <AdminStatusBadge
                              variant={failure.resolvedAt ? "success" : "warning"}
                            >
                              {failure.resolvedAt ? "Resolvida" : "Aberta"}
                            </AdminStatusBadge>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-muted-foreground tabular-nums">
                            {formatAdminDateTime(failure.createdAt)}
                          </td>
                          <td className="py-3.5 pl-4">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setSelectedFailureId(failure.id)}
                                className="cursor-pointer"
                              >
                                <Eye className="size-4" aria-hidden="true" />
                                Detalhes
                              </Button>
                              {failure.resolvedAt ? (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={isMutating}
                                  onClick={() => void handleReopen(failure)}
                                  className="cursor-pointer"
                                >
                                  Reabrir
                                </Button>
                              ) : (
                                <Button
                                  type="button"
                                  variant="default"
                                  size="sm"
                                  disabled={isMutating}
                                  onClick={() => void handleResolve(failure, null)}
                                  className="cursor-pointer"
                                >
                                  Resolver
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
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

      <AdminFailureDetailDialog
        failureId={selectedFailureId}
        open={Boolean(selectedFailureId)}
        isMutating={isMutating}
        onOpenChange={(open) => {
          if (!open) setSelectedFailureId(null);
        }}
        onResolve={handleResolve}
        onReopen={handleReopen}
      />
    </div>
  );
}
