"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  Check,
  CheckCheck,
  Loader2,
  ShieldCheck,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  playNotificationSound,
  registerNotificationSoundUnlock,
} from "@/lib/notification-sound";
import { cn } from "@/lib/utils";
import { ApiClientError } from "@/services/api-client";
import { friendshipsService } from "@/services/friendships.service";
import { groupsService } from "@/services/groups.service";
import {
  notificationsService,
  type NotificationDto,
} from "@/services/notifications.service";

const POLL_INTERVAL_MS = 60_000;

function isSafeInternalPath(url: string | null | undefined): url is string {
  return typeof url === "string" && url.startsWith("/") && !url.startsWith("//");
}

function formatRelativeNotificationTime(isoDate: string): string {
  const timestamp = Date.parse(isoDate);
  if (!Number.isFinite(timestamp)) return "";
  const diffMs = Math.max(0, Date.now() - timestamp);
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return "agora";
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `há ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "ontem";
  if (diffDays < 7) return `há ${diffDays} dias`;
  return new Intl.DateTimeFormat("pt-BR").format(new Date(timestamp));
}

function resolveNotificationVisual(notification: NotificationDto): {
  Icon: typeof Bell;
  badgeClass: string;
} {
  switch (notification.type) {
    case "BUDGET_EXCEEDED_100":
    case "CONTRIBUTION_REVERSED":
      return {
        Icon: AlertTriangle,
        badgeClass: "bg-destructive/15 text-destructive",
      };
    case "BUDGET_WARNING_80":
    case "TRANSACTION_PENDING_DUE":
    case "GOAL_DEADLINE_APPROACHING":
    case "GROUP_DEADLINE_APPROACHING":
      return {
        Icon: CalendarClock,
        badgeClass: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
      };
    case "GOAL_COMPLETED":
    case "FRIEND_REQUEST_ACCEPTED":
      return {
        Icon: Trophy,
        badgeClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      };
    case "FRIEND_REQUEST_RECEIVED":
      return {
        Icon: UserPlus,
        badgeClass: "bg-[#00C7C4]/15 text-[#015363] dark:text-[#00C7C4]",
      };
    case "GROUP_INVITE_RECEIVED":
    case "GROUP_CONTRIBUTION_RECEIVED":
      return {
        Icon: Users,
        badgeClass: "bg-[#00C7C4]/15 text-[#015363] dark:text-[#00C7C4]",
      };
    case "PASSWORD_CHANGED":
      return {
        Icon: ShieldCheck,
        badgeClass: "bg-muted text-muted-foreground",
      };
  }
}

export function NotificationsBell() {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inFlightRef = useRef(false);
  const hasInitializedRef = useRef(false);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const soundEnabledRef = useRef(true);

  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<NotificationDto[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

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

  const fetchNotifications = useCallback(async (silent = true) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const res = await notificationsService.listNotifications(1, 20);
      applyFetchedNotifications(res.data.items, res.data.unreadCount);
    } catch (error) {
      if (!silent) {
        toast.error(
          error instanceof ApiClientError
            ? error.message
            : "Não foi possível carregar as notificações.",
        );
      }
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }, [applyFetchedNotifications]);

  useEffect(() => {
    const cleanupUnlock = registerNotificationSoundUnlock();

    notificationsService
      .getPreferences()
      .then((prefs) => {
        soundEnabledRef.current = prefs.soundEnabled;
      })
      .catch(() => {
        // Mantém o padrão local caso não seja possível carregar as preferências.
      });

    const handlePreferenceUpdate = (event: Event) => {
      const customEvent = event as CustomEvent<{ soundEnabled?: boolean }>;
      if (typeof customEvent.detail?.soundEnabled === "boolean") {
        soundEnabledRef.current = customEvent.detail.soundEnabled;
      }
    };

    window.addEventListener("mc-notification-preferences-updated", handlePreferenceUpdate);
    return () => {
      cleanupUnlock();
      window.removeEventListener("mc-notification-preferences-updated", handlePreferenceUpdate);
    };
  }, []);

  useEffect(() => {
    let active = true;

    const runSilentFetch = () => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      notificationsService
        .listNotifications(1, 20)
        .then((res) => {
          if (!active) return;
          applyFetchedNotifications(res.data.items, res.data.unreadCount);
        })
        .catch(() => {
          // Ignora erros silenciosamente no polling em segundo plano.
        })
        .finally(() => {
          inFlightRef.current = false;
          if (active) setLoading(false);
        });
    };

    runSilentFetch();

    const handleVisibilityOrFocus = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        runSilentFetch();
      }
    };

    const intervalId = window.setInterval(() => {
      if (typeof document !== "undefined" && !document.hidden) {
        runSilentFetch();
      }
    }, POLL_INTERVAL_MS);

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [applyFetchedNotifications]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    const handlePointerDown = (event: globalThis.MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [open]);

  function handleToggleOpen() {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      void fetchNotifications(true);
    }
  }

  async function handleNotificationClick(notification: NotificationDto) {
    if (notification.readAt === null) {
      const nowIso = new Date().toISOString();
      setItems((prev) =>
        prev.map((item) => (item.id === notification.id ? { ...item, readAt: nowIso } : item)),
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
      try {
        await notificationsService.markAsRead(notification.id);
      } catch {
        void fetchNotifications(true);
      }
    }

    if (isSafeInternalPath(notification.actionUrl)) {
      setOpen(false);
      router.push(notification.actionUrl);
    }
  }

  async function handleMarkAllAsRead() {
    if (markingAll || unreadCount === 0) return;
    try {
      setMarkingAll(true);
      await notificationsService.markAllAsRead();
      const nowIso = new Date().toISOString();
      setItems((prev) => prev.map((item) => ({ ...item, readAt: item.readAt ?? nowIso })));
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
  }

  async function handleDeleteNotification(
    event: MouseEvent<HTMLButtonElement>,
    notification: NotificationDto,
  ) {
    event.stopPropagation();
    if (busyActionId === notification.id) return;

    try {
      setBusyActionId(notification.id);
      await notificationsService.deleteNotification(notification.id);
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
  }

  async function handleInlineAction(
    event: MouseEvent<HTMLButtonElement>,
    notification: NotificationDto,
    decision: "accept" | "decline",
  ) {
    event.stopPropagation();
    if (!notification.actionEntityId || busyActionId === notification.id) return;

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
  }

  function handleCardKeyDown(
    event: KeyboardEvent<HTMLDivElement>,
    notification: NotificationDto,
  ) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      void handleNotificationClick(notification);
    }
  }

  const badgeLabel = unreadCount > 99 ? "99+" : String(unreadCount);

  return (
    <div ref={containerRef} className="relative">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={handleToggleOpen}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={
          unreadCount > 0
            ? `Notificações, ${unreadCount} não lida(s)`
            : "Notificações"
        }
        className="relative size-11 text-muted-foreground hover:text-foreground md:size-9"
      >
        <Bell className="size-5" aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-4 text-primary-foreground"
          >
            {badgeLabel}
          </span>
        )}
      </Button>

      {open && (
        <div
          role="dialog"
          aria-label="Central de notificações"
          className={cn(
            "absolute right-0 z-50 mt-2 flex max-h-[70dvh] w-[min(23rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-xl border border-border",
            "bg-popover text-popover-foreground shadow-lg",
          )}
        >
          <div className="flex items-center justify-between gap-2 border-b border-border px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold">Notificações</h2>
              {unreadCount > 0 && (
                <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-semibold text-primary">
                  {unreadCount} não lida{unreadCount > 1 ? "s" : ""}
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllAsRead()}
                disabled={markingAll}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[#015363] hover:underline disabled:opacity-50 dark:text-[#00C7C4]"
              >
                {markingAll ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <CheckCheck className="size-3.5" />
                )}
                Marcar todas como lidas
              </button>
            )}
          </div>

          <div className="overflow-y-auto p-2">
            {loading && items.length === 0 ? (
              <div className="space-y-2 p-2">
                {[1, 2, 3].map((row) => (
                  <div key={row} className="h-16 animate-pulse rounded-lg bg-muted/60" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="px-3 py-8 text-center">
                <Bell className="mx-auto mb-2 size-6 text-muted-foreground/60" aria-hidden="true" />
                <p className="text-sm font-medium text-foreground">Tudo em dia!</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Você não possui notificações no momento.
                </p>
              </div>
            ) : (
              <ul className="space-y-1.5">
                {items.map((notification) => {
                  const isUnread = notification.readAt === null;
                  const { Icon, badgeClass } = resolveNotificationVisual(notification);
                  const isActionable =
                    !notification.actionResolved &&
                    Boolean(notification.actionEntityId) &&
                    (notification.actionType === "FRIEND_REQUEST" ||
                      notification.actionType === "GROUP_INVITE");
                  const isBusy = busyActionId === notification.id;

                  return (
                    <li key={notification.id}>
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => void handleNotificationClick(notification)}
                        onKeyDown={(event) => handleCardKeyDown(event, notification)}
                        className={cn(
                          "group relative flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors outline-none",
                          "focus-visible:ring-2 focus-visible:ring-ring",
                          isUnread
                            ? "border-[#00C7C4]/30 bg-[#00C7C4]/5 hover:bg-[#00C7C4]/10"
                            : "border-transparent hover:bg-muted/60",
                        )}
                      >
                        <span
                          className={cn(
                            "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg",
                            badgeClass,
                          )}
                        >
                          <Icon className="size-4" aria-hidden="true" />
                        </span>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <p className="flex items-center gap-1.5 text-xs font-semibold leading-snug text-foreground">
                              {isUnread && (
                                <span
                                  aria-hidden="true"
                                  className="inline-block size-1.5 shrink-0 rounded-full bg-[#00C7C4]"
                                />
                              )}
                              <span className="line-clamp-1">{notification.title}</span>
                            </p>
                            <button
                              type="button"
                              aria-label="Excluir notificação"
                              disabled={isBusy}
                              onClick={(event) => void handleDeleteNotification(event, notification)}
                              className="shrink-0 cursor-pointer rounded p-1 text-muted-foreground opacity-70 transition-opacity hover:bg-muted hover:text-destructive group-hover:opacity-100 disabled:opacity-40"
                            >
                              <Trash2 className="size-3.5" aria-hidden="true" />
                            </button>
                          </div>

                          <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                            {notification.message}
                          </p>

                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <span className="text-[11px] text-muted-foreground/80">
                              {formatRelativeNotificationTime(notification.createdAt)}
                            </span>
                            {notification.actionResolved && notification.actionType && (
                              <span className="text-[11px] font-medium text-muted-foreground">
                                Respondido
                              </span>
                            )}
                          </div>

                          {isActionable && (
                            <div className="flex items-center gap-2 pt-1.5">
                              <Button
                                type="button"
                                size="xs"
                                disabled={isBusy}
                                onClick={(event) =>
                                  void handleInlineAction(event, notification, "accept")
                                }
                              >
                                {isBusy ? (
                                  <Loader2 className="mr-1 size-3 animate-spin" />
                                ) : (
                                  <Check className="mr-1 size-3" />
                                )}
                                Aceitar
                              </Button>
                              <Button
                                type="button"
                                size="xs"
                                variant="outline"
                                disabled={isBusy}
                                onClick={(event) =>
                                  void handleInlineAction(event, notification, "decline")
                                }
                              >
                                <X className="mr-1 size-3" />
                                Recusar
                              </Button>
                            </div>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
