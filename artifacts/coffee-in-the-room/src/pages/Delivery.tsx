import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";
import {
  Bike, Plus, Phone, MapPin, Package, Clock, CheckCircle,
  XCircle, ChefHat, Truck, Search, DollarSign, Pencil, Trash2,
} from "lucide-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

async function apiFetch(path: string, opts?: RequestInit) {
  const res = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

const STATUSES = [
  { key: "recebido", label: "Recebido", icon: Clock, color: "text-blue-400 bg-blue-400/10 border-blue-400/30" },
  { key: "preparando", label: "Preparando", icon: ChefHat, color: "text-yellow-400 bg-yellow-400/10 border-yellow-400/30" },
  { key: "saiu", label: "Saiu para Entrega", icon: Truck, color: "text-violet-400 bg-violet-400/10 border-violet-400/30" },
  { key: "entregue", label: "Entregue", icon: CheckCircle, color: "text-emerald-400 bg-emerald-400/10 border-emerald-400/30" },
  { key: "cancelado", label: "Cancelado", icon: XCircle, color: "text-red-400 bg-red-400/10 border-red-400/30" },
] as const;

type Status = typeof STATUSES[number]["key"];

interface DeliveryOrder {
  id: number;
  clientName: string;
  clientPhone: string | null;
  address: string;
  items: string;
  totalValue: number;
  deliveryFee: number;
  paymentMethod: string;
  status: Status;
  notes: string | null;
  createdAt: string;
}

type FormState = {
  clientName: string; clientPhone: string; address: string;
  items: string; totalValue: string; deliveryFee: string;
  paymentMethod: string; notes: string;
};

const emptyForm: FormState = {
  clientName: "", clientPhone: "", address: "", items: "",
  totalValue: "", deliveryFee: "5", paymentMethod: "Dinheiro", notes: "",
};

function getStatus(key: string) {
  return STATUSES.find(s => s.key === key) ?? STATUSES[0];
}

const NEXT_STATUS: Record<Status, Status | null> = {
  recebido: "preparando",
  preparando: "saiu",
  saiu: "entregue",
  entregue: null,
  cancelado: null,
};

export default function Delivery() {
  const [isOpen, setIsOpen] = useState(false);
  const [editing, setEditing] = useState<DeliveryOrder | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<Status | "all">("all");
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const refetch = () => queryClient.invalidateQueries({ queryKey: ["delivery"] });

  const { data: orders = [], isLoading } = useQuery<DeliveryOrder[]>({
    queryKey: ["delivery"],
    queryFn: () => apiFetch("/api/delivery"),
    refetchInterval: 30000,
  });

  const createMutation = useMutation({
    mutationFn: (data: FormState) => apiFetch("/api/delivery", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...data, totalValue: parseFloat(data.totalValue || "0"), deliveryFee: parseFloat(data.deliveryFee || "0") }),
    }),
    onSuccess: () => { refetch(); setIsOpen(false); toast({ title: "✅ Pedido criado!" }); },
    onError: () => toast({ title: "Erro ao criar pedido.", variant: "destructive" }),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) => apiFetch(`/api/delivery/${id}/status`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }),
    }),
    onSuccess: () => { refetch(); toast({ title: "Status atualizado!" }); },
    onError: () => toast({ title: "Erro ao atualizar status.", variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/delivery/${id}`, { method: "DELETE" }),
    onSuccess: () => { refetch(); toast({ title: "Pedido removido." }); },
    onError: () => toast({ title: "Erro ao remover.", variant: "destructive" }),
  });

  const openAdd = () => { setEditing(null); setForm(emptyForm); setIsOpen(true); };

  const handleSubmit = () => {
    if (!form.clientName || !form.address || !form.items) {
      toast({ title: "Preencha nome, endereço e itens", variant: "destructive" }); return;
    }
    createMutation.mutate(form);
  };

  const filtered = useMemo(() => orders.filter(o => {
    const matchStatus = filterStatus === "all" || o.status === filterStatus;
    const matchSearch = !search || o.clientName.toLowerCase().includes(search.toLowerCase()) || o.address.toLowerCase().includes(search.toLowerCase());
    return matchStatus && matchSearch;
  }), [orders, filterStatus, search]);

  const active = useMemo(() => orders.filter(o => !["entregue", "cancelado"].includes(o.status)), [orders]);
  const todayRevenue = useMemo(() => orders.filter(o => o.status === "entregue" && new Date(o.createdAt).toDateString() === new Date().toDateString()).reduce((s, o) => s + o.totalValue + o.deliveryFee, 0), [orders]);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-display font-bold text-white flex items-center gap-3">
              <Bike className="w-7 h-7 text-violet-400" /> Delivery
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Controle de pedidos e entregadores</p>
          </div>
          <Button onClick={openAdd} className="bg-violet-600 hover:bg-violet-500 gap-2">
            <Plus className="w-4 h-4" /> Novo Pedido
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3">
          <div className="border border-blue-400/20 bg-blue-400/5 rounded-xl px-4 py-3">
            <p className="text-xs text-muted-foreground">Pedidos Ativos</p>
            <p className="text-2xl font-bold text-blue-400">{active.length}</p>
          </div>
          <div className="border border-emerald-400/20 bg-emerald-400/5 rounded-xl px-4 py-3">
            <p className="text-xs text-muted-foreground">Entregues Hoje</p>
            <p className="text-2xl font-bold text-emerald-400">{orders.filter(o => o.status === "entregue" && new Date(o.createdAt).toDateString() === new Date().toDateString()).length}</p>
          </div>
          <div className="border border-violet-400/20 bg-violet-400/5 rounded-xl px-4 py-3">
            <p className="text-xs text-muted-foreground">Receita Hoje</p>
            <p className="text-2xl font-bold text-violet-400">{formatCurrency(todayRevenue)}</p>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input placeholder="Buscar cliente, endereço..." value={search} onChange={e => setSearch(e.target.value)}
              className="pl-9 bg-white/5 border-white/10 text-white placeholder:text-muted-foreground" />
          </div>
          <div className="flex gap-2 flex-wrap">
            <button onClick={() => setFilterStatus("all")}
              className={cn("text-xs px-3 py-1.5 rounded-lg border transition-all",
                filterStatus === "all" ? "bg-violet-500/20 border-violet-500/40 text-violet-300" : "bg-white/5 border-white/10 text-muted-foreground hover:text-white")}>
              Todos ({orders.length})
            </button>
            {STATUSES.map(s => (
              <button key={s.key} onClick={() => setFilterStatus(s.key)}
                className={cn("text-xs px-3 py-1.5 rounded-lg border transition-all",
                  filterStatus === s.key ? `${s.color} ring-1 ring-current` : "bg-white/5 border-white/10 text-muted-foreground hover:text-white")}>
                {s.label} ({orders.filter(o => o.status === s.key).length})
              </button>
            ))}
          </div>
        </div>

        {/* Orders */}
        {isLoading ? (
          <div className="flex justify-center py-12">
            <div className="w-8 h-8 border-2 border-violet-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <Card className="border-white/10 bg-white/5">
            <CardContent className="flex flex-col items-center justify-center py-16 gap-3">
              <Bike className="w-12 h-12 text-muted-foreground" />
              <p className="text-muted-foreground text-center">
                {orders.length === 0 ? "Nenhum pedido ainda.\nClique em \"Novo Pedido\" para começar." : "Nenhum pedido para este filtro."}
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map(order => {
              const st = getStatus(order.status);
              const StIcon = st.icon;
              const next = NEXT_STATUS[order.status as Status];
              const nextSt = next ? getStatus(next) : null;
              return (
                <Card key={order.id} className="border-white/10 bg-white/5 hover:bg-white/8 transition-all">
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-white truncate">{order.clientName}</p>
                        <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded-full border mt-1 ${st.color}`}>
                          <StIcon className="w-3 h-3" /> {st.label}
                        </span>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold text-emerald-400">{formatCurrency(order.totalValue)}</p>
                        <p className="text-xs text-muted-foreground">+ {formatCurrency(order.deliveryFee)} frete</p>
                      </div>
                    </div>

                    <div className="space-y-1.5 text-xs text-muted-foreground">
                      <p className="flex items-start gap-1.5"><MapPin className="w-3 h-3 shrink-0 mt-0.5" />{order.address}</p>
                      {order.clientPhone && <p className="flex items-center gap-1.5"><Phone className="w-3 h-3" />{order.clientPhone}</p>}
                      <p className="flex items-start gap-1.5"><Package className="w-3 h-3 shrink-0 mt-0.5" />{order.items}</p>
                      <p className="flex items-center gap-1.5"><DollarSign className="w-3 h-3" />{order.paymentMethod}</p>
                    </div>

                    {order.notes && (
                      <p className="text-xs text-muted-foreground bg-white/5 rounded-lg px-3 py-2 border border-white/5">{order.notes}</p>
                    )}

                    <div className="text-xs text-muted-foreground">
                      {new Date(order.createdAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                    </div>

                    <div className="flex gap-2 pt-1 border-t border-white/5">
                      {nextSt && (
                        <Button size="sm" className={`flex-1 text-xs gap-1.5 border ${nextSt.color}`} variant="ghost"
                          onClick={() => statusMutation.mutate({ id: order.id, status: next! })}
                          disabled={statusMutation.isPending}>
                          <nextSt.icon className="w-3.5 h-3.5" /> {nextSt.label}
                        </Button>
                      )}
                      {order.status !== "cancelado" && order.status !== "entregue" && (
                        <Button size="sm" variant="ghost" className="text-red-400 hover:bg-red-400/10 border border-white/5 text-xs gap-1"
                          onClick={() => statusMutation.mutate({ id: order.id, status: "cancelado" })}>
                          <XCircle className="w-3.5 h-3.5" /> Cancelar
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" className="text-muted-foreground hover:text-red-400 hover:bg-red-400/10 border border-white/5"
                        onClick={() => { if (confirm("Remover pedido?")) deleteMutation.mutate(order.id); }}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* New Order Dialog */}
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="bg-zinc-900 border-white/10 text-white max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <Bike className="w-5 h-5 text-violet-400" /> Novo Pedido Delivery
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Cliente *</label>
                <Input placeholder="Nome do cliente" value={form.clientName} onChange={e => setForm(f => ({ ...f, clientName: e.target.value }))}
                  className="bg-white/5 border-white/10 text-white placeholder:text-muted-foreground" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Telefone</label>
                <Input placeholder="(27) 99999-9999" value={form.clientPhone} onChange={e => setForm(f => ({ ...f, clientPhone: e.target.value }))}
                  className="bg-white/5 border-white/10 text-white placeholder:text-muted-foreground" />
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Endereço *</label>
              <Input placeholder="Rua, número, bairro..." value={form.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))}
                className="bg-white/5 border-white/10 text-white placeholder:text-muted-foreground" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Itens do Pedido *</label>
              <Input placeholder="Ex: 2x Cappuccino, 1x Bolo de Chocolate" value={form.items} onChange={e => setForm(f => ({ ...f, items: e.target.value }))}
                className="bg-white/5 border-white/10 text-white placeholder:text-muted-foreground" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Total (R$)</label>
                <Input type="number" step="0.01" min="0" placeholder="0.00" value={form.totalValue} onChange={e => setForm(f => ({ ...f, totalValue: e.target.value }))}
                  className="bg-white/5 border-white/10 text-white placeholder:text-muted-foreground" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Frete (R$)</label>
                <Input type="number" step="0.01" min="0" placeholder="5.00" value={form.deliveryFee} onChange={e => setForm(f => ({ ...f, deliveryFee: e.target.value }))}
                  className="bg-white/5 border-white/10 text-white placeholder:text-muted-foreground" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Pagamento</label>
                <select value={form.paymentMethod} onChange={e => setForm(f => ({ ...f, paymentMethod: e.target.value }))}
                  className="w-full h-10 rounded-md bg-white/5 border border-white/10 text-white text-sm px-3">
                  <option value="Dinheiro">Dinheiro</option>
                  <option value="PIX">PIX</option>
                  <option value="Cartão">Cartão</option>
                  <option value="Crédito">Crédito</option>
                </select>
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Observações</label>
              <Input placeholder="Sem cebola, campainha não funciona..." value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                className="bg-white/5 border-white/10 text-white placeholder:text-muted-foreground" />
            </div>
            {form.totalValue && (
              <div className="flex items-center justify-between px-3 py-2 bg-emerald-500/10 border border-emerald-500/20 rounded-lg">
                <span className="text-xs text-muted-foreground">Total com frete:</span>
                <span className="text-sm font-bold text-emerald-400">
                  {formatCurrency((parseFloat(form.totalValue || "0") + parseFloat(form.deliveryFee || "0")))}
                </span>
              </div>
            )}
            <div className="flex gap-3 pt-1">
              <Button variant="ghost" className="flex-1 border border-white/10" onClick={() => setIsOpen(false)}>Cancelar</Button>
              <Button className="flex-1 bg-violet-600 hover:bg-violet-500" onClick={handleSubmit} disabled={createMutation.isPending}>
                Criar Pedido
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
