"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { FriendsList } from "@/components/friends/friends-list";
import { FriendRequestsList } from "@/components/friends/friend-requests-list";
import { UserSearchPanel } from "@/components/friends/user-search-panel";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApiClientError } from "@/services/api-client";
import {
  friendshipsService,
  type FriendshipDto,
  type UserSearchResultDto,
} from "@/services/friendships.service";

export default function FriendsPage() {
  const [friends, setFriends] = useState<FriendshipDto[]>([]);
  const [received, setReceived] = useState<FriendshipDto[]>([]);
  const [sent, setSent] = useState<FriendshipDto[]>([]);
  const [searchResults, setSearchResults] = useState<UserSearchResultDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      const [friendsRes, receivedRes, sentRes] = await Promise.all([
        friendshipsService.listFriends(1, 50),
        friendshipsService.listReceivedRequests(1, 50),
        friendshipsService.listSentRequests(1, 50),
      ]);
      setFriends(friendsRes.items);
      setReceived(receivedRes.items);
      setSent(sentRes.items);
    } catch (error) {
      const msg = error instanceof ApiClientError ? error.message : "Erro ao carregar amizades.";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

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
      await loadAll();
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
      await loadAll();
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
      await loadAll();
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
      await loadAll();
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
      await loadAll();
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : "Erro ao bloquear usuário.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Amigos</h1>
            <p className="text-sm text-muted-foreground">
              Gerencie suas conexões para convidar amigos aos seus grupos de economia.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-xs text-muted-foreground">
            <ShieldCheck className="size-4 text-emerald-600" />
            <span>Suas contas, saldos e transações permanecem privados</span>
          </div>
        </div>

        <Tabs defaultValue="friends" className="space-y-4">
          <TabsList>
            <TabsTrigger value="friends">
              Meus Amigos ({friends.length})
            </TabsTrigger>
            <TabsTrigger value="received" className="gap-2">
              Recebidos
              {received.length > 0 && (
                <Badge variant="default" className="h-5 px-1.5 text-xs">
                  {received.length}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="sent">
              Enviados ({sent.length})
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
    </AppShell>
  );
}
