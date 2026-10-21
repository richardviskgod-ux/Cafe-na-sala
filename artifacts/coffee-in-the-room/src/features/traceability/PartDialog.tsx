import { useState } from "react";
import type { TracePart, TraceWorkspaceData } from "@workspace/api-client-react";
import type { Runner } from "./lib";
import { FormDialog } from "./FormDialog";
import { Field, inputCls } from "./ui";

export function PartDialog({ ws, part, runner, onClose }: { ws: TraceWorkspaceData; part: TracePart | null; runner: Runner; onClose: () => void }) {
  const [f, setF] = useState({
    productId: part ? String(part.productId) : "", name: part?.name ?? "", internalCode: part?.internalCode ?? "",
    description: part?.description ?? "", manufacturer: part?.manufacturer ?? "", brand: part?.brand ?? "",
    model: part?.model ?? "", gtin: part?.gtin ?? "", trackingMode: part?.trackingMode ?? "unit",
    price: part ? String(part.price) : "", costPrice: part ? String(part.costPrice) : "",
    requiresInmetro: part?.requiresInmetro ?? false, certificationNumber: part?.certificationNumber ?? "",
    certificationSeal: part?.certificationSeal ?? "", certificationExpiresAt: part?.certificationExpiresAt?.slice(0, 10) ?? "",
  });
  const set = (k: string, v: string | boolean) => setF((s) => ({ ...s, [k]: v }));
  const t = (k: keyof typeof f, label: string, extra?: { hint?: string; type?: string }) => (
    <Field label={label} hint={extra?.hint}>
      <input className={inputCls} type={extra?.type ?? "text"} step={extra?.type === "number" ? "0.01" : undefined} value={String(f[k])} onChange={(e) => set(k, e.target.value)} data-testid={`input-part-${k}`} />
    </Field>
  );
  const valid = f.name.trim() && f.internalCode.trim() && f.manufacturer.trim() && f.brand.trim() && f.model.trim() && f.price !== "" && f.costPrice !== "";
  const submit = async () => {
    const payload: Record<string, unknown> = {
      name: f.name.trim(), internalCode: f.internalCode.trim(), description: f.description.trim(),
      manufacturer: f.manufacturer.trim(), brand: f.brand.trim(), model: f.model.trim(),
      gtin: f.gtin.trim() || null, trackingMode: f.trackingMode, price: Number(f.price), costPrice: Number(f.costPrice),
      requiresInmetro: f.requiresInmetro,
      certificationNumber: f.certificationNumber.trim() || null, certificationSeal: f.certificationSeal.trim() || null,
      certificationExpiresAt: f.certificationExpiresAt || null,
    };
    if (part) payload.id = part.id;
    else if (f.productId) payload.productId = Number(f.productId);
    if (await runner.run(part ? "update_part" : "create_part", payload)) onClose();
  };
  return (
    <FormDialog title={part ? "Editar peça" : "Nova peça"} runner={runner} onClose={onClose} onSubmit={submit} disabled={!valid} submitLabel="Salvar peça">
      {!part && (
        <Field label="Vincular a produto existente (opcional)" hint="O vínculo não identifica automaticamente o estoque já existente; use o recebimento como estoque existente para isso.">
          <select className={inputCls} value={f.productId} onChange={(e) => set("productId", e.target.value)} data-testid="select-part-product">
            <option value="">Criar novo produto</option>
            {ws.products.map((p) => <option key={p.id} value={p.id}>{p.name} (estoque {p.stock})</option>)}
          </select>
        </Field>
      )}
      <div className="grid sm:grid-cols-2 gap-3">
        {t("name", "Nome")}{t("internalCode", "Código interno")}
        {t("manufacturer", "Fabricante")}{t("brand", "Marca")}
        {t("model", "Modelo")}
        {t("gtin", "GTIN / EAN (opcional)", { hint: "Informe o código impresso na embalagem. Não é gerado aqui e é independente da série interna." })}
        <Field label="Modo de rastreio">
          <select className={inputCls} value={f.trackingMode} onChange={(e) => set("trackingMode", e.target.value)} data-testid="select-part-tracking">
            <option value="unit">Unidade</option><option value="lot">Lote</option><option value="serial">Série do fabricante</option>
          </select>
        </Field>
        {t("price", "Preço de venda (R$)", { type: "number" })}{t("costPrice", "Custo (R$)", { type: "number" })}
      </div>
      {t("description", "Descrição")}
      <label className="flex items-center gap-2 text-sm text-white">
        <input type="checkbox" checked={f.requiresInmetro} onChange={(e) => set("requiresInmetro", e.target.checked)} data-testid="checkbox-part-inmetro" />
        Exige certificação Inmetro
      </label>
      <div className="grid sm:grid-cols-3 gap-3">
        {t("certificationNumber", "Certificação declarada")}{t("certificationSeal", "Selo declarado")}
        {t("certificationExpiresAt", "Validade declarada", { type: "date" })}
      </div>
      <p className="text-[11px] text-muted-foreground">Dados de certificação são os informados pela oficina; o sistema não os verifica junto ao Inmetro.</p>
    </FormDialog>
  );
}
