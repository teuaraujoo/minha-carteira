"use client";

import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  FolderKanban,
  MailCheck,
  RefreshCw,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  Users,
  Wrench,
} from "lucide-react";
import {
  AdminErrorState,
  AdminPageHeader,
  AdminStatusBadge,
  FAILURE_SOURCE_LABELS,
  getAdminErrorMessage,
} from "@/components/admin/admin-shared";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useAdminOverviewQuery } from "@/hooks/use-admin-queries";
import type { AdminOperationalFailureSource } from "@/services/admin.service";

const FAILURE_SOURCE_ORDER: readonly AdminOperationalFailureSource[] = [
  "EMAIL",
  "NOTIFICATION",
  "RECURRING_PROCESSING",
  "ACCOUNT_PURGE",
];

const ADMIN_MODULES = [
  {
    href: "/admin/users",
    title: "Usuários",
    description: "Pesquise contas, inspecione metadados, suspenda, reative ou revogue sessões.",
    icon: Users,
  },
  {
    href: "/admin/invites",
    title: "Lançamento & Convites",
    description: "Controle o modo somente convidados e emita, reenvie ou revogue convites.",
    icon: MailCheck,
  },
  {
    href: "/admin/failures",
    title: "Central de Falhas",
    description: "Investigue falhas operacionais por origem e resolva ou reabra incidentes.",
    icon: AlertTriangle,
  },
  {
    href: "/admin/jobs",
    title: "Jobs & Recorrências",
    description: "Monitore regras recorrentes com falha e dispare rotinas manuais.",
    icon: Wrench,
  },
  {
    href: "/admin/categories",
    title: "Categorias Padrão",
    description: "Gerencie categorias globais sugeridas para novas contas na plataforma.",
    icon: FolderKanban,
  },
  {
    href: "/admin/audit",
    title: "Auditoria Admin",
    description: "Consulte o histórico completo de ações administrativas registradas.",
    icon: ScrollText,
  },
] as const;

export function AdminOverviewView() {
  const { data, isLoading, isFetching, error, refetch } = useAdminOverviewQuery();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Visão Geral Operacional"
        description="Acompanhe a saúde técnica, acesso de usuários e recursos globais da plataforma."
        badge={
          <AdminStatusBadge variant="secondary" className="gap-1">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Ambiente Admin
          </AdminStatusBadge>
        }
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="cursor-pointer"
          >
            <RefreshCw
              className={isFetching ? "size-4 animate-spin" : "size-4"}
              aria-hidden="true"
            />
            Atualizar dados
          </Button>
        }
      />

      {error ? (
        <AdminErrorState
          description={getAdminErrorMessage(
            error,
            "Não foi possível carregar os indicadores do painel administrativo.",
          )}
          onRetry={() => void refetch()}
        />
      ) : null}

      {isLoading ? (
        <div
          className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          aria-busy="true"
          aria-label="Carregando métricas administrativas"
        >
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="h-44 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      ) : data ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2">
                <CardDescription>Usuários</CardDescription>
                <Users className="size-4 text-[#015363] dark:text-[#00C7C4]" aria-hidden="true" />
              </div>
              <CardTitle className="text-3xl font-bold tabular-nums">
                {data.users.total}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-muted-foreground">
              <div className="flex items-center justify-between">
                <span>Ativos</span>
                <span className="font-semibold text-foreground tabular-nums">
                  {data.users.active}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Inativos (conta própria)</span>
                <span className="font-medium text-foreground tabular-nums">
                  {data.users.inactiveSelf}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Suspensos por admin</span>
                <span className="font-medium text-destructive tabular-nums">
                  {data.users.suspendedByAdmin}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-border pt-2">
                <span>Novos (7d / 30d)</span>
                <span className="font-medium text-foreground tabular-nums">
                  {data.users.newLast7Days} / {data.users.newLast30Days}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Onboarding concluído</span>
                <span className="font-medium text-foreground tabular-nums">
                  {data.users.onboardingCompletedCount}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2">
                <CardDescription>Lançamento &amp; Convites</CardDescription>
                <MailCheck className="size-4 text-[#015363] dark:text-[#00C7C4]" aria-hidden="true" />
              </div>
              <div className="pt-1">
                <AdminStatusBadge
                  variant={data.access.inviteOnlyEnabled ? "warning" : "success"}
                >
                  {data.access.inviteOnlyEnabled
                    ? "Somente convidados"
                    : "Cadastro aberto"}
                </AdminStatusBadge>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-muted-foreground">
              <div className="flex items-center justify-between">
                <span>Convites pendentes</span>
                <span className="font-semibold text-foreground tabular-nums">
                  {data.access.pendingInvites}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Convites utilizados</span>
                <span className="font-medium text-foreground tabular-nums">
                  {data.access.usedInvites}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Pendentes expirados</span>
                <span className="font-medium text-destructive tabular-nums">
                  {data.access.expiredPendingInvites}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2">
                <CardDescription>Saúde &amp; Falhas</CardDescription>
                <ShieldAlert
                  className={
                    data.health.openFailuresTotal > 0
                      ? "size-4 text-destructive"
                      : "size-4 text-[#015363] dark:text-[#00C7C4]"
                  }
                  aria-hidden="true"
                />
              </div>
              <div className="flex items-baseline gap-2">
                <CardTitle className="text-3xl font-bold tabular-nums">
                  {data.health.openFailuresTotal}
                </CardTitle>
                <span className="text-xs text-muted-foreground">
                  abertas ({data.health.openFailuresLast24h} em 24h)
                </span>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-muted-foreground">
              {FAILURE_SOURCE_ORDER.map((source) => (
                <div key={source} className="flex items-center justify-between">
                  <span>{FAILURE_SOURCE_LABELS[source]}</span>
                  <span className="font-medium text-foreground tabular-nums">
                    {data.health.openFailuresBySource[source] ?? 0}
                  </span>
                </div>
              ))}
              <div className="flex items-center justify-between border-t border-border pt-2">
                <span>Recorrências com erro / ativas</span>
                <span className="font-medium text-foreground tabular-nums">
                  {data.health.failingRecurringRulesCount} /{" "}
                  {data.health.activeRecurringRulesCount}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2">
                <CardDescription>Categorias Padrão</CardDescription>
                <FolderKanban
                  className="size-4 text-[#015363] dark:text-[#00C7C4]"
                  aria-hidden="true"
                />
              </div>
              <CardTitle className="text-3xl font-bold tabular-nums">
                {data.categories.defaultActive}
                <span className="ml-1.5 text-base font-normal text-muted-foreground">
                  / {data.categories.defaultTotal}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-muted-foreground">
              <div className="flex items-center justify-between">
                <span>Ativas para novos usuários</span>
                <span className="font-semibold text-foreground tabular-nums">
                  {data.categories.defaultActive}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Inativas</span>
                <span className="font-medium text-foreground tabular-nums">
                  {Math.max(
                    0,
                    data.categories.defaultTotal - data.categories.defaultActive,
                  )}
                </span>
              </div>
              <div className="flex items-center gap-1.5 border-t border-border pt-2 text-[11px]">
                <Activity className="size-3.5 text-[#00C7C4]" aria-hidden="true" />
                <span>Somente dados operacionais sem saldos ou extratos</span>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      <section aria-labelledby="admin-modules-heading" className="space-y-3">
        <h2
          id="admin-modules-heading"
          className="text-sm font-semibold uppercase tracking-wide text-muted-foreground"
        >
          Atalhos dos Módulos
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ADMIN_MODULES.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="group flex flex-col justify-between gap-3 rounded-2xl border border-border bg-card p-5 transition-colors hover:border-[#00C7C4]/60 hover:bg-muted/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="flex size-9 items-center justify-center rounded-xl bg-[#012048]/10 text-[#012048] dark:bg-[#00C7C4]/15 dark:text-[#00C7C4]">
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <ArrowRight
                      className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="text-sm font-semibold text-foreground">{item.title}</p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
