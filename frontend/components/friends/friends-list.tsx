"use client";

import { UserMinus, Ban, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import type { FriendshipDto } from "@/services/friendships.service";

interface FriendsListProps {
  friends: FriendshipDto[];
  busyId: string | null;
  onRemove: (friendshipId: string) => void;
  onBlock: (friendshipId: string) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function FriendsList({ friends, busyId, onRemove, onBlock }: FriendsListProps) {
  if (friends.length === 0) {
    return (
      <Empty className="border bg-card">
        <EmptyHeader>
          <EmptyMedia variant="icon" className="bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
            <Users className="size-5" />
          </EmptyMedia>
          <EmptyTitle>Você ainda não tem amigos adicionados</EmptyTitle>
          <EmptyDescription>
            Busque usuários pelo nome ou @username para enviar uma solicitação de amizade e convidá-los para seus grupos.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="grid gap-3 md:grid-cols-2">
      {friends.map((item) => {
        const isBusy = busyId === item.id;
        return (
          <Card
            key={item.id}
            className="border-l-4 border-l-emerald-500 transition-colors hover:border-emerald-500/50"
          >
            <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/12 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  {getInitials(item.friend.name)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-semibold text-foreground">{item.friend.name}</p>
                    <Badge
                      variant="outline"
                      className="gap-1.5 border-emerald-500/30 bg-emerald-500/15 text-xs text-emerald-700 dark:text-emerald-400"
                    >
                      <span className="size-1.5 rounded-full bg-emerald-500" />
                      Ativo
                    </Badge>
                  </div>
                  <p className="truncate text-sm text-muted-foreground">@{item.friend.username}</p>
                  {item.acceptedAt && (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Amigos desde {new Date(item.acceptedAt).toLocaleDateString("pt-BR")}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 items-center justify-end gap-2 border-t border-border/60 pt-3 sm:border-0 sm:pt-0">
                <Button
                  variant="outline"
                  size="sm"
                  loading={isBusy}
                  loadingText="Desfazendo..."
                  onClick={() => onRemove(item.id)}
                  title="Desfazer amizade"
                >
                  <UserMinus className="mr-1.5 size-4" />
                  Desfazer
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={isBusy}
                  onClick={() => onBlock(item.id)}
                  title="Bloquear usuário"
                  aria-label={`Bloquear ${item.friend.name}`}
                  className="text-red-600 hover:bg-red-500/10 hover:text-red-700 dark:text-red-400"
                >
                  <Ban className="size-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
