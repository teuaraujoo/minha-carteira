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
import toast from "react-hot-toast";
import {
  playNotificationSound,
  registerNotificationSoundUnlock,
} from "@/lib/notification-sound";
import { ApiClientError } from "@/services/api-client";
import { friendshipsService } from "@/services/friendships.service";
import { groupsService } from "@/services/groups.service";
import {
  notificationsService,
  type NotificationDto,
} from "@/services/notifications.service";

interface NotificationsContextValue {
  items: NotificationDto[];
  unreadCount: number;
  loading: boolean;
  busyActionId: string | null;
  markingAll: boolean;
  fetchNotifications: (silent?: boolean) => Promise<void>;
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
  const inFlightPromiseRef = useRef<Promise<void> | null>(null);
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

  const fetchNotifications = useCallback(async (silent = true): Promise<void> => {
    if (inFlightPromiseRef.current) {
      return inFlightPromiseRef.current;
    }

    const startVersion = mutationVersionRef.current;
    const promise = (async () => {
      try {
        if (!soundPrefLoadedRef.current) {
          soundPrefLoadedRef.current = true;
          notificationsService
            .getPreferences()
            .then((prefs) => {
              soundEnabledRef.current = prefs.soundEnabled;
            })
            .catch(() => {
              // Mantém o padrão local caso não seja possível carregar as preferências.
            });
        }

        const res = await notificationsService.listNotifications(1, 20);
        // Evita sobrescrever estado mais recente caso uma mutação otimista tenha ocorrido durante o GET.
        if (mutationVersionRef.current === startVersion) {
          applyFetchedNotifications(res.data.items, res.data.unreadCount);
        }
      } catch (error) {
        if (error instanceof ApiClientError && error.status === 401) {
          hasInitializedRef.current = false;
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
  }, [applyFetchedNotifications]);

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
        void fetchNotifications(true);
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
        void fetchNotifications(true);
      } catch (error) {
        if (
          error instanceof ApiClientError &&
          (error.status === 404 || error.status === 409)
        ) {
          toast(error.message);
          void fetchNotifications(true);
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
    [busyActionId, fetchNotifications],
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
