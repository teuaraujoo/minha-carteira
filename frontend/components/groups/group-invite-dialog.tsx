"use client";

import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { FriendshipDto } from "@/services/friendships.service";

interface GroupInviteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  friends: FriendshipDto[];
  existingMemberUserIds: Set<string>;
  invitingUserId: string | null;
  onInvite: (userId: string) => Promise<void>;
}

export function GroupInviteDialog({
  open,
  onOpenChange,
  friends,
  existingMemberUserIds,
  invitingUserId,
  onInvite,
}: GroupInviteDialogProps) {
  const availableFriends = friends.filter((f) => !existingMemberUserIds.has(f.friend.id));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Convidar amigo para o grupo</DialogTitle>
          <DialogDescription>
            Apenas usuários com amizade aceita podem ser convidados para participar do grupo.
          </DialogDescription>
        </DialogHeader>

        {availableFriends.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            Todos os seus amigos já foram convidados ou você ainda não possui amigos aceitos.
          </p>
        ) : (
          <div className="max-h-72 space-y-2 overflow-y-auto">
            {availableFriends.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-lg border p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{item.friend.name}</p>
                  <p className="truncate text-xs text-muted-foreground">@{item.friend.username}</p>
                </div>
                <Button
                  size="sm"
                  disabled={invitingUserId === item.friend.id}
                  onClick={() => onInvite(item.friend.id)}
                >
                  <UserPlus className="mr-1.5 size-4" />
                  {invitingUserId === item.friend.id ? "Convidando..." : "Convidar"}
                </Button>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
