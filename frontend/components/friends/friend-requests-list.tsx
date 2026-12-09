"use client";

import { Check, Inbox, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import type { FriendshipDto } from "@/services/friendships.service";

interface FriendRequestsListProps {
  mode: "received" | "sent";
  requests: FriendshipDto[];
  busyId: string | null;
  onAccept?: (friendshipId: string) => void;
  onDecline?: (friendshipId: string) => void;
  onCancel?: (friendshipId: string) => void;
}

export function FriendRequestsList({
  mode,
  requests,
  busyId,
  onAccept,
  onDecline,
  onCancel,
}: FriendRequestsListProps) {
  if (requests.length === 0) {
    return (
      <Empty className="border bg-card">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            {mode === "received" ? <Inbox className="size-5" /> : <Send className="size-5" />}
          </EmptyMedia>
          <EmptyTitle>
            {mode === "received" ? "Nenhum convite recebido" : "Nenhum convite enviado"}
          </EmptyTitle>
          <EmptyDescription>
            {mode === "received"
              ? "Quando alguém enviar uma solicitação de amizade para você, ela aparecerá aqui."
              : "As solicitações de amizade que você enviar ficarão listadas aqui até serem respondidas."}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="grid gap-3 md:grid-cols-2">
      {requests.map((item) => {
        const isBusy = busyId === item.id;
        return (
          <Card key={item.id}>
            <CardContent className="flex items-center justify-between gap-4 p-4">
              <div className="min-w-0">
                <p className="truncate font-semibold text-foreground">{item.friend.name}</p>
                <p className="truncate text-sm text-muted-foreground">@{item.friend.username}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Enviado em {new Date(item.createdAt).toLocaleDateString("pt-BR")}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {mode === "received" ? (
                  <>
                    <Button size="sm" disabled={isBusy} onClick={() => onAccept?.(item.id)}>
                      <Check className="mr-1.5 size-4" />
                      Aceitar
                    </Button>
                    <Button variant="outline" size="sm" disabled={isBusy} onClick={() => onDecline?.(item.id)}>
                      <X className="mr-1.5 size-4" />
                      Recusar
                    </Button>
                  </>
                ) : (
                  <Button variant="outline" size="sm" disabled={isBusy} onClick={() => onCancel?.(item.id)}>
                    <X className="mr-1.5 size-4" />
                    Cancelar
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
