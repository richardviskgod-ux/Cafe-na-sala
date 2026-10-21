import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useListSales, useListClients, useListProducts } from "@workspace/api-client-react";
import { RotateCcw, Plus, Trash2, AlertTriangle, Check, Download } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Return {
  id: number; saleId?: number; clientName: string; productName: string;
  quantity: number; amount: number; reason: string; resolution: string;
  status: string; createdAt: string;
}

const REASONS = ["Produto defeituoso", "Produto errado", "Produto danificado no transporte", "Desistência do cliente", "Produto não conforme", "Outro"];
const RESOLUTIONS = ["Troca de produto", "Reembolso total", "Reembolso parcial", "Crédito na conta", "Reparo do produto", "Outro"];
const STATUS_CFG = {
  pending: { label: "Pendente", color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20" },
  approved: { label: "Aprovada", color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
  rejected: { label: "Rejeitada", color: "text-red-400", bg: "bg-red-400/10 border-red-400/20" },
  resolved: { label: "Resolvida", color: "text-blue-400", bg: "bg-blue-400/10 border-blue-400/20" },
};

const emptyForm = { saleId: "", clientName: "", productName: "", quantity: "1", amount: "", reason: REASONS[0], resolution: RESOLUTIONS[0], status: "pending", notes: "" };

export default function Devolucoes() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [filter, setFilter] = useState<"all" | "pending" | "approved" | "resolved">("all");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: sales = [] } = useListSales();
  const { data: clients = [] } = useListClients();
  const { data: products = [] } = useListProducts();
  const { data: returns = [] } = useQuery<Return[]>({
    queryKey: ["returns"], queryFn: () => apiFetch("/api/returns"), retry: false, initialData: [],
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/returns", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["returns"] }); toast({ title: "Devolução registrada!" }); setOpen(false); setForm(emptyForm); },
    onError: () => toast({ title: "Erro ao registrar devolução", variant: "destructive" }),
  });

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) => apiFetch(`/api/returns/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["returns"] }),
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/returns/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["returns"] }),
  });

  const filtered = useMemo(() => (returns as Return[]).filter(r => filter === "all" || r.status === filter)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()), [returns, filter]);

  const totalAmount = (returns as Return[]).filter(r => r.status === "approved" || r.status === "resolved").reduce((a, r) => a + r.amount, 0);
  const pending = (returns as Return[]).filter(r => r.status === "pending").length;

  function exportCSV() {
    const rows = [["Cliente", "Produto", "Qtd", "Valor", "Motivo", "Resolução", "Status", "Data"],
      ...filtered.map(r => [r.clientName, r.productName, r.quantity, r.amount.toFixed(2), r.reason, r.resolution, r.status, new Date(r.createdAt).toLocaleDateString("pt-BR")])];
    const blob = new Blob([rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "devolucoes.csv"; a.click();
  }

  // When sale selected, auto-fill
  function onSaleSelect(saleId: string) {
    const sale = (sales as any[]).find(s => s.id.toString() === saleId);
    if (sale) {
      setForm(f => ({ ...f, saleId, clientName: sale.clientName || "", productName: sale.productName, amount: sale.totalValue?.toString() || "" }));
    } else {
      setForm(f => ({ ...f, saleId }));
    }
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <RotateCcw className="w-8 h-8 text-orange-400" /> Devoluções & Trocas
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Gerencie solicitações de devolução e troca de produtos</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="border-white/10 text-muted-foreground" onClick={exportCSV}><Download className="w-4 h-4 mr-2" /> CSV</Button>
            <Button onClick={() => setOpen(true)} className="bg-orange-600 hover:bg-orange-700"><Plus className="w-4 h-4 mr-2" /> Nova Devolução</Button>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Total Devoluções", value: (returns as Return[]).length, color: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/20" },
            { label: "Pendentes", value: pending, color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20" },
            { label: "Valor Total", value: formatCurrency(totalAmount), color: "text-red-400", bg: "bg-red-400/10 border-red-400/20" },
            { label: "Resolvidas", value: (returns as Return[]).filter(r => r.status === "resolved").length, color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
          ].map(k => (
            <Card key={k.label} className={`border ${k.bg}`}>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{k.label}</p>
                <p className={cn("text-xl font-bold", k.color)}>{k.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Alert for pending */}
        {pending > 0 && (
          <div className="flex items-center gap-3 p-3 bg-yellow-500/10 border border-yellow-500/30 rounded-xl">
            <AlertTriangle className="w-5 h-5 text-yellow-400 shrink-0" />
            <p className="text-yellow-400 text-sm">{pending} devolução(ões) aguardando análise</p>
            <Button size="sm" className="ml-auto bg-yellow-600 hover:bg-yellow-700 text-xs h-7" onClick={() => setFilter("pending")}>Ver Pendentes</Button>
          </div>
        )}

        {/* Filters */}
        <div className="flex gap-2">
          {[["all", "Todas"], ["pending", "Pendentes"], ["approved", "Aprovadas"], ["resolved", "Resolvidas"]].map(([k, v]) => (
            <Button key={k} size="sm" variant={filter === k ? "default" : "outline"}
              className={filter !== k ? "border-white/10 text-muted-foreground" : ""}
              onClick={() => setFilter(k as any)}>{v}</Button>
          ))}
        </div>

        {/* Returns list */}
        <div className="space-y-3">
          {filtered.length === 0 ? (
            <Card className="bg-black/20 border-white/5">
              <CardContent className="py-12 text-center text-muted-foreground">
                <RotateCcw className="w-12 h-12 mx-auto mb-3 opacity-20" />
                <p>Nenhuma devolução {filter !== "all" ? `com status "${STATUS_CFG[filter as keyof typeof STATUS_CFG]?.label}"` : "registrada"}.</p>
              </CardContent>
            </Card>
          ) : (
            filtered.map(r => {
              const cfg = STATUS_CFG[r.status as keyof typeof STATUS_CFG] || STATUS_CFG.pending;
              return (
                <Card key={r.id} className={cn("border", cfg.bg)}>
                  <CardContent className="p-4">
                    <div className="flex items-start gap-4 flex-wrap">
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-white font-semibold">{r.clientName}</p>
                          <span className={cn("text-xs px-1.5 py-0.5 rounded-full border", cfg.bg, cfg.color)}>{cfg.label}</span>
                          {r.saleId && <span className="text-xs text-muted-foreground">Venda #{r.saleId}</span>}
                        </div>
                        <p className="text-sm text-muted-foreground">{r.productName} · {r.quantity} un. · <span className="text-red-400 font-bold">{formatCurrency(r.amount)}</span></p>
                        <p className="text-xs text-muted-foreground"><span className="text-white">Motivo:</span> {r.reason}</p>
                        <p className="text-xs text-muted-foreground"><span className="text-white">Resolução:</span> {r.resolution}</p>
                        <p className="text-xs text-muted-foreground">{new Date(r.createdAt).toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" })}</p>
                      </div>
                      <div className="flex flex-col gap-1.5 shrink-0">
                        {r.status === "pending" && (
                          <>
                            <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-xs h-7" onClick={() => updateStatus.mutate({ id: r.id, status: "approved" })}>
                              <Check className="w-3 h-3 mr-1" /> Aprovar
                            </Button>
                            <Button size="sm" variant="outline" className="border-red-500/30 text-red-400 text-xs h-7 hover:bg-red-500/10" onClick={() => updateStatus.mutate({ id: r.id, status: "rejected" })}>
                              Rejeitar
                            </Button>
                          </>
                        )}
                        {r.status === "approved" && (
                          <Button size="sm" className="bg-blue-600 hover:bg-blue-700 text-xs h-7" onClick={() => updateStatus.mutate({ id: r.id, status: "resolved" })}>
                            <Check className="w-3 h-3 mr-1" /> Resolver
                          </Button>
                        )}
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-red-400" onClick={() => remove.mutate(r.id)}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <RotateCcw className="w-5 h-5 text-orange-400" /> Nova Devolução / Troca
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Venda Relacionada (opcional)</label>
              <select value={form.saleId} onChange={e => onSaleSelect(e.target.value)}
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                <option value="">Selecionar venda...</option>
                {(sales as any[]).slice(0, 50).map(s => <option key={s.id} value={s.id}>#{s.id} — {s.productName} ({s.clientName || "sem cliente"})</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Cliente *</label>
                <Input value={form.clientName} onChange={e => setForm(f => ({ ...f, clientName: e.target.value }))}
                  placeholder="Nome do cliente..." className="bg-black/30 border-white/10 text-white" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Produto *</label>
                <Input value={form.productName} onChange={e => setForm(f => ({ ...f, productName: e.target.value }))}
                  placeholder="Nome do produto..." className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Quantidade</label>
                <Input type="number" value={form.quantity} onChange={e => setForm(f => ({ ...f, quantity: e.target.value }))}
                  className="bg-black/30 border-white/10 text-white" min="1" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Valor (R$)</label>
                <Input type="number" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))}
                  placeholder="0,00" className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Motivo *</label>
              <select value={form.reason} onChange={e => setForm(f => ({ ...f, reason: e.target.value }))}
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                {REASONS.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Resolução Proposta *</label>
              <select value={form.resolution} onChange={e => setForm(f => ({ ...f, resolution: e.target.value }))}
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                {RESOLUTIONS.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => { setOpen(false); setForm(emptyForm); }}>Cancelar</Button>
              <Button className="flex-1 bg-orange-600 hover:bg-orange-700"
                disabled={!form.clientName || !form.productName}
                onClick={() => create.mutate({ ...form, quantity: parseInt(form.quantity), amount: parseFloat(form.amount) || 0, saleId: form.saleId ? parseInt(form.saleId) : null })}>
                Registrar Devolução
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
