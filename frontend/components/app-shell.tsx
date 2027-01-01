"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  ChartPie,
  Eye,
  EyeOff,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Repeat,
  ScrollText,
  ShieldCheck,
  Tags,
  Ticket,
  UserRound,
  Users,
  Wallet,
  X,
  Goal,
  Group,
  Handshake,
  type LucideIcon,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { AdminModeToggle } from "@/components/admin/admin-mode-toggle";
import { MobileLiquidNavbar } from "@/components/mobile-liquid-navbar";
import { NotificationsBell } from "@/components/notifications/notifications-bell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { NimbusFx } from "@/components/ui/liquid-glass-navbar";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useQueryClient } from "@tanstack/react-query";
import toast, { ToastBar, Toaster } from "react-hot-toast";
import { WhatsappSupportCard } from "@/components/whatsapp-support-card";
import { useAdminOverviewQuery } from "@/hooks/use-admin-queries";
import {
  prefetchCoreAppData,
  prefetchRouteData,
  useCurrentUserQuery,
} from "@/hooks/use-app-queries";
import {
  toggleHideValuesPreference,
  useHideValuesPreference,
} from "@/lib/formatters";
import { queryKeys } from "@/lib/query-keys";
import type { UserProfileDto } from "@/services/users.service";
import { cn } from "@/lib/utils";

interface NavigationItem {
  label: string;
  href: string;
  icon: LucideIcon;
  fx: NimbusFx;
  targetId?: string;
  badgeKey?: "openFailures";
}

const navigationItems: NavigationItem[] = [
  { label: "Visão Geral", href: "/", icon: LayoutDashboard, fx: "glow", targetId: "nav-home" },
  { label: "Transações", href: "/transactions", icon: ArrowLeftRight, fx: "spin" },
  { label: "Contas", href: "/accounts", icon: Wallet, fx: "pop", targetId: "nav-accounts" },
  { label: "Categorias", href: "/categories", icon: Tags, fx: "wave" },
  { label: "Recorrências", href: "/recurring-transactions", icon: Repeat, fx: "spin", targetId: "nav-recurring" },
  { label: "Orçamentos", href: "/budgets", icon: ChartPie, fx: "pop" },
  { label: "Metas", href: "/goals", icon: Goal, fx: "drop", targetId: "nav-goals" },
  { label: "Grupos", href: "/groups", icon: Group, fx: "wave" },
  { label: "Amigos", href: "/friends", icon: Handshake, fx: "wave" },
];

const adminNavigationItems: NavigationItem[] = [
  { label: "Visão Geral", href: "/admin", icon: LayoutDashboard, fx: "glow" },
  { label: "Usuários", href: "/admin/users", icon: Users, fx: "pop" },
  { label: "Lançamento & Convites", href: "/admin/invites", icon: Ticket, fx: "wave" },
  { label: "Central de Falhas", href: "/admin/failures", icon: AlertTriangle, fx: "drop", badgeKey: "openFailures" },
  { label: "Recorrências & Jobs", href: "/admin/jobs", icon: Activity, fx: "spin" },
  { label: "Categorias Padrão", href: "/admin/categories", icon: Tags, fx: "wave" },
  { label: "Auditoria", href: "/admin/audit", icon: ScrollText, fx: "pop" },
];

const pageTitles: Record<string, string> = {
  "/accounts": "Contas",
  "/budgets": "Orçamentos",
  "/recurring-transactions": "Recorrências",
  "/goals": "Metas",
  "/friends": "Amigos",
  "/groups": "Grupos",
  "/settings": "Configurações",
  "/admin": "Visão Geral Administrativa",
  "/admin/users": "Usuários",
  "/admin/invites": "Lançamento & Convites",
  "/admin/failures": "Central de Falhas",
  "/admin/jobs": "Recorrências & Jobs",
  "/admin/categories": "Categorias Padrão",
  "/admin/audit": "Auditoria",
};

const SIDEBAR_COLLAPSED_KEY = "mc-sidebar-collapsed";
const sidebarListeners = new Set<() => void>();
let memorySidebarCollapsed: boolean | null = null;

function readSidebarCollapsed(): boolean {
  if (memorySidebarCollapsed !== null) return memorySidebarCollapsed;
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true";
  } catch {
    return false;
  }
}

function setSidebarCollapsed(nextCollapsed: boolean): void {
  memorySidebarCollapsed = nextCollapsed;
  try {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(nextCollapsed));
  } catch {
    // Mantém o estado em memória quando o armazenamento local estiver indisponível.
  }
  sidebarListeners.forEach((listener) => listener());
}

function subscribeSidebarCollapsed(listener: () => void): () => void {
  sidebarListeners.add(listener);
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === SIDEBAR_COLLAPSED_KEY) {
      memorySidebarCollapsed = event.newValue === "true";
      listener();
    }
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    sidebarListeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const queryClient = useQueryClient();
  const { data: currentUser = null } = useCurrentUserQuery();
  const isAdminUser = currentUser?.role === "ADMIN";
  const isAdminRoute = pathname === "/admin" || pathname?.startsWith("/admin/") || false;
  const isAdminMode = Boolean(isAdminUser && isAdminRoute);
  const hideValues = useHideValuesPreference();
  const { data: adminOverview } = useAdminOverviewQuery(isAdminMode);
  const openFailuresTotal = adminOverview?.health.openFailuresTotal ?? 0;

  const lastUserRouteRef = useRef<string>("/");
  const lastAdminRouteRef = useRef<string>("/admin");
  const prefetchedCoreForUserRef = useRef<string | null>(null);

  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const [sidebarIconFx, setSidebarIconFx] = useState<{
    href: string;
    active: boolean;
    count: number;
  }>({ href: "", active: false, count: 0 });
  const collapsed = useSyncExternalStore(
    subscribeSidebarCollapsed,
    readSidebarCollapsed,
    () => false,
  );

  useEffect(() => {
    if (!pathname) return;
    if (pathname === "/admin" || pathname.startsWith("/admin/")) {
      lastAdminRouteRef.current = pathname;
      return;
    }
    lastUserRouteRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    const handleProfileUpdated = (event: Event) => {
      const customEvent = event as CustomEvent<UserProfileDto | undefined>;
      if (customEvent.detail) {
        queryClient.setQueryData(queryKeys.me, customEvent.detail);
        return;
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.me });
    };

    window.addEventListener("mc:user-profile-updated", handleProfileUpdated);
    return () => {
      window.removeEventListener("mc:user-profile-updated", handleProfileUpdated);
    };
  }, [queryClient]);

  // Aquece silenciosamente em tempo ocioso as consultas mais usadas após autenticar a sessão.
  useEffect(() => {
    const userId = currentUser?.id ?? null;
    if (!userId || isAdminMode || prefetchedCoreForUserRef.current === userId) {
      return;
    }

    prefetchedCoreForUserRef.current = userId;
    const win = window as Window & {
      requestIdleCallback?: (
        callback: () => void,
        options?: { timeout: number },
      ) => number;
      cancelIdleCallback?: (handle: number) => void;
    };

    if (typeof win.requestIdleCallback === "function") {
      const idleId = win.requestIdleCallback(
        () => prefetchCoreAppData(queryClient),
        { timeout: 2000 },
      );
      return () => {
        win.cancelIdleCallback?.(idleId);
      };
    }

    const timerId = window.setTimeout(
      () => prefetchCoreAppData(queryClient),
      900,
    );
    return () => {
      window.clearTimeout(timerId);
    };
  }, [currentUser?.id, isAdminMode, queryClient]);

  const handleToggleAdminMode = () => {
    if (!isAdminUser) return;
    if (isAdminMode) {
      router.push(lastUserRouteRef.current || "/");
      return;
    }
    router.push(lastAdminRouteRef.current || "/admin");
  };

  const activeItems = isAdminMode ? adminNavigationItems : navigationItems;
  const activeItem = activeItems.find(({ href }) =>
    href === "/" || href === "/admin"
      ? pathname === href
      : pathname === href || pathname?.startsWith(href + "/"),
  );
  const pageTitle = activeItem?.label ?? pageTitles[pathname ?? ""] ?? "Minha Carteira";
  const fadeTransition = {
    duration: prefersReducedMotion ? 0 : 0.18,
    ease: "easeOut" as const,
  };

  const renderProfileAvatarLink = (variant: "mobile" | "desktop") => {
    const isMobile = variant === "mobile";
    return (
      <Link
        href="/settings"
        aria-label="Abrir configurações do perfil"
        aria-current={pathname === "/settings" ? "page" : undefined}
        onMouseEnter={() => prefetchRouteData(queryClient, "/settings")}
        onFocus={() => prefetchRouteData(queryClient, "/settings")}
        title={
          currentUser ? `${currentUser.name} — Configurações` : "Configurações"
        }
        className={cn(
          "group min-w-0 items-center gap-2.5 rounded-full py-1 pr-2.5 pl-0.5 transition-colors outline-none",
          "hover:bg-muted/70 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none",
          pathname === "/settings" && "bg-muted/60",
          isMobile ? "flex md:hidden" : "hidden md:flex",
        )}
      >
        <span
          className={cn(
            "flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary text-secondary-foreground transition-shadow",
            "group-hover:ring-2 group-hover:ring-ring motion-reduce:transition-none",
            pathname === "/settings" && "ring-2 ring-ring",
            isMobile ? "size-10" : "size-9",
          )}
        >
          {currentUser?.profileImage?.url &&
          currentUser.profileImage.url !== failedAvatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={currentUser.profileImage.url}
              alt={currentUser.name}
              referrerPolicy="no-referrer"
              onError={() =>
                setFailedAvatarUrl(currentUser.profileImage?.url ?? null)
              }
              className="size-full object-cover"
            />
          ) : (
            <UserRound className="size-5" aria-hidden="true" />
          )}
        </span>

        {currentUser?.username ? (
          <span
            className={cn(
              "truncate text-sm leading-none font-medium text-foreground",
              isMobile
                ? "max-w-[180px] sm:max-w-[240px]"
                : "max-w-[150px] lg:max-w-[200px]",
            )}
          >
            @{currentUser.username}
          </span>
        ) : null}
      </Link>
    );
  };

  return (
    <TooltipProvider>
      <div className="min-h-dvh bg-background md:flex">
        <a
          href="#main-content"
          className={cn(
            "sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50",
            "focus:rounded-lg focus:bg-primary focus:px-4 focus:py-3 focus:text-primary-foreground",
          )}
        >
          Ir para o conteúdo
        </a>

        <aside
          id="app-navigation"
          className={cn(
            "pt-safe pb-safe hidden flex-col overflow-x-hidden overflow-y-auto border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 ease-out motion-reduce:transition-none",
            "md:sticky md:top-0 md:flex md:h-dvh md:shrink-0",
            collapsed ? "md:w-16" : "md:w-60",
          )}
        >
          <div className="flex h-16 shrink-0 items-center justify-center border-b border-sidebar-border px-3">
            <Link
              href="/"
              aria-label="Minha Carteira — início"
              className="flex items-center justify-center overflow-hidden"
            >
              {collapsed ? (
                <Image
                  src="/icon.png"
                  alt=""
                  width={36}
                  height={36}
                  className="size-8 shrink-0 object-contain"
                  priority
                />
              ) : (
                <>
                  <Image
                    src="/logo.png"
                    alt="Minha Carteira"
                    width={2048}
                    height={768}
                    className="h-auto w-34 shrink-0 dark:hidden"
                    priority
                  />
                  <Image
                    src="/logo-white.png"
                    alt="Minha Carteira"
                    width={2048}
                    height={768}
                    className="hidden h-auto w-34 shrink-0 dark:block"
                    priority
                  />
                </>
              )}
            </Link>
          </div>

          {isAdminUser ? (
            <div className={cn("border-b border-sidebar-border px-3 py-2.5", collapsed && "md:px-2")}>
              <AdminModeToggle
                isAdminMode={isAdminMode}
                onToggle={handleToggleAdminMode}
                collapsed={collapsed}
              />
            </div>
          ) : null}

          <nav aria-label="Navegação principal" className="flex-1 p-2">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={isAdminMode ? "admin-nav" : "user-nav"}
                initial={prefersReducedMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0 }}
                transition={fadeTransition}
                className="flex flex-col gap-1"
              >
                {activeItems.map(({ label, href, icon: Icon, fx, targetId, badgeKey }) => {
                  const active = activeItem?.href === href;
                  const isPlayingFx =
                    sidebarIconFx.active &&
                    sidebarIconFx.href === href &&
                    fx !== "none";
                  const badgeCount =
                    badgeKey === "openFailures" && openFailuresTotal > 0
                      ? openFailuresTotal
                      : 0;
                  return (
                    <Tooltip key={href} disabled={!collapsed}>
                      <TooltipTrigger
                        render={
                          <Link
                            href={href}
                            data-onboarding-target={targetId}
                            aria-current={active ? "page" : undefined}
                            onMouseEnter={() => {
                              if (!isAdminMode) {
                                prefetchRouteData(queryClient, href);
                              }
                            }}
                            onFocus={() => {
                              if (!isAdminMode) {
                                prefetchRouteData(queryClient, href);
                              }
                            }}
                            onClick={() =>
                              setSidebarIconFx((prev) => ({
                                href,
                                active: true,
                                count: prev.count + 1,
                              }))
                            }
                            className={cn(
                              "mc-sidebar-item flex min-h-11 items-center rounded-lg px-3.5 text-sm font-medium outline-none transition-colors md:min-h-9",
                              "motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                              active
                                ? "bg-sidebar-primary text-sidebar-primary-foreground"
                                : "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                              collapsed ? "gap-2 md:gap-0 md:justify-center" : "gap-2.5",
                            )}
                          >
                            <span
                              key={sidebarIconFx.href === href ? sidebarIconFx.count : 0}
                              data-fx={isPlayingFx ? fx : undefined}
                              onAnimationEnd={() =>
                                setSidebarIconFx((prev) =>
                                  prev.href === href && prev.active
                                    ? { ...prev, active: false }
                                    : prev,
                                )
                              }
                              className="mc-liquid-ico"
                            >
                              <Icon className="size-4 shrink-0" aria-hidden="true" />
                            </span>
                            <span
                              className={cn(
                                "flex flex-1 items-center justify-between gap-2 overflow-hidden whitespace-nowrap transition-[opacity,max-width] duration-200 motion-reduce:transition-none",
                                collapsed ? "md:max-w-0 md:opacity-0" : "md:max-w-44 md:opacity-100",
                              )}
                            >
                              <span className="truncate">{label}</span>
                              {badgeCount > 0 ? (
                                <span
                                  aria-label={`${badgeCount} falhas em aberto`}
                                  className={cn(
                                    "inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                                    active
                                      ? "bg-primary-foreground/20 text-primary-foreground"
                                      : "bg-destructive/15 text-destructive",
                                  )}
                                >
                                  {badgeCount > 99 ? "99+" : badgeCount}
                                </span>
                              ) : null}
                            </span>
                          </Link>
                        }
                      />
                      <TooltipContent side="right">
                        {badgeCount > 0 ? `${label} (${badgeCount})` : label}
                      </TooltipContent>
                    </Tooltip>
                  );
                })}
              </motion.div>
            </AnimatePresence>
          </nav>

          {!isAdminMode ? <WhatsappSupportCard collapsed={collapsed} /> : null}
        </aside>

        <div className="min-w-0 flex-1">
          <header className="pt-safe sticky top-0 z-30 border-b border-border bg-card">
            <div className="flex h-16 items-center justify-between gap-3 px-4 md:px-8">
              <div className="flex min-w-0 items-center gap-2">
                {/* No mobile, o avatar e nome do usuário substituem o título no lado esquerdo */}
                {renderProfileAvatarLink("mobile")}

                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="hidden shrink-0 text-muted-foreground hover:text-foreground md:inline-flex motion-reduce:transition-none"
                        aria-label={collapsed ? "Expandir menu lateral" : "Recolher menu lateral"}
                        aria-expanded={!collapsed}
                        aria-controls="app-navigation"
                        onClick={() => setSidebarCollapsed(!collapsed)}
                      >
                        {collapsed ? (
                          <PanelLeftOpen className="size-4" aria-hidden="true" />
                        ) : (
                          <PanelLeftClose className="size-4" aria-hidden="true" />
                        )}
                      </Button>
                    }
                  />
                  <TooltipContent side="bottom">
                    {collapsed ? "Expandir menu" : "Recolher menu"}
                  </TooltipContent>
                </Tooltip>

                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={isAdminMode ? "admin-title" : "user-title"}
                    initial={prefersReducedMotion ? false : { opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0 }}
                    transition={fadeTransition}
                    className="sr-only md:not-sr-only md:flex md:min-w-0 md:items-center md:gap-2"
                  >
                    <h1 className="truncate text-lg font-semibold tracking-tight md:text-xl">
                      {pageTitle}
                    </h1>
                    {isAdminMode ? (
                      <Badge
                        variant="outline"
                        className="hidden shrink-0 gap-1 border-primary/30 bg-primary/10 text-primary sm:inline-flex"
                      >
                        <ShieldCheck className="size-3" aria-hidden="true" />
                        Modo Admin
                      </Badge>
                    ) : null}
                  </motion.div>
                </AnimatePresence>
              </div>

              <div className="flex shrink-0 items-center gap-1 md:gap-2">
                {!isAdminMode ? (
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={toggleHideValuesPreference}
                          aria-label={
                            hideValues
                              ? "Exibir valores financeiros"
                              : "Ocultar valores financeiros"
                          }
                          aria-pressed={hideValues}
                          className="size-11 text-muted-foreground hover:text-foreground md:size-9"
                        >
                          {hideValues ? (
                            <EyeOff className="size-5" aria-hidden="true" />
                          ) : (
                            <Eye className="size-5" aria-hidden="true" />
                          )}
                        </Button>
                      }
                    />
                    <TooltipContent side="bottom">
                      {hideValues ? "Exibir valores" : "Ocultar valores"}
                    </TooltipContent>
                  </Tooltip>
                ) : null}
                <NotificationsBell />
                <div className="hidden md:ml-2 md:flex">
                  {renderProfileAvatarLink("desktop")}
                </div>
              </div>
            </div>
          </header>

          <main
            id="main-content"
            tabIndex={-1}
            className="min-w-0 p-4 pt-4 pb-[calc(6.25rem+env(safe-area-inset-bottom,0px))] outline-none md:px-8 md:pb-[calc(2rem+env(safe-area-inset-bottom,0px))] md:pt-6"
          >
            {/* A chave por modo + rota realiza fade suave na troca Carteira ⇄ Admin sem piscar o shell */}
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={isAdminMode ? "admin-mode" : "user-mode"}
                initial={prefersReducedMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0 }}
                transition={fadeTransition}
              >
                <div key={pathname} className="page-fade-in">
                  {children}
                </div>
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>
      <MobileLiquidNavbar
        isAdminUser={isAdminUser}
        isAdminMode={isAdminMode}
        openFailuresTotal={openFailuresTotal}
        onToggleAdminMode={handleToggleAdminMode}
      />
      <Toaster
        position="top-right"
        containerStyle={{
          top: "calc(1rem + env(safe-area-inset-top, 0px))",
        }}
        toastOptions={{
          duration: 3500,
          className:
            "!rounded-xl !border !border-border !bg-popover !text-popover-foreground !shadow-lg !text-sm",
        }}
      >
        {(t) => (
          <ToastBar toast={t}>
            {({ icon, message }) => (
              <div className="flex max-w-sm items-center gap-2">
                {icon}
                <div className="min-w-0 flex-1 break-words">{message}</div>
                {t.type !== "loading" ? (
                  <button
                    type="button"
                    onClick={() => toast.dismiss(t.id)}
                    aria-label="Fechar aviso"
                    className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            )}
          </ToastBar>
        )}
      </Toaster>
    </TooltipProvider>
  );
}
