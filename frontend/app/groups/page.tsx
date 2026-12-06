"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Check, Plus, Users, X } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { GroupCard } from "@/components/groups/group-card";
import { GroupFormDialog } from "@/components/groups/group-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { formatCurrencyBRL } from "@/lib/formatters";
import { ApiClientError } from "@/services/api-client";
import {
  groupsService,
  type CreateGroupPayload,
  type GroupSummaryDto,
  type PendingGroupInviteDto,
} from "@/services/groups.service";

export default function GroupsPage() {
  const [groups, setGroups] = useState<GroupSummaryDto[]>([]);
  const [invites, setInvites] = useState<PendingGroupInviteDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [busyInviteId, setBusyInviteId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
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
    void loadData();
  }, [loadData]);

  async function handleCreateGroup(payload: CreateGroupPayload) {
    try {
      setSubmitting(true);
      await groupsService.createGroup(payload);
      toast.success("Grupo criado com sucesso!");
      setCreateOpen(false);
      await loadData();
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
      await loadData();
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
      await loadData();
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Erro ao recusar convite.");
    } finally {
      setBusyInviteId(null);
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Grupos de Economia</h1>
            <p className="text-sm text-muted-foreground">
              Organize metas individuais ou compartilhadas com seus amigos e acompanhe cada aporte.
            </p>
          </div>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="mr-1.5 size-4" />
            Novo grupo
          </Button>
        </div>

        {invites.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold">Convites pendentes</h2>
              <Badge>{invites.length}</Badge>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {invites.map((invite) => {
                const isBusy = busyInviteId === invite.groupId;
                return (
                  <Card key={invite.memberId} className="border-[#00C7C4]/50">
                    <CardContent className="flex items-center justify-between gap-4 p-4">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{invite.groupName}</p>
                        <p className="text-xs text-muted-foreground">
                          {invite.invitedBy
                            ? `Convidado por ${invite.invitedBy.name} (@${invite.invitedBy.username})`
                            : "Convite para participar"}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                          Acumulado: {formatCurrencyBRL(invite.amount)}
                          {invite.goal !== null ? ` • Meta: ${formatCurrencyBRL(invite.goal)}` : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Button size="sm" disabled={isBusy} onClick={() => handleAcceptInvite(invite.groupId)}>
                          <Check className="mr-1 size-4" />
                          Aceitar
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => handleDeclineInvite(invite.groupId)}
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
              <EmptyMedia variant="icon">
                <Users className="size-5" />
              </EmptyMedia>
              <EmptyTitle>Nenhum grupo cadastrado</EmptyTitle>
              <EmptyDescription>
                Crie seu primeiro grupo de economia para acompanhar metas financeiras sozinho ou com amigos.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button onClick={() => setCreateOpen(true)}>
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
    </AppShell>
  );
}
