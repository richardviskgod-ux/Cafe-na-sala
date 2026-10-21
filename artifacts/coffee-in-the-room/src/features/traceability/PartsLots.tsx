import { useState } from "react";
import { Pencil, Plus, ShieldAlert, ShieldCheck } from "lucide-react";
import type { TracePart, TraceWorkspaceData } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import type { Runner } from "./lib";
import { FormDialog } from "./FormDialog";
import { Empty, Field, Panel, Pill, fmtDay, inputCls } from "./ui";

export function PartsLots({ ws, runner, onNewPart, onEditPart }: { ws: TraceWorkspaceData; runner: Runner; onNewPart: () => void; onEditPart: (p: TracePart) => void }) {
  const [target, setTarget] = useState<{ lotId: number; code: string; mode: "block_lot" | "release_lot" } | null>(null);
  const [reason, setReason] = useState("");
  const close = () => { setTarget(null); setReason(""); };
  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <Panel title={`Peças (${ws.parts.length})`} action={ws.permissions.manage && <Button size="sm" onClick={onNewPart} data-testid="button-new-part"><Plus className="w-4 h-4 mr-1" /> Nova peça</Button>}>
        {ws.parts.length === 0 ? <Empty title="Nenhuma peça cadastrada" /> : (
          <ul className="space-y-2">
            {ws.parts.map((p) => (
              <li key={p.id} className="flex items-start gap-3 rounded-xl bg-white/[0.03] border border-white/5 p-3" data-testid={`part-${p.id}`}>
                <div className="flex-1 min-w-0">
                  <p className="text-white text-sm font-medium truncate">{p.name}</p>
                  <p className="text-[11px] text-muted-foreground">{p.internalCode} · {p.manufacturer} {p.brand} {p.model}</p>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    <Pill tone="mute">{p.trackingMode}</Pill>
                    <Pill tone="info">estoque {p.stock}</Pill>
                    {p.gtin && <Pill tone="mute">GTIN {p.gtin}</Pill>}
                    {p.requiresInmetro && <Pill tone={p.certificationNumber ? "warn" : "bad"}>{p.certificationNumber ? `Cert. declarada ${p.certificationNumber}` : "Inmetro sem certificação informada"}</Pill>}
                  </div>
                </div>
                {ws.permissions.manage && <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => onEditPart(p)} aria-label="Editar peça" data-testid={`button-edit-part-${p.id}`}><Pencil className="w-4 h-4" /></Button>}
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title={`Lotes (${ws.lots.length})`}>
        {ws.lots.length === 0 ? <Empty title="Nenhum lote ainda" text="Lotes surgem a cada recebimento." /> : (
          <ul className="space-y-2">
            {ws.lots.map((l) => (
              <li key={l.id} className="rounded-xl bg-white/[0.03] border border-white/5 p-3 flex items-start gap-3" data-testid={`lot-${l.id}`}>
                <div className="flex-1 min-w-0">
                  <p className="font-mono text-sm text-primary">{l.code}</p>
                  <p className="text-[11px] text-muted-foreground">{ws.parts.find((p) => p.id === l.partId)?.name} · validade {fmtDay(l.expiresAt)}</p>
                  {l.blocked && <p className="text-xs text-red-300 mt-1">Bloqueado: {l.blockReason}{l.blockedBy ? ` (${l.blockedBy})` : ""}</p>}
                </div>
                {l.blocked
                  ? ws.permissions.release && <Button size="sm" variant="outline" className="border-emerald-400/30 text-emerald-300" onClick={() => setTarget({ lotId: l.id, code: l.code, mode: "release_lot" })} data-testid={`button-release-lot-${l.id}`}><ShieldCheck className="w-4 h-4 mr-1" /> Liberar</Button>
                  : ws.permissions.operate && <Button size="sm" variant="outline" className="border-red-400/30 text-red-300" onClick={() => setTarget({ lotId: l.id, code: l.code, mode: "block_lot" })} data-testid={`button-block-lot-${l.id}`}><ShieldAlert className="w-4 h-4 mr-1" /> Bloquear</Button>}
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {target && (
        <FormDialog title={`${target.mode === "block_lot" ? "Bloquear" : "Liberar"} lote ${target.code}`} runner={runner} onClose={close} disabled={!reason.trim()} submitLabel="Confirmar"
          onSubmit={async () => { if (await runner.run(target.mode, { lotId: target.lotId, reason: reason.trim() })) close(); }}>
          <Field label="Motivo (obrigatório)"><textarea className={inputCls + " h-20 resize-none"} value={reason} onChange={(e) => setReason(e.target.value)} data-testid="input-lot-reason" /></Field>
        </FormDialog>
      )}
    </div>
  );
}
