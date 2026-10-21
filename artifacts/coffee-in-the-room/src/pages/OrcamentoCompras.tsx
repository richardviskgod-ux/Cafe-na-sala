import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ShoppingCart, Plus, Trash2, Pencil, CheckCircle, Clock, Download, Send, Package } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface PurchaseOrder {
  id: number; supplier: string; items: string; totalAmount: number;
  status: string; orderDate: string; expectedDate?: string; notes?: string; createdAt: string;
}

interface POItem { name: string; qty: number; unit: string; unitCost: number }

const STATUS_CFG: Record<string, { label: string; color: string; bg: string }> = {
  draft: { label: "Rascunho", color: "text-muted-foreground", bg: "bg-white/5 border-white/10" },
  sent: { label: "Enviado", color: "text-blue-400", bg: "bg-blue-400/10 border-blue-400/20" },
  confirmed: { label: "Confirmado", color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20" },
  received: { label: "Recebido", color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
  cancelled: { label: "Cancelado", color: "text-red-400", bg: "bg-red-400/10 border-red-400/20" },
};

const emptyForm = { supplier: "", items: "[]", totalAmount: "", status: "draft", orderDate: "", expectedDate: "", notes: "" };
const emptyItem = { name: "", qty: 1, unit: "un", unitCost: 0 };

export default function OrcamentoCompras() {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<PurchaseOrder | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [poItems, setPoItems] = useState<POItem[]>([{ ...emptyItem }]);
  const [filter, setFilter] = useState("all");
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const today = new Date().toISOString().substring(0, 10);

  const { data: orders = [] } = useQuery<PurchaseOrder[]>({
    queryKey: ["purchase-orders"], queryFn: () => apiFetch("/api/purchase-orders"), retry: false, initialData: [],
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/purchase-orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["purchase-orders"] }); toast({ title: "Pedido criado!" }); setOpen(false); resetForm(); },
    onError: () => toast({ title: "Erro ao criar pedido", variant: "destructive" }),
  });

  const save = useMutation({
    mutationFn: (data: any) => apiFetch(`/api/purchase-orders/${editing!.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["purchase-orders"] }); toast({ title: "Pedido atualizado!" }); setOpen(false); setEditing(null); resetForm(); },
  });

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: any) => apiFetch(`/api/purchase-orders/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["purchase-orders"] }),
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/purchase-orders/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["purchase-orders"] }),
  });

  function resetForm() { setForm(emptyForm); setPoItems([{ ...emptyItem }]); }

  function openCreate() { setEditing(null); resetForm(); setForm(f => ({ ...f, orderDate: today })); setOpen(true); }
  function openEdit(o: PurchaseOrder) {
    setEditing(o);
    let items: POItem[] = [];
    try { items = JSON.parse(o.items); } catch {}
    setPoItems(items.length > 0 ? items : [{ ...emptyItem }]);
    setForm({ supplier: o.supplier, items: o.items, totalAmount: o.totalAmount.toString(), status: o.status, orderDate: o.orderDate, expectedDate: o.expectedDate || "", notes: o.notes || "" });
    setOpen(true);
  }

  const total = useMemo(() => poItems.reduce((a, i) => a + i.qty * i.unitCost, 0), [poItems]);

  const filtered = useMemo(() => (orders as PurchaseOrder[]).filter(o => filter === "all" || o.status === filter)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [orders, filter]);

  const stats = useMemo(() => ({
    total: (orders as PurchaseOrder[]).length,
    pending: (orders as PurchaseOrder[]).filter(o => ["sent", "confirmed"].includes(o.status)).length,
    totalValue: (orders as PurchaseOrder[]).filter(o => o.status !== "cancelled").reduce((a, o) => a + o.totalAmount, 0),
    received: (orders as PurchaseOrder[]).filter(o => o.status === "received").length,
  }), [orders]);

  function exportCSV() {
    const rows = [["Fornecedor", "Status", "Total", "Data Pedido", "Previsão"],
      ...filtered.map(o => [o.supplier, STATUS_CFG[o.status]?.label, o.totalAmount.toFixed(2), o.orderDate, o.expectedDate || ""])];
    const blob = new Blob([rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "pedidos-compra.csv"; a.click();
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <ShoppingCart className="w-8 h-8 text-pink-400" /> Orçamentos e Compras
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Gerencie pedidos de compra e fornecedores</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="border-white/10 text-muted-foreground" onClick={exportCSV}><Download className="w-4 h-4 mr-2" /> CSV</Button>
            <Button onClick={openCreate} className="bg-pink-600 hover:bg-pink-700"><Plus className="w-4 h-4 mr-2" /> Novo Pedido</Button>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Total Pedidos", value: stats.total, color: "text-pink-400", bg: "bg-pink-400/10 border-pink-400/20" },
            { label: "Em Aberto", value: stats.pending, color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20" },
            { label: "Recebidos", value: stats.received, color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
            { label: "Valor Total", value: formatCurrency(stats.totalValue), color: "text-blue-400", bg: "bg-blue-400/10 border-blue-400/20" },
          ].map(k => (
            <Card key={k.label} className={`border ${k.bg}`}>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{k.label}</p>
                <p className={cn("text-xl font-bold", k.color)}>{k.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Filters */}
        <div className="flex gap-2 flex-wrap">
          {[["all", "Todos"], ...Object.entries(STATUS_CFG).map(([k, v]) => [k, v.label])].map(([k, v]) => (
            <Button key={k} size="sm" variant={filter === k ? "default" : "outline"} className={filter !== k ? "border-white/10 text-muted-foreground text-xs" : "text-xs"} onClick={() => setFilter(k)}>{v}</Button>
          ))}
        </div>

        {/* Orders */}
        {filtered.length === 0 ? (
          <Card className="bg-black/20 border-white/5">
            <CardContent className="py-12 text-center text-muted-foreground">
              <ShoppingCart className="w-12 h-12 mx-auto mb-3 opacity-20" />
              <p>Nenhum pedido encontrado.</p>
              <Button size="sm" className="mt-3 bg-pink-600 hover:bg-pink-700" onClick={openCreate}><Plus className="w-3.5 h-3.5 mr-1" /> Criar Pedido</Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {filtered.map(o => {
              const cfg = STATUS_CFG[o.status] || STATUS_CFG.draft;
              let items: POItem[] = [];
              try { items = JSON.parse(o.items); } catch {}
              return (
                <Card key={o.id} className={cn("border", cfg.bg)}>
                  <CardContent className="p-4">
                    <div className="flex items-start gap-4 flex-wrap">
                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-white font-semibold">{o.supplier}</p>
                          <span className={cn("text-xs px-1.5 py-0.5 rounded-full border", cfg.bg, cfg.color)}>{cfg.label}</span>
                        </div>
                        {items.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {items.map((item, i) => (
                              <span key={i} className="text-xs bg-white/5 border border-white/10 rounded-full px-2 py-0.5 text-muted-foreground">
                                {item.name} × {item.qty} {item.unit}
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                          <span>Pedido: {new Date(o.orderDate + "T12:00:00").toLocaleDateString("pt-BR")}</span>
                          {o.expectedDate && <span>Previsão: {new Date(o.expectedDate + "T12:00:00").toLocaleDateString("pt-BR")}</span>}
                          <span className="text-blue-400 font-bold text-sm">{formatCurrency(o.totalAmount)}</span>
                        </div>
                        {o.notes && <p className="text-xs text-muted-foreground italic">{o.notes}</p>}
                      </div>
                      <div className="flex flex-col gap-1.5 shrink-0">
                        {o.status === "draft" && <Button size="sm" className="bg-blue-600 hover:bg-blue-700 text-xs h-7" onClick={() => updateStatus.mutate({ id: o.id, status: "sent" })}><Send className="w-3 h-3 mr-1" /> Enviar</Button>}
                        {o.status === "sent" && <Button size="sm" className="bg-yellow-600 hover:bg-yellow-700 text-xs h-7" onClick={() => updateStatus.mutate({ id: o.id, status: "confirmed" })}><CheckCircle className="w-3 h-3 mr-1" /> Confirmar</Button>}
                        {o.status === "confirmed" && <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-xs h-7" onClick={() => updateStatus.mutate({ id: o.id, status: "received" })}><Package className="w-3 h-3 mr-1" /> Recebido</Button>}
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-white" onClick={() => openEdit(o)}><Pencil className="w-3.5 h-3.5" /></Button>
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-red-400" onClick={() => remove.mutate(o.id)}><Trash2 className="w-3.5 h-3.5" /></Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={open} onOpenChange={v => { setOpen(v); if (!v) { setEditing(null); resetForm(); } }}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2"><ShoppingCart className="w-5 h-5 text-pink-400" /> {editing ? "Editar" : "Novo"} Pedido de Compra</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div><label className="text-xs text-muted-foreground mb-1 block">Fornecedor *</label>
              <Input value={form.supplier} onChange={e => setForm(f => ({ ...f, supplier: e.target.value }))} placeholder="Nome do fornecedor..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-xs text-muted-foreground mb-1 block">Data do Pedido</label>
                <Input type="date" value={form.orderDate} onChange={e => setForm(f => ({ ...f, orderDate: e.target.value }))} className="bg-black/30 border-white/10 text-white" />
              </div>
              <div><label className="text-xs text-muted-foreground mb-1 block">Previsão de Entrega</label>
                <Input type="date" value={form.expectedDate} onChange={e => setForm(f => ({ ...f, expectedDate: e.target.value }))} className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>

            {/* Items */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs text-muted-foreground">Itens do Pedido</label>
                <Button size="sm" variant="outline" className="h-6 text-xs border-white/10 text-muted-foreground" onClick={() => setPoItems(items => [...items, { ...emptyItem }])}><Plus className="w-3 h-3 mr-1" /> Item</Button>
              </div>
              <div className="space-y-2">
                {poItems.map((item, i) => (
                  <div key={i} className="grid grid-cols-12 gap-1.5 items-center">
                    <Input value={item.name} onChange={e => setPoItems(items => items.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} placeholder="Produto..." className="bg-black/30 border-white/10 text-white text-xs h-7 col-span-4" />
                    <Input type="number" value={item.qty} onChange={e => setPoItems(items => items.map((x, j) => j === i ? { ...x, qty: parseFloat(e.target.value) || 1 } : x))} className="bg-black/30 border-white/10 text-white text-xs h-7 col-span-2" placeholder="Qtd" />
                    <Input value={item.unit} onChange={e => setPoItems(items => items.map((x, j) => j === i ? { ...x, unit: e.target.value } : x))} className="bg-black/30 border-white/10 text-white text-xs h-7 col-span-2" placeholder="un" />
                    <Input type="number" value={item.unitCost} onChange={e => setPoItems(items => items.map((x, j) => j === i ? { ...x, unitCost: parseFloat(e.target.value) || 0 } : x))} className="bg-black/30 border-white/10 text-white text-xs h-7 col-span-3" placeholder="R$ unit" />
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-red-400 hover:bg-red-400/10 col-span-1" onClick={() => setPoItems(items => items.filter((_, j) => j !== i))}><Trash2 className="w-3 h-3" /></Button>
                  </div>
                ))}
              </div>
              <div className="text-right mt-2">
                <span className="text-xs text-muted-foreground">Total estimado: </span>
                <span className="text-white font-bold">{formatCurrency(total)}</span>
              </div>
            </div>

            {editing && (
              <div><label className="text-xs text-muted-foreground mb-1 block">Status</label>
                <select value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  {Object.entries(STATUS_CFG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </div>
            )}
            <div><label className="text-xs text-muted-foreground mb-1 block">Observações</label>
              <Input value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="Notas, condições de pagamento..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => { setOpen(false); setEditing(null); resetForm(); }}>Cancelar</Button>
              <Button className="flex-1 bg-pink-600 hover:bg-pink-700" disabled={!form.supplier}
                onClick={() => {
                  const data = { ...form, items: JSON.stringify(poItems.filter(i => i.name)), totalAmount: total, orderDate: form.orderDate || today };
                  editing ? save.mutate(data) : create.mutate(data);
                }}>
                {editing ? "Salvar" : "Criar Pedido"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
