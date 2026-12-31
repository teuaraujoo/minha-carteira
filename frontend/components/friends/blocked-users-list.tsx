"use client";

import { Ban, ShieldOff } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import type { FriendshipDto } from "@/services/friendships.service";

interface BlockedUsersListProps {
  blocked: FriendshipDto[];
  busyId: string | null;
  onUnblock: (friendshipId: string) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function BlockedUsersList({ blocked, busyId, onUnblock }: BlockedUsersListProps) {
  if (blocked.length === 0) {
    return (
      <Empty className="border bg-card">
        <EmptyHeader>
          <EmptyMedia variant="icon" className="bg-red-500/10 text-red-600 dark:text-red-400">
            <Ban className="size-5" />
          </EmptyMedia>
          <EmptyTitle>Nenhum usuário bloqueado</EmptyTitle>
          <EmptyDescription>
            Usuários que você bloquear aparecerão somente para você nesta lista, permitindo desbloquear quando desejar.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="grid gap-3 md:grid-cols-2">
      {blocked.map((item) => {
        const isBusy = busyId === item.id;
        return (
          <Card
            key={item.id}
            className="border-l-4 border-l-red-500 transition-colors hover:border-red-500/50"
          >
            <CardContent className="flex items-center justify-between gap-4 p-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-full border border-red-500/30 bg-red-500/12 text-xs font-semibold text-red-700 dark:text-red-400">
                  {getInitials(item.friend.name)}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-semibold text-foreground">{item.friend.name}</p>
                    <Badge
                      variant="outline"
                      className="gap-1.5 border-red-500/30 bg-red-500/15 text-xs text-red-700 dark:text-red-400"
                    >
                      <span className="size-1.5 rounded-full bg-red-500" />
                      Bloqueado
                    </Badge>
                  </div>
                  <p className="truncate text-sm text-muted-foreground">@{item.friend.username}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Bloqueado em {new Date(item.updatedAt).toLocaleDateString("pt-BR")}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  loading={isBusy}
                  loadingText="Desbloqueando..."
                  onClick={() => onUnblock(item.id)}
                  title="Desbloquear usuário"
                  className="border-emerald-500/40 text-emerald-700 hover:bg-emerald-500/10 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300"
                >
                  <ShieldOff className="mr-1.5 size-4" />
                  Desbloquear
                </Button>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
