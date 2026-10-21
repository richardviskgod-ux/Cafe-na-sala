import { useState } from "react";
import { Link } from "wouter";
import type { TraceWorkspaceData } from "@workspace/api-client-react";
import type { Runner } from "./lib";
import { FormDialog } from "./FormDialog";
import { Field, inputCls } from "./ui";

interface P { ws: TraceWorkspaceData; runner: Runner; onClose: () => void }

export function SupplierDialog({ runner, onClose }: P) {
  const [f, setF] = useState({ name: "", cnpj: "", email: "", phone: "" });
  const s = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const submit = async () => {
    const p: Record<string, unknown> = { name: f.name.trim() };
    if (f.cnpj.trim()) p.cnpj = f.cnpj.trim();
    if (f.email.trim()) p.email = f.email.trim();
    if (f.phone.trim()) p.phone = f.phone.trim();
    if (await runner.run("create_supplier", p)) onClose();
  };
  return (
    <FormDialog title="Novo fornecedor" runner={runner} onClose={onClose} onSubmit={submit} disabled={!f.name.trim()} submitLabel="Salvar fornecedor">
      <Field label="Razão social"><input className={inputCls} value={f.name} onChange={s("name")} data-testid="input-supplier-name" /></Field>
      <div className="grid sm:grid-cols-3 gap-3">
        <Field label="CNPJ"><input className={inputCls} value={f.cnpj} onChange={s("cnpj")} /></Field>
        <Field label="E-mail"><input type="email" className={inputCls} value={f.email} onChange={s("email")} /></Field>
        <Field label="Telefone"><input className={inputCls} value={f.phone} onChange={s("phone")} /></Field>
      </div>
    </FormDialog>
  );
}

export function InvoiceDialog({ ws, runner, onClose }: P) {
  const [f, setF] = useState({ supplierId: "", number: "", series: "", accessKey: "", issuedAt: "", total: "", notes: "" });
  const s = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const keyOk = !f.accessKey || /^\d{44}$/.test(f.accessKey);
  const valid = f.supplierId && f.number.trim() && f.series.trim() && f.issuedAt && f.total !== "" && keyOk;
  const submit = async () => {
    const p: Record<string, unknown> = {
      supplierId: Number(f.supplierId), number: f.number.trim(), series: f.series.trim(),
      accessKey: f.accessKey || null, issuedAt: f.issuedAt, total: Number(f.total),
    };
    if (f.notes.trim()) p.notes = f.notes.trim();
    if (await runner.run("create_invoice", p)) onClose();
  };
  return (
    <FormDialog title="Nova nota de entrada" description="Metadados fiscais de entrada. Não há validação junto à SEFAZ." runner={runner} onClose={onClose} onSubmit={submit} disabled={!valid} submitLabel="Salvar nota">
      <Field label="Fornecedor" hint={ws.suppliers.length === 0 ? "Cadastre um fornecedor primeiro." : undefined}>
        <select className={inputCls} value={f.supplierId} onChange={s("supplierId")} data-testid="select-invoice-supplier">
          <option value="">Selecione</option>{ws.suppliers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </Field>
      <div className="grid sm:grid-cols-3 gap-3">
        <Field label="Número"><input className={inputCls} value={f.number} onChange={s("number")} data-testid="input-invoice-number" /></Field>
        <Field label="Série"><input className={inputCls} value={f.series} onChange={s("series")} /></Field>
        <Field label="Emissão"><input type="date" className={inputCls} value={f.issuedAt} onChange={s("issuedAt")} /></Field>
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Valor total (R$)"><input type="number" step="0.01" className={inputCls} value={f.total} onChange={s("total")} /></Field>
        <Field label="Chave de acesso (44 dígitos, opcional)" hint={keyOk ? undefined : "Deve ter exatamente 44 dígitos."}>
          <input inputMode="numeric" maxLength={44} className={inputCls} value={f.accessKey} onChange={s("accessKey")} />
        </Field>
      </div>
      <Field label="Observações"><textarea className={inputCls + " h-16 resize-none"} value={f.notes} onChange={s("notes")} /></Field>
    </FormDialog>
  );
}

export function VehicleDialog({ ws, runner, onClose }: P) {
  const [f, setF] = useState({ clientId: "", model: "", plate: "", vin: "" });
  const valid = f.clientId && f.model.trim() && f.plate.trim() && f.vin.trim().length === 17;
  const submit = async () => {
    if (await runner.run("create_vehicle", { clientId: Number(f.clientId), model: f.model.trim(), plate: f.plate.trim().toUpperCase(), vin: f.vin.trim().toUpperCase() })) onClose();
  };
  return (
    <FormDialog title="Novo veículo" description="Placa e chassi ficam somente neste sistema." runner={runner} onClose={onClose} onSubmit={submit} disabled={!valid} submitLabel="Salvar veículo">
      <Field label="Cliente">
        <select className={inputCls} value={f.clientId} onChange={(e) => setF({ ...f, clientId: e.target.value })} data-testid="select-vehicle-client">
          <option value="">Selecione</option>{ws.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        {ws.clients.length === 0 && <span className="text-xs text-amber-300 mt-1 block">Nenhum cliente. <Link href="/clients" className="underline">Cadastrar clientes</Link></span>}
      </Field>
      <div className="grid sm:grid-cols-3 gap-3">
        <Field label="Modelo"><input className={inputCls} value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })} /></Field>
        <Field label="Placa"><input className={inputCls + " uppercase"} value={f.plate} onChange={(e) => setF({ ...f, plate: e.target.value })} /></Field>
        <Field label="Chassi (17)" hint={`${f.vin.trim().length}/17`}><input maxLength={17} className={inputCls + " uppercase"} value={f.vin} onChange={(e) => setF({ ...f, vin: e.target.value })} /></Field>
      </div>
    </FormDialog>
  );
}
