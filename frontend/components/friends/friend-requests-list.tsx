"use client";

import { Check, Inbox, Send, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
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

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function FriendRequestsList({
  mode,
  requests,
  busyId,
  onAccept,
  onDecline,
  onCancel,
}: FriendRequestsListProps) {
  const isReceived = mode === "received";

  if (requests.length === 0) {
    return (
      <Empty className="border bg-card">
        <EmptyHeader>
          <EmptyMedia
            variant="icon"
            className={
              isReceived
                ? "bg-amber-500/12 text-amber-600 dark:text-amber-400"
                : "bg-sky-500/12 text-sky-600 dark:text-sky-400"
            }
          >
            {isReceived ? <Inbox className="size-5" /> : <Send className="size-5" />}
          </EmptyMedia>
          <EmptyTitle>
            {isReceived ? "Nenhum convite recebido" : "Nenhum convite enviado"}
          </EmptyTitle>
          <EmptyDescription>
            {isReceived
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
          <Card
            key={item.id}
            className={
              isReceived
                ? "border-l-4 border-l-amber-500 transition-colors hover:border-amber-500/50"
                : "border-l-4 border-l-sky-500 transition-colors hover:border-sky-500/50"
            }
          >
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div className="flex min-w-0 items-center gap-3">
                <div
                  className={
                    isReceived
                      ? "flex size-10 shrink-0 items-center justify-center rounded-full border border-amber-500/30 bg-amber-500/12 text-xs font-semibold text-amber-700 dark:text-amber-400"
                      : "flex size-10 shrink-0 items-center justify-center rounded-full border border-sky-500/30 bg-sky-500/12 text-xs font-semibold text-sky-700 dark:text-sky-400"
                  }
                >
                  {getInitials(item.friend.name)}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-semibold text-foreground">{item.friend.name}</p>
                    {isReceived ? (
                      <Badge
                        variant="outline"
                        className="gap-1.5 border-amber-500/30 bg-amber-500/15 text-xs text-amber-700 dark:text-amber-400"
                      >
                        <span className="size-1.5 rounded-full bg-amber-500" />
                        Pendente
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="gap-1.5 border-sky-500/30 bg-sky-500/15 text-xs text-sky-700 dark:text-sky-400"
                      >
                        <span className="size-1.5 rounded-full bg-sky-500" />
                        Aguardando
                      </Badge>
                    )}
                  </div>
                  <p className="truncate text-sm text-muted-foreground">@{item.friend.username}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Enviado em {new Date(item.createdAt).toLocaleDateString("pt-BR")}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {isReceived ? (
                  <>
                    <Button
                      size="sm"
                      loading={isBusy}
                      loadingText="Processando..."
                      onClick={() => onAccept?.(item.id)}
                      className="bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                      <Check className="mr-1.5 size-4" />
                      Aceitar
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => onDecline?.(item.id)}
                      className="border-red-500/30 text-red-600 hover:bg-red-500/10 hover:text-red-700 dark:text-red-400"
                    >
                      <X className="mr-1.5 size-4" />
                      Recusar
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    loading={isBusy}
                    loadingText="Cancelando..."
                    onClick={() => onCancel?.(item.id)}
                  >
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
