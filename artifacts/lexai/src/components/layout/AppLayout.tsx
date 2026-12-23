import { ReactNode, useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { useClerk, useUser } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import {
  getGetMeQueryOptions,
  getGetMySubscriptionQueryOptions,
  useGetDashboardStats,
} from "@workspace/api-client-react";
import {
  LayoutDashboard,
  FileText,
  CreditCard,
  Settings as SettingsIcon,
  LogOut,
  Plus,
  Scale,
  MessageSquareText,
  ShieldCheck,
  BookOpen,
  FileSearch,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  Sparkles,
  ChevronRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { BrandLogo } from "@/components/lexai/BrandLogo";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";

interface AppLayoutProps {
  children: ReactNode;
}

interface NavItem {
  name: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  matchPaths?: string[];
  exact?: boolean;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard, exact: true },
      { name: "Ask LexAI", href: "/ask", icon: MessageSquareText },
    ],
  },
  {
    label: "AI Legal Suite",
    items: [
      {
        name: "Review Contract",
        href: "/contracts/review",
        icon: FileSearch,
        exact: true,
      },
      {
        name: "Clause Explainer",
        href: "/explain",
        icon: BookOpen,
        matchPaths: ["/explain", "/clause-explainer"],
      },
      { name: "Negotiation", href: "/negotiate", icon: Scale },
    ],
  },
  {
    label: "Library",
    items: [
      {
        name: "Documents",
        href: "/documents",
        icon: FileText,
        matchPaths: ["/documents"],
      },
      {
        name: "Contracts",
        href: "/contracts",
        icon: ShieldCheck,
        matchPaths: ["/contracts"],
      },
    ],
  },
  {
    label: "Account",
    items: [
      { name: "Subscription", href: "/subscription", icon: CreditCard },
      { name: "Settings", href: "/settings", icon: SettingsIcon },
    ],
  },
];

function isNavItemActive(location: string, item: NavItem): boolean {
  if (item.exact) {
    return location === item.href;
  }
  if (item.href === "/contracts") {
    return (
      location === "/contracts" ||
      (location.startsWith("/contracts/") && !location.startsWith("/contracts/review"))
    );
  }
  if (item.href === "/documents") {
    return (
      location === "/documents" ||
      (location.startsWith("/documents/") && !location.startsWith("/documents/new"))
    );
  }
  if (item.matchPaths) {
    return item.matchPaths.some(
      (p) => location === p || location.startsWith(`${p}/`)
    );
  }
  return location === item.href || location.startsWith(`${item.href}/`);
}

function getCurrentPageLabel(location: string): string {
  if (location.startsWith("/documents/new")) return "Document Generator";
  if (location.startsWith("/documents/")) return "Document Detail";
  if (location.startsWith("/contracts/review")) return "Review Contract";
  if (location.startsWith("/contracts/")) return "Contract Workspace";
  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      if (isNavItemActive(location, item)) return item.name;
    }
  }
  return "Workspace";
}

export default function AppLayout({ children }: AppLayoutProps) {
  const [location] = useLocation();
  const { signOut } = useClerk();
  const { user } = useUser();
  const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem("lexai_sidebar_collapsed") === "true";
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);

  useQuery(getGetMeQueryOptions());
  const { data: subscription } = useQuery(getGetMySubscriptionQueryOptions());
  const { data: stats } = useGetDashboardStats();

  useEffect(() => {
    setMobileOpen(false);
  }, [location]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("lexai_sidebar_collapsed", String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const currentPlan = subscription?.plan || stats?.planLimits?.plan || "free";
  const usedDocs = stats?.planLimits?.used ?? stats?.documentsThisMonth ?? 0;
  const limitDocs = stats?.planLimits?.limit;
  const usagePct = limitDocs
    ? Math.min(100, Math.round((usedDocs / limitDocs) * 100))
    : 0;

  const userInitial =
    user?.firstName?.charAt(0)?.toUpperCase() ||
    user?.primaryEmailAddress?.emailAddress?.charAt(0)?.toUpperCase() ||
    "U";

  const currentLabel = getCurrentPageLabel(location);

  const renderSidebarBody = (isMobile = false) => {
    const isCompact = !isMobile && collapsed;

    return (
      <div className="flex flex-col h-full bg-white">
        {/* Brand Header */}
        <div
          className={cn(
            "h-16 flex items-center border-b border-slate-200/80 shrink-0 px-4",
            isCompact ? "justify-center" : "justify-between"
          )}
        >
          <Link to="/dashboard" className="focus:outline-none">
            <BrandLogo iconOnly={isCompact} size="md" />
          </Link>
          {!isMobile && (
            <button
              type="button"
              onClick={toggleCollapsed}
              title={isCompact ? "Expand sidebar" : "Collapse sidebar"}
              className={cn(
                "p-1.5 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors",
                isCompact && "hidden"
              )}
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Primary CTA */}
        <div className={cn("px-3 pt-4 pb-2", isCompact && "px-2.5")}>
          {isCompact ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Link to="/documents/new" className="block">
                  <Button
                    size="icon"
                    className="w-full h-10 bg-slate-950 hover:bg-slate-800 text-white shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                  </Button>
                </Link>
              </TooltipTrigger>
              <TooltipContent side="right">New Document</TooltipContent>
            </Tooltip>
          ) : (
            <Link to="/documents/new" className="block">
              <Button className="w-full justify-between bg-slate-950 hover:bg-slate-800 text-white shadow-sm h-10 px-3.5 group">
                <span className="flex items-center gap-2 font-medium text-sm">
                  <Plus className="w-4 h-4 text-indigo-300" />
                  New Document
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
              </Button>
            </Link>
          )}

          {isCompact && (
            <button
              type="button"
              onClick={toggleCollapsed}
              title="Expand sidebar"
              className="mt-2 w-full flex items-center justify-center p-2 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="space-y-1">
              {!isCompact && (
                <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                  {group.label}
                </div>
              )}
              {group.items.map((item) => {
                const active = isNavItemActive(location, item);
                const linkContent = (
                  <Link
                    key={item.name}
                    to={item.href}
                    className={cn(
                      "relative flex items-center gap-3 rounded-lg text-[13.5px] font-medium transition-colors",
                      isCompact ? "justify-center h-10 w-10 mx-auto" : "px-3 py-2",
                      active
                        ? "text-indigo-700"
                        : "text-slate-600 hover:text-slate-950 hover:bg-slate-100/75"
                    )}
                  >
                    {active && (
                      <motion.div
                        layoutId={isMobile ? "sidebar-active-mobile" : "sidebar-active-desktop"}
                        className="absolute inset-0 bg-indigo-50/95 border border-indigo-200/70 rounded-lg -z-0"
                        transition={{ type: "spring", stiffness: 360, damping: 32 }}
                      />
                    )}
                    <item.icon
                      className={cn(
                        "w-4 h-4 relative z-10 shrink-0 transition-colors",
                        active ? "text-indigo-600" : "text-slate-400"
                      )}
                    />
                    {!isCompact && (
                      <span className="relative z-10 truncate">{item.name}</span>
                    )}
                  </Link>
                );

                if (isCompact) {
                  return (
                    <Tooltip key={item.name}>
                      <TooltipTrigger asChild>{linkContent}</TooltipTrigger>
                      <TooltipContent side="right">{item.name}</TooltipContent>
                    </Tooltip>
                  );
                }
                return linkContent;
              })}
            </div>
          ))}
        </nav>

        {/* Bottom Subscription + User Profile */}
        <div className="p-3 border-t border-slate-200/80 space-y-3 bg-slate-50/50">
          {!isCompact ? (
            <Link to="/subscription" className="block group">
              <div className="rounded-xl border border-slate-200/90 bg-white p-3 shadow-xs hover:border-indigo-300/80 transition-colors">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 capitalize">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                    {currentPlan} Plan
                  </span>
                  <span className="text-[11px] font-medium text-indigo-600 group-hover:underline">
                    {currentPlan === "enterprise" ? "Manage" : "Upgrade"}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1.5">
                  <span>Monthly drafts</span>
                  <span className="font-mono text-slate-700">
                    {usedDocs}
                    {limitDocs ? ` / ${limitDocs}` : " / ∞"}
                  </span>
                </div>
                {limitDocs ? (
                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all duration-500",
                        usagePct > 85 ? "bg-amber-500" : "bg-indigo-600"
                      )}
                      style={{ width: `${usagePct}%` }}
                    />
                  </div>
                ) : (
                  <div className="h-1.5 w-full bg-emerald-100 rounded-full overflow-hidden">
                    <div className="h-full w-full bg-emerald-500 rounded-full" />
                  </div>
                )}
              </div>
            </Link>
          ) : (
            <Tooltip>
              <TooltipTrigger asChild>
                <Link
                  to="/subscription"
                  className="flex items-center justify-center h-9 w-9 mx-auto rounded-lg border border-slate-200 bg-white text-indigo-600 hover:border-indigo-300"
                >
                  <Sparkles className="w-4 h-4" />
                </Link>
              </TooltipTrigger>
              <TooltipContent side="right">
                <span className="capitalize">{currentPlan} Plan</span> ({usedDocs}
                {limitDocs ? `/${limitDocs}` : ""} docs)
              </TooltipContent>
            </Tooltip>
          )}

          {/* Profile Row */}
          <div
            className={cn(
              "flex items-center gap-2.5",
              isCompact ? "justify-center flex-col" : "px-1"
            )}
          >
            {user?.imageUrl ? (
              <img
                src={user.imageUrl}
                alt={user.fullName || "Profile"}
                className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-slate-950 text-white flex items-center justify-center font-semibold text-xs shrink-0">
                {userInitial}
              </div>
            )}

            {!isCompact && (
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-medium text-slate-900 truncate leading-tight">
                  {user?.fullName || "LexAI Member"}
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  {user?.primaryEmailAddress?.emailAddress || ""}
                </p>
              </div>
            )}

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-slate-400 hover:text-red-600 hover:bg-red-50 shrink-0"
                  onClick={() => signOut({ redirectUrl: basePath || "/" })}
                  aria-label="Log out"
                >
                  <LogOut className="w-4 h-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side={isCompact ? "right" : "top"}>
                Sign out
              </TooltipContent>
            </Tooltip>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-h-screen bg-background text-foreground flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden md:flex flex-col border-r border-slate-200/80 sticky top-0 h-screen shrink-0 transition-[width] duration-200 ease-out z-30",
          collapsed ? "w-[74px]" : "w-[256px]"
        )}
      >
        {renderSidebarBody(false)}
      </aside>

      {/* Mobile Header */}
      <header className="md:hidden h-14 bg-white/90 backdrop-blur-md border-b border-slate-200/80 flex items-center justify-between px-4 sticky top-0 z-30">
        <div className="flex items-center gap-2.5 min-w-0">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 -ml-1.5 text-slate-700"
                aria-label="Open navigation menu"
              >
                <Menu className="w-5 h-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0 w-[276px]">
              <SheetTitle className="sr-only">Navigation Menu</SheetTitle>
              {renderSidebarBody(true)}
            </SheetContent>
          </Sheet>
          <Link to="/dashboard">
            <BrandLogo size="sm" />
          </Link>
        </div>

        <Link to="/documents/new">
          <Button
            size="sm"
            className="h-8 px-3 gap-1.5 bg-slate-950 hover:bg-slate-800 text-white text-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            New
          </Button>
        </Link>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 min-h-0 relative lex-ambient-glow">
        {/* Desktop subtle top context bar */}
        <div className="hidden md:flex h-12 items-center justify-between px-8 border-b border-slate-200/60 bg-white/60 backdrop-blur-sm sticky top-0 z-20 no-print">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="font-medium text-slate-400">LexAI</span>
            <span>/</span>
            <span className="font-medium text-slate-800">{currentLabel}</span>
          </div>

          <div className="flex items-center gap-2">
            <Link to="/ask">
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2.5 text-xs text-slate-600 hover:text-indigo-700 hover:bg-indigo-50/70 gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                Ask LexAI
              </Button>
            </Link>
            <Link to="/contracts/review">
              <Button
                variant="outline"
                size="sm"
                className="h-7 px-2.5 text-xs border-slate-200 bg-white hover:bg-slate-50 text-slate-700 gap-1.5"
              >
                <FileSearch className="w-3.5 h-3.5 text-slate-500" />
                Review Contract
              </Button>
            </Link>
          </div>
        </div>

        <div className="flex-1 p-4 sm:p-6 md:p-8 overflow-x-hidden">
          <motion.div
            key={location.split("?")[0]}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="max-w-6xl mx-auto w-full"
          >
            {children}
          </motion.div>
        </div>
      </main>
    </div>
  );
}
