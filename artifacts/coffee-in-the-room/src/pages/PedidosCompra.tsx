import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ShoppingCart, Plus, Trash2, Pencil, CheckCircle, Clock,
  Truck, XCircle, Download, Package, DollarSign,
} from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface POItem { name: string; qty: number; unitPrice: number; }
interface PurchaseOrder {
  id: number;
  orderNumber: string;
  supplierId: number | null;
  supplierName: string | null;
  status: string;
  totalAmount: number;
  items: POItem[];
  notes: string | null;
  expectedDate: string | null;
  receivedDate: string | null;
  createdAt: string;
}

const STATUS_LABELS: Record<string, string> = {
  pending: "Pendente",
  approved: "Aprovado",
  sent: "Enviado",
  received: "Recebido",
  cancelled: "Cancelado",
};
const STATUS_STYLES: Record<string, string> = {
  pending: "text-yellow-400 bg-yellow-400/10 border-yellow-400/20",
  approved: "text-blue-400 bg-blue-400/10 border-blue-400/20",
  sent: "text-violet-400 bg-violet-400/10 border-violet-400/20",
  received: "text-emerald-400 bg-emerald-400/10 border-emerald-400/20",
  cancelled: "text-red-400 bg-red-400/10 border-red-400/20",
};

const emptyForm = { supplierName: "", notes: "", expectedDate: "", items: [{ name: "", qty: 1, unitPrice: 0 }] as POItem[] };

export default function PedidosCompra() {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<PurchaseOrder | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [filter, setFilter] = useState("all");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: orders = [] } = useQuery<PurchaseOrder[]>({
    queryKey: ["purchase-orders"],
    queryFn: () => apiFetch("/api/purchase-orders"),
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/purchase-orders", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["purchase-orders"] }); toast({ title: "Pedido criado!" }); handleClose(); },
  });

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) => apiFetch(`/api/purchase-orders/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }),
    }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["purchase-orders"] }),
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/purchase-orders/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["purchase-orders"] }),
  });

  const handleClose = () => { setOpen(false); setEditing(null); setForm(emptyForm); };

  const addItem = () => setForm(f => ({ ...f, items: [...f.items, { name: "", qty: 1, unitPrice: 0 }] }));
  const removeItem = (i: number) => setForm(f => ({ ...f, items: f.items.filter((_, j) => j !== i) }));
  const updateItem = (i: number, field: keyof POItem, val: string | number) =>
    setForm(f => ({ ...f, items: f.items.map((item, j) => j === i ? { ...item, [field]: val } : item) }));

  const total = form.items.reduce((a, item) => a + (item.qty * item.unitPrice), 0);

  const handleSubmit = () => {
    create.mutate({ ...form, totalAmount: total });
  };

  const filtered = filter === "all" ? orders : (orders as PurchaseOrder[]).filter(o => o.status === filter);

  const stats = useMemo(() => ({
    total: (orders as PurchaseOrder[]).length,
    pending: (orders as PurchaseOrder[]).filter(o => o.status === "pending" || o.status === "approved").length,
    totalValue: (orders as PurchaseOrder[]).reduce((a, o) => a + o.totalAmount, 0),
  }), [orders]);

  const STATUSES_FLOW = ["pending", "approved", "sent", "received"];

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <ShoppingCart className="w-8 h-8 text-cyan-400" /> Pedidos de Compra
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Gerencie ordens de compra com fornecedores</p>
          </div>
          <Button onClick={() => setOpen(true)} className="bg-cyan-600 hover:bg-cyan-700 text-white">
            <Plus className="w-4 h-4 mr-2" /> Novo Pedido
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Total", value: stats.total, icon: Package, color: "text-cyan-400", bg: "bg-cyan-400/10 border-cyan-400/20", fmt: String },
            { label: "Em Aberto", value: stats.pending, icon: Clock, color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20", fmt: String },
            { label: "Valor Total", value: stats.totalValue, icon: DollarSign, color: "text-violet-400", bg: "bg-violet-400/10 border-violet-400/20", fmt: formatCurrency },
          ].map(s => (
            <Card key={s.label} className={`border ${s.bg}`}>
              <CardContent className="p-4 flex items-center gap-3">
                <s.icon className={`w-8 h-8 ${s.color} shrink-0`} />
                <div>
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                  <p className={`text-xl font-bold ${s.color}`}>{s.fmt(s.value as any)}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Filter */}
        <div className="flex gap-2 flex-wrap">
          {[["all", "Todos"], ...Object.entries(STATUS_LABELS)].map(([k, v]) => (
            <Button key={k} size="sm" variant={filter === k ? "default" : "outline"}
              className={filter !== k ? "border-white/10 text-muted-foreground" : ""}
              onClick={() => setFilter(k)}>{v}</Button>
          ))}
        </div>

        {/* Orders */}
        <div className="space-y-3">
          {filtered.length === 0 && (
            <div className="py-12 text-center text-muted-foreground border border-dashed border-white/10 rounded-2xl">
              <ShoppingCart className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p>Nenhum pedido encontrado.</p>
            </div>
          )}
          {(filtered as PurchaseOrder[]).map(order => (
            <Card key={order.id} className="bg-black/20 border-white/5 hover:border-cyan-400/20 transition-all">
              <CardContent className="p-5">
                <div className="flex items-start gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-white font-semibold font-mono text-sm">{order.orderNumber}</p>
                      {order.supplierName && <p className="text-muted-foreground text-sm">— {order.supplierName}</p>}
                      <span className={cn("text-xs px-1.5 py-0.5 rounded-full border font-medium", STATUS_STYLES[order.status] || "text-muted-foreground bg-white/5 border-white/10")}>
                        {STATUS_LABELS[order.status] || order.status}
                      </span>
                    </div>
                    <div className="flex gap-3 mt-1 text-xs text-muted-foreground flex-wrap">
                      <span>{order.items.length} ite{order.items.length !== 1 ? "ns" : "m"}</span>
                      {order.expectedDate && (
                        <span className="flex items-center gap-1">
                          <Truck className="w-3 h-3" />
                          Previsão: {new Date(order.expectedDate + "T12:00:00").toLocaleDateString("pt-BR")}
                        </span>
                      )}
                      <span>{new Date(order.createdAt).toLocaleDateString("pt-BR")}</span>
                    </div>
                    {/* Items preview */}
                    <div className="mt-2 flex flex-wrap gap-1">
                      {order.items.slice(0, 3).map((item, i) => (
                        <span key={i} className="text-xs bg-white/5 border border-white/10 px-1.5 py-0.5 rounded">
                          {item.name} x{item.qty}
                        </span>
                      ))}
                      {order.items.length > 3 && <span className="text-xs text-muted-foreground">+{order.items.length - 3} mais</span>}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-lg font-bold text-white">{formatCurrency(order.totalAmount)}</p>
                  </div>
                  <div className="flex flex-col gap-1 shrink-0">
                    {order.status !== "received" && order.status !== "cancelled" && (() => {
                      const idx = STATUSES_FLOW.indexOf(order.status);
                      const next = STATUSES_FLOW[idx + 1];
                      if (!next) return null;
                      return (
                        <Button size="sm" variant="outline" className="border-white/10 text-muted-foreground hover:text-white h-7 px-2 text-xs"
                          onClick={() => updateStatus.mutate({ id: order.id, status: next })}>
                          {STATUS_LABELS[next]} →
                        </Button>
                      );
                    })()}
                    {order.status !== "cancelled" && order.status !== "received" && (
                      <Button size="sm" variant="outline" className="border-red-500/20 text-red-400 hover:bg-red-500/10 h-7 px-2 text-xs"
                        onClick={() => updateStatus.mutate({ id: order.id, status: "cancelled" })}>
                        Cancelar
                      </Button>
                    )}
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-red-400"
                      onClick={() => remove.mutate(order.id)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* Create dialog */}
      <Dialog open={open} onOpenChange={v => { if (!v) handleClose(); else setOpen(true); }}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-cyan-400" /> Novo Pedido de Compra
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="text-xs text-muted-foreground mb-1 block">Fornecedor</label>
                <Input value={form.supplierName} onChange={e => setForm(f => ({ ...f, supplierName: e.target.value }))}
                  placeholder="Nome do fornecedor..." className="bg-black/30 border-white/10 text-white" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Data prevista de entrega</label>
                <Input type="date" value={form.expectedDate} onChange={e => setForm(f => ({ ...f, expectedDate: e.target.value }))}
                  className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>

            {/* Items */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs text-muted-foreground">Itens do pedido</label>
                <Button size="sm" variant="outline" className="border-white/10 text-muted-foreground h-6 px-2 text-xs" onClick={addItem}>
                  <Plus className="w-3 h-3 mr-1" /> Item
                </Button>
              </div>
              <div className="space-y-2">
                {form.items.map((item, i) => (
                  <div key={i} className="flex gap-2 items-center">
                    <Input value={item.name} onChange={e => updateItem(i, "name", e.target.value)}
                      placeholder="Produto/item" className="bg-black/30 border-white/10 text-white flex-1" />
                    <Input value={item.qty} onChange={e => updateItem(i, "qty", parseInt(e.target.value) || 1)}
                      type="number" min="1" className="bg-black/30 border-white/10 text-white w-16" placeholder="Qtd" />
                    <Input value={item.unitPrice} onChange={e => updateItem(i, "unitPrice", parseFloat(e.target.value) || 0)}
                      type="number" step="0.01" className="bg-black/30 border-white/10 text-white w-24" placeholder="Preço" />
                    <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-red-400 shrink-0"
                      onClick={() => removeItem(i)} disabled={form.items.length === 1}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
              <div className="mt-2 text-right text-sm font-semibold text-white">
                Total: {formatCurrency(total)}
              </div>
            </div>

            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Observações</label>
              <textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                placeholder="Condições especiais, instruções de entrega..."
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white resize-none h-16" />
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={handleClose}>Cancelar</Button>
              <Button className="flex-1 bg-cyan-600 hover:bg-cyan-700"
                disabled={!form.supplierName || form.items.every(i => !i.name) || create.isPending}
                onClick={handleSubmit}>
                {create.isPending ? "Criando..." : "Criar Pedido"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
