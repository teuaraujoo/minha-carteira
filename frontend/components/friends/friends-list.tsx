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

export function FriendsList({ friends, busyId, onRemove, onBlock }: FriendsListProps) {
  if (friends.length === 0) {
    return (
      <Empty className="border bg-card">
        <EmptyHeader>
          <EmptyMedia variant="icon">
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
          <Card key={item.id}>
            <CardContent className="flex items-center justify-between gap-4 p-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="truncate font-semibold text-foreground">{item.friend.name}</p>
                  <Badge variant="secondary" className="text-xs">
                    Amigo
                  </Badge>
                </div>
                <p className="truncate text-sm text-muted-foreground">@{item.friend.username}</p>
                {item.acceptedAt && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Desde {new Date(item.acceptedAt).toLocaleDateString("pt-BR")}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isBusy}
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
                  className="text-destructive hover:text-destructive"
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
