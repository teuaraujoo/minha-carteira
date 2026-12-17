"use client";

import { useState, type FormEvent } from "react";
import { Search, UserPlus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { UserSearchResultDto } from "@/services/friendships.service";

interface UserSearchPanelProps {
  results: UserSearchResultDto[];
  searching: boolean;
  busyUserId: string | null;
  onSearch: (query: string) => void;
  onSendRequest: (userId: string) => void;
}

export function UserSearchPanel({
  results,
  searching,
  busyUserId,
  onSearch,
  onSendRequest,
}: UserSearchPanelProps) {
  const [query, setQuery] = useState("");

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (query.trim().length >= 2) {
      onSearch(query.trim());
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleSubmit} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nome ou @username (mín. 2 caracteres)"
            className="pl-9"
          />
        </div>
        <Button type="submit" disabled={searching || query.trim().length < 2}>
          {searching ? "Buscando..." : "Buscar"}
        </Button>
      </form>

      {results.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2">
          {results.map((user) => {
            const isBusy = busyUserId === user.id;
            return (
              <Card key={user.id}>
                <CardContent className="flex items-center justify-between gap-4 p-4">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-foreground">{user.name}</p>
                    <p className="truncate text-sm text-muted-foreground">@{user.username}</p>
                  </div>
                  <div className="shrink-0">
                    {user.friendshipStatus === "ACCEPTED" && (
                      <Badge variant="secondary">Já é amigo</Badge>
                    )}
                    {user.friendshipStatus === "PENDING" && (
                      <Badge variant="outline">
                        {user.direction === "SENT" ? "Solicitação enviada" : "Convite pendente"}
                      </Badge>
                    )}
                    {user.friendshipStatus === "BLOCKED" && (
                      <Badge variant="destructive">Bloqueado</Badge>
                    )}
                    {(user.friendshipStatus === null || user.friendshipStatus === "DECLINED") && (
                      <Button size="sm" disabled={isBusy} onClick={() => onSendRequest(user.id)}>
                        <UserPlus className="mr-1.5 size-4" />
                        Adicionar
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
