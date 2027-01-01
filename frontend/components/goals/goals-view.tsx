"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Plus, Target } from "lucide-react";
import { GoalCard } from "@/components/goals/goal-card";
import { GoalFormDialog } from "@/components/goals/goal-form-dialog";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  invalidateAfterGoalMutation,
  useGoalsListQuery,
} from "@/hooks/use-app-queries";
import { ApiClientError } from "@/services/api-client";
import {
  goalsService,
  type CreateGoalPayload,
  type GoalStatus,
} from "@/services/goals.service";

type StatusFilter = "ALL" | GoalStatus;

export function GoalsView() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [createOpen, setCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const allGoalsQuery = useGoalsListQuery("ALL", true);
  const canFilterLocally =
    Boolean(allGoalsQuery.data) &&
    (allGoalsQuery.data?.meta?.total ?? 0) <=
      (allGoalsQuery.data?.meta?.pageSize ?? 50);

  const filteredStatusQuery = useGoalsListQuery(
    statusFilter,
    statusFilter !== "ALL" && !canFilterLocally,
  );

  const goals = useMemo(() => {
    if (statusFilter === "ALL") {
      return allGoalsQuery.data?.items ?? [];
    }
    if (canFilterLocally) {
      return (allGoalsQuery.data?.items ?? []).filter(
        (goal) => goal.status === statusFilter,
      );
    }
    return filteredStatusQuery.data?.items ?? [];
  }, [
    allGoalsQuery.data?.items,
    canFilterLocally,
    filteredStatusQuery.data?.items,
    statusFilter,
  ]);

  const loading =
    statusFilter === "ALL" || canFilterLocally
      ? allGoalsQuery.isLoading
      : filteredStatusQuery.isLoading;

  function handleStatusFilterChange(value: string) {
    setStatusFilter(value as StatusFilter);
  }

  async function handleCreateGoal(payload: CreateGoalPayload) {
    try {
      setSubmitting(true);
      await goalsService.createGoal(payload);
      toast.success("Meta criada com sucesso!");
      setCreateOpen(false);
      await invalidateAfterGoalMutation(queryClient);
    } catch (error) {
      toast.error(
        error instanceof ApiClientError
          ? error.message
          : "Erro ao criar meta.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Metas</h1>
            <p className="text-sm text-muted-foreground">
              Acompanhe seus objetivos financeiros individuais, contribuições e
              prazos.
            </p>
          </div>
          <Button
            className="cursor-pointer"
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="mr-1.5 size-4" />
            Nova meta
          </Button>
        </div>

        <Tabs
          value={statusFilter}
          onValueChange={handleStatusFilterChange}
          className="min-w-0"
        >
          <TabsList className="w-full justify-start sm:w-fit">
            <TabsTrigger value="ALL">Todas</TabsTrigger>
            <TabsTrigger value="ACTIVE">Ativas</TabsTrigger>
            <TabsTrigger value="PAUSED">Pausadas</TabsTrigger>
            <TabsTrigger value="COMPLETED">Concluídas</TabsTrigger>
            <TabsTrigger value="CONVERTED">Convertidas</TabsTrigger>
          </TabsList>
        </Tabs>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-52 animate-pulse rounded-xl border bg-card/60"
              />
            ))}
          </div>
        ) : goals.length === 0 ? (
          <Empty className="border bg-card">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Target className="size-6" />
              </EmptyMedia>
              <EmptyTitle>Nenhuma meta encontrada</EmptyTitle>
              <EmptyDescription>
                Crie uma meta financeira individual para começar a acompanhar
                seu progresso.
              </EmptyDescription>
            </EmptyHeader>
            <Button
              className="cursor-pointer"
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="mr-1.5 size-4" />
              Criar primeira meta
            </Button>
          </Empty>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {goals.map((goal) => (
              <GoalCard key={goal.id} goal={goal} />
            ))}
          </div>
        )}
      </div>

      <GoalFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        submitting={submitting}
        onSubmitCreate={handleCreateGoal}
      />
    </>
  );
}
