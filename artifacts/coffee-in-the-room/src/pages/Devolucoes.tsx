import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { DashboardLayout } from "./DashboardLayout";
import { PDVReturnDialog } from "@/features/products/PDVReturnDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatCurrency } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
type Operation = { id: number; saleId: number | null; clientName: string; productName: string; quantity: number; amount: number; status: string; reason: string; resolution: string; createdAt: string; cashEntryId?: number; replacementSaleId?: number };
export default function Devolucoes() {
  const [open, setOpen] = useState(false), [search, setSearch] = useState("");
  const query = useQuery<Operation[]>({ queryKey: ["returns"], refetchInterval: 30000, queryFn: async () => {
    const response = await customFetch(`${BASE}/api/returns`, { responseType: "response", credentials: "include" });
    if (!response.ok) throw new Error("Não foi possível consultar as devoluções");
    return response.json();
  } });
  const operations = (query.data ?? []).filter(r => !search || `${r.id} ${r.saleId} ${r.clientName} ${r.productName}`.toLowerCase().includes(search.toLowerCase()));
  function exportCsv() {
    const rows = [["Operação", "Venda", "Cliente", "Produto", "Quantidade", "Valor", "Estado", "Motivo", "Resolução", "Data"],
      ...operations.map(r => [r.id, r.saleId ?? "", r.clientName, r.productName, r.quantity, r.amount.toFixed(2), r.status, r.reason, r.resolution, r.createdAt])];
    const blob = new Blob(["\ufeff" + rows.map(row => row.map(v => `"${String(v).replace(/^[=+@-]/, "'$&").replaceAll('"', '""')}"`).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob), a = document.createElement("a"); a.href = url; a.download = "devolucoes.csv"; a.click(); URL.revokeObjectURL(url);
  }
  return <DashboardLayout>
    <div className="space-y-5 pb-32">
      <div className="flex flex-wrap justify-between gap-3">
        <div><h1 className="text-2xl font-bold">Devoluções e Trocas</h1><p className="text-sm text-muted-foreground">Operações vinculadas à venda original, ao estoque e ao caixa.</p></div>
        <div className="flex gap-2"><Button variant="outline" disabled={!query.data || query.isError} onClick={exportCsv}>Exportar CSV</Button><Button onClick={() => setOpen(true)}>Nova Devolução / Troca</Button></div>
      </div>
      <Input aria-label="Pesquisar devoluções" placeholder="Número da operação, venda, cliente ou produto" value={search} onChange={e => setSearch(e.target.value)} />
      <p className="text-sm text-muted-foreground">Somente operações “Efetivada” possuem a integração nova de caixa e estoque. Solicitações antigas são preservadas e precisam de conferência; seu estado anterior não comprova movimentação financeira.</p>
      {query.isPending ? <p role="status">Carregando...</p> : query.isError ? <p role="alert">{query.error.message} <button onClick={() => query.refetch()} className="underline">Tentar novamente</button></p> : operations.length === 0 ? <p>Nenhum registro encontrado.</p> : operations.map(r =>
        <article key={r.id} className="space-y-2 rounded-xl border border-white/10 bg-black/20 p-4">
          <div className="flex flex-wrap justify-between gap-2"><h2 className="font-semibold">#{r.id} · {r.productName}</h2><span className={r.status === "completed" && r.cashEntryId ? "text-emerald-400" : "text-amber-400"}>{r.status === "completed" && r.cashEntryId ? "Efetivada" : `Solicitação legada — ${r.status}`}</span></div>
          <p className="text-sm">Venda #{r.saleId ?? "não vinculada"} · {r.clientName} · {r.quantity} unidade(s) · {formatCurrency(r.amount)}</p>
          <p className="text-sm text-muted-foreground">{r.reason} · {r.resolution}</p>
          {r.replacementSaleId && <p className="text-sm">Venda de substituição #{r.replacementSaleId}</p>}
          <p className="text-xs text-muted-foreground">{new Date(r.createdAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</p>
        </article>)}
    </div>
    <PDVReturnDialog key={open ? "open" : "closed"} open={open} onOpenChange={setOpen} />
  </DashboardLayout>;
}
