"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  ArrowLeftRight,
  Bell,
  ChartPie,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Repeat,
  Settings,
  Tags,
  UserRound,
  Wallet,
  X,
  Goal,
  Group,
  Handshake 
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Toaster } from "react-hot-toast";
import { WhatsappSupportCard } from "@/components/whatsapp-support-card";
import { authService } from "@/services/auth.service";
import { usersService, type UserProfileDto } from "@/services/users.service";
import { cn } from "@/lib/utils";

const navigationItems = [
  { label: "Visão Geral", href: "/", icon: LayoutDashboard },
  { label: "Transações", href: "/transactions", icon: ArrowLeftRight },
  { label: "Contas", href: "/accounts", icon: Wallet },
  { label: "Categorias", href: "/categories", icon: Tags },
  { label: "Recorrências", href: "/recurring-transactions", icon: Repeat },
  { label: "Orçamentos", href: "/budgets", icon: ChartPie },
  { label: "Metas", href: "/goals", icon: Goal },
  { label: "Grupos", href: "/groups", icon: Group },
  { label: "Amigos", href: "/friends", icon: Handshake },
  { label: "Configurações", href: "/settings", icon: Settings },
];

const pageTitles: Record<string, string> = {
  "/accounts": "Contas",
  "/budgets": "Orçamentos",
  "/recurring-transactions": "Recorrências",
  "/goals": "Metas",
  "/friends": "Amigos",
  "/groups": "Grupos",
};

const recentNotifications = [
  {
    title: "Bem-vindo ao Minha Carteira",
    detail: "Seu espaço financeiro está pronto para começar.",
  },
  {
    title: "Organize suas finanças",
    detail: "Adicione contas e acompanhe suas movimentações.",
  },
  {
    title: "Dica",
    detail: "Categorias ajudam a entender seus hábitos de consumo.",
  },
];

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
  const [mobileOpen, setMobileOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserProfileDto | null>(null);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const collapsed = useSyncExternalStore(
    subscribeSidebarCollapsed,
    readSidebarCollapsed,
    () => false,
  );

  useEffect(() => {
    let active = true;
    usersService
      .getMe()
      .then((user) => {
        if (active) setCurrentUser(user);
      })
      .catch(() => {
        // Erros 401 já redirecionam automaticamente via apiClient.
      });

    const handleProfileUpdated = (event: Event) => {
      const customEvent = event as CustomEvent<UserProfileDto | undefined>;
      if (customEvent.detail) {
        setCurrentUser(customEvent.detail);
        return;
      }
      usersService
        .getMe()
        .then((user) => {
          if (active) setCurrentUser(user);
        })
        .catch(() => {
          // Ignora falha silenciosa durante atualização de cabeçalho.
        });
    };

    window.addEventListener("mc:user-profile-updated", handleProfileUpdated);
    return () => {
      active = false;
      window.removeEventListener("mc:user-profile-updated", handleProfileUpdated);
    };
  }, []);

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

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await authService.logout();
      router.replace("/login");
    } finally {
      setLoggingOut(false);
    }
  };

  const activeItem = navigationItems.find(({ href }) =>
    href === "/"
      ? pathname === href
      : pathname === href || pathname?.startsWith(href + "/"),
  );
  const pageTitle = activeItem?.label ?? pageTitles[pathname ?? ""] ?? "Minha Carteira";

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
            "fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col overflow-x-hidden overflow-y-auto border-r border-sidebar-border bg-sidebar text-sidebar-foreground shadow-xl transition-transform duration-200 ease-out motion-reduce:transition-none",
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

          <nav aria-label="Navegação principal" className="flex flex-col gap-1 p-2">
            {navigationItems.map(({ label, href, icon: Icon }) => {
              const active = activeItem?.href === href;
              return (
                <Tooltip key={href} disabled={!collapsed}>
                  <TooltipTrigger
                    render={
                      <Link
                        href={href}
                        aria-current={active ? "page" : undefined}
                        onClick={() => setMobileOpen(false)}
                        className={cn(
                          "flex min-h-11 items-center rounded-lg px-3.5 text-sm font-medium outline-none transition-colors md:min-h-9",
                          "motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                          active
                            ? "bg-sidebar-primary text-sidebar-primary-foreground"
                            : "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                          collapsed ? "gap-2 md:gap-0" : "gap-2.5",
                        )}
                      >
                        <Icon className="size-4 shrink-0" aria-hidden="true" />
                        <span
                          className={cn(
                            "overflow-hidden whitespace-nowrap transition-[opacity,max-width] duration-200 motion-reduce:transition-none",
                            collapsed ? "md:max-w-0 md:opacity-0" : "md:max-w-44 md:opacity-100",
                          )}
                        >
                          {label}
                        </span>
                      </Link>
                    }
                  />
                  <TooltipContent side="right">{label}</TooltipContent>
                </Tooltip>
              );
            })}
          </nav>

          <WhatsappSupportCard collapsed={collapsed} />
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-card px-4 md:px-8">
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

              <h1 className="truncate text-lg font-semibold tracking-tight md:text-xl">
                {pageTitle}
              </h1>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <ThemeToggle />

              <details className="group relative">
                <summary
                  className={cn(
                    "flex size-11 cursor-pointer list-none items-center justify-center rounded-lg text-muted-foreground md:size-9",
                    "outline-none transition-colors hover:bg-muted hover:text-foreground",
                    "motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden",
                  )}
                  aria-label="Notificações recentes, 3 não lidas"
                >
                  <Bell className="size-5" aria-hidden="true" />
                  <span
                    className={cn(
                      "absolute right-1.5 top-1.5 flex size-4 items-center justify-center rounded-full md:right-1 md:top-1",
                      "bg-primary text-[10px] font-semibold text-primary-foreground",
                    )}
                    aria-hidden="true"
                  >
                    {recentNotifications.length}
                  </span>
                  <span className="sr-only">
                    {recentNotifications.length} notificações não lidas
                  </span>
                </summary>
                <div
                  className={cn(
                    "absolute right-0 z-40 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-xl border border-border",
                    "bg-popover p-3 text-popover-foreground shadow-lg",
                  )}
                >
                  <h2 className="px-2 pb-2 text-sm font-semibold">
                    Notificações recentes
                  </h2>
                  <ul className="space-y-1">
                    {recentNotifications.map(({ title, detail }) => (
                      <li key={title} className="rounded-lg px-2 py-2.5">
                        <p className="text-sm font-medium">{title}</p>
                        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                          {detail}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              </details>

              <details className="group relative">
                <summary
                  className={cn(
                    "flex size-11 cursor-pointer list-none items-center justify-center overflow-hidden rounded-full bg-secondary text-secondary-foreground md:size-9",
                    "outline-none transition-colors hover:ring-2 hover:ring-ring",
                    "motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden",
                  )}
                  aria-label="Menu do usuário"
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
                </summary>
                <div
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
              </details>
            </div>
          </header>

          <main
            id="main-content"
            tabIndex={-1}
            className="min-w-0 p-4 pt-4 outline-none md:px-8 md:pb-8 md:pt-6"
          >
            {/* A chave por rota reinicia o fade-in apenas no conteúdo, sem piscar barra lateral ou cabeçalho */}
            <div key={pathname} className="page-fade-in">
              {children}
            </div>
          </main>
        </div>
      </div>
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 3500,
          className:
            "!rounded-xl !border !border-border !bg-popover !text-popover-foreground !shadow-lg !text-sm",
        }}
      />
    </TooltipProvider>
  );
}
