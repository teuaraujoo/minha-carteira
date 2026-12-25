"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { FIVE_MINUTES_MS } from "@/hooks/use-app-queries";
import {
  playNotificationSound,
  registerNotificationSoundUnlock,
} from "@/lib/notification-sound";
import { queryKeys } from "@/lib/query-keys";
import { ApiClientError } from "@/services/api-client";
import { friendshipsService } from "@/services/friendships.service";
import { groupsService } from "@/services/groups.service";
import {
  notificationsService,
  type NotificationDto,
} from "@/services/notifications.service";

const NOTIFICATION_STALE_WINDOW_MS = 20_000;

interface NotificationsContextValue {
  items: NotificationDto[];
  unreadCount: number;
  loading: boolean;
  busyActionId: string | null;
  markingAll: boolean;
  fetchNotifications: (silent?: boolean, force?: boolean) => Promise<void>;
  markNotificationAsRead: (notification: NotificationDto) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  deleteNotification: (notification: NotificationDto) => Promise<void>;
  resolveInlineAction: (
    notification: NotificationDto,
    decision: "accept" | "decline",
  ) => Promise<void>;
}

const NotificationsContext = createContext<NotificationsContextValue | null>(null);

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const inFlightPromiseRef = useRef<Promise<void> | null>(null);
  const lastFetchedAtRef = useRef<number>(0);
  const mutationVersionRef = useRef(0);
  const hasInitializedRef = useRef(false);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const soundEnabledRef = useRef(true);
  const soundPrefLoadedRef = useRef(false);

  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<NotificationDto[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  useEffect(() => {
    const cleanupUnlock = registerNotificationSoundUnlock();

    const handlePreferenceUpdate = (event: Event) => {
      const customEvent = event as CustomEvent<{ soundEnabled?: boolean }>;
      if (typeof customEvent.detail?.soundEnabled === "boolean") {
        soundEnabledRef.current = customEvent.detail.soundEnabled;
        soundPrefLoadedRef.current = true;
      }
    };

    window.addEventListener("mc-notification-preferences-updated", handlePreferenceUpdate);
    return () => {
      cleanupUnlock();
      window.removeEventListener("mc-notification-preferences-updated", handlePreferenceUpdate);
    };
  }, []);

  const applyFetchedNotifications = useCallback(
    (nextItems: NotificationDto[], nextUnreadCount: number) => {
      if (!hasInitializedRef.current) {
        seenIdsRef.current = new Set(nextItems.map((item) => item.id));
        hasInitializedRef.current = true;
      } else {
        const hasNewUnread = nextItems.some(
          (item) => !seenIdsRef.current.has(item.id) && item.readAt === null,
        );
        for (const item of nextItems) {
          seenIdsRef.current.add(item.id);
        }
        if (hasNewUnread && soundEnabledRef.current) {
          void playNotificationSound();
        }
      }

      setItems(nextItems);
      setUnreadCount(nextUnreadCount);
    },
    [],
  );

  const fetchNotifications = useCallback(async (silent = true, force = false): Promise<void> => {
    if (inFlightPromiseRef.current) {
      return inFlightPromiseRef.current;
    }

    if (
      !force &&
      hasInitializedRef.current &&
      Date.now() - lastFetchedAtRef.current < NOTIFICATION_STALE_WINDOW_MS
    ) {
      return;
    }

    const startVersion = mutationVersionRef.current;
    const promise = (async () => {
      try {
        if (!soundPrefLoadedRef.current) {
          soundPrefLoadedRef.current = true;
          queryClient
            .fetchQuery({
              queryKey: queryKeys.notifications.preferences,
              queryFn: () => notificationsService.getPreferences(),
              staleTime: FIVE_MINUTES_MS,
            })
            .then((prefs) => {
              soundEnabledRef.current = prefs.soundEnabled;
            })
            .catch(() => {
              // Mantém o padrão local caso não seja possível carregar as preferências.
            });
        }

        const res = await notificationsService.listNotifications(1, 20);
        lastFetchedAtRef.current = Date.now();
        // Evita sobrescrever estado mais recente caso uma mutação otimista tenha ocorrido durante o GET.
        if (mutationVersionRef.current === startVersion) {
          applyFetchedNotifications(res.data.items, res.data.unreadCount);
        }
      } catch (error) {
        if (error instanceof ApiClientError && error.status === 401) {
          hasInitializedRef.current = false;
          lastFetchedAtRef.current = 0;
          seenIdsRef.current = new Set();
          soundPrefLoadedRef.current = false;
          setItems([]);
          setUnreadCount(0);
          return;
        }
        if (!silent) {
          toast.error(
            error instanceof ApiClientError
              ? error.message
              : "Não foi possível carregar as notificações.",
          );
        }
      } finally {
        inFlightPromiseRef.current = null;
        setLoading(false);
      }
    })();

    inFlightPromiseRef.current = promise;
    return promise;
  }, [applyFetchedNotifications, queryClient]);

  const markNotificationAsRead = useCallback(
    async (notification: NotificationDto): Promise<void> => {
      if (notification.readAt !== null) return;

      mutationVersionRef.current += 1;
      const nowIso = new Date().toISOString();
      setItems((prev) =>
        prev.map((item) =>
          item.id === notification.id ? { ...item, readAt: nowIso } : item,
        ),
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));

      try {
        await notificationsService.markAsRead(notification.id);
      } catch {
        void fetchNotifications(true, true);
      }
    },
    [fetchNotifications],
  );

  const markAllAsRead = useCallback(async (): Promise<void> => {
    if (markingAll || unreadCount === 0) return;

    try {
      setMarkingAll(true);
      await notificationsService.markAllAsRead();
      mutationVersionRef.current += 1;
      const nowIso = new Date().toISOString();
      setItems((prev) =>
        prev.map((item) => ({ ...item, readAt: item.readAt ?? nowIso })),
      );
      setUnreadCount(0);
    } catch (error) {
      toast.error(
        error instanceof ApiClientError
          ? error.message
          : "Não foi possível marcar as notificações como lidas.",
      );
    } finally {
      setMarkingAll(false);
    }
  }, [markingAll, unreadCount]);

  const deleteNotification = useCallback(
    async (notification: NotificationDto): Promise<void> => {
      if (busyActionId === notification.id) return;

      try {
        setBusyActionId(notification.id);
        await notificationsService.deleteNotification(notification.id);
        mutationVersionRef.current += 1;
        setItems((prev) => prev.filter((item) => item.id !== notification.id));
        if (notification.readAt === null) {
          setUnreadCount((prev) => Math.max(0, prev - 1));
        }
      } catch (error) {
        toast.error(
          error instanceof ApiClientError
            ? error.message
            : "Não foi possível excluir a notificação.",
        );
      } finally {
        setBusyActionId(null);
      }
    },
    [busyActionId],
  );

  const resolveInlineAction = useCallback(
    async (
      notification: NotificationDto,
      decision: "accept" | "decline",
    ): Promise<void> => {
      if (!notification.actionEntityId || busyActionId === notification.id) {
        return;
      }

      try {
        setBusyActionId(notification.id);
        if (notification.actionType === "FRIEND_REQUEST") {
          if (decision === "accept") {
            await friendshipsService.acceptRequest(notification.actionEntityId);
            toast.success("Solicitação de amizade aceita!");
          } else {
            await friendshipsService.declineRequest(notification.actionEntityId);
            toast.success("Solicitação de amizade recusada.");
          }
        } else if (notification.actionType === "GROUP_INVITE") {
          if (decision === "accept") {
            await groupsService.acceptInvite(notification.actionEntityId);
            toast.success("Convite de grupo aceito!");
          } else {
            await groupsService.declineInvite(notification.actionEntityId);
            toast.success("Convite de grupo recusado.");
          }
        }

        mutationVersionRef.current += 1;
        const nowIso = new Date().toISOString();
        setItems((prev) =>
          prev.map((item) =>
            item.id === notification.id
              ? { ...item, actionResolved: true, readAt: item.readAt ?? nowIso }
              : item,
          ),
        );
        if (notification.readAt === null) {
          setUnreadCount((prev) => Math.max(0, prev - 1));
        }
        if (notification.actionType === "FRIEND_REQUEST") {
          void queryClient.invalidateQueries({ queryKey: queryKeys.friendships.all });
        }
        void fetchNotifications(true, true);
      } catch (error) {
        if (
          error instanceof ApiClientError &&
          (error.status === 404 || error.status === 409)
        ) {
          toast(error.message);
          void fetchNotifications(true, true);
        } else {
          toast.error(
            error instanceof ApiClientError
              ? error.message
              : "Não foi possível processar a ação.",
          );
        }
      } finally {
        setBusyActionId(null);
      }
    },
    [busyActionId, fetchNotifications, queryClient],
  );

  return (
    <NotificationsContext.Provider
      value={{
        items,
        unreadCount,
        loading,
        busyActionId,
        markingAll,
        fetchNotifications,
        markNotificationAsRead,
        markAllAsRead,
        deleteNotification,
        resolveInlineAction,
      }}
    >
      {children}
    </NotificationsContext.Provider>
  );
}

export function useNotifications(): NotificationsContextValue {
  const ctx = useContext(NotificationsContext);
  if (!ctx) {
    throw new Error(
      "useNotifications deve ser utilizado dentro de NotificationsProvider.",
    );
  }
  return ctx;
}
