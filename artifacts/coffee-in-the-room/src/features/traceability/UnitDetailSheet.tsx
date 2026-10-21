import { useEffect } from "react";
import { getGetTraceUnitQueryKey, useGetTraceUnit, type TraceWorkspaceData } from "@workspace/api-client-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { EVENT_LABEL, STATUS_LABEL, type Runner } from "./lib";
import { UnitEventForm } from "./UnitEventForm";
import { UnitQr } from "./UnitQr";
import { ErrorNote, Panel, UnitPills, fmtDateTime, fmtDay } from "./ui";

const KEY_LABEL: Record<string, string> = {
  orderNumber: "OS", clientName: "Cliente", plate: "Placa", vin: "Chassi", vehicleModel: "Veículo",
  technicianName: "Técnico", status: "Situação", location: "Local", blocked: "Bloqueada", blockReason: "Motivo do bloqueio",
  lotCode: "Lote", internalSerial: "Série interna", invoiceNumber: "Nota", supplierName: "Fornecedor",
};
const scalar = (v: unknown) => (typeof v === "boolean" ? (v ? "sim" : "não") : String(v));
function flat(o: Record<string, unknown>): string {
  return Object.entries(o)
    .filter(([, v]) => v != null && v !== "" && typeof v !== "object")
    .map(([k, v]) => `${KEY_LABEL[k] ?? k}: ${k === "status" ? (STATUS_LABEL[String(v)] ?? scalar(v)) : scalar(v)}`)
    .join(" · ");
}
function detailLines(d: Record<string, unknown>): string[] {
  const out: string[] = [];
  const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
  const inst = obj(d.installation);
  if (inst) out.push(`Instalação: ${flat(inst)}`);
  const before = obj(d.before), after = obj(d.after);
  if (before) out.push(`Antes: ${flat(before)}`);
  if (after) out.push(`Depois: ${flat(after)}`);
  const rest: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(d)) if (!["installation", "before", "after"].includes(k)) rest[k] = v;
  const r = flat(rest);
  if (r) out.push(r);
  for (const [k, v] of Object.entries(rest)) {
    const o = obj(v);
    if (o) out.push(`${KEY_LABEL[k] ?? k}: ${flat(o)}`);
  }
  return out.filter((l) => !l.endsWith(": "));
}

interface Props { ws: TraceWorkspaceData; unitId: number | null; runner: Runner; onClose: () => void }

export function UnitDetailSheet({ ws, unitId, runner, onClose }: Props) {
  const id = unitId ?? 0;
  const q = useGetTraceUnit(ws.workspaceId, id, {
    query: { enabled: !!unitId, queryKey: getGetTraceUnitQueryKey(ws.workspaceId, id), refetchInterval: 30000, refetchOnWindowFocus: true },
  });
  useEffect(() => { runner.reset(); }, [unitId]); // eslint-disable-line react-hooks/exhaustive-deps
  const u = q.data?.unit;
  const rows: [string, string | null | undefined][] = u
    ? [
        ["Peça", `${u.partName} (${u.internalCode})`], ["Lote", u.lotCode], ["GTIN", u.gtin],
        ["Série do fabricante", u.manufacturerSerial], ["Fornecedor", u.supplierName], ["Nota fiscal", u.invoiceNumber],
        ["Validade", u.expiresAt ? fmtDay(u.expiresAt) : null], ["Local", u.location],
        ["Veículo", u.vehicleModel], ["Placa", u.plate], ["Chassi (VIN)", u.vin], ["Cliente", u.clientName],
        ["Ordem de serviço", u.orderNumber], ["Técnico", u.technicianName], ["Recebida em", fmtDateTime(u.receivedAt)],
      ]
    : [];
  return (
    <Sheet open={!!unitId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="bg-[#160a26] border-white/10 w-full sm:max-w-xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="text-white font-mono text-base">{u?.internalSerial ?? "Unidade"}</SheetTitle>
          <SheetDescription>Histórico completo e ações desta peça.</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 mt-4">
          {q.isLoading && <Skeleton className="h-64 w-full" />}
          {q.isError && <ErrorNote message="Não foi possível carregar a unidade." onRetry={() => q.refetch()} />}
          {u && (
            <>
              <UnitPills u={u} />
              {(u.unitBlocked || u.lotBlocked) && u.blockReason && (
                <p className="text-xs text-red-200 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">
                  {u.lotBlocked ? "Lote" : "Unidade"} bloqueado: {u.blockReason}
                </p>
              )}
              <UnitQr serial={u.internalSerial} />
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                {rows.filter(([, v]) => v).map(([k, v]) => (
                  <div key={k} className="min-w-0"><dt className="text-[11px] text-muted-foreground">{k}</dt><dd className="text-white break-words">{v}</dd></div>
                ))}
              </dl>
              <Panel title="Ações">
                <UnitEventForm key={u.id + u.status} unit={u} ws={ws} runner={runner} onDone={() => q.refetch()} />
              </Panel>
              <Panel title={`Histórico (${q.data?.events.length ?? 0})`}>
                <ol className="space-y-3 border-l border-primary/30 ml-1">
                  {q.data?.events.map((e) => {
                    const lines = detailLines(e.details ?? {});
                    return (
                      <li key={e.id} className="pl-4 relative" data-testid={`event-${e.id}`}>
                        <span className="absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full bg-primary" />
                        <p className="text-sm text-white font-medium">{EVENT_LABEL[e.type] ?? e.type}</p>
                        <p className="text-xs text-muted-foreground">{fmtDateTime(e.happenedAt)} · {e.actorName}</p>
                        <p className="text-xs text-white/80 mt-0.5">{e.reason}</p>
                        {lines.map((l, i) => <p key={i} className="text-[11px] text-muted-foreground mt-0.5 break-words">{l}</p>)}
                      </li>
                    );
                  })}
                </ol>
                <p className="text-[11px] text-muted-foreground mt-3">O histórico é permanente; não há exclusão de registros.</p>
              </Panel>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
