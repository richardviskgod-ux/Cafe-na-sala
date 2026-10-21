import { useCallback, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useTraceAction,
  type GetTraceWorkspaceParams,
  type TraceActionBodyAction,
  type TraceUnit,
} from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";

export interface Filters {
  q: string; partId: string; lotId: string; supplierId: string; vehicleId: string;
  status: string; from: string; to: string; page: number;
}
export const emptyFilters: Filters = {
  q: "", partId: "", lotId: "", supplierId: "", vehicleId: "", status: "", from: "", to: "", page: 1,
};

export function buildParams(f: Filters): GetTraceWorkspaceParams {
  const p: GetTraceWorkspaceParams = {};
  if (f.q.trim()) p.q = f.q.trim();
  if (f.partId) p.partId = Number(f.partId);
  if (f.lotId) p.lotId = Number(f.lotId);
  if (f.supplierId) p.supplierId = Number(f.supplierId);
  if (f.vehicleId) p.vehicleId = Number(f.vehicleId);
  if (f.status) p.status = f.status;
  if (f.from) p.from = f.from;
  if (f.to) p.to = f.to;
  if (f.page > 1) p.page = f.page;
  return p;
}

export const STATUS_LABEL: Record<string, string> = {
  in_stock: "Em estoque", installed: "Instalada", removed: "Removida", warranty: "Garantia",
  replaced: "Substituída", returned: "Devolvida ao fornecedor",
};
export const EVENT_LABEL: Record<string, string> = {
  receive: "Recebimento", install: "Instalação", remove: "Remoção", return: "Retorno ao estoque",
  warranty: "Garantia", replace: "Substituição", move: "Movimentação", block: "Bloqueio",
  release: "Liberação", return_supplier: "Devolução ao fornecedor", block_lot: "Bloqueio de lote",
  release_lot: "Liberação de lote", identify: "Identificação de estoque",
};
export const ROLE_LABEL: Record<string, string> = {
  owner: "Proprietário", manager: "Gerente", technician: "Técnico", viewer: "Consulta",
};

export const isAvailable = (u: TraceUnit) => u.status === "in_stock" && !u.blocked && !u.expired;

export function allowedEvents(u: TraceUnit, canRelease: boolean): string[] {
  const t: string[] = [];
  if (isAvailable(u)) t.push("install");
  if (u.status === "installed") t.push("remove", "replace");
  if (["removed", "warranty", "replaced"].includes(u.status)) t.push("return");
  if (["in_stock", "installed", "removed"].includes(u.status)) t.push("warranty");
  if (u.status !== "installed" && u.status !== "returned") t.push("move", "return_supplier");
  if (!u.unitBlocked && u.status !== "returned") t.push("block");
  if (u.unitBlocked && canRelease) t.push("release");
  return t;
}

export function errMsg(e: unknown): string {
  const d = (e as { data?: { error?: string; message?: string } })?.data;
  return d?.error ?? d?.message ?? (e instanceof Error ? e.message : "Falha inesperada. Tente novamente.");
}

export function localToIsoOffset(local: string): string | undefined {
  if (!local) return undefined;
  const d = new Date(local);
  if (isNaN(d.getTime())) return undefined;
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? "+" : "-";
  const pad = (n: number) => String(Math.floor(Math.abs(n))).padStart(2, "0");
  return `${local.length === 16 ? local + ":00" : local}${sign}${pad(off / 60)}:${pad(off % 60)}`;
}
export function nowLocal(): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

const SHARED = ["/api/traceability", "/api/products", "service-orders", "stock", "dashboard", "products", "orders"];
export function isSharedKey(key: readonly unknown[]): boolean {
  const k = typeof key[0] === "string" ? (key[0] as string) : "";
  return SHARED.some((s) => k.includes(s));
}

/** Runs trace actions; keeps the requestId of a failed attempt so a retry of the same action is idempotent. */
export function useTraceRunner(workspaceId: string) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const mutation = useTraceAction();
  const mutateAsync = mutation.mutateAsync;
  const lock = useRef(false);
  const attempt = useRef<{ fp: string; id: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async (action: TraceActionBodyAction, payload: Record<string, unknown>): Promise<boolean> => {
      if (lock.current) return false;
      lock.current = true;
      setError(null);
      const fp = action + JSON.stringify(payload);
      if (!attempt.current || attempt.current.fp !== fp) attempt.current = { fp, id: crypto.randomUUID() };
      try {
        const res = await mutateAsync({ workspaceId, data: { action, requestId: attempt.current.id, payload } });
        attempt.current = null;
        await qc.invalidateQueries({ predicate: (q) => isSharedKey(q.queryKey) });
        toast({ title: res.message || "Registro salvo" });
        return true;
      } catch (e) {
        setError(errMsg(e));
        return false;
      } finally {
        lock.current = false;
      }
    },
    [workspaceId, mutateAsync, qc, toast],
  );
  const reset = useCallback(() => setError(null), []);
  return { run, reset, error, pending: mutation.isPending };
}
export type Runner = ReturnType<typeof useTraceRunner>;
