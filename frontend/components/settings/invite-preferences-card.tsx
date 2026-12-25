"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { UserCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { ApiClientError } from "@/services/api-client";
import { usersService, type UserProfileDto } from "@/services/users.service";

type InvitePreferenceKey = "allowFriendRequests" | "allowGroupInvites";

interface InvitePreferencesCardProps {
  allowFriendRequests: boolean;
  allowGroupInvites: boolean;
  onProfileUpdated: (profile: UserProfileDto) => void;
}

const PREFERENCE_ROWS: ReadonlyArray<{
  key: InvitePreferenceKey;
  label: string;
  description: string;
}> = [
  {
    key: "allowFriendRequests",
    label: "Solicitações de amizade",
    description: "Permitir que outros usuários enviem novos pedidos de amizade para você.",
  },
  {
    key: "allowGroupInvites",
    label: "Convites para grupos",
    description: "Permitir que seus amigos convidem você para novos grupos de economia.",
  },
];

export function InvitePreferencesCard({
  allowFriendRequests,
  allowGroupInvites,
  onProfileUpdated,
}: InvitePreferencesCardProps) {
  const [savingKey, setSavingKey] = useState<InvitePreferenceKey | null>(null);
  const [optimisticValues, setOptimisticValues] = useState<Partial<Record<InvitePreferenceKey, boolean>>>({});

  const currentValues: Record<InvitePreferenceKey, boolean> = {
    allowFriendRequests: optimisticValues.allowFriendRequests ?? allowFriendRequests,
    allowGroupInvites: optimisticValues.allowGroupInvites ?? allowGroupInvites,
  };

  async function handleToggle(key: InvitePreferenceKey) {
    if (savingKey !== null) return;
    const nextValue = !currentValues[key];

    // Atualização otimista com rollback automático se a API falhar.
    setOptimisticValues((prev) => ({ ...prev, [key]: nextValue }));
    setSavingKey(key);

    try {
      const updated = await usersService.updateMe({ [key]: nextValue });
      onProfileUpdated(updated);
      toast.success("Preferência atualizada com sucesso.");
    } catch (error) {
      toast.error(
        error instanceof ApiClientError
          ? error.message
          : "Não foi possível atualizar a preferência.",
      );
    } finally {
      setOptimisticValues((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      setSavingKey(null);
    }
  }

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UserCheck className="size-4 text-[#015363] dark:text-[#00C7C4]" aria-hidden="true" />
          Preferências de convites
        </CardTitle>
        <CardDescription>
          Controle quem pode enviar novos pedidos de amizade ou convites de grupo para você.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="divide-y divide-border rounded-lg border">
          {PREFERENCE_ROWS.map(({ key, label, description }) => {
            const checked = currentValues[key];
            const isSaving = savingKey === key;

            return (
              <div
                key={key}
                className="flex items-center justify-between gap-4 px-3.5 py-2.5"
              >
                <div className="space-y-0.5">
                  <p className="text-sm font-medium text-foreground">{label}</p>
                  <p className="text-xs text-muted-foreground">{description}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  aria-label={label}
                  disabled={savingKey !== null}
                  onClick={() => void handleToggle(key)}
                  className={cn(
                    "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors outline-none",
                    "focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60",
                    checked ? "bg-[#00C7C4]" : "bg-muted-foreground/30",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "pointer-events-none inline-block size-5 rounded-full bg-white shadow transition-transform",
                      checked ? "translate-x-5" : "translate-x-0",
                      isSaving && "opacity-80",
                    )}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
