import { useEffect, useRef, useState, type ReactNode } from "react";
import { Building2, ChevronsLeft, ChevronsRight, FolderClock, KeyRound, Library, MoreHorizontal, Search, Settings2, Table2 } from "lucide-react";
import type { Settings } from "../../shared/types";
import { Kbd, cx } from "./ui";

export type Page =
  | { name: "cases" }
  | { name: "case"; id: string }
  | { name: "tariff"; q?: string }
  | { name: "settings"; section?: string }
  | { name: "audit" };

/** The YuklaGo mark: an indigo document with a folded amber corner and a white Y. */
export function Logo({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg width={(size * 40) / 48} height={size} viewBox="0 0 40 48" aria-hidden className={className}>
      <path d="M8 2h18l12 12v28a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4z" fill="#2E26A0" />
      <path d="M26 2l12 12h-8.5a3.5 3.5 0 0 1-3.5-3.5z" fill="#F5B43C" />
      <path d="M11.5 21.5l9 9.5M20.5 31L30.5 15M20.5 30.5V41" stroke="#fff" strokeWidth="5.8" fill="none" />
    </svg>
  );
}

/** Wordmark set in the logo's ink colour. Brand names are never translated. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span data-no-i18n className={cx("font-bold tracking-[-0.02em] text-[#14152B]", className)}>
      YuklaGo
    </span>
  );
}

const NAV: { id: Page["name"]; label: string; icon: typeof Table2 }[] = [
  { id: "cases", label: "Cases", icon: Table2 },
  { id: "tariff", label: "Tariff library", icon: Library },
  { id: "audit", label: "Exports", icon: FolderClock },
];

export function NavRail({
  page,
  go,
  collapsed,
  setCollapsed,
  settings,
  clients,
  onClients,
  onCommand,
  counts,
}: {
  page: Page;
  go: (p: Page) => void;
  collapsed: boolean;
  setCollapsed: (v: boolean) => void;
  settings: Settings | null;
  clients: number;
  onClients: () => void;
  onCommand: () => void;
  counts: { cases: number; tariff: number };
}) {
  const active = (id: string) => (id === "cases" ? page.name === "cases" || page.name === "case" : page.name === id);
  const item = (id: string, label: string, Icon: typeof Table2, onClick: () => void, right?: ReactNode, on = active(id)) => (
    <button
      key={id}
      onClick={onClick}
      title={collapsed ? label : undefined}
      className={cx(
        "relative flex h-8 w-full items-center gap-2.5 rounded-md text-[13px] transition-colors",
        collapsed ? "justify-center" : "px-2.5",
        on ? "bg-slate-900/[0.06] font-medium text-ink-100" : "text-ink-300 hover:bg-slate-900/[0.04] hover:text-ink-100",
      )}
    >
      {on && <span className="absolute top-1.5 bottom-1.5 left-0 w-0.5 rounded-full bg-brand-500" />}
      <Icon size={16} strokeWidth={1.8} className={on ? "text-ink-100" : "text-ink-400"} />
      {!collapsed && <span className="truncate">{label}</span>}
      {!collapsed && right && <span className="ml-auto">{right}</span>}
    </button>
  );
  return (
    <aside className={cx("flex shrink-0 flex-col border-r border-ink-800 bg-ink-950 transition-[width] duration-150", collapsed ? "w-14" : "w-[220px]")}>
      <div className={cx("flex h-12 shrink-0 items-center gap-2.5", collapsed ? "justify-center" : "px-4")}>
        <Logo size={26} />
        {!collapsed && (
          <div className="leading-tight">
            <Wordmark className="text-[15px]" />
            <div className="text-[10.5px] text-ink-400">Customs declarant workbench</div>
          </div>
        )}
      </div>
      <div className="px-2">
        <button
          onClick={onCommand}
          className={cx("mb-2 flex h-8 w-full items-center gap-2 rounded-md border border-ink-800 bg-ink-900 text-[12.5px] text-ink-400 hover:border-ink-700", collapsed ? "justify-center" : "px-2.5")}
          title="Command bar (Ctrl+K)"
        >
          <Search size={14} />
          {!collapsed && (
            <>
              <span>Jump to…</span>
              <span className="ml-auto">
                <Kbd>Ctrl K</Kbd>
              </span>
            </>
          )}
        </button>
      </div>
      <nav className="flex flex-col gap-0.5 px-2">
        {NAV.map((n) =>
          item(
            n.id,
            n.label,
            n.icon,
            () => go(n.id === "tariff" ? { name: "tariff" } : n.id === "audit" ? { name: "audit" } : { name: "cases" }),
            n.id === "cases" && counts.cases > 0 ? <span className="font-mono text-[11px] text-ink-400">{counts.cases}</span> : n.id === "tariff" && counts.tariff === 0 ? <span className="size-1.5 rounded-full bg-amber-400" /> : undefined,
          ),
        )}
        {item("clients", "Clients", Building2, onClients, clients > 0 ? <span className="font-mono text-[11px] text-ink-400">{clients}</span> : undefined, false)}
      </nav>
      <div className="mt-auto flex flex-col gap-0.5 border-t border-ink-800 p-2">
        {item(
          "settings",
          "Settings",
          Settings2,
          () => go({ name: "settings", section: settings && !settings.has_api_key && settings.ai_mode !== "plan" ? "ai" : "broker" }),
          settings && !settings.has_api_key && settings.ai_mode !== "plan" ? (
            <span className="flex items-center gap-1 text-[11px] text-amber-700">
              <KeyRound size={11} /> key
            </span>
          ) : undefined,
          page.name === "settings",
        )}
        <button
          onClick={() => setCollapsed(!collapsed)}
          className={cx("flex h-8 items-center gap-2.5 rounded-md text-[12px] text-ink-400 hover:bg-slate-900/[0.04] hover:text-ink-200", collapsed ? "justify-center" : "px-2.5")}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronsRight size={15} /> : <ChevronsLeft size={15} />}
          {!collapsed && "Collapse"}
        </button>
      </div>
    </aside>
  );
}

export function PageHeader({ crumbs, status, children }: { crumbs: ReactNode[]; status?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-ink-800 bg-ink-900 px-5">
      <div className="flex min-w-0 items-center gap-1.5 text-[13px]">
        {crumbs.map((c, i) => (
          <span key={i} className={cx("flex min-w-0 items-center gap-1.5", i === crumbs.length - 1 ? "font-medium text-ink-100" : "text-ink-400")}>
            {i > 0 && <span className="text-ink-600">/</span>}
            {c}
          </span>
        ))}
      </div>
      {status}
      <div className="ml-auto flex items-center gap-2">{children}</div>
    </header>
  );
}

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
  confirm?: string; // two-step: first click arms, second click runs
}
export function OverflowMenu({ items }: { items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const [armed, setArmed] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("mousedown", h);
    window.addEventListener("keydown", k);
    return () => {
      window.removeEventListener("mousedown", h);
      window.removeEventListener("keydown", k);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => {
          setOpen((o) => !o);
          setArmed(null);
        }}
        className="flex size-8 items-center justify-center rounded-md border border-ink-800 text-ink-300 hover:bg-ink-750"
        aria-label="More actions"
      >
        <MoreHorizontal size={16} />
      </button>
      {open && (
        <div className="fade-up absolute top-9 right-0 z-40 w-56 rounded-lg border border-ink-800 bg-ink-900 p-1 shadow-lg shadow-slate-900/10">
          {items.map((it) => (
            <button
              key={it.label}
              disabled={it.disabled}
              onClick={() => {
                if (it.confirm && armed !== it.label) {
                  setArmed(it.label);
                  return;
                }
                setOpen(false);
                it.onClick();
              }}
              className={cx(
                "flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[12.5px] disabled:opacity-40",
                it.danger ? "text-rose-700 hover:bg-rose-50" : "text-ink-200 hover:bg-ink-750",
              )}
            >
              <span className="text-ink-400">{it.icon}</span>
              {armed === it.label ? it.confirm : it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
