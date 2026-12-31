"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Check, CheckCircle2, Mail, PiggyBank, Plus, Users, X } from "lucide-react";
import { GroupCard } from "@/components/groups/group-card";
import { GroupFormDialog } from "@/components/groups/group-form-dialog";
import { GroupIcon } from "@/components/groups/group-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { invalidateOnboarding } from "@/hooks/use-app-queries";
import { formatCurrencyBRL } from "@/lib/formatters";
import { ApiClientError } from "@/services/api-client";
import {
  groupsService,
  type CreateGroupPayload,
  type GroupSummaryDto,
  type PendingGroupInviteDto,
} from "@/services/groups.service";

export default function GroupsPage() {
  const queryClient = useQueryClient();
  const [groups, setGroups] = useState<GroupSummaryDto[]>([]);
  const [invites, setInvites] = useState<PendingGroupInviteDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [busyInviteId, setBusyInviteId] = useState<string | null>(null);

  const reloadData = useCallback(async () => {
    try {
      const [groupsRes, invitesRes] = await Promise.all([
        groupsService.listGroups(undefined, 1, 50),
        groupsService.listPendingInvites(1, 50),
      ]);
      setGroups(groupsRes.items);
      setInvites(invitesRes.items);
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Erro ao carregar grupos.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    Promise.all([
      groupsService.listGroups(undefined, 1, 50),
      groupsService.listPendingInvites(1, 50),
    ])
      .then(([groupsRes, invitesRes]) => {
        if (!active) return;
        setGroups(groupsRes.items);
        setInvites(invitesRes.items);
      })
      .catch((error) => {
        if (!active) return;
        toast.error(error instanceof ApiClientError ? error.message : "Erro ao carregar grupos.");
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const summary = useMemo(() => {
    const activeCount = groups.filter((g) => g.status === "ACTIVE").length;
    const totalSaved = groups.reduce((acc, g) => acc + g.amount, 0);
    return { activeCount, totalSaved };
  }, [groups]);

  async function handleCreateGroup(payload: CreateGroupPayload) {
    try {
      setSubmitting(true);
      await groupsService.createGroup(payload);
      toast.success("Grupo criado com sucesso!");
      setCreateOpen(false);
      await Promise.all([reloadData(), invalidateOnboarding(queryClient)]);
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Erro ao criar grupo.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAcceptInvite(groupId: string) {
    try {
      setBusyInviteId(groupId);
      await groupsService.acceptInvite(groupId);
      toast.success("Convite aceito! Você agora faz parte do grupo.");
      await Promise.all([reloadData(), invalidateOnboarding(queryClient)]);
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Erro ao aceitar convite.");
    } finally {
      setBusyInviteId(null);
    }
  }

  async function handleDeclineInvite(groupId: string) {
    try {
      setBusyInviteId(groupId);
      await groupsService.declineInvite(groupId);
      toast.success("Convite recusado.");
      await reloadData();
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Erro ao recusar convite.");
    } finally {
      setBusyInviteId(null);
    }
  }

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Grupos de Economia</h1>
            <p className="text-sm text-muted-foreground">
              Organize metas individuais ou compartilhadas com seus amigos e acompanhe cada aporte.
            </p>
          </div>
          <Button
            onClick={() => setCreateOpen(true)}
            className="bg-[#015363] text-white hover:bg-[#012048]"
          >
            <Plus className="mr-1.5 size-4" />
            Novo grupo
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Card className="border-emerald-500/25 bg-emerald-500/[0.04]">
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Grupos ativos</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {summary.activeCount}
                </p>
              </div>
              <div className="flex size-10 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="size-5" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-[#00C7C4]/35 bg-[#00C7C4]/[0.05]">
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Total acumulado</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-[#015363] dark:text-[#00C7C4]">
                  {formatCurrencyBRL(summary.totalSaved)}
                </p>
              </div>
              <div className="flex size-10 items-center justify-center rounded-lg bg-[#00C7C4]/15 text-[#015363] dark:text-[#00C7C4]">
                <PiggyBank className="size-5" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-amber-500/25 bg-amber-500/[0.04]">
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Convites pendentes</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
                  {invites.length}
                </p>
              </div>
              <div className="flex size-10 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400">
                <Mail className="size-5" />
              </div>
            </CardContent>
          </Card>
        </div>

        {invites.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold">Convites pendentes</h2>
              <Badge
                variant="outline"
                className="border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-400"
              >
                {invites.length}
              </Badge>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {invites.map((invite) => {
                const isBusy = busyInviteId === invite.groupId;
                return (
                  <Card key={invite.memberId} className="border-l-4 border-l-amber-500">
                    <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-400">
                            <GroupIcon name={invite.groupIcon} className="size-3.5" />
                          </span>
                          <p className="truncate font-semibold">{invite.groupName}</p>
                          <Badge
                            variant="outline"
                            className="gap-1.5 border-amber-500/30 bg-amber-500/15 text-xs text-amber-700 dark:text-amber-400"
                          >
                            <span className="size-1.5 rounded-full bg-amber-500" />
                            Pendente
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {invite.invitedBy
                            ? `Convidado por ${invite.invitedBy.name} (@${invite.invitedBy.username})`
                            : "Convite para participar"}
                        </p>
                        <p className="mt-1 text-xs font-medium text-emerald-700 tabular-nums dark:text-emerald-400">
                          Acumulado: {formatCurrencyBRL(invite.amount)}
                          {invite.goal !== null ? ` • Meta: ${formatCurrencyBRL(invite.goal)}` : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Button
                          size="sm"
                          loading={isBusy}
                          loadingText="Processando..."
                          onClick={() => handleAcceptInvite(invite.groupId)}
                          className="bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                          <Check className="mr-1 size-4" />
                          Aceitar
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => handleDeclineInvite(invite.groupId)}
                          className="border-red-500/30 text-red-600 hover:bg-red-500/10 hover:text-red-700 dark:text-red-400"
                        >
                          <X className="mr-1 size-4" />
                          Recusar
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        )}

        {loading ? (
          <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">
            Carregando grupos...
          </div>
        ) : groups.length === 0 ? (
          <Empty className="border bg-card">
            <EmptyHeader>
              <EmptyMedia variant="icon" className="bg-[#00C7C4]/15 text-[#015363] dark:text-[#00C7C4]">
                <Users className="size-5" />
              </EmptyMedia>
              <EmptyTitle>Nenhum grupo cadastrado</EmptyTitle>
              <EmptyDescription>
                Crie seu primeiro grupo de economia para acompanhar metas financeiras sozinho ou com amigos.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button
                onClick={() => setCreateOpen(true)}
                className="bg-[#015363] text-white hover:bg-[#012048]"
              >
                <Plus className="mr-1.5 size-4" />
                Criar primeiro grupo
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {groups.map((group) => (
              <GroupCard key={group.id} group={group} />
            ))}
          </div>
        )}
      </div>

      <GroupFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        submitting={submitting}
        onSubmitCreate={handleCreateGroup}
      />
    </>
  );
}
