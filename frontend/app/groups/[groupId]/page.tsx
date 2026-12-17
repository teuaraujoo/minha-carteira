"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { ArrowLeft, LogOut, Pencil, PiggyBank, Trash2, UserPlus } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { GroupContributionDialog } from "@/components/groups/group-contribution-dialog";
import { GroupContributionsChart } from "@/components/groups/group-contributions-chart";
import { GroupFormDialog } from "@/components/groups/group-form-dialog";
import { GroupInviteDialog } from "@/components/groups/group-invite-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrencyBRL } from "@/lib/formatters";
import { accountsService, type AccountDto } from "@/services/accounts.service";
import { ApiClientError } from "@/services/api-client";
import { friendshipsService, type FriendshipDto } from "@/services/friendships.service";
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

export default function GroupDetailPage() {
  const params = useParams<{ groupId: string }>();
  const router = useRouter();
  const groupId = params?.groupId ?? "";
  const isValidGroupId = UUID_PATTERN.test(groupId);

  const [group, setGroup] = useState<GroupDetailDto | null>(null);
  const [contributions, setContributions] = useState<GroupContributionDto[]>([]);
  const [series, setSeries] = useState<GroupContributionsResponseDto["series"]>([]);
  const [accounts, setAccounts] = useState<AccountDto[]>([]);
  const [friends, setFriends] = useState<FriendshipDto[]>([]);
  const [loading, setLoading] = useState(true);
  const effectiveLoading = isValidGroupId && loading;

  const [editOpen, setEditOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [contribOpen, setContribOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [invitingUserId, setInvitingUserId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!isValidGroupId) return;
    try {
      const [detail, contribRes, accountsRes, friendsRes] = await Promise.all([
        groupsService.getGroupById(groupId),
        groupsService.listContributions(groupId, 1, 50),
        accountsService.listAccounts({ status: "ACTIVE", pageSize: 50 }),
        friendshipsService.listFriends(1, 50),
      ]);
      setGroup(detail);
      setContributions(contribRes.data.items);
      setSeries(contribRes.data.series);
      setAccounts(accountsRes.items);
      setFriends(friendsRes.items);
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
      accountsService.listAccounts({ status: "ACTIVE", pageSize: 50 }),
      friendshipsService.listFriends(1, 50),
    ])
      .then(([detail, contribRes, accountsRes, friendsRes]) => {
        if (!active) return;
        setGroup(detail);
        setContributions(contribRes.data.items);
        setSeries(contribRes.data.series);
        setAccounts(accountsRes.items);
        setFriends(friendsRes.items);
      })
      .catch((error) => {
        if (active) {
          toast.error(error instanceof ApiClientError ? error.message : "Erro ao carregar grupo.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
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
      await loadData();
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
      await loadData();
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
      await loadData();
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
      router.push("/groups");
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Erro ao sair do grupo.");
    }
  }

  async function handleRemoveMember(memberId: string) {
    try {
      await groupsService.removeMember(groupId, memberId);
      toast.success("Integrante removido do grupo.");
      await loadData();
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Erro ao remover integrante.");
    }
  }

  return (
    <AppShell>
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
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight">{group.name}</h1>
                <Badge variant={group.status === "ACTIVE" ? "default" : "secondary"}>
                  {group.status === "ACTIVE" ? "Ativo" : group.status === "COMPLETED" ? "Concluído" : "Encerrado"}
                </Badge>
              </div>
              {group.description && <p className="text-sm text-muted-foreground">{group.description}</p>}
              <p className="text-xs text-muted-foreground">
                Última atualização: {new Date(group.updatedAt).toLocaleString("pt-BR")}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {group.status === "ACTIVE" && (
                <Button onClick={() => setContribOpen(true)}>
                  <PiggyBank className="mr-1.5 size-4" />
                  Contribuir
                </Button>
              )}
              {group.status === "ACTIVE" && (
                <Button variant="outline" onClick={() => setInviteOpen(true)}>
                  <UserPlus className="mr-1.5 size-4" />
                  Convidar amigo
                </Button>
              )}
              {group.currentUserRole === "OWNER" ? (
                <Button variant="outline" onClick={() => setEditOpen(true)}>
                  <Pencil className="mr-1.5 size-4" />
                  Editar
                </Button>
              ) : (
                <Button variant="outline" onClick={handleLeaveGroup}>
                  <LogOut className="mr-1.5 size-4" />
                  Sair
                </Button>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">Acumulado</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold tabular-nums">
                {formatCurrencyBRL(group.amount)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">Meta</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold tabular-nums">
                {group.goal !== null ? formatCurrencyBRL(group.goal) : "Sem meta"}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">Progresso</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold tabular-nums">
                {group.progressPercentage !== null ? `${group.progressPercentage}%` : "—"}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">Integrantes</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold tabular-nums">
                {group.totalIntegrants}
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
                    <Card key={item.id}>
                      <CardContent className="flex items-center justify-between gap-4 p-4">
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
                            {item.description || (isReversal ? "Estorno de contribuição" : "Contribuição")}{" "}
                            • Conta: {item.accountName} •{" "}
                            {new Date(item.contributedAt).toLocaleDateString("pt-BR")}
                          </p>
                        </div>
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
                      </CardContent>
                    </Card>
                  );
                })
              )}
            </TabsContent>

            <TabsContent value="members" className="space-y-2">
              {group.members.map((member) => (
                <Card key={member.id}>
                  <CardContent className="flex items-center justify-between gap-4 p-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-foreground">{member.name}</p>
                        <Badge variant={member.role === "OWNER" ? "default" : "secondary"}>
                          {member.role === "OWNER" ? "Criador" : "Integrante"}
                        </Badge>
                        {member.status === "PENDING" && <Badge variant="outline">Pendente</Badge>}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        @{member.username} • Total contribuído: {formatCurrencyBRL(member.totalContributed)}
                      </p>
                    </div>
                    {group.currentUserRole === "OWNER" && member.role !== "OWNER" && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive hover:text-destructive"
                        onClick={() => handleRemoveMember(member.id)}
                        title="Remover integrante"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    )}
                  </CardContent>
                </Card>
              ))}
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
    </AppShell>
  );
}
