import type { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import type { TraceUnit } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";
import { STATUS_LABEL } from "./lib";

export const inputCls =
  "w-full min-h-10 rounded-lg bg-black/30 border border-white/10 px-3 py-2 text-sm text-white placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/50 disabled:opacity-50";

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="block text-xs font-medium text-muted-foreground mb-1">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-muted-foreground/70 mt-1 leading-snug">{hint}</span>}
    </label>
  );
}

export function Panel({ title, action, children, className }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl border border-white/10 bg-black/20 backdrop-blur", className)}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/5">
          <h2 className="text-sm font-semibold text-white tracking-wide">{title}</h2>
          {action}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-400/30 bg-red-400/10 px-3 py-2 text-sm text-red-200">
      <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
      <span className="flex-1">{message}</span>
      {onRetry && <button type="button" onClick={onRetry} className="underline text-red-100">Tentar novamente</button>}
    </div>
  );
}

export function Pill({ tone, children }: { tone: "ok" | "warn" | "bad" | "info" | "mute"; children: ReactNode }) {
  const t = {
    ok: "text-emerald-300 bg-emerald-400/10 border-emerald-400/25",
    warn: "text-amber-300 bg-amber-400/10 border-amber-400/25",
    bad: "text-red-300 bg-red-400/10 border-red-400/25",
    info: "text-primary bg-primary/15 border-primary/30",
    mute: "text-muted-foreground bg-white/5 border-white/10",
  }[tone];
  return <span className={cn("inline-flex items-center text-[11px] px-2 py-0.5 rounded-full border font-medium whitespace-nowrap", t)}>{children}</span>;
}

export function UnitPills({ u }: { u: TraceUnit }) {
  return (
    <div className="flex flex-wrap gap-1">
      <Pill tone={u.status === "installed" ? "info" : u.status === "in_stock" ? "ok" : "mute"}>{STATUS_LABEL[u.status] ?? u.status}</Pill>
      {u.unitBlocked && <Pill tone="bad">Unidade bloqueada</Pill>}
      {u.lotBlocked && <Pill tone="bad">Lote bloqueado</Pill>}
      {u.expired && <Pill tone="warn">Vencida</Pill>}
    </div>
  );
}

export const fmtDateTime = (s?: string | null) => (s ? new Date(s).toLocaleString("pt-BR") : "-");
export function fmtDay(s?: string | null) {
  if (!s) return "-";
  const [y, m, d] = s.slice(0, 10).split("-");
  return d && m && y ? `${d}/${m}/${y}` : s;
}
export const money = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function Empty({ title, text }: { title: string; text?: string }) {
  return (
    <div className="py-10 text-center border border-dashed border-white/10 rounded-2xl">
      <p className="text-white/80 font-medium">{title}</p>
      {text && <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">{text}</p>}
    </div>
  );
}
