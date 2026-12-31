"use client";

import { useState } from "react";
import { FileJson, ScrollText } from "lucide-react";
import {
  AUDIT_ACTION_LABELS,
  AdminErrorState,
  AdminPageHeader,
  AdminPaginationBar,
  AdminStatusBadge,
  formatAdminDateTime,
  getAdminErrorMessage,
  useDebouncedValue,
} from "@/components/admin/admin-shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { useAdminAuditLogsQuery } from "@/hooks/use-admin-queries";
import type {
  AdminAuditAction,
  AdminAuditLogDto,
} from "@/services/admin.service";

const ACTION_FILTER_ITEMS: Record<"ALL" | AdminAuditAction, string> = {
  ALL: "Todas as ações",
  ...AUDIT_ACTION_LABELS,
};

export function AdminAuditView() {
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState<"ALL" | AdminAuditAction>(
    "ALL",
  );
  const [targetTypeInput, setTargetTypeInput] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [selectedLog, setSelectedLog] = useState<AdminAuditLogDto | null>(null);

  const debouncedTargetType = useDebouncedValue(targetTypeInput.trim(), 300);

  const { data, isLoading, isFetching, error, refetch } =
    useAdminAuditLogsQuery({
      page,
      pageSize: 20,
      ...(actionFilter !== "ALL" ? { action: actionFilter } : {}),
      ...(debouncedTargetType ? { targetType: debouncedTargetType } : {}),
      ...(dateFrom ? { dateFrom } : {}),
      ...(dateTo ? { dateTo } : {}),
    });

  const logs = data?.items ?? [];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Auditoria Administrativa"
        description="Histórico imutável de ações executadas no painel administrativo com autor, alvo e contexto."
      />

      <Card>
        <CardContent className="space-y-4 pt-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Select
              items={ACTION_FILTER_ITEMS}
              value={actionFilter}
              onValueChange={(value) => {
                setActionFilter((value as "ALL" | AdminAuditAction) ?? "ALL");
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filtrar por ação administrativa">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(ACTION_FILTER_ITEMS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Input
              value={targetTypeInput}
              onChange={(event) => {
                setTargetTypeInput(event.target.value);
                setPage(1);
              }}
              placeholder="Tipo do alvo (ex.: USER, INVITE)..."
              aria-label="Filtrar por tipo de alvo"
            />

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

          {error ? (
            <AdminErrorState
              description={getAdminErrorMessage(
                error,
                "Não foi possível carregar os registros de auditoria.",
              )}
              onRetry={() => void refetch()}
            />
          ) : isLoading ? (
            <div className="space-y-2.5" aria-busy="true">
              {Array.from({ length: 6 }, (_, index) => (
                <div key={index} className="h-14 animate-pulse rounded-xl bg-muted" />
              ))}
            </div>
          ) : logs.length === 0 ? (
            <Empty className="border-border py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ScrollText className="size-5" aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle>Nenhum registro de auditoria</EmptyTitle>
                <EmptyDescription>
                  Não foram encontrados eventos para os filtros aplicados.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="space-y-3 md:hidden">
                {logs.map((log) => (
                  <div
                    key={log.id}
                    className="space-y-2.5 rounded-xl border border-border bg-card p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <AdminStatusBadge variant="secondary">
                        {AUDIT_ACTION_LABELS[log.action] ?? log.action}
                      </AdminStatusBadge>
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        {formatAdminDateTime(log.createdAt)}
                      </span>
                    </div>

                    <div className="space-y-1 text-xs text-muted-foreground">
                      <p>
                        <span className="font-medium text-foreground">Autor:</span>{" "}
                        {log.actor
                          ? `${log.actor.name} (${log.actor.email})`
                          : "Sistema"}
                      </p>
                      <p>
                        <span className="font-medium text-foreground">Alvo:</span>{" "}
                        <span className="font-mono">
                          {log.targetType}
                          {log.targetId ? ` • ${log.targetId}` : ""}
                        </span>
                      </p>
                      {log.reason ? (
                        <p>
                          <span className="font-medium text-foreground">
                            Motivo:
                          </span>{" "}
                          {log.reason}
                        </p>
                      ) : null}
                      {log.ipAddress ? (
                        <p>
                          <span className="font-medium text-foreground">IP:</span>{" "}
                          <span className="font-mono">{log.ipAddress}</span>
                        </p>
                      ) : null}
                    </div>

                    {log.metadata ? (
                      <div className="border-t border-border pt-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setSelectedLog(log)}
                          className="cursor-pointer"
                        >
                          <FileJson className="size-3.5" aria-hidden="true" />
                          Ver metadados
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                      <th className="py-3 pr-4">Ação</th>
                      <th className="px-4 py-3">Autor</th>
                      <th className="px-4 py-3">Alvo</th>
                      <th className="px-4 py-3">Motivo / IP</th>
                      <th className="px-4 py-3">Data</th>
                      <th className="py-3 pl-4 text-right">Metadados</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {logs.map((log) => (
                      <tr key={log.id} className="hover:bg-muted/30">
                        <td className="py-3.5 pr-4">
                          <AdminStatusBadge variant="secondary">
                            {AUDIT_ACTION_LABELS[log.action] ?? log.action}
                          </AdminStatusBadge>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          {log.actor ? (
                            <div>
                              <p className="font-medium text-foreground">
                                {log.actor.name}
                              </p>
                              <p className="text-muted-foreground">
                                {log.actor.email}
                              </p>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">Sistema</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs text-muted-foreground">
                          <p className="font-medium text-foreground">
                            {log.targetType}
                          </p>
                          {log.targetId ? (
                            <p className="max-w-[180px] truncate">
                              {log.targetId}
                            </p>
                          ) : null}
                        </td>
                        <td className="max-w-xs px-4 py-3.5 text-xs text-muted-foreground">
                          {log.reason ? (
                            <p className="truncate text-foreground">
                              {log.reason}
                            </p>
                          ) : null}
                          {log.ipAddress ? (
                            <p className="font-mono text-[11px]">
                              {log.ipAddress}
                            </p>
                          ) : !log.reason ? (
                            "—"
                          ) : null}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-muted-foreground tabular-nums">
                          {formatAdminDateTime(log.createdAt)}
                        </td>
                        <td className="py-3.5 pl-4 text-right">
                          {log.metadata ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setSelectedLog(log)}
                              className="cursor-pointer"
                            >
                              <FileJson
                                className="size-4"
                                aria-hidden="true"
                              />
                              JSON
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              —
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

      <Dialog
        open={Boolean(selectedLog)}
        onOpenChange={(open) => {
          if (!open) setSelectedLog(null);
        }}
      >
        <DialogContent className="flex max-h-[90dvh] flex-col overflow-hidden p-0 sm:max-w-xl">
          <DialogHeader className="px-6 pt-6 pb-2">
            <DialogTitle>Metadados da Auditoria</DialogTitle>
            <DialogDescription>
              {selectedLog
                ? `${AUDIT_ACTION_LABELS[selectedLog.action] ?? selectedLog.action} em ${formatAdminDateTime(selectedLog.createdAt)}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-2">
            <pre className="overflow-x-auto rounded-xl border border-border bg-muted/40 p-3.5 font-mono text-xs text-foreground">
              {selectedLog?.metadata
                ? JSON.stringify(selectedLog.metadata, null, 2)
                : "{}"}
            </pre>
          </div>
          <DialogFooter className="sticky bottom-0 border-t border-border bg-card px-6 py-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSelectedLog(null)}
              className="cursor-pointer"
            >
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
