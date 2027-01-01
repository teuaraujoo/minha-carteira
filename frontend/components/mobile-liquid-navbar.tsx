"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  ChartPie,
  ChevronRight,
  ExternalLink,
  Goal,
  Group,
  Handshake,
  Home,
  LayoutDashboard,
  Menu,
  Repeat,
  ScrollText,
  Tags,
  Ticket,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

import { AdminModeToggle } from "@/components/admin/admin-mode-toggle";
import { useOnboarding } from "@/components/onboarding/onboarding-provider";
import {
  LiquidNavbar,
  type LiquidNavItem,
} from "@/components/ui/liquid-glass-navbar";
import {
  WHATSAPP_URL,
  WhatsappIcon,
} from "@/components/whatsapp-support-card";
import { useThemePreference } from "@/lib/theme";
import { cn } from "@/lib/utils";

interface MobileLiquidNavbarProps {
  isAdminUser: boolean;
  isAdminMode: boolean;
  openFailuresTotal: number;
  onToggleAdminMode: () => void;
}

interface MoreMenuLinkItem {
  label: string;
  description: string;
  href: string;
  icon: LucideIcon;
  targetId?: string;
}

const USER_MORE_ITEMS: readonly MoreMenuLinkItem[] = [
  {
    label: "Orçamentos",
    description: "Limites mensais",
    href: "/budgets",
    icon: ChartPie,
  },
  {
    label: "Recorrências",
    description: "Contas fixas",
    href: "/recurring-transactions",
    icon: Repeat,
    targetId: "nav-recurring",
  },
  {
    label: "Metas",
    description: "Objetivos pessoais",
    href: "/goals",
    icon: Goal,
    targetId: "nav-goals",
  },
  {
    label: "Grupos",
    description: "Metas em grupo",
    href: "/groups",
    icon: Group,
  },
  {
    label: "Categorias",
    description: "Organizar gastos",
    href: "/categories",
    icon: Tags,
  },
];

const ADMIN_MORE_ITEMS: readonly MoreMenuLinkItem[] = [
  {
    label: "Convites",
    description: "Lançamento e acesso",
    href: "/admin/invites",
    icon: Ticket,
  },
  {
    label: "Categorias Padrão",
    description: "Catálogo global",
    href: "/admin/categories",
    icon: Tags,
  },
  {
    label: "Auditoria",
    description: "Histórico admin",
    href: "/admin/audit",
    icon: ScrollText,
  },
];

function isRouteActive(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  if (href === "/" || href === "/admin") {
    return pathname === href;
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function MobileLiquidNavbar({
  isAdminUser,
  isAdminMode,
  openFailuresTotal,
  onToggleAdminMode,
}: MobileLiquidNavbarProps) {
  const pathname = usePathname();
  const prefersReducedMotion = useReducedMotion();
  const { resolvedTheme } = useThemePreference();
  const { activeTourTargetId } = useOnboarding();
  const containerRef = useRef<HTMLDivElement>(null);

  // Abre o menu "Mais" automaticamente quando o tour guiado destaca itens internos (Recorrências/Metas).
  const tourRequiresMoreMenu =
    !isAdminMode &&
    (activeTourTargetId === "nav-recurring" ||
      activeTourTargetId === "nav-goals");

  // Associa o estado aberto à rota atual para fechar automaticamente ao navegar sem useEffect
  const currentRouteKey = pathname ?? "";
  const [openForPathname, setOpenForPathname] = useState<string | null>(null);
  const moreOpen = tourRequiresMoreMenu || openForPathname === currentRouteKey;

  const closeMore = () => setOpenForPathname(null);
  const toggleMore = () => {
    setOpenForPathname((prev) =>
      prev === currentRouteKey ? null : currentRouteKey,
    );
  };

  useEffect(() => {
    if (!moreOpen || tourRequiresMoreMenu) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenForPathname(null);
      }
    };

    const handlePointerDownOutside = (event: PointerEvent) => {
      const target = event.target;
      if (
        containerRef.current &&
        target instanceof Node &&
        !containerRef.current.contains(target)
      ) {
        setOpenForPathname(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDownOutside, true);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener(
        "pointerdown",
        handlePointerDownOutside,
        true,
      );
    };
  }, [moreOpen, tourRequiresMoreMenu]);

  const primaryHrefs = isAdminMode
    ? ["/admin", "/admin/users", "/admin/failures", "/admin/jobs"]
    : ["/", "/accounts", "/transactions", "/friends"];

  const moreItems = isAdminMode ? ADMIN_MORE_ITEMS : USER_MORE_ITEMS;
  const activePrimaryIndex = primaryHrefs.findIndex((href) =>
    isRouteActive(pathname, href),
  );
  const isOnMoreRoute = moreItems.some((item) =>
    isRouteActive(pathname, item.href),
  );

  const activeIndex = moreOpen
    ? 4
    : activePrimaryIndex !== -1
      ? activePrimaryIndex
      : isOnMoreRoute
        ? 4
        : -1;

  const moreButtonItem: LiquidNavItem = {
    label: "Mais",
    icon: moreOpen ? (
      <X className="size-[19px]" aria-hidden="true" />
    ) : (
      <Menu className="size-[19px]" aria-hidden="true" />
    ),
    fx: "pop",
    targetId: isAdminMode ? undefined : "nav-more",
    onClick: toggleMore,
    ariaExpanded: moreOpen,
    ariaControls: "mobile-more-navigation",
    ariaHaspopup: "menu",
  };

  const navItems: LiquidNavItem[] = isAdminMode
    ? [
        {
          label: "Painel",
          href: "/admin",
          icon: <LayoutDashboard className="size-[19px]" aria-hidden="true" />,
          fx: "glow",
          onClick: closeMore,
        },
        {
          label: "Usuários",
          href: "/admin/users",
          icon: <Users className="size-[19px]" aria-hidden="true" />,
          fx: "pop",
          onClick: closeMore,
        },
        {
          label: "Falhas",
          href: "/admin/failures",
          icon: <AlertTriangle className="size-[19px]" aria-hidden="true" />,
          fx: "drop",
          badge: openFailuresTotal,
          onClick: closeMore,
        },
        {
          label: "Jobs",
          href: "/admin/jobs",
          icon: <Activity className="size-[19px]" aria-hidden="true" />,
          fx: "spin",
          onClick: closeMore,
        },
        moreButtonItem,
      ]
    : [
        {
          label: "Início",
          href: "/",
          icon: <Home className="size-[19px]" aria-hidden="true" />,
          fx: "glow",
          targetId: "nav-home",
          onClick: closeMore,
        },
        {
          label: "Contas",
          href: "/accounts",
          icon: <Wallet className="size-[19px]" aria-hidden="true" />,
          fx: "pop",
          targetId: "nav-accounts",
          onClick: closeMore,
        },
        {
          label: "Transações",
          href: "/transactions",
          icon: <ArrowLeftRight className="size-[19px]" aria-hidden="true" />,
          fx: "spin",
          onClick: closeMore,
        },
        {
          label: "Amigos",
          href: "/friends",
          icon: <Handshake className="size-[19px]" aria-hidden="true" />,
          fx: "wave",
          onClick: closeMore,
        },
        moreButtonItem,
      ];

  const handleAdminModeToggle = () => {
    closeMore();
    onToggleAdminMode();
  };

  return (
    <>
      <AnimatePresence>
        {moreOpen ? (
          <motion.div
            key="mobile-more-backdrop"
            aria-hidden="true"
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
            onClick={closeMore}
            className="fixed inset-0 z-[39] bg-slate-950/15 backdrop-blur-[1.5px] md:hidden"
          />
        ) : null}
      </AnimatePresence>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex flex-col items-center px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] md:hidden">
        <div
          ref={containerRef}
          className="relative flex w-full max-w-[430px] flex-col items-end"
        >
          <AnimatePresence>
            {moreOpen ? (
              <motion.div
                key="mobile-more-popover"
                id="mobile-more-navigation"
                role="dialog"
                aria-label="Mais opções de navegação"
                initial={
                  prefersReducedMotion
                    ? false
                    : { opacity: 0, y: 12, scale: 0.96 }
                }
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={
                  prefersReducedMotion
                    ? undefined
                    : { opacity: 0, y: 8, scale: 0.97 }
                }
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { type: "spring", stiffness: 420, damping: 32 }
                }
                className={cn(
                  "pointer-events-auto relative mb-3 flex max-h-[calc(100dvh-9.5rem)] w-[216px] max-w-[calc(100vw-1.5rem)] flex-col rounded-[22px] border p-2",
                  "backdrop-blur-2xl backdrop-saturate-150",
                  "border-[#012048]/12 bg-white/90 text-foreground shadow-[0_20px_48px_-14px_rgba(1,32,72,0.3),0_4px_14px_rgba(1,32,72,0.08)] ring-1 ring-inset ring-white/80",
                  "dark:border-white/15 dark:bg-[#0C192C]/92 dark:shadow-[0_24px_56px_-14px_rgba(0,0,0,0.75),0_2px_14px_rgba(0,199,196,0.12)] dark:ring-white/10",
                )}
              >
                <div className="flex flex-col gap-1 overflow-y-auto overscroll-contain">
                  {moreItems.map(({ label, description, href, icon: Icon, targetId }) => {
                    const active = isRouteActive(pathname, href);
                    return (
                      <Link
                        key={href}
                        href={href}
                        data-onboarding-target={targetId}
                        onClick={closeMore}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex min-h-[44px] items-center gap-2.5 rounded-[16px] px-2.5 py-1.5 text-left transition-all outline-none active:scale-[0.98]",
                          "focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none",
                          active
                            ? "bg-primary text-primary-foreground shadow-sm"
                            : "bg-[#012048]/[0.035] text-foreground hover:bg-[#012048]/[0.08] dark:bg-white/[0.04] dark:hover:bg-white/[0.09]",
                        )}
                      >
                        <span
                          className={cn(
                            "flex size-8 shrink-0 items-center justify-center rounded-xl",
                            active
                              ? "bg-white/15 text-primary-foreground dark:bg-[#012048]/20"
                              : "bg-accent/15 text-secondary dark:bg-accent/15 dark:text-accent",
                          )}
                        >
                          <Icon className="size-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-semibold leading-tight">
                            {label}
                          </span>
                          <span
                            className={cn(
                              "mt-0.5 block truncate text-[10.5px] leading-tight",
                              active
                                ? "text-primary-foreground/80"
                                : "text-muted-foreground",
                            )}
                          >
                            {description}
                          </span>
                        </span>
                        <ChevronRight
                          className={cn(
                            "size-3.5 shrink-0",
                            active
                              ? "text-primary-foreground/80"
                              : "text-muted-foreground/70",
                          )}
                          aria-hidden="true"
                        />
                      </Link>
                    );
                  })}

                  {!isAdminMode ? (
                    <a
                      href={WHATSAPP_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={closeMore}
                      className={cn(
                        "flex min-h-[44px] items-center gap-2.5 rounded-[16px] px-2.5 py-1.5 text-left transition-all outline-none active:scale-[0.98]",
                        "bg-emerald-500/10 text-foreground hover:bg-emerald-500/15 dark:bg-emerald-500/12 dark:hover:bg-emerald-500/20",
                        "focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none",
                      )}
                    >
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                        <WhatsappIcon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-semibold leading-tight">
                          Suporte
                        </span>
                        <span className="mt-0.5 block truncate text-[10.5px] leading-tight text-muted-foreground">
                          WhatsApp
                        </span>
                      </span>
                      <ExternalLink
                        className="size-3.5 shrink-0 text-emerald-700 dark:text-emerald-300"
                        aria-hidden="true"
                      />
                    </a>
                  ) : null}
                </div>

                {isAdminUser ? (
                  <div className="mt-2 border-t border-border/70 pt-2">
                    <AdminModeToggle
                      isAdminMode={isAdminMode}
                      onToggle={handleAdminModeToggle}
                    />
                  </div>
                ) : null}

                {/* Seta de ancoragem apontando para o centro do item "Mais" na barra inferior */}
                <span
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute -bottom-[7px] right-[30px] size-3.5 rotate-45 rounded-[3px] border-r border-b",
                    "border-[#012048]/12 bg-white/92 dark:border-white/15 dark:bg-[#0C192C]/94",
                  )}
                />
              </motion.div>
            ) : null}
          </AnimatePresence>

          <div className="pointer-events-auto w-full">
            <LiquidNavbar
              items={navItems}
              active={activeIndex}
              tone={resolvedTheme}
              layout="stacked"
              fullWidth
              sound={false}
              ariaLabel="Navegação principal mobile"
            />
          </div>
        </div>
      </div>
    </>
  );
}
