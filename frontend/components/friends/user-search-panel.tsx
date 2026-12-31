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

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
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
        <Button
          type="submit"
          loading={searching}
          loadingText="Buscando..."
          disabled={query.trim().length < 2}
          className="bg-[#015363] text-white hover:bg-[#012048]"
        >
          Buscar
        </Button>
      </form>

      {results.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2">
          {results.map((user) => {
            const isBusy = busyUserId === user.id;
            return (
              <Card key={user.id} className="transition-colors hover:border-[#00C7C4]/60">
                <CardContent className="flex items-center justify-between gap-4 p-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-full border border-[#015363]/25 bg-[#015363]/10 text-xs font-semibold text-[#015363] dark:border-[#00C7C4]/30 dark:bg-[#00C7C4]/10 dark:text-[#00C7C4]">
                      {getInitials(user.name)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">{user.name}</p>
                      <p className="truncate text-sm text-muted-foreground">@{user.username}</p>
                    </div>
                  </div>
                  <div className="shrink-0">
                    {user.friendshipStatus === "ACCEPTED" && (
                      <Badge
                        variant="outline"
                        className="gap-1.5 border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                      >
                        <span className="size-1.5 rounded-full bg-emerald-500" />
                        Já é amigo
                      </Badge>
                    )}
                    {user.friendshipStatus === "PENDING" && (
                      <Badge
                        variant="outline"
                        className={
                          user.direction === "SENT"
                            ? "gap-1.5 border-sky-500/30 bg-sky-500/15 text-sky-700 dark:text-sky-400"
                            : "gap-1.5 border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-400"
                        }
                      >
                        <span
                          className={
                            user.direction === "SENT"
                              ? "size-1.5 rounded-full bg-sky-500"
                              : "size-1.5 rounded-full bg-amber-500"
                          }
                        />
                        {user.direction === "SENT" ? "Solicitação enviada" : "Convite pendente"}
                      </Badge>
                    )}
                    {user.friendshipStatus === "BLOCKED" && (
                      <Badge
                        variant="outline"
                        className="gap-1.5 border-red-500/30 bg-red-500/15 text-red-700 dark:text-red-400"
                      >
                        <span className="size-1.5 rounded-full bg-red-500" />
                        Bloqueado
                      </Badge>
                    )}
                    {(user.friendshipStatus === null || user.friendshipStatus === "DECLINED") && (
                      <Button
                        size="sm"
                        loading={isBusy}
                        loadingText="Enviando..."
                        onClick={() => onSendRequest(user.id)}
                        className="bg-[#015363] text-white hover:bg-[#012048]"
                      >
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
