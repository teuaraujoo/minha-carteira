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
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Repeat,
  ScrollText,
  Settings,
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
import { NotificationsBell } from "@/components/notifications/notifications-bell";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useQueryClient } from "@tanstack/react-query";
import toast, { ToastBar, Toaster } from "react-hot-toast";
import { WhatsappSupportCard } from "@/components/whatsapp-support-card";
import { useAdminOverviewQuery } from "@/hooks/use-admin-queries";
import { useCurrentUserQuery } from "@/hooks/use-app-queries";
import { queryKeys } from "@/lib/query-keys";
import { authService } from "@/services/auth.service";
import type { UserProfileDto } from "@/services/users.service";
import { cn } from "@/lib/utils";

interface NavigationItem {
  label: string;
  href: string;
  icon: LucideIcon;
  targetId?: string;
  badgeKey?: "openFailures";
}

const navigationItems: NavigationItem[] = [
  { label: "Visão Geral", href: "/", icon: LayoutDashboard, targetId: "nav-home" },
  { label: "Transações", href: "/transactions", icon: ArrowLeftRight },
  { label: "Contas", href: "/accounts", icon: Wallet, targetId: "nav-accounts" },
  { label: "Categorias", href: "/categories", icon: Tags },
  { label: "Recorrências", href: "/recurring-transactions", icon: Repeat, targetId: "nav-recurring" },
  { label: "Orçamentos", href: "/budgets", icon: ChartPie },
  { label: "Metas", href: "/goals", icon: Goal, targetId: "nav-goals" },
  { label: "Grupos", href: "/groups", icon: Group },
  { label: "Amigos", href: "/friends", icon: Handshake },
  { label: "Configurações", href: "/settings", icon: Settings },
];

const adminNavigationItems: NavigationItem[] = [
  { label: "Visão Geral", href: "/admin", icon: LayoutDashboard },
  { label: "Usuários", href: "/admin/users", icon: Users },
  { label: "Lançamento & Convites", href: "/admin/invites", icon: Ticket },
  { label: "Central de Falhas", href: "/admin/failures", icon: AlertTriangle, badgeKey: "openFailures" },
  { label: "Recorrências & Jobs", href: "/admin/jobs", icon: Activity },
  { label: "Categorias Padrão", href: "/admin/categories", icon: Tags },
  { label: "Auditoria", href: "/admin/audit", icon: ScrollText },
];

const pageTitles: Record<string, string> = {
  "/accounts": "Contas",
  "/budgets": "Orçamentos",
  "/recurring-transactions": "Recorrências",
  "/goals": "Metas",
  "/friends": "Amigos",
  "/groups": "Grupos",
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
  const { data: adminOverview } = useAdminOverviewQuery(isAdminMode);
  const openFailuresTotal = adminOverview?.health.openFailuresTotal ?? 0;

  const lastUserRouteRef = useRef<string>("/");
  const lastAdminRouteRef = useRef<string>("/admin");

  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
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

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen]);

  useEffect(() => {
    if (!userMenuOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setUserMenuOpen(false);
      }
    };

    const handlePointerDown = (event: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [userMenuOpen]);

  const handleLogout = async () => {
    if (loggingOut) return;
    setUserMenuOpen(false);
    setLoggingOut(true);
    try {
      await authService.logout();
      router.replace("/login");
    } finally {
      setLoggingOut(false);
    }
  };

  const handleToggleAdminMode = () => {
    if (!isAdminUser) return;
    setMobileOpen(false);
    setUserMenuOpen(false);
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

        {mobileOpen ? (
          <div
            aria-hidden="true"
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px] md:hidden"
          />
        ) : null}

        <aside
          id="app-navigation"
          className={cn(
            "pt-safe pb-safe fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col overflow-x-hidden overflow-y-auto border-r border-sidebar-border bg-sidebar text-sidebar-foreground shadow-xl transition-transform duration-200 ease-out motion-reduce:transition-none",
            "md:sticky md:top-0 md:z-auto md:h-dvh md:max-w-none md:shrink-0 md:translate-x-0 md:shadow-none md:transition-[width]",
            mobileOpen
              ? "translate-x-0 visible"
              : "-translate-x-full invisible pointer-events-none md:visible md:pointer-events-auto",
            collapsed ? "md:w-16" : "md:w-60",
          )}
        >
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-sidebar-border px-4 md:hidden">
            <Link
              href="/"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2.5 text-[15px] font-semibold tracking-[-0.02em] text-sidebar-foreground"
            >
              <Image
                src="/icon.png"
                alt=""
                width={36}
                height={36}
                className="size-7 shrink-0 object-contain"
                priority
              />
              <span>Minha Carteira</span>
            </Link>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-11 shrink-0"
              aria-label="Fechar navegação"
              onClick={() => setMobileOpen(false)}
            >
              <X aria-hidden="true" />
            </Button>
          </div>

          <div className="hidden h-16 shrink-0 items-center justify-center border-b border-sidebar-border px-3 md:flex">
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
                  <span className="hidden items-center gap-2.5 text-[15px] font-semibold tracking-[-0.02em] text-sidebar-foreground dark:flex">
                    <Image
                      src="/icon.png"
                      alt=""
                      width={36}
                      height={36}
                      className="size-7 shrink-0 object-contain"
                      priority
                    />
                    <span>Minha Carteira</span>
                  </span>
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
                {activeItems.map(({ label, href, icon: Icon, targetId, badgeKey }) => {
                  const active = activeItem?.href === href;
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
                            onClick={() => setMobileOpen(false)}
                            className={cn(
                              "flex min-h-11 items-center rounded-lg px-3.5 text-sm font-medium outline-none transition-colors md:min-h-9",
                              "motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                              active
                                ? "bg-sidebar-primary text-sidebar-primary-foreground"
                                : "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                              collapsed ? "gap-2 md:gap-0 md:justify-center" : "gap-2.5",
                            )}
                          >
                            <Icon className="size-4 shrink-0" aria-hidden="true" />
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
              <Button
                variant="ghost"
                size="icon"
                className="size-11 shrink-0 md:hidden motion-reduce:transition-none"
                aria-label={mobileOpen ? "Fechar navegação" : "Abrir navegação"}
                aria-expanded={mobileOpen}
                aria-controls="app-navigation"
                onClick={() => setMobileOpen(!mobileOpen)}
              >
                {mobileOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
              </Button>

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
                  className="flex min-w-0 items-center gap-2"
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

            <div className="flex shrink-0 items-center gap-1.5">
              <ThemeToggle />

              <NotificationsBell />

              <div ref={userMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setUserMenuOpen((prev) => !prev)}
                  aria-expanded={userMenuOpen}
                  aria-haspopup="menu"
                  aria-label="Menu do usuário"
                  className={cn(
                    "flex size-11 cursor-pointer items-center justify-center overflow-hidden rounded-full bg-secondary text-secondary-foreground md:size-9",
                    "outline-none transition-colors hover:ring-2 hover:ring-ring",
                    "motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-ring",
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
                </button>

                {userMenuOpen ? (
                  <div
                    role="menu"
                    className={cn(
                      "absolute right-0 z-40 mt-2 w-56 rounded-xl border border-border",
                      "bg-popover p-1.5 text-popover-foreground shadow-lg",
                    )}
                  >
                    {currentUser ? (
                      <div className="mb-1 border-b border-border px-3 py-2">
                        <p className="truncate text-sm font-medium text-foreground">
                          {currentUser.name}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {currentUser.email}
                        </p>
                      </div>
                    ) : null}
                    <Link
                      href="/settings"
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className={cn(
                        "flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm outline-none transition-colors md:min-h-0",
                        "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none",
                      )}
                    >
                      <Settings className="size-4" aria-hidden="true" />
                      Configurações
                    </Link>
                    <div className="my-1 border-t border-border" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      disabled={loggingOut}
                      className={cn(
                        "flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-destructive outline-none transition-colors md:min-h-0",
                        "hover:bg-destructive/15 focus-visible:bg-destructive/15 focus-visible:ring-2 focus-visible:ring-destructive/40",
                        "disabled:cursor-not-allowed disabled:opacity-75 motion-reduce:transition-none",
                      )}
                      aria-label="Sair da conta"
                    >
                      <LogOut className="size-4" aria-hidden="true" />
                      {loggingOut ? "Saindo..." : "Sair"}
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
            </div>
          </header>

          <main
            id="main-content"
            tabIndex={-1}
            className="min-w-0 p-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] outline-none md:px-8 md:pb-[calc(2rem+env(safe-area-inset-bottom,0px))] md:pt-6"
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
