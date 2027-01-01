"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Pause,
  Pencil,
  PiggyBank,
  Play,
  RotateCcw,
  Trash2,
  Users,
} from "lucide-react";
import { ConvertGoalToGroupDialog } from "@/components/goals/convert-goal-to-group-dialog";
import {
  GOAL_STATUS_BADGE_CLASS,
  GOAL_STATUS_BADGE_VARIANT,
  GOAL_STATUS_LABEL,
} from "@/components/goals/goal-catalog";
import { GoalIcon } from "@/components/goals/goal-icon";
import { GoalContributionDialog } from "@/components/goals/goal-contribution-dialog";
import { GoalContributionsChart } from "@/components/goals/goal-contributions-chart";
import { GoalDeleteDialog } from "@/components/goals/goal-delete-dialog";
import { GoalFormDialog } from "@/components/goals/goal-form-dialog";
import { ActionMenu, type ActionMenuItem } from "@/components/ui/action-menu";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DeadlineAlert } from "@/components/ui/deadline-alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  invalidateAfterGoalMutation,
  useAccountsQuery,
} from "@/hooks/use-app-queries";
import { formatTargetDateBR, getDeadlineAlert } from "@/lib/deadline-alert";
import { formatCurrencyBRL } from "@/lib/formatters";
import { ApiClientError } from "@/services/api-client";
import {
  goalsService,
  type CreateGoalContributionPayload,
  type GoalContributionDto,
  type GoalContributionMode,
  type GoalContributionsResponseDto,
  type GoalDetailDto,
  type GoalStatus,
  type UpdateGoalPayload,
} from "@/services/goals.service";

const CONTRIBUTION_MODE_META: Record<
  GoalContributionMode,
  { label: string; badgeClass: string }
> = {
  EXPENSE: {
    label: "Despesa",
    badgeClass:
      "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  },
  TRANSFER: {
    label: "Transferência",
    badgeClass:
      "border-[#015363]/30 bg-teal-500/10 text-[#015363] dark:border-[#00C7C4]/30 dark:text-[#00C7C4]",
  },
  RECORD_ONLY: {
    label: "Somente registro",
    badgeClass:
      "border-border bg-muted/60 text-muted-foreground",
  },
};

function formatContributionOriginSummary(item: GoalContributionDto): string {
  if (item.mode === "RECORD_ONLY") {
    return item.accountName
      ? `Conta de referência: ${item.accountName}`
      : "Sem conta vinculada";
  }
  if (item.mode === "TRANSFER") {
    return `${item.accountName ?? "Conta removida"} → ${
      item.destinationAccountName ?? "Conta removida"
    }`;
  }
  return `Conta: ${item.accountName ?? "Conta removida"}`;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function GoalDetailPage() {
  const params = useParams<{ goalId: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const goalId = params?.goalId ?? "";
  const isValidGoalId = UUID_PATTERN.test(goalId);

  const [goal, setGoal] = useState<GoalDetailDto | null>(null);
  const [contributions, setContributions] = useState<GoalContributionDto[]>([]);
  const [series, setSeries] = useState<GoalContributionsResponseDto["series"]>([]);
  const [loading, setLoading] = useState(true);
  const effectiveLoading = isValidGoalId && loading;

  const [editOpen, setEditOpen] = useState(false);
  const [reopenMode, setReopenMode] = useState(false);
  const [contribOpen, setContribOpen] = useState(false);
  const [convertOpen, setConvertOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [contributionToReverse, setContributionToReverse] =
    useState<GoalContributionDto | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [reversing, setReversing] = useState(false);

  const { activeAccounts: accounts } = useAccountsQuery(contribOpen);

  const loadData = useCallback(async () => {
    if (!isValidGoalId) return;
    try {
      const [detail, contribRes] = await Promise.all([
        goalsService.getGoalById(goalId),
        goalsService.listContributions(goalId, 1, 50),
      ]);
      setGoal(detail);
      if (detail.status === "CONVERTED") {
        router.replace(
          detail.convertedGroupId
            ? `/groups/${encodeURIComponent(detail.convertedGroupId)}`
            : "/goals",
        );
        return;
      }
      setContributions(contribRes.data.items);
      setSeries(contribRes.data.series);
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Erro ao carregar meta.");
    } finally {
      setLoading(false);
    }
  }, [goalId, isValidGoalId, router]);

  useEffect(() => {
    if (!isValidGoalId) return;
    let active = true;
    Promise.all([
      goalsService.getGoalById(goalId),
      goalsService.listContributions(goalId, 1, 50),
    ])
      .then(([detail, contribRes]) => {
        if (!active) return;
        setGoal(detail);
        if (detail.status === "CONVERTED") {
          router.replace(
            detail.convertedGroupId
              ? `/groups/${encodeURIComponent(detail.convertedGroupId)}`
              : "/goals",
          );
          return;
        }
        setContributions(contribRes.data.items);
        setSeries(contribRes.data.series);
      })
      .catch((error) => {
        if (active) {
          toast.error(error instanceof ApiClientError ? error.message : "Erro ao carregar meta.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [goalId, isValidGoalId, router]);

  async function handleUpdateGoal(payload: UpdateGoalPayload) {
    try {
      setSubmitting(true);
      await goalsService.updateGoal(goalId, payload);
      toast.success(reopenMode ? "Meta reaberta com sucesso!" : "Meta atualizada com sucesso!");
      setEditOpen(false);
      setReopenMode(false);
      await Promise.all([loadData(), invalidateAfterGoalMutation(queryClient)]);
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Erro ao atualizar meta.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusTransition(status: GoalStatus) {
    if (
      status === "ACTIVE" &&
      goal &&
      goal.targetAmount !== null &&
      goal.currentAmount >= goal.targetAmount
    ) {
      setReopenMode(true);
      setEditOpen(true);
      return;
    }

    try {
      setSubmitting(true);
      await goalsService.updateGoal(goalId, { status });
      toast.success(
        status === "PAUSED"
          ? "Meta pausada."
          : status === "COMPLETED"
            ? "Meta marcada como concluída!"
            : "Meta retomada!",
      );
      await Promise.all([loadData(), invalidateAfterGoalMutation(queryClient)]);
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Erro ao alterar status.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleContribute(payload: CreateGoalContributionPayload) {
    try {
      setSubmitting(true);
      const result = await goalsService.contribute(goalId, payload);
      if (result.goal.status === "COMPLETED") {
        toast.success("Parabéns! Você atingiu o objetivo desta meta!");
      } else {
        toast.success("Contribuição registrada com sucesso!");
      }
      setContribOpen(false);
      await Promise.all([
        loadData(),
        invalidateAfterGoalMutation(
          queryClient,
          payload.mode !== "RECORD_ONLY",
        ),
      ]);
    } catch (error) {
      toast.error(
        error instanceof ApiClientError ? error.message : "Erro ao registrar contribuição.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmReverseContribution() {
    if (!contributionToReverse || reversing) return;
    const target = contributionToReverse;
    try {
      setReversing(true);
      await goalsService.reverseContribution(goalId, target.id);
      toast.success("Registro manual estornado com sucesso.");
      setContributionToReverse(null);
      await Promise.all([
        loadData(),
        invalidateAfterGoalMutation(queryClient, false),
      ]);
    } catch (error) {
      toast.error(
        error instanceof ApiClientError
          ? error.message
          : "Não foi possível estornar a contribuição.",
      );
    } finally {
      setReversing(false);
    }
  }

  async function handleDeleteGoal() {
    try {
      setSubmitting(true);
      await goalsService.deleteGoal(goalId);
      await invalidateAfterGoalMutation(queryClient);
      toast.success("Meta e histórico de contribuições excluídos.");
      router.push("/goals");
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Erro ao excluir meta.");
    } finally {
      setSubmitting(false);
    }
  }

  const accentColor = goal?.color ?? "#00C7C4";
  const deadlineAlert = getDeadlineAlert(goal?.targetDate, {
    isActive: goal?.status === "ACTIVE" || goal?.status === "PAUSED",
    entityLabel: "meta",
  });

  const goalOverflowActions: ActionMenuItem[] = goal
    ? [
        ...(goal.status !== "COMPLETED"
          ? [
              {
                id: "complete",
                label: "Concluir meta",
                icon: CheckCircle2,
                mobileOnly: true,
                disabled: submitting,
                onSelect: () => void handleStatusTransition("COMPLETED"),
              } satisfies ActionMenuItem,
            ]
          : []),
        ...(goal.status === "ACTIVE"
          ? [
              {
                id: "pause",
                label: "Pausar meta",
                icon: Pause,
                disabled: submitting,
                onSelect: () => void handleStatusTransition("PAUSED"),
              } satisfies ActionMenuItem,
            ]
          : []),
        {
          id: "convert-to-group",
          label: "Transformar em grupo",
          icon: Users,
          disabled: submitting || goal.status === "PAUSED",
          title:
            goal.status === "PAUSED"
              ? "Retome a meta antes de transformá-la em grupo."
              : "Transformar esta meta em um grupo compartilhado",
          onSelect: () => setConvertOpen(true),
        },
        {
          id: "delete",
          label: "Excluir meta",
          icon: Trash2,
          variant: "destructive",
          separatorBefore: true,
          disabled: submitting,
          onSelect: () => setDeleteOpen(true),
        },
      ]
    : [];

  return (
    <>
      {effectiveLoading || !goal ? (
        <div className="space-y-3 rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">
          <p>{effectiveLoading ? "Carregando detalhes da meta..." : "Meta não encontrada."}</p>
          {!effectiveLoading ? (
            <Link
              href="/goals"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              <ArrowLeft className="size-3.5" />
              Voltar para Metas
            </Link>
          ) : null}
        </div>
      ) : goal.status === "CONVERTED" ? (
        <div className="space-y-4 rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
          <p className="font-medium text-foreground">
            Esta meta foi convertida em um grupo compartilhado.
          </p>
          <p>
            A tela de detalhes da meta individual não está mais disponível. Redirecionando para o
            grupo...
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {goal.convertedGroupId ? (
              <Link
                href={`/groups/${encodeURIComponent(goal.convertedGroupId)}`}
                className={buttonVariants({
                  className:
                    "gap-2 bg-[#015363] font-semibold text-white hover:bg-[#012048] dark:bg-[#00C7C4] dark:text-[#012048] dark:hover:bg-[#00C7C4]/90",
                })}
              >
                <Users className="size-4" />
                Ver grupo
                <ArrowRight className="size-4" />
              </Link>
            ) : null}
            <Link href="/goals" className={buttonVariants({ variant: "outline" })}>
              <ArrowLeft className="mr-1.5 size-4" />
              Voltar para Metas
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <Link
                href="/goals"
                className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="size-3.5" />
                Voltar para Metas
              </Link>
              <div className="flex items-center gap-2.5 pt-1">
                <span
                  className="flex size-9 shrink-0 items-center justify-center rounded-lg text-white"
                  style={{ backgroundColor: accentColor }}
                >
                  <GoalIcon name={goal.icon} className="size-5" />
                </span>
                <h1 className="text-2xl font-bold tracking-tight">{goal.name}</h1>
                <Badge
                  variant={GOAL_STATUS_BADGE_VARIANT[goal.status]}
                  className={GOAL_STATUS_BADGE_CLASS[goal.status]}
                >
                  {GOAL_STATUS_LABEL[goal.status]}
                </Badge>
              </div>
              {goal.description && (
                <p className="text-sm text-muted-foreground">{goal.description}</p>
              )}
              <p className="text-xs text-muted-foreground">
                Última atualização: {new Date(goal.updatedAt).toLocaleString("pt-BR")}
                {goal.targetDate && ` • Prazo: ${formatTargetDateBR(goal.targetDate)}`}
              </p>
            </div>

            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              {goal.status === "ACTIVE" && (
                <Button
                  className="cursor-pointer"
                  onClick={() => setContribOpen(true)}
                  disabled={submitting}
                >
                  <PiggyBank className="mr-1.5 size-4" />
                  Contribuir
                </Button>
              )}
              {goal.status === "PAUSED" && (
                <Button
                  className="cursor-pointer"
                  onClick={() => void handleStatusTransition("ACTIVE")}
                  loading={submitting}
                  loadingText="Retomando..."
                >
                  <Play className="mr-1.5 size-4" />
                  Retomar
                </Button>
              )}
              {goal.status === "COMPLETED" && (
                <Button
                  variant="outline"
                  className="cursor-pointer"
                  onClick={() => void handleStatusTransition("ACTIVE")}
                  loading={submitting}
                  loadingText="Reabrindo..."
                >
                  <RotateCcw className="mr-1.5 size-4" />
                  Reabrir
                </Button>
              )}
              {goal.status !== "COMPLETED" && (
                <Button
                  variant="outline"
                  className="hidden cursor-pointer sm:inline-flex"
                  onClick={() => void handleStatusTransition("COMPLETED")}
                  loading={submitting}
                  loadingText="Concluindo..."
                >
                  <CheckCircle2 className="mr-1.5 size-4" />
                  Concluir
                </Button>
              )}
              <Button
                variant="outline"
                className="cursor-pointer"
                onClick={() => {
                  setReopenMode(false);
                  setEditOpen(true);
                }}
                disabled={submitting}
              >
                <Pencil className="mr-1.5 size-4" />
                Editar
              </Button>
              <ActionMenu
                items={goalOverflowActions}
                label="Mais ações da meta"
                disabled={submitting}
                className="ml-auto sm:ml-0"
              />
            </div>
          </div>

          {goal.status === "PAUSED" && (
            <p className="text-xs text-muted-foreground">
              Meta pausada: retome a meta para registrar novos aportes ou transformá-la em grupo.
            </p>
          )}

          <DeadlineAlert alert={deadlineAlert} variant="banner" />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">Acumulado</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold tabular-nums">
                {formatCurrencyBRL(goal.currentAmount)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">Objetivo</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold tabular-nums">
                {goal.targetAmount !== null ? formatCurrencyBRL(goal.targetAmount) : "Sem valor-alvo"}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">Restante</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold tabular-nums">
                {goal.remainingAmount !== null ? formatCurrencyBRL(goal.remainingAmount) : "—"}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">Progresso</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold tabular-nums">
                {goal.progressPercentage !== null ? `${goal.progressPercentage}%` : "—"}
              </CardContent>
            </Card>
          </div>

          {goal.targetAmount !== null && (
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${Math.min(100, goal.progressPercentage ?? 0)}%`,
                  backgroundColor: accentColor,
                }}
              />
            </div>
          )}

          {goal.status !== "COMPLETED" && goal.monthlyRequiredAmount !== null && goal.targetDate ? (
            <Card className="border-border/80 bg-muted/20">
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl text-white"
                    style={{ backgroundColor: accentColor }}
                    aria-hidden="true"
                  >
                    <CalendarClock className="size-4" />
                  </span>
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-semibold text-foreground">
                      Quanto juntar por mês
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {goal.monthlyRequiredAmount === 0
                        ? "Objetivo atingido — você já acumulou o valor-alvo desta meta."
                        : goal.remainingAmount !== null &&
                            goal.monthlyRequiredAmount >= goal.remainingAmount
                          ? `Valor restante necessário para alcançar a meta até ${formatTargetDateBR(goal.targetDate)}.`
                          : `Estimativa mensal para completar ${goal.targetAmount !== null ? formatCurrencyBRL(goal.targetAmount) : "a meta"} até ${formatTargetDateBR(goal.targetDate)}.`}
                    </p>
                  </div>
                </div>

                <div className="shrink-0 sm:text-right">
                  <p className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
                    {formatCurrencyBRL(goal.monthlyRequiredAmount)}
                    <span className="ml-1 text-xs font-medium text-muted-foreground">
                      / mês
                    </span>
                  </p>
                </div>
              </CardContent>
            </Card>
          ) : goal.status !== "COMPLETED" && goal.targetAmount !== null && !goal.targetDate ? (
            <Card className="border-dashed border-border/80 bg-muted/15">
              <CardContent className="flex items-center gap-3 p-4 text-xs text-muted-foreground">
                <CalendarClock className="size-4 shrink-0 text-muted-foreground/80" aria-hidden="true" />
                <span>
                  Defina uma data-alvo ao editar esta meta para calcular automaticamente quanto juntar por mês até o prazo.
                </span>
              </CardContent>
            </Card>
          ) : null}

          <GoalContributionsChart series={series} accentColor={accentColor} />

          <div className="space-y-3">
            <h2 className="text-lg font-semibold">
              Histórico de contribuições ({contributions.length})
            </h2>
            {contributions.length === 0 ? (
              <Card>
                <CardContent className="p-6 text-center text-sm text-muted-foreground">
                  Nenhuma contribuição registrada ainda.
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-2">
                {contributions.map((item) => {
                  const isReversal = item.kind === "REVERSAL";
                  const modeMeta = CONTRIBUTION_MODE_META[item.mode];
                  const canReverse =
                    !isReversal &&
                    !item.isReversed &&
                    item.mode === "RECORD_ONLY" &&
                    item.transactionId === null &&
                    goal.status !== "CONVERTED";
                  const isLinkedToTransaction =
                    !isReversal &&
                    !item.isReversed &&
                    item.transactionId !== null;

                  return (
                    <Card key={item.id}>
                      <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-medium text-foreground">
                              {item.description ||
                                (isReversal
                                  ? "Estorno de contribuição"
                                  : "Contribuição")}
                            </p>
                            <Badge variant="outline" className={modeMeta.badgeClass}>
                              {modeMeta.label}
                            </Badge>
                            {isReversal ? (
                              <Badge variant="destructive">Estorno</Badge>
                            ) : item.isReversed ? (
                              <Badge variant="muted">Estornado</Badge>
                            ) : null}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {formatContributionOriginSummary(item)} •{" "}
                            {new Date(item.contributedAt).toLocaleDateString("pt-BR")}
                          </p>
                          {isLinkedToTransaction ? (
                            <p className="text-[11px] text-muted-foreground">
                              Estorno disponível ao excluir a transação vinculada em{" "}
                              <Link
                                href="/transactions"
                                className="font-medium text-foreground underline underline-offset-2 hover:text-primary"
                              >
                                Transações
                              </Link>
                              .
                            </p>
                          ) : null}
                        </div>

                        <div className="flex items-center justify-between gap-3 sm:justify-end">
                          <p
                            className={
                              isReversal
                                ? "shrink-0 font-semibold tabular-nums text-destructive"
                                : "shrink-0 font-semibold tabular-nums text-emerald-600"
                            }
                          >
                            {isReversal ? "-" : "+"}
                            {formatCurrencyBRL(item.amount)}
                          </p>
                          {canReverse ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="cursor-pointer border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                              onClick={() => setContributionToReverse(item)}
                            >
                              <RotateCcw className="size-3.5" aria-hidden="true" />
                              Estornar
                            </Button>
                          ) : null}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      <GoalFormDialog
        open={editOpen}
        onOpenChange={(open) => {
          setEditOpen(open);
          if (!open) setReopenMode(false);
        }}
        editingGoal={goal}
        reopening={reopenMode}
        submitting={submitting}
        onSubmitCreate={async () => {}}
        onSubmitUpdate={handleUpdateGoal}
      />

      <GoalContributionDialog
        open={contribOpen}
        onOpenChange={setContribOpen}
        accounts={accounts}
        submitting={submitting}
        onSubmit={handleContribute}
      />

      {goal && (
        <ConvertGoalToGroupDialog
          open={convertOpen}
          onOpenChange={setConvertOpen}
          goal={goal}
        />
      )}

      {goal && (
        <GoalDeleteDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          goalName={goal.name}
          submitting={submitting}
          onConfirm={handleDeleteGoal}
        />
      )}

      <Dialog
        open={Boolean(contributionToReverse)}
        onOpenChange={(open) => {
          if (!open && !reversing) {
            setContributionToReverse(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Estornar registro manual?</DialogTitle>
            <DialogDescription>
              {contributionToReverse ? (
                <>
                  O estorno reverte o registro manual de{" "}
                  <strong className="text-foreground">
                    {formatCurrencyBRL(contributionToReverse.amount)}
                  </strong>{" "}
                  na meta, reduzindo o saldo acumulado sem alterar saldos
                  bancários, pois não há transação associada.
                </>
              ) : null}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="cursor-pointer"
              disabled={reversing}
              onClick={() => setContributionToReverse(null)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="cursor-pointer"
              loading={reversing}
              loadingText="Estornando..."
              onClick={() => void handleConfirmReverseContribution()}
            >
              Confirmar estorno
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
