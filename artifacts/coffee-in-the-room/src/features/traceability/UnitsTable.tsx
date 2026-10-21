import { ChevronLeft, ChevronRight } from "lucide-react";
import type { TraceUnit } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Empty, UnitPills, fmtDay } from "./ui";

interface Props {
  units: TraceUnit[]; total: number; page: number; pageSize: number;
  onOpen: (u: TraceUnit) => void; onPage: (p: number) => void; hasFilters: boolean;
}

export function UnitsTable({ units, total, page, pageSize, onOpen, onPage, hasFilters }: Props) {
  if (units.length === 0)
    return <Empty title={hasFilters ? "Nenhuma unidade para esses filtros" : "Nenhuma unidade rastreada ainda"} text={hasFilters ? "Ajuste ou limpe os filtros." : "Registre um recebimento para gerar o número de série interno de cada peça."} />;
  const pages = Math.max(1, Math.ceil(total / (pageSize || 50)));
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-xl border border-white/5">
        <table className="w-full text-sm min-w-[860px]">
          <thead className="text-[11px] uppercase tracking-wider text-muted-foreground bg-white/[0.03]">
            <tr>
              {["Série interna", "Peça", "Lote", "Situação", "Veículo", "OS", "Local", "Entrada"].map((h) => <th key={h} className="text-left font-medium px-3 py-2">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {units.map((u) => (
              <tr key={u.id} onClick={() => onOpen(u)} className="border-t border-white/5 hover:bg-primary/5 cursor-pointer" data-testid={`row-unit-${u.id}`}>
                <td className="px-3 py-2.5 font-mono text-xs text-primary">{u.internalSerial}</td>
                <td className="px-3 py-2.5"><p className="text-white">{u.partName}</p><p className="text-[11px] text-muted-foreground">{u.internalCode}</p></td>
                <td className="px-3 py-2.5 font-mono text-xs">{u.lotCode}</td>
                <td className="px-3 py-2.5"><UnitPills u={u} /></td>
                <td className="px-3 py-2.5 text-xs">{u.plate ? <><span className="text-white font-mono">{u.plate}</span><br /><span className="text-muted-foreground">{u.clientName}</span></> : "-"}</td>
                <td className="px-3 py-2.5 text-xs font-mono">{u.orderNumber ?? "-"}</td>
                <td className="px-3 py-2.5 text-xs">{u.location}</td>
                <td className="px-3 py-2.5 text-xs">{fmtDay(u.receivedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span data-testid="text-units-total">{total} unidade(s) · página {page} de {pages}</span>
        <div className="flex gap-2">
          <Button size="icon" variant="outline" className="h-8 w-8 border-white/10" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Página anterior" data-testid="button-page-prev"><ChevronLeft className="w-4 h-4" /></Button>
          <Button size="icon" variant="outline" className="h-8 w-8 border-white/10" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Próxima página" data-testid="button-page-next"><ChevronRight className="w-4 h-4" /></Button>
        </div>
      </div>
    </div>
  );
}
