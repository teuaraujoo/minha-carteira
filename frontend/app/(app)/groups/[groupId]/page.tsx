"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  LogOut,
  Pencil,
  PiggyBank,
  Target,
  Trash2,
  TrendingUp,
  UserPlus,
  Users,
} from "lucide-react";
import { GroupContributionDialog } from "@/components/groups/group-contribution-dialog";
import { GroupContributionsChart } from "@/components/groups/group-contributions-chart";
import { GroupFormDialog } from "@/components/groups/group-form-dialog";
import { GroupIcon } from "@/components/groups/group-icon";
import { GroupInviteDialog } from "@/components/groups/group-invite-dialog";
import { ActionMenu, type ActionMenuItem } from "@/components/ui/action-menu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DeadlineAlert } from "@/components/ui/deadline-alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  invalidateAfterGroupMutation,
  useAccountsQuery,
  useFriendsQuery,
} from "@/hooks/use-app-queries";
import { formatTargetDateBR, getDeadlineAlert } from "@/lib/deadline-alert";
import { formatCurrencyBRL } from "@/lib/formatters";
import { ApiClientError } from "@/services/api-client";
import {
  groupsService,
  type CreateContributionPayload,
  type GroupContributionDto,
  type GroupContributionsResponseDto,
  type GroupDetailDto,
  type UpdateGroupPayload,
} from "@/services/groups.service";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const groupStatusBadge: Record<
  GroupDetailDto["status"],
  { label: string; badgeClass: string; dotClass: string }
> = {
  ACTIVE: {
    label: "Ativo",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
    dotClass: "bg-emerald-500",
  },
  COMPLETED: {
    label: "Concluído",
    badgeClass: "border-sky-500/30 bg-sky-500/15 text-sky-700 dark:text-sky-400",
    dotClass: "bg-sky-500",
  },
  CANCELLED: {
    label: "Encerrado",
    badgeClass: "border-red-500/30 bg-red-500/15 text-red-700 dark:text-red-400",
    dotClass: "bg-red-500",
  },
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function GroupDetailPage() {
  const params = useParams<{ groupId: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const groupId = params?.groupId ?? "";
  const isValidGroupId = UUID_PATTERN.test(groupId);

  const [group, setGroup] = useState<GroupDetailDto | null>(null);
  const [contributions, setContributions] = useState<GroupContributionDto[]>([]);
  const [series, setSeries] = useState<GroupContributionsResponseDto["series"]>([]);
  const [loading, setLoading] = useState(true);
  const effectiveLoading = isValidGroupId && loading;

  const [editOpen, setEditOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [contribOpen, setContribOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [invitingUserId, setInvitingUserId] = useState<string | null>(null);
  const [removingMemberId, setRemovingMemberId] = useState<string | null>(null);

  const { activeAccounts: accounts } = useAccountsQuery(contribOpen);
  const { friends } = useFriendsQuery(inviteOpen);

  const reloadData = useCallback(async () => {
    if (!isValidGroupId) return;
    try {
      const [detail, contribRes] = await Promise.all([
        groupsService.getGroupById(groupId),
        groupsService.listContributions(groupId, 1, 50),
      ]);
      setGroup(detail);
      setContributions(contribRes.data.items);
      setSeries(contribRes.data.series);
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Erro ao carregar grupo.");
    } finally {
      setLoading(false);
    }
  }, [groupId, isValidGroupId]);

  useEffect(() => {
    if (!isValidGroupId) return;
    let active = true;

    Promise.all([
      groupsService.getGroupById(groupId),
      groupsService.listContributions(groupId, 1, 50),
    ])
      .then(([detail, contribRes]) => {
        if (!active) return;
        setGroup(detail);
        setContributions(contribRes.data.items);
        setSeries(contribRes.data.series);
      })
      .catch((error) => {
        if (!active) return;
        toast.error(error instanceof ApiClientError ? error.message : "Erro ao carregar grupo.");
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [groupId, isValidGroupId]);

  const existingMemberUserIds = useMemo(
    () => new Set(group?.members.map((m) => m.userId) ?? []),
    [group],
  );

  async function handleUpdateGroup(payload: UpdateGroupPayload) {
    try {
      setSubmitting(true);
      await groupsService.updateGroup(groupId, payload);
      toast.success("Grupo atualizado com sucesso!");
      setEditOpen(false);
      await Promise.all([reloadData(), invalidateAfterGroupMutation(queryClient)]);
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Erro ao atualizar grupo.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleInviteFriend(userId: string) {
    try {
      setInvitingUserId(userId);
      await groupsService.inviteFriend(groupId, userId);
      toast.success("Convite enviado!");
      await Promise.all([reloadData(), invalidateAfterGroupMutation(queryClient)]);
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Erro ao convidar amigo.");
    } finally {
      setInvitingUserId(null);
    }
  }

  async function handleContribute(payload: CreateContributionPayload) {
    try {
      setSubmitting(true);
      await groupsService.contribute(groupId, payload);
      toast.success("Contribuição registrada com sucesso!");
      setContribOpen(false);
      await Promise.all([
        reloadData(),
        invalidateAfterGroupMutation(queryClient, true),
      ]);
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Erro ao registrar contribuição.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLeaveGroup() {
    try {
      await groupsService.leaveGroup(groupId);
      toast.success("Você saiu do grupo.");
      await invalidateAfterGroupMutation(queryClient);
      router.push("/groups");
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Erro ao sair do grupo.");
    }
  }

  async function handleRemoveMember(memberId: string) {
    if (removingMemberId === memberId) return;
    setRemovingMemberId(memberId);
    try {
      await groupsService.removeMember(groupId, memberId);
      toast.success("Integrante removido do grupo.");
      await Promise.all([reloadData(), invalidateAfterGroupMutation(queryClient)]);
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Erro ao remover integrante.");
    } finally {
      setRemovingMemberId((current) => (current === memberId ? null : current));
    }
  }

  const statusInfo = group ? groupStatusBadge[group.status] : null;
  const deadlineAlert = getDeadlineAlert(group?.targetDate, {
    isActive: group?.status === "ACTIVE",
    entityLabel: "grupo",
  });

  const groupOverflowActions: ActionMenuItem[] = group
    ? group.currentUserRole === "OWNER"
      ? [
          {
            id: "edit-group",
            label: "Editar grupo",
            icon: Pencil,
            onSelect: () => setEditOpen(true),
          },
        ]
      : [
          {
            id: "leave-group",
            label: "Sair do grupo",
            icon: LogOut,
            variant: "destructive",
            onSelect: () => void handleLeaveGroup(),
          },
        ]
    : [];

  return (
    <>
      {effectiveLoading || !group ? (
        <div className="space-y-3 rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">
          <p>{effectiveLoading ? "Carregando detalhes do grupo..." : "Grupo não encontrado."}</p>
          {!effectiveLoading ? (
            <Link
              href="/groups"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              <ArrowLeft className="size-3.5" />
              Voltar para Grupos
            </Link>
          ) : null}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <Link
                href="/groups"
                className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="size-3.5" />
                Voltar para Grupos
              </Link>
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#015363] text-white dark:bg-[#00C7C4] dark:text-[#012048]">
                  <GroupIcon name={group.icon} className="size-5" />
                </span>
                <h1 className="text-2xl font-bold tracking-tight">{group.name}</h1>
                {statusInfo && (
                  <Badge variant="outline" className={`gap-1.5 ${statusInfo.badgeClass}`}>
                    <span className={`size-1.5 rounded-full ${statusInfo.dotClass}`} />
                    {statusInfo.label}
                  </Badge>
                )}
              </div>
              {group.description && <p className="text-sm text-muted-foreground">{group.description}</p>}
              <p className="text-xs text-muted-foreground">
                Última atualização: {new Date(group.updatedAt).toLocaleString("pt-BR")}
                {group.targetDate && ` • Prazo: ${formatTargetDateBR(group.targetDate)}`}
              </p>
            </div>

            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              {group.status === "ACTIVE" && (
                <Button
                  onClick={() => setContribOpen(true)}
                  className="bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  <PiggyBank className="mr-1.5 size-4" />
                  Contribuir
                </Button>
              )}
              {group.status === "ACTIVE" && (
                <Button
                  variant="outline"
                  onClick={() => setInviteOpen(true)}
                  className="border-[#015363]/35 text-[#015363] hover:bg-[#015363]/10 dark:border-[#00C7C4]/40 dark:text-[#00C7C4]"
                >
                  <UserPlus className="mr-1.5 size-4" />
                  Convidar amigo
                </Button>
              )}
              <ActionMenu
                items={groupOverflowActions}
                label="Mais ações do grupo"
                className="ml-auto sm:ml-0"
              />
            </div>
          </div>

          <DeadlineAlert alert={deadlineAlert} variant="banner" />

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
            <Card size="sm" className="min-w-0">
              <CardContent className="flex flex-col justify-between gap-2.5 sm:gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-medium text-muted-foreground">
                    Acumulado
                  </span>
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <PiggyBank className="size-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="truncate text-base font-bold tracking-tight text-foreground tabular-nums sm:text-2xl">
                  {formatCurrencyBRL(group.amount)}
                </p>
              </CardContent>
            </Card>

            <Card size="sm" className="min-w-0">
              <CardContent className="flex flex-col justify-between gap-2.5 sm:gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-medium text-muted-foreground">
                    Meta
                  </span>
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
                    <Target className="size-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="truncate text-base font-bold tracking-tight text-foreground tabular-nums sm:text-2xl">
                  {group.goal !== null ? formatCurrencyBRL(group.goal) : "Sem meta"}
                </p>
              </CardContent>
            </Card>

            <Card size="sm" className="min-w-0">
              <CardContent className="flex flex-col justify-between gap-2.5 sm:gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-medium text-muted-foreground">
                    Progresso
                  </span>
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <TrendingUp className="size-4" aria-hidden="true" />
                  </span>
                </div>
                <div className="space-y-2">
                  <p className="text-base font-bold tracking-tight text-foreground tabular-nums sm:text-2xl">
                    {group.progressPercentage !== null ? `${group.progressPercentage}%` : "—"}
                  </p>
                  {group.progressPercentage !== null && (
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-[#00C7C4] transition-all"
                        style={{ width: `${Math.min(100, group.progressPercentage)}%` }}
                      />
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card size="sm" className="min-w-0">
              <CardContent className="flex flex-col justify-between gap-2.5 sm:gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-medium text-muted-foreground">
                    Integrantes
                  </span>
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-700 dark:text-cyan-400">
                    <Users className="size-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="text-base font-bold tracking-tight text-foreground tabular-nums sm:text-2xl">
                  {group.totalIntegrants}
                </p>
              </CardContent>
            </Card>
          </div>

          <GroupContributionsChart series={series} />

          <Tabs defaultValue="contributions" className="space-y-4">
            <TabsList>
              <TabsTrigger value="contributions">Contribuições ({contributions.length})</TabsTrigger>
              <TabsTrigger value="members">Integrantes ({group.members.length})</TabsTrigger>
            </TabsList>

            <TabsContent value="contributions" className="space-y-2">
              {contributions.length === 0 ? (
                <Card>
                  <CardContent className="p-6 text-center text-sm text-muted-foreground">
                    Nenhuma contribuição registrada ainda.
                  </CardContent>
                </Card>
              ) : (
                contributions.map((item) => {
                  const isReversal = item.kind === "REVERSAL";
                  return (
                    <Card
                      key={item.id}
                      className={
                        isReversal
                          ? "border-l-4 border-l-red-500"
                          : "border-l-4 border-l-emerald-500"
                      }
                    >
                      <CardContent className="flex items-center justify-between gap-4 p-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            className={
                              isReversal
                                ? "flex size-9 shrink-0 items-center justify-center rounded-full border border-red-500/30 bg-red-500/12 text-xs font-semibold text-red-700 dark:text-red-400"
                                : "flex size-9 shrink-0 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/12 text-xs font-semibold text-emerald-700 dark:text-emerald-400"
                            }
                          >
                            {getInitials(item.userName)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-medium text-foreground">
                                {item.userName}{" "}
                                <span className="text-xs text-muted-foreground">
                                  (@{item.userUsername})
                                </span>
                              </p>
                              {isReversal ? (
                                <Badge variant="destructive">Estorno</Badge>
                              ) : null}
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {item.description ||
                                (isReversal ? "Estorno de contribuição" : "Contribuição")}{" "}
                              • {item.accountName ? `Conta: ${item.accountName}` : "Somente registro"} •{" "}
                              {new Date(item.contributedAt).toLocaleDateString("pt-BR")}
                            </p>
                          </div>
                        </div>
                        <p
                          className={
                            isReversal
                              ? "shrink-0 font-semibold tabular-nums text-destructive"
                              : "shrink-0 font-semibold tabular-nums text-emerald-600 dark:text-emerald-400"
                          }
                        >
                          {isReversal ? "-" : "+"}
                          {formatCurrencyBRL(item.amount)}
                        </p>
                      </CardContent>
                    </Card>
                  );
                })
              )}
            </TabsContent>

            <TabsContent value="members" className="space-y-2">
              {group.members.map((member) => {
                const isPending = member.status === "PENDING";
                const isOwner = member.role === "OWNER";
                return (
                  <Card
                    key={member.id}
                    className={
                      isPending
                        ? "border-l-4 border-l-amber-500"
                        : isOwner
                          ? "border-l-4 border-l-[#015363]"
                          : "border-l-4 border-l-emerald-500"
                    }
                  >
                    <CardContent className="flex items-center justify-between gap-4 p-4">
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={
                            isPending
                              ? "flex size-9 shrink-0 items-center justify-center rounded-full border border-amber-500/30 bg-amber-500/12 text-xs font-semibold text-amber-700 dark:text-amber-400"
                              : isOwner
                                ? "flex size-9 shrink-0 items-center justify-center rounded-full border border-[#015363]/30 bg-[#015363]/12 text-xs font-semibold text-[#015363] dark:border-[#00C7C4]/30 dark:bg-[#00C7C4]/12 dark:text-[#00C7C4]"
                                : "flex size-9 shrink-0 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/12 text-xs font-semibold text-emerald-700 dark:text-emerald-400"
                          }
                        >
                          {getInitials(member.name)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-medium text-foreground">{member.name}</p>
                            <Badge
                              variant="outline"
                              className={
                                isOwner
                                  ? "border-[#015363]/30 bg-[#015363]/15 text-[#015363] dark:border-[#00C7C4]/30 dark:bg-[#00C7C4]/15 dark:text-[#00C7C4]"
                                  : "border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                              }
                            >
                              {isOwner ? "Criador" : "Integrante"}
                            </Badge>
                            {isPending ? (
                              <Badge
                                variant="outline"
                                className="gap-1.5 border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-400"
                              >
                                <span className="size-1.5 rounded-full bg-amber-500" />
                                Pendente
                              </Badge>
                            ) : (
                              <Badge
                                variant="outline"
                                className="gap-1.5 border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                              >
                                <span className="size-1.5 rounded-full bg-emerald-500" />
                                Ativo
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            @{member.username} • Total contribuído:{" "}
                            <span className="font-medium text-emerald-700 tabular-nums dark:text-emerald-400">
                              {formatCurrencyBRL(member.totalContributed)}
                            </span>
                          </p>
                        </div>
                      </div>
                      {group.currentUserRole === "OWNER" && member.role !== "OWNER" && (
                        <Button
                          variant="ghost"
                          size="icon"
                          loading={removingMemberId === member.id}
                          className="text-red-600 hover:bg-red-500/10 hover:text-red-700 dark:text-red-400"
                          onClick={() => handleRemoveMember(member.id)}
                          title="Remover integrante"
                          aria-label={`Remover ${member.name}`}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </TabsContent>
          </Tabs>

          <GroupFormDialog
            open={editOpen}
            onOpenChange={setEditOpen}
            editingGroup={group}
            submitting={submitting}
            onSubmitCreate={async () => {}}
            onSubmitUpdate={handleUpdateGroup}
          />

          <GroupInviteDialog
            open={inviteOpen}
            onOpenChange={setInviteOpen}
            friends={friends}
            existingMemberUserIds={existingMemberUserIds}
            invitingUserId={invitingUserId}
            onInvite={handleInviteFriend}
          />

          <GroupContributionDialog
            open={contribOpen}
            onOpenChange={setContribOpen}
            accounts={accounts}
            submitting={submitting}
            onSubmit={handleContribute}
          />
        </div>
      )}
    </>
  );
}
