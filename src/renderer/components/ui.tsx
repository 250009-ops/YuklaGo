import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { X } from "lucide-react";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

type Variant = "primary" | "ghost" | "subtle" | "danger";
export function Button({
  variant = "subtle",
  size = "md",
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" }) {
  return (
    <button
      {...rest}
      className={cx(
        "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors select-none cursor-pointer disabled:cursor-not-allowed disabled:opacity-45",
        "focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none",
        size === "sm" ? "h-7 px-2.5 text-[12px]" : "h-8 px-3 text-[13px]",
        variant === "primary" && "bg-brand-500 text-white hover:bg-brand-600",
        variant === "subtle" && "border border-ink-800 bg-ink-900 text-ink-200 hover:border-ink-700 hover:bg-ink-750",
        variant === "ghost" && "text-ink-300 hover:bg-ink-750 hover:text-ink-100",
        variant === "danger" && "border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100",
        className,
      )}
    />
  );
}

export type Tone = "neutral" | "green" | "amber" | "red" | "blue" | "teal" | "violet";
const TONES: Record<Tone, string> = {
  neutral: "bg-ink-750 text-ink-300 border-ink-800",
  green: "bg-emerald-50 text-emerald-800 border-emerald-200",
  amber: "bg-amber-50 text-amber-800 border-amber-200",
  red: "bg-rose-50 text-rose-800 border-rose-200",
  blue: "bg-blue-50 text-blue-800 border-blue-200",
  teal: "bg-teal-50 text-teal-800 border-teal-200",
  violet: "bg-violet-50 text-violet-800 border-violet-200",
};
export function Badge({ tone = "neutral", children, className, title }: { tone?: Tone; children: ReactNode; className?: string; title?: string }) {
  return (
    <span title={title} className={cx("inline-flex h-5 items-center gap-1 rounded-[5px] border px-1.5 text-[11px] font-medium whitespace-nowrap", TONES[tone], className)}>
      {children}
    </span>
  );
}

/** The four provenance states every value in the workbench can have. */
export type Provenance = "verified" | "ai" | "confirmed" | "error";
export const PROV: Record<Provenance, { label: string; tone: Tone; bar: string; dot: string }> = {
  verified: { label: "Verified", tone: "green", bar: "border-l-emerald-500", dot: "bg-emerald-500" },
  ai: { label: "AI estimate", tone: "amber", bar: "border-l-amber-400", dot: "bg-amber-400" },
  confirmed: { label: "Broker confirmed", tone: "blue", bar: "border-l-blue-500", dot: "bg-blue-500" },
  error: { label: "Error", tone: "red", bar: "border-l-rose-500", dot: "bg-rose-500" },
};
export function ProvBadge({ p, title }: { p: Provenance; title?: string }) {
  return (
    <Badge tone={PROV[p].tone} title={title}>
      <span className={cx("size-1.5 rounded-full", PROV[p].dot)} />
      {PROV[p].label}
    </Badge>
  );
}

export function RegimeBadge({ regime, base }: { regime: "IM40" | "EX10" | "KTD"; base?: "IM40" | "EX10" }) {
  if (regime === "KTD") return <Badge tone="amber">KTD{base ? ` · ${base === "EX10" ? "EX-10" : "IM-40"}` : ""}</Badge>;
  return regime === "EX10" ? <Badge tone="teal">EX-10</Badge> : <Badge tone="blue">IM-40</Badge>;
}

export function BoxTag({ n }: { n: string | number }) {
  return <span className="font-mono text-[11px] text-ink-400">[{n}]</span>;
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border border-ink-800 bg-ink-750 px-1 font-mono text-[10.5px] text-ink-400">{children}</kbd>;
}

export function Modal({ title, onClose, children, width = 560 }: { title: string; onClose: () => void; children: ReactNode; width?: number }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-6" onMouseDown={onClose}>
      <div
        className="fade-up flex max-h-full w-full flex-col overflow-hidden rounded-lg border border-ink-800 bg-ink-900 shadow-xl shadow-slate-900/10"
        style={{ maxWidth: width }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex h-11 items-center justify-between border-b border-ink-800 px-4">
          <h2 className="text-[14px] font-semibold">{title}</h2>
          <button className="rounded p-1 text-ink-400 hover:bg-ink-750 hover:text-ink-100" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>
        <div className="overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
}

export function Field({ label, hint, children, box }: { label: string; hint?: ReactNode; children: ReactNode; box?: string }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 flex items-center gap-1.5 text-[12px] font-medium text-ink-300">
        {box && <BoxTag n={box} />}
        {label}
      </span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-ink-400">{hint}</span>}
    </label>
  );
}

export const inputCls =
  "h-8 w-full rounded-md border border-ink-800 bg-ink-900 px-2.5 text-[13px] text-ink-100 placeholder:text-ink-500 outline-none transition-colors hover:border-ink-700 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15 disabled:bg-ink-750 disabled:text-ink-400";

export function Segmented<T extends string>({ value, options, onChange, size = "md" }: { value: T; options: { id: T; label: ReactNode }[]; onChange: (v: T) => void; size?: "sm" | "md" }) {
  return (
    <div className={cx("inline-flex rounded-md border border-ink-800 bg-ink-750 p-0.5", size === "sm" ? "h-7" : "h-8")}>
      {options.map((o) => (
        <button
          key={o.id}
          onClick={() => onChange(o.id)}
          className={cx(
            "rounded-[5px] px-2.5 text-[12px] font-medium whitespace-nowrap transition-colors",
            value === o.id ? "bg-ink-900 text-ink-100 shadow-sm shadow-slate-900/5 ring-1 ring-ink-800" : "text-ink-400 hover:text-ink-200",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx("relative h-[18px] w-8 shrink-0 rounded-full transition-colors disabled:opacity-50", checked ? "bg-brand-500" : "bg-ink-700")}
    >
      <span className={cx("absolute top-[2px] size-[14px] rounded-full bg-white shadow transition-all", checked ? "left-[16px]" : "left-[2px]")} />
    </button>
  );
}

export function ToggleRow({ title, sub, checked, onChange, disabled }: { title: string; sub?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-medium text-ink-100">{title}</div>
        {sub && <div className="text-[12px] text-ink-400">{sub}</div>}
      </div>
      <div className="pt-0.5">
        <Toggle checked={checked} onChange={onChange} disabled={disabled} />
      </div>
    </div>
  );
}

export function Empty({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 text-center text-ink-400">
      <div className="mb-3 text-ink-500">{icon}</div>
      <div className="text-[13px] font-medium text-ink-200">{title}</div>
      {children && <div className="mt-1 max-w-xs text-[12px]">{children}</div>}
    </div>
  );
}

/** Section heading used inside panels: 12px uppercase label + optional right slot. */
export function SectionHead({ title, right, id }: { title: string; right?: ReactNode; id?: string }) {
  return (
    <div id={id} className="mb-2 flex h-7 scroll-mt-3 items-center gap-2">
      <h3 className="text-[11.5px] font-semibold tracking-wide text-ink-400 uppercase">{title}</h3>
      <div className="ml-auto flex items-center gap-1.5">{right}</div>
    </div>
  );
}

/** Local text input that commits on blur / Enter and resyncs when the source value changes. */
export function CommitInput({
  value,
  onCommit,
  placeholder,
  className,
  numeric,
  disabled,
  validate,
}: {
  value: string | number | null | undefined;
  onCommit: (v: string | null) => void;
  placeholder?: string;
  className?: string;
  numeric?: boolean;
  disabled?: boolean;
  validate?: (v: string) => boolean;
}) {
  const str = value == null ? "" : String(value);
  const [v, setV] = useState(str);
  const [last, setLast] = useState(str);
  if (str !== last) {
    setLast(str);
    setV(str);
  }
  const bad = !!v.trim() && validate ? !validate(v.trim()) : false;
  return (
    <input
      value={v}
      disabled={disabled}
      inputMode={numeric ? "decimal" : undefined}
      placeholder={placeholder}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => {
        const t = v.trim();
        if (bad) return;
        if (t !== str) onCommit(t || null);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        if (e.key === "Escape") {
          setV(str);
          (e.target as HTMLInputElement).blur();
        }
      }}
      className={cx(inputCls, numeric && "text-right tnum font-mono text-[12.5px]", bad && "border-rose-400 focus:border-rose-500 focus:ring-rose-500/15", className)}
    />
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "green" | "amber" | "red" | "muted" | "strong" }) {
  return (
    <div className="min-w-0 px-4 py-2.5">
      <div className="truncate text-[11.5px] text-ink-400">{label}</div>
      <div
        className={cx(
          "mt-0.5 truncate font-mono text-[15px] font-semibold tnum",
          tone === "red" ? "text-rose-700" : tone === "amber" ? "text-amber-700" : tone === "green" ? "text-emerald-700" : tone === "muted" ? "text-ink-300" : "text-ink-100",
        )}
      >
        {value}
      </div>
      {sub && <div className="truncate text-[11px] text-ink-400">{sub}</div>}
    </div>
  );
}
