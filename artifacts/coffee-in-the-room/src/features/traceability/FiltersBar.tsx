import { useEffect, useState } from "react";
import { Download, ScanLine, Search, X } from "lucide-react";
import type { TraceWorkspaceData } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { emptyFilters, type Filters } from "./lib";
import { inputCls } from "./ui";

interface Props {
  ws: TraceWorkspaceData | undefined;
  filters: Filters;
  onChange: (f: Filters) => void;
  onScan: () => void;
  onExport: (kind: "units" | "events") => void;
  exporting: "units" | "events" | null;
}

export function FiltersBar({ ws, filters, onChange, onScan, onExport, exporting }: Props) {
  const [q, setQ] = useState(filters.q);
  useEffect(() => setQ(filters.q), [filters.q]);
  useEffect(() => {
    const t = setTimeout(() => { if (q !== filters.q) onChange({ ...filters, q, page: 1 }); }, 400);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: keyof Filters, v: string) => onChange({ ...filters, [k]: v, page: 1 });
  const sel = (k: keyof Filters, label: string, opts: { id: number | string; name: string }[]) => (
    <select className={inputCls} value={filters[k] as string} onChange={(e) => set(k, e.target.value)} aria-label={label} data-testid={`select-filter-${k}`}>
      <option value="">{label}</option>
      {opts.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
    </select>
  );
  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-3 text-muted-foreground" />
          <input className={inputCls + " pl-9"} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Série interna, série do fabricante, GTIN, placa, chassi, OS..." data-testid="input-trace-search" />
        </div>
        <Button variant="outline" className="border-primary/40 text-primary" onClick={onScan} data-testid="button-open-scanner">
          <ScanLine className="w-4 h-4 mr-2" /> Ler código
        </Button>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {sel("partId", "Todas as peças", (ws?.parts ?? []).map((p) => ({ id: p.id, name: p.name })))}
        {sel("lotId", "Todos os lotes", (ws?.lots ?? []).map((l) => ({ id: l.id, name: l.code })))}
        {sel("supplierId", "Todos os fornecedores", (ws?.suppliers ?? []).map((s) => ({ id: s.id, name: s.name })))}
        {sel("vehicleId", "Todos os veículos", (ws?.vehicles ?? []).map((v) => ({ id: v.id, name: `${v.plate} · ${v.model}` })))}
        <select className={inputCls} value={filters.status} onChange={(e) => set("status", e.target.value)} aria-label="Situação" data-testid="select-filter-status">
          <option value="">Qualquer situação</option>
          <option value="in_stock">Em estoque</option>
          <option value="installed">Instalada</option>
          <option value="removed">Retirada</option>
          <option value="warranty">Em garantia</option>
          <option value="replaced">Substituída</option>
          <option value="returned">Devolvida ao fornecedor</option>
          <option value="blocked">Bloqueada</option>
          <option value="expired">Validade vencida</option>
        </select>
        <input type="date" className={inputCls} value={filters.from} onChange={(e) => set("from", e.target.value)} aria-label="De" data-testid="input-filter-from" />
        <input type="date" className={inputCls} value={filters.to} onChange={(e) => set("to", e.target.value)} aria-label="Até" data-testid="input-filter-to" />
        <Button variant="ghost" className="text-muted-foreground" onClick={() => onChange(emptyFilters)} data-testid="button-clear-filters">
          <X className="w-4 h-4 mr-1" /> Limpar
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" className="border-white/10" disabled={!!exporting || !ws} onClick={() => onExport("units")} data-testid="button-export-units">
          <Download className="w-4 h-4 mr-2" /> {exporting === "units" ? "Gerando..." : "CSV de unidades"}
        </Button>
        <Button size="sm" variant="outline" className="border-white/10" disabled={!!exporting || !ws} onClick={() => onExport("events")} data-testid="button-export-events">
          <Download className="w-4 h-4 mr-2" /> {exporting === "events" ? "Gerando..." : "CSV de eventos"}
        </Button>
      </div>
    </div>
  );
}
