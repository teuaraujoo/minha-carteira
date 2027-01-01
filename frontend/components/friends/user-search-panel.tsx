"use client";

import type { FormEvent } from "react";
import { Search, UserPlus, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { UserSearchResultDto } from "@/services/friendships.service";

interface UserSearchBarProps {
  query: string;
  searching: boolean;
  onQueryChange: (value: string) => void;
  onSearch: (query: string) => void;
  onClear: () => void;
}

interface UserSearchResultsProps {
  searchedQuery: string;
  results: UserSearchResultDto[];
  searching: boolean;
  busyUserId: string | null;
  onSendRequest: (userId: string) => void;
  onClear: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function UserSearchBar({
  query,
  searching,
  onQueryChange,
  onSearch,
  onClear,
}: UserSearchBarProps) {
  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length >= 2) {
      onSearch(trimmed);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex w-full min-w-0 items-center gap-2 lg:max-w-md"
    >
      <div className="relative min-w-0 flex-1">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Buscar usuário por nome ou @username..."
          aria-label="Buscar usuário por nome ou @username"
          className={
            query.length > 0
              ? "rounded-full pr-9 pl-10"
              : "rounded-full pl-10"
          }
        />
        {query.length > 0 ? (
          <button
            type="button"
            onClick={onClear}
            aria-label="Limpar busca de usuários"
            className="absolute top-1/2 right-2.5 inline-flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>
      <Button
        type="submit"
        loading={searching}
        loadingText="Buscando..."
        disabled={query.trim().length < 2}
        className="shrink-0 bg-[#015363] text-white hover:bg-[#012048]"
      >
        Buscar
      </Button>
    </form>
  );
}

export function UserSearchResults({
  searchedQuery,
  results,
  searching,
  busyUserId,
  onSendRequest,
  onClear,
}: UserSearchResultsProps) {
  return (
    <div className="space-y-3 rounded-2xl border border-border/80 bg-muted/20 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-foreground">
          {searching
            ? `Buscando por "${searchedQuery}"...`
            : `Resultados para "${searchedQuery}" (${results.length})`}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={onClear}
          className="gap-1 text-muted-foreground hover:text-foreground"
        >
          <X className="size-3.5" aria-hidden="true" />
          Fechar busca
        </Button>
      </div>

      {searching ? (
        <div className="rounded-xl border border-border/60 bg-card p-6 text-center text-sm text-muted-foreground">
          Pesquisando usuários...
        </div>
      ) : results.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card/60 p-6 text-center text-sm text-muted-foreground">
          Nenhum usuário encontrado para esta busca.
        </div>
      ) : (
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
