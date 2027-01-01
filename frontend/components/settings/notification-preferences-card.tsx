"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Bell, RefreshCw } from "lucide-react";
import { useNotificationPreferencesQuery } from "@/hooks/use-app-queries";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import { ApiClientError } from "@/services/api-client";
import {
  notificationsService,
  type NotificationPreferencesDto,
  type UpdateNotificationPreferencesPayload,
} from "@/services/notifications.service";

type PreferenceKey = keyof UpdateNotificationPreferencesPayload;

const PREFERENCE_ROWS: ReadonlyArray<{
  key: PreferenceKey;
  label: string;
  description: string;
}> = [
  {
    key: "socialEnabled",
    label: "Social",
    description: "Amizades, convites e aportes em grupos.",
  },
  {
    key: "goalsGroupsEnabled",
    label: "Metas e Grupos",
    description: "Prazos próximos, conclusões e estornos.",
  },
  {
    key: "financeEnabled",
    label: "Financeiro e Orçamentos",
    description: "Limites em 80%/100% e pendências.",
  },
  {
    key: "securityEnabled",
    label: "Segurança",
    description: "Alterações de senha.",
  },
  {
    key: "soundEnabled",
    label: "Efeito sonoro",
    description: "Som suave ao receber avisos.",
  },
];

export function NotificationPreferencesCard() {
  const queryClient = useQueryClient();
  const {
    data: preferences = null,
    isLoading: loading,
    error,
    refetch,
  } = useNotificationPreferencesQuery();
  const [savingKey, setSavingKey] = useState<PreferenceKey | null>(null);

  const loadError = error
    ? error instanceof ApiClientError
      ? error.message
      : "Não foi possível carregar suas preferências de notificações."
    : null;

  async function handleToggle(key: PreferenceKey) {
    if (!preferences || savingKey !== null) return;
    const previous = preferences;
    const nextValue = !preferences[key];

    // Atualização otimista imediata no cache compartilhado com rollback automático se a API falhar.
    queryClient.setQueryData<NotificationPreferencesDto>(
      queryKeys.notifications.preferences,
      { ...preferences, [key]: nextValue },
    );
    setSavingKey(key);

    try {
      const updated = await notificationsService.updatePreferences({ [key]: nextValue });
      queryClient.setQueryData<NotificationPreferencesDto>(
        queryKeys.notifications.preferences,
        updated,
      );
      window.dispatchEvent(
        new CustomEvent("mc-notification-preferences-updated", { detail: updated }),
      );
    } catch (err) {
      queryClient.setQueryData<NotificationPreferencesDto>(
        queryKeys.notifications.preferences,
        previous,
      );
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : "Não foi possível atualizar a preferência de notificação.",
      );
    } finally {
      setSavingKey(null);
    }
  }

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Bell className="size-4 text-[#015363] dark:text-[#00C7C4]" aria-hidden="true" />
          Preferências de notificações
        </CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="h-12 animate-pulse rounded-lg bg-muted/60" />
            ))}
          </div>
        ) : loadError || !preferences ? (
          <div className="flex flex-col gap-3 rounded-lg border border-dashed p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-muted-foreground">
              {loadError ?? "Erro ao carregar preferências."}
            </p>
            <Button type="button" size="sm" variant="outline" onClick={() => void refetch()}>
              <RefreshCw className="mr-1.5 size-3.5" />
              Tentar novamente
            </Button>
          </div>
        ) : (
          <div className="divide-y divide-border rounded-lg border">
            {PREFERENCE_ROWS.map(({ key, label, description }) => {
              const checked = preferences[key];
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
        )}
      </CardContent>
    </Card>
  );
}
