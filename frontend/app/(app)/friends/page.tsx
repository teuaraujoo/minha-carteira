"use client";

import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Ban, Inbox, Send, ShieldCheck, Users } from "lucide-react";
import { BlockedUsersList } from "@/components/friends/blocked-users-list";
import { FriendsList } from "@/components/friends/friends-list";
import { FriendRequestsList } from "@/components/friends/friend-requests-list";
import { UserSearchPanel } from "@/components/friends/user-search-panel";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { invalidateOnboarding, useFriendsQuery } from "@/hooks/use-app-queries";
import { queryKeys } from "@/lib/query-keys";
import { ApiClientError } from "@/services/api-client";
import {
  friendshipsService,
  type FriendshipDto,
  type UserSearchResultDto,
} from "@/services/friendships.service";

type FriendshipBucket = "friends" | "received" | "sent" | "blocked";

export default function FriendsPage() {
  const queryClient = useQueryClient();
  const { friends, isLoading: loadingFriends } = useFriendsQuery();
  const [received, setReceived] = useState<FriendshipDto[]>([]);
  const [sent, setSent] = useState<FriendshipDto[]>([]);
  const [blocked, setBlocked] = useState<FriendshipDto[]>([]);
  const [searchResults, setSearchResults] = useState<UserSearchResultDto[]>([]);
  const [loadingBuckets, setLoadingBuckets] = useState(true);
  const [searching, setSearching] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loading = loadingFriends || loadingBuckets;

  const reloadBuckets = useCallback(
    async (buckets: readonly FriendshipBucket[]) => {
      try {
        const tasks: Array<Promise<void>> = [];

        if (buckets.includes("friends")) {
          tasks.push(
            queryClient.invalidateQueries({
              queryKey: queryKeys.friendships.friends,
            }),
          );
        }
        if (buckets.includes("received")) {
          tasks.push(
            friendshipsService.listReceivedRequests(1, 50).then((res) => {
              setReceived(res.items);
            }),
          );
        }
        if (buckets.includes("sent")) {
          tasks.push(
            friendshipsService.listSentRequests(1, 50).then((res) => {
              setSent(res.items);
            }),
          );
        }
        if (buckets.includes("blocked")) {
          tasks.push(
            friendshipsService.listBlocked(1, 50).then((res) => {
              setBlocked(res.items);
            }),
          );
        }

        await Promise.all(tasks);
      } catch (error) {
        const msg =
          error instanceof ApiClientError
            ? error.message
            : "Erro ao carregar amizades.";
        toast.error(msg);
      } finally {
        setLoadingBuckets(false);
      }
    },
    [queryClient],
  );

  useEffect(() => {
    let active = true;

    Promise.all([
      friendshipsService.listReceivedRequests(1, 50),
      friendshipsService.listSentRequests(1, 50),
      friendshipsService.listBlocked(1, 50),
    ])
      .then(([receivedRes, sentRes, blockedRes]) => {
        if (!active) return;
        setReceived(receivedRes.items);
        setSent(sentRes.items);
        setBlocked(blockedRes.items);
      })
      .catch((error) => {
        if (!active) return;
        const msg = error instanceof ApiClientError ? error.message : "Erro ao carregar amizades.";
        toast.error(msg);
      })
      .finally(() => {
        if (!active) return;
        setLoadingBuckets(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function handleSearch(query: string) {
    try {
      setSearching(true);
      const res = await friendshipsService.searchUsers(query, 1, 20);
      setSearchResults(res.items);
      if (res.items.length === 0) {
        toast("Nenhum usuário encontrado para esta busca.");
      }
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Erro ao buscar usuários.");
    } finally {
      setSearching(false);
    }
  }

  async function handleSendRequest(userId: string) {
    try {
      setBusyId(userId);
      const created = await friendshipsService.sendRequest(userId);
      toast.success(
        created.status === "ACCEPTED"
          ? "Vocês agora são amigos!"
          : "Solicitação de amizade enviada.",
      );
      setSearchResults((prev) =>
        prev.map((u) =>
          u.id === userId
            ? { ...u, friendshipId: created.id, friendshipStatus: created.status, direction: "SENT" }
            : u,
        ),
      );
      await Promise.all([
        reloadBuckets(
          created.status === "ACCEPTED" ? ["friends", "received", "sent"] : ["sent"],
        ),
        invalidateOnboarding(queryClient),
      ]);
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Erro ao enviar solicitação.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleAccept(friendshipId: string) {
    try {
      setBusyId(friendshipId);
      await friendshipsService.acceptRequest(friendshipId);
      toast.success("Solicitação de amizade aceita!");
      await reloadBuckets(["friends", "received"]);
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Erro ao aceitar solicitação.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDecline(friendshipId: string) {
    try {
      setBusyId(friendshipId);
      await friendshipsService.declineRequest(friendshipId);
      toast.success("Solicitação recusada.");
      await reloadBuckets(["received"]);
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Erro ao recusar solicitação.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemoveOrCancel(friendshipId: string) {
    try {
      setBusyId(friendshipId);
      await friendshipsService.removeOrCancel(friendshipId);
      toast.success("Registro de amizade removido.");
      await reloadBuckets(["friends", "sent"]);
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Erro ao remover amizade.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleBlock(friendshipId: string) {
    try {
      setBusyId(friendshipId);
      await friendshipsService.blockUser(friendshipId);
      toast.success("Usuário bloqueado.");
      await reloadBuckets(["friends", "received", "blocked"]);
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Erro ao bloquear usuário.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleUnblock(friendshipId: string) {
    try {
      setBusyId(friendshipId);
      await friendshipsService.removeOrCancel(friendshipId);
      toast.success("Usuário desbloqueado.");
      setSearchResults((prev) =>
        prev.map((u) =>
          u.friendshipId === friendshipId
            ? { ...u, friendshipId: null, friendshipStatus: null, direction: null }
            : u,
        ),
      );
      await reloadBuckets(["blocked"]);
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Erro ao desbloquear usuário.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Amigos</h1>
            <p className="text-sm text-muted-foreground">
              Gerencie suas conexões para convidar amigos aos seus grupos de economia.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-300">
            <ShieldCheck className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>Suas contas, saldos e transações permanecem privados</span>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="border-emerald-500/25 bg-emerald-500/[0.04]">
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Amigos ativos</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {friends.length}
                </p>
              </div>
              <div className="flex size-10 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <Users className="size-5" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-amber-500/25 bg-amber-500/[0.04]">
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Convites recebidos</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
                  {received.length}
                </p>
              </div>
              <div className="flex size-10 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400">
                <Inbox className="size-5" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-sky-500/25 bg-sky-500/[0.04]">
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Convites enviados</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-sky-700 dark:text-sky-400">
                  {sent.length}
                </p>
              </div>
              <div className="flex size-10 items-center justify-center rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400">
                <Send className="size-5" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-red-500/25 bg-red-500/[0.04]">
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Bloqueados</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-red-700 dark:text-red-400">
                  {blocked.length}
                </p>
              </div>
              <div className="flex size-10 items-center justify-center rounded-lg bg-red-500/15 text-red-600 dark:text-red-400">
                <Ban className="size-5" />
              </div>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="friends" className="min-w-0 space-y-4">
          <TabsList className="w-full justify-start sm:w-fit">
            <TabsTrigger value="friends" className="gap-2">
              Meus Amigos
              <Badge
                variant="outline"
                className="h-5 border-emerald-500/30 bg-emerald-500/15 px-1.5 text-xs text-emerald-700 dark:text-emerald-400"
              >
                {friends.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="received" className="gap-2">
              Recebidos
              {received.length > 0 && (
                <Badge
                  variant="outline"
                  className="h-5 border-amber-500/30 bg-amber-500/15 px-1.5 text-xs text-amber-700 dark:text-amber-400"
                >
                  {received.length}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="sent" className="gap-2">
              Enviados
              {sent.length > 0 && (
                <Badge
                  variant="outline"
                  className="h-5 border-sky-500/30 bg-sky-500/15 px-1.5 text-xs text-sky-700 dark:text-sky-400"
                >
                  {sent.length}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="blocked" className="gap-2">
              Bloqueados
              {blocked.length > 0 && (
                <Badge
                  variant="outline"
                  className="h-5 border-red-500/30 bg-red-500/15 px-1.5 text-xs text-red-700 dark:text-red-400"
                >
                  {blocked.length}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="search">Buscar Usuários</TabsTrigger>
          </TabsList>

          {loading ? (
            <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">
              Carregando amizades...
            </div>
          ) : (
            <>
              <TabsContent value="friends">
                <FriendsList
                  friends={friends}
                  busyId={busyId}
                  onRemove={handleRemoveOrCancel}
                  onBlock={handleBlock}
                />
              </TabsContent>

              <TabsContent value="received">
                <FriendRequestsList
                  mode="received"
                  requests={received}
                  busyId={busyId}
                  onAccept={handleAccept}
                  onDecline={handleDecline}
                />
              </TabsContent>

              <TabsContent value="sent">
                <FriendRequestsList
                  mode="sent"
                  requests={sent}
                  busyId={busyId}
                  onCancel={handleRemoveOrCancel}
                />
              </TabsContent>

              <TabsContent value="blocked">
                <BlockedUsersList
                  blocked={blocked}
                  busyId={busyId}
                  onUnblock={handleUnblock}
                />
              </TabsContent>

              <TabsContent value="search">
                <UserSearchPanel
                  results={searchResults}
                  searching={searching}
                  busyUserId={busyId}
                  onSearch={handleSearch}
                  onSendRequest={handleSendRequest}
                />
              </TabsContent>
            </>
          )}
        </Tabs>
    </div>
  );
}
