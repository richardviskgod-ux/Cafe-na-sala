import { useState } from "react";
import type { TraceWorkspaceData } from "@workspace/api-client-react";
import type { Runner } from "./lib";
import { FormDialog } from "./FormDialog";
import { Field, inputCls } from "./ui";

export function ReceiveDialog({ ws, runner, onClose }: { ws: TraceWorkspaceData; runner: Runner; onClose: () => void }) {
  const [f, setF] = useState({ partId: "", source: "purchase", quantity: "1", lotCode: "", expiresAt: "", invoiceId: "", serials: "", location: "" });
  const s = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const part = ws.parts.find((p) => String(p.id) === f.partId);
  const qty = Number(f.quantity);
  const serials = f.serials.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);
  const dup = new Set(serials).size !== serials.length;
  const serialOk = serials.length === 0 || (serials.length === qty && !dup);
  const lotNeeded = part?.trackingMode === "lot";
  const valid = part && Number.isInteger(qty) && qty >= 1 && qty <= 500 && f.location.trim() && serialOk &&
    (!lotNeeded || f.lotCode.trim()) && (f.source !== "purchase" || f.invoiceId);
  const submit = async () => {
    const p: Record<string, unknown> = { partId: Number(f.partId), source: f.source, quantity: qty, location: f.location.trim() };
    if (f.lotCode.trim()) p.lotCode = f.lotCode.trim();
    if (f.expiresAt) p.expiresAt = f.expiresAt;
    if (f.source === "purchase") p.invoiceId = Number(f.invoiceId);
    if (serials.length) p.manufacturerSerials = serials;
    if (await runner.run("receive", p)) onClose();
  };
  return (
    <FormDialog title="Receber peças" description="Cada unidade recebe um número de série interno gerado pelo sistema, independente do GTIN." runner={runner} onClose={onClose} onSubmit={submit} disabled={!valid} submitLabel="Gerar unidades">
      <Field label="Peça">
        <select className={inputCls} value={f.partId} onChange={s("partId")} data-testid="select-receive-part">
          <option value="">Selecione</option>{ws.parts.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.internalCode}</option>)}
        </select>
      </Field>
      <Field label="Origem">
        <select className={inputCls} value={f.source} onChange={s("source")} data-testid="select-receive-source">
          <option value="purchase">Compra com nota fiscal (soma ao estoque)</option>
          <option value="existing_stock">Identificar estoque já existente (não soma ao estoque)</option>
        </select>
      </Field>
      <p className="text-xs text-muted-foreground rounded-lg bg-primary/10 border border-primary/20 px-3 py-2">
        {f.source === "purchase"
          ? "A compra exige nota de entrada e aumenta o saldo do produto."
          : "Use para etiquetar peças que já constam no estoque e ainda não têm rastreio. O saldo do produto não muda."}
      </p>
      {f.source === "purchase" && (
        <Field label="Nota de entrada" hint={ws.invoices.length === 0 ? "Cadastre uma nota na aba Cadastros." : undefined}>
          <select className={inputCls} value={f.invoiceId} onChange={s("invoiceId")} data-testid="select-receive-invoice">
            <option value="">Selecione</option>
            {ws.invoices.map((i) => <option key={i.id} value={i.id}>{i.number}/{i.series} · {ws.suppliers.find((x) => x.id === i.supplierId)?.name ?? ""}</option>)}
          </select>
        </Field>
      )}
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Quantidade (1 a 500)"><input type="number" min={1} max={500} className={inputCls} value={f.quantity} onChange={s("quantity")} data-testid="input-receive-qty" /></Field>
        <Field label="Local de armazenagem"><input className={inputCls} value={f.location} onChange={s("location")} data-testid="input-receive-location" /></Field>
        <Field label={lotNeeded ? "Código do lote (obrigatório)" : "Código do lote"}><input className={inputCls} value={f.lotCode} onChange={s("lotCode")} data-testid="input-receive-lot" /></Field>
        <Field label="Validade"><input type="date" className={inputCls} value={f.expiresAt} onChange={s("expiresAt")} /></Field>
      </div>
      <Field label="Séries do fabricante (opcional)" hint={serials.length ? `${serials.length} informada(s)${dup ? " — há duplicadas" : serials.length !== qty ? ` — deve ser igual à quantidade (${qty})` : ""}` : "Uma por linha. Se informar, a contagem deve ser igual à quantidade. Duplicadas são rejeitadas."}>
        <textarea className={inputCls + " h-20 resize-none font-mono"} value={f.serials} onChange={s("serials")} data-testid="input-receive-serials" />
      </Field>
    </FormDialog>
  );
}
