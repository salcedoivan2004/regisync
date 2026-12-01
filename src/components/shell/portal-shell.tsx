"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useTheme } from "next-themes";
import { Toaster, toast } from "sonner";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import {
  BookOpen, CalendarRange, ChartColumnBig, FileText, FlaskConical, Kanban, Layers3, Menu, Moon, Printer, Radar, ScanSearch,
  Settings, Smartphone, Sun, Wallet, Search, Bell, Presentation, Plus, LogOut, ChevronDown, X, Check, Monitor,
} from "lucide-react";
import { Mark, Wordmark } from "../brand";
import { Button, Kbd, TooltipProvider } from "../ui/primitives";
import { CommandPalette } from "./command-palette";
import { NotificationsPanel } from "./notifications";
import { RequestWorkspace } from "../modules/request-workspace";
import { StudentPreviewDock } from "../modules/student-preview";
import { PresentationOverlay } from "../modules/presentation";
import { PrintEngine } from "../modules/print-engine";
import { MODULES, ROLE_META, ROLES, type ModuleDef } from "@/lib/roles";
import { useStore } from "@/lib/store";
import { switchRole, signOut } from "@/app/actions";
import type { Role } from "@/lib/types";
import { cn } from "@/lib/utils";

const ICONS: Record<string, React.ComponentType<{ size?: number; className?: string; strokeWidth?: number }>> = {
  radar: Radar, kanban: Kanban, wallet: Wallet, printer: Printer, scan: ScanSearch, calendar: CalendarRange, layers: Layers3,
  book: BookOpen, chart: ChartColumnBig, flask: FlaskConical, phone: Smartphone, file: FileText, settings: Settings,
};

export function ModuleIcon({ name, size = 16, className }: { name: string; size?: number; className?: string }) {
  const I = ICONS[name] ?? FileText;
  return <I size={size} className={className} strokeWidth={1.7} />;
}

export function PortalShell({ role, children }: { role: Role; children: React.ReactNode }) {
  const hydrated = useStore((s) => s.hydrated);
  const setRole = useStore((s) => s.setRole);
  const [navOpen, setNavOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const pathname = usePathname();
  const search = useSearchParams();

  useEffect(() => setRole(role), [role, setRole]);

  // Fallback for environments where persist rehydration callback is not triggered.
  useEffect(() => {
    const t = setTimeout(() => {
      if (!useStore.getState().hydrated) {
        useStore.getState().ensureSeeded();
        useStore.setState({ hydrated: true });
      }
    }, 400);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => setNavOpen(false), [pathname]);

  useEffect(() => {
    const denied = search.get("denied");
    if (denied) toast.error("Access restricted", { description: `Your role cannot open “/${denied}”.` });
  }, [search]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <TooltipProvider>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-glass-solid focus:px-3 focus:py-2">
        Skip to content
      </a>
      <div className="flex min-h-dvh">
        <Sidebar role={role} className="hidden lg:flex" />
        <AnimatePresence>
          {navOpen && (
            <>
              <motion.div className="fixed inset-0 z-50 bg-black/25 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setNavOpen(false)} />
              <motion.div className="fixed inset-y-0 left-0 z-50 lg:hidden" initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }} transition={{ type: "spring", stiffness: 400, damping: 40 }}>
                <Sidebar role={role} className="flex" onClose={() => setNavOpen(false)} />
              </motion.div>
            </>
          )}
        </AnimatePresence>

        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar role={role} onMenu={() => setNavOpen(true)} onSearch={() => setPaletteOpen(true)} />
          <main id="main" className="min-w-0 flex-1 px-4 pb-16 pt-2 sm:px-6 lg:px-8">
            {hydrated ? (
              <motion.div key={pathname} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}>
                {children}
              </motion.div>
            ) : (
              <LoadingState />
            )}
          </main>
          <footer className="px-4 pb-6 text-[11px] text-ink-4 sm:px-6 lg:px-8">
            REGISYNC is an academic prototype for IE 424 — Manufacturing and Quality Control. Not an official Batangas State University system. All records
            are synthetic; no real payments are processed.
          </footer>
        </div>
      </div>

      {hydrated && (
        <>
          <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
          <RequestWorkspace />
          <StudentPreviewDock />
          <PresentationOverlay />
          <PrintEngine />
        </>
      )}
      <ThemedToaster />
    </TooltipProvider>
  );
}

function ThemedToaster() {
  const { resolvedTheme } = useTheme();
  return (
    <Toaster
      position="bottom-right"
      theme={resolvedTheme === "dark" ? "dark" : "light"}
      toastOptions={{ className: "!rounded-2xl !border-[var(--line)] !bg-[var(--glass-solid)] !text-[var(--ink)] !shadow-xl", descriptionClassName: "!text-[var(--ink-3)]" }}
    />
  );
}

function LoadingState() {
  return (
    <div className="space-y-4 pt-4" aria-busy="true" aria-label="Loading workspace">
      <div className="skeleton h-8 w-64" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="skeleton h-28" />
        ))}
      </div>
      <div className="skeleton h-80" />
    </div>
  );
}

function Sidebar({ role, className, onClose }: { role: Role; className?: string; onClose?: () => void }) {
  const pathname = usePathname();
  const pendingPayments = useStore((s) => s.payments.filter((p) => p.status === "pending").length);
  const qaQueue = useStore((s) => s.requests.filter((r) => r.stage === "quality" || r.stage === "certification").length);
  const printQueue = useStore((s) => s.printJobs.filter((j) => ["queued", "preparing", "printing", "failed"].includes(j.status)).length);
  const counts: Record<string, number> = { "/payments": pendingPayments, "/quality-assurance": qaQueue, "/print-center": printQueue };

  const groups = useMemo(() => {
    const g = new Map<string, ModuleDef[]>();
    MODULES.filter((m) => m.roles.includes(role)).forEach((m) => g.set(m.group, [...(g.get(m.group) ?? []), m]));
    return [...g.entries()];
  }, [role]);

  return (
    <aside className={cn("sticky top-0 h-dvh w-[264px] shrink-0 flex-col p-3", className)}>
      <div className="glass flex h-full flex-col rounded-3xl">
        <div className="flex items-center justify-between px-5 pb-3 pt-5">
          <Link href="/command-center" className="focus-ring flex items-center gap-2.5 rounded-lg">
            <Mark size={30} />
            <Wordmark />
          </Link>
          {onClose && (
            <button onClick={onClose} className="focus-ring rounded-lg p-1.5 text-ink-3 hover:bg-line" aria-label="Close navigation">
              <X size={16} />
            </button>
          )}
        </div>
        <div className="mx-5 mb-2 text-[10.5px] leading-snug text-ink-4">Registration Services · Alangilan</div>
        <nav className="scroll-thin flex-1 overflow-y-auto px-3 pb-3" aria-label="Modules">
          {groups.map(([group, mods]) => (
            <div key={group} className="mt-4 first:mt-2">
              <div className="eyebrow px-2.5 pb-1.5 !text-[9.5px]">{group}</div>
              <ul className="space-y-0.5">
                {mods.map((m) => {
                  const active = pathname === m.href || pathname.startsWith(m.href + "/");
                  return (
                    <li key={m.href}>
                      <Link
                        href={m.href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "focus-ring group relative flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] transition-colors",
                          active ? "font-medium text-ink" : "text-ink-2 hover:text-ink",
                        )}
                      >
                        {active && (
                          <motion.span layoutId="nav-active" className="absolute inset-0 rounded-xl bg-glass-solid shadow-[0_1px_3px_rgba(0,0,0,0.08)]" transition={{ type: "spring", stiffness: 500, damping: 40 }} />
                        )}
                        <ModuleIcon name={m.icon} className={cn("relative", active ? "text-accent" : "text-ink-3 group-hover:text-ink-2")} />
                        <span className="relative flex-1 truncate">{m.label}</span>
                        {counts[m.href] ? (
                          <span className="tnum relative rounded-full bg-[color-mix(in_oklab,var(--ink)_8%,transparent)] px-1.5 text-[10.5px] font-semibold text-ink-2">{counts[m.href]}</span>
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="m-3 rounded-2xl border border-dashed border-line-strong p-3 text-[11px] leading-relaxed text-ink-3">
          <span className="font-semibold text-ink-2">Academic prototype.</span> Persistent demo mode — data is stored in this browser only.
        </div>
      </div>
    </aside>
  );
}

function Topbar({ role, onMenu, onSearch }: { role: Role; onMenu: () => void; onSearch: () => void }) {
  const unread = useStore((s) => s.notifications.filter((n) => !n.read && (n.audience === role || n.audience === "all")).length);
  const createIncoming = useStore((s) => s.createIncomingRequest);
  const openRequest = useStore((s) => s.openRequest);
  const openPreview = useStore((s) => s.openPreview);
  const setPresentation = useStore((s) => s.setPresentation);
  const [notifOpen, setNotifOpen] = useState(false);

  return (
    <header className="no-print sticky top-0 z-40 px-3 pt-3 sm:px-4 lg:pl-0 lg:pr-5">
      <div className="glass flex h-14 items-center gap-2 rounded-2xl px-2.5 sm:px-3">
        <Button variant="ghost" size="icon-sm" className="lg:hidden" onClick={onMenu} aria-label="Open navigation">
          <Menu size={17} />
        </Button>
        <button
          onClick={onSearch}
          className="focus-ring glass-inset flex h-9 min-w-0 flex-1 items-center gap-2 rounded-xl px-3 text-left text-[13px] text-ink-3 transition-colors hover:text-ink-2 sm:max-w-[420px]"
        >
          <Search size={15} />
          <span className="truncate">Search requests, students, modules…</span>
          <span className="ml-auto hidden items-center gap-1 sm:flex">
            <Kbd>Ctrl</Kbd>
            <Kbd>K</Kbd>
          </span>
        </button>
        <div className="ml-auto flex items-center gap-1">
          <Dropdown.Root>
            <Dropdown.Trigger asChild>
              <Button variant="ghost" size="sm" className="hidden sm:inline-flex" aria-label="Quick actions">
                <Plus size={15} /> Quick actions
              </Button>
            </Dropdown.Trigger>
            <MenuContent>
              <MenuItem
                onSelect={() => {
                  const id = createIncoming("CTC");
                  toast.success("Incoming request received (simulated ODRS)", { description: id, action: { label: "Open", onClick: () => openRequest(id) } });
                }}
              >
                Simulate incoming CTC request
              </MenuItem>
              <MenuItem
                onSelect={() => {
                  const id = createIncoming("TOR", { legacy: true });
                  toast.success("Incoming legacy TOR request", { description: id, action: { label: "Open", onClick: () => openRequest(id) } });
                }}
              >
                Simulate legacy TOR request (manual)
              </MenuItem>
              <MenuItem onSelect={() => openPreview()}>Open Student Experience Preview</MenuItem>
              <MenuItem onSelect={() => setPresentation({ active: true, step: 0, requestId: null })}>Start presentation mode</MenuItem>
            </MenuContent>
          </Dropdown.Root>
          <Button variant="ghost" size="icon-sm" aria-label="Presentation mode" className="sm:hidden" onClick={() => setPresentation({ active: true, step: 0, requestId: null })}>
            <Presentation size={16} />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Student preview" onClick={() => openPreview()}>
            <Smartphone size={16} />
          </Button>
          <ThemeToggle />
          <div className="relative">
            <Button variant="ghost" size="icon-sm" aria-label={`Notifications, ${unread} unread`} onClick={() => setNotifOpen((o) => !o)}>
              <Bell size={16} />
              {unread > 0 && <span className="tnum absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[9.5px] font-bold text-accent-ink">{unread > 9 ? "9+" : unread}</span>}
            </Button>
            <NotificationsPanel open={notifOpen} onClose={() => setNotifOpen(false)} role={role} />
          </div>
          <RoleSwitcher role={role} />
        </div>
      </div>
    </header>
  );
}

function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const next = theme === "light" ? "dark" : theme === "dark" ? "system" : "light";
  const Icon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;
  return (
    <Button variant="ghost" size="icon-sm" onClick={() => setTheme(next)} aria-label={`Theme: ${theme ?? "system"}. Switch to ${next}`} suppressHydrationWarning>
      <Icon size={16} />
    </Button>
  );
}

export function MenuContent({ children, align = "end" }: { children: React.ReactNode; align?: "start" | "end" }) {
  return (
    <Dropdown.Portal>
      <Dropdown.Content align={align} sideOffset={8} className="glass-strong z-[80] min-w-[230px] rounded-2xl !bg-glass-solid/95 p-1.5">
        {children}
      </Dropdown.Content>
    </Dropdown.Portal>
  );
}
export function MenuItem({ children, onSelect, className }: { children: React.ReactNode; onSelect?: () => void; className?: string }) {
  return (
    <Dropdown.Item
      onSelect={onSelect}
      className={cn("flex cursor-pointer select-none items-center gap-2 rounded-xl px-3 py-2 text-[13px] text-ink-2 outline-none data-[highlighted]:bg-line data-[highlighted]:text-ink", className)}
    >
      {children}
    </Dropdown.Item>
  );
}

export function useRoleSwitch() {
  const router = useRouter();
  const pathname = usePathname();
  const setRole = useStore((s) => s.setRole);
  const [pending, start] = useTransition();
  const go = (r: Role) =>
    new Promise<void>((resolve) =>
      start(async () => {
        const res = await switchRole(r);
        if (res.ok) {
          setRole(r);
          const mod = MODULES.find((m) => pathname.startsWith(m.href));
          if (mod && !mod.roles.includes(r)) router.push("/command-center");
          router.refresh();
        }
        resolve();
      }),
    );
  return { go, pending };
}

function RoleSwitcher({ role }: { role: Role }) {
  const { go, pending } = useRoleSwitch();
  return (
    <Dropdown.Root>
      <Dropdown.Trigger asChild>
        <button className="focus-ring ml-1 flex h-9 items-center gap-2 rounded-xl pl-1 pr-2 transition-colors hover:bg-line" aria-label="Switch role">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-[var(--ink)] text-[11px] font-semibold text-[var(--bg)]">{ROLE_META[role].label[0]}</span>
          <span className="hidden text-left md:block">
            <span className="block text-[12px] font-medium leading-tight text-ink">{ROLE_META[role].label}</span>
            <span className="block text-[10.5px] leading-tight text-ink-3">{pending ? "Switching…" : ROLE_META[role].office}</span>
          </span>
          <ChevronDown size={14} className="text-ink-3" />
        </button>
      </Dropdown.Trigger>
      <MenuContent>
        <div className="px-3 pb-1 pt-2 text-[10.5px] uppercase tracking-wider text-ink-4">Demo role (server-enforced)</div>
        {ROLES.map((r) => (
          <MenuItem key={r} onSelect={() => go(r)}>
            <span className="flex-1">
              <span className="block text-ink">{ROLE_META[r].label}</span>
              <span className="block text-[11px] text-ink-3">{ROLE_META[r].persona}</span>
            </span>
            {r === role && <Check size={14} className="text-sage" />}
          </MenuItem>
        ))}
        <Dropdown.Separator className="my-1 h-px bg-line" />
        <MenuItem onSelect={() => signOut()}>
          <LogOut size={14} /> Sign out
        </MenuItem>
      </MenuContent>
    </Dropdown.Root>
  );
}
