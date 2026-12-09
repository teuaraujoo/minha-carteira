"use client";

import Link from "next/link";
import { ArrowRight, Landmark } from "lucide-react";

import {
  ACCOUNT_TYPE_MAP,
  DEFAULT_ACCOUNT_COLOR,
} from "@/components/accounts/account-catalog";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatDisplayCurrency } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { DashboardAccountItemDto } from "@/services/dashboard.service";

interface DashboardAccountsCardProps {
  accounts: DashboardAccountItemDto[];
  hideValues: boolean;
}

export function DashboardAccountsCard({
  accounts,
  hideValues,
}: DashboardAccountsCardProps) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <div className="space-y-1">
          <CardTitle>
            <h3>Saldo por Conta</h3>
          </CardTitle>
          <CardDescription>
            Saldos atuais das suas contas financeiras ativas.
          </CardDescription>
        </div>
        <CardAction>
          <Link
            href="/accounts"
            className={cn(
              buttonVariants({ variant: "ghost", size: "xs" }),
              "gap-1 text-primary",
            )}
          >
            Ver todas
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent>
        {accounts.length === 0 ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/25 p-6 text-center">
            <span className="mb-2 flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <Landmark className="size-5" aria-hidden="true" />
            </span>
            <p className="text-sm font-medium text-foreground">
              Nenhuma conta ativa cadastrada
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Adicione sua primeira conta para acompanhar saldos e lançamentos.
            </p>
            <Link
              href="/accounts"
              className={cn(
                buttonVariants({ variant: "default", size: "sm" }),
                "mt-4",
              )}
            >
              Cadastrar conta
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-border/70">
            {accounts.map((account) => {
              const typeMeta = ACCOUNT_TYPE_MAP[account.type];
              const indicatorColor = account.color ?? DEFAULT_ACCOUNT_COLOR;
              const secondaryLabel = account.institution
                ? `${account.institution} · ${typeMeta.shortLabel}`
                : typeMeta.label;

              return (
                <li key={account.id}>
                  <Link
                    href={`/accounts/${account.id}`}
                    className="group flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="h-8 w-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: indicatorColor }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground group-hover:text-primary">
                          {account.name}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {secondaryLabel}
                        </p>
                      </div>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 text-sm font-semibold tabular-nums",
                        account.currentBalance < 0
                          ? "text-destructive"
                          : "text-foreground",
                      )}
                    >
                      {formatDisplayCurrency(account.currentBalance, hideValues)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
