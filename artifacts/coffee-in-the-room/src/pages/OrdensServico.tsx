import { customFetch, useListClients } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { Link } from "wouter";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Wrench, Plus, Trash2, Clock, CheckCircle, AlertTriangle,
  User, Phone, DollarSign, Calendar, Flag,
} from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface ServiceOrder {
  id: number; orderNumber: string; clientId: number | null; clientName: string | null; clientPhone: string | null;
  status: string; serviceType: string | null; description: string | null;
  diagnosis: string | null; resolution: string | null; price: number;
  estimatedDelivery: string | null; deliveredAt: string | null;
  technicianName: string | null; priority: string | null; notes: string | null;
  createdAt: string; updatedAt: string;
}

const STATUS_LABELS: Record<string, string> = {
  open: "Aberta", in_progress: "Em Andamento", waiting_parts: "Aguardando Peças",
  ready: "Pronta", delivered: "Entregue", cancelled: "Cancelada",
};
const STATUS_STYLES: Record<string, string> = {
  open: "text-blue-400 bg-blue-400/10 border-blue-400/20",
  in_progress: "text-yellow-400 bg-yellow-400/10 border-yellow-400/20",
  waiting_parts: "text-orange-400 bg-orange-400/10 border-orange-400/20",
  ready: "text-emerald-400 bg-emerald-400/10 border-emerald-400/20",
  delivered: "text-muted-foreground bg-white/5 border-white/10",
  cancelled: "text-red-400 bg-red-400/10 border-red-400/20",
};
const PRIORITY_STYLES: Record<string, string> = {
  high: "text-red-400", medium: "text-yellow-400", low: "text-green-400",
};

const STATUS_FLOW = ["open", "in_progress", "waiting_parts", "ready", "delivered"];

const emptyForm = {
  clientId: "", clientName: "", clientPhone: "", serviceType: "", description: "",
  price: "", estimatedDelivery: "", technicianName: "", priority: "medium", notes: "",
};

export default function OrdensServico() {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<ServiceOrder | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [filter, setFilter] = useState("all");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: clientList = [] } = useListClients();
  const { data: orders = [] } = useQuery<ServiceOrder[]>({
    queryKey: ["service-orders"],
    queryFn: () => apiFetch("/api/service-orders"),
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/service-orders", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["service-orders"] }); toast({ title: "OS criada!" }); setOpen(false); setForm(emptyForm); },
  });

  const updateStatus = useMutation({
    mutationFn: ({ id, ...data }: { id: number; [k: string]: any }) => apiFetch(`/api/service-orders/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["service-orders"] }),
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/service-orders/${id}`, { method: "DELETE" }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["service-orders"] }); setSelected(null); },
  });

  const filtered = useMemo(() =>
    filter === "all" ? orders as ServiceOrder[] : (orders as ServiceOrder[]).filter(o => o.status === filter),
    [orders, filter]);

  const stats = useMemo(() => ({
    total: (orders as ServiceOrder[]).length,
    open: (orders as ServiceOrder[]).filter(o => ["open", "in_progress", "waiting_parts"].includes(o.status)).length,
    ready: (orders as ServiceOrder[]).filter(o => o.status === "ready").length,
    totalRevenue: (orders as ServiceOrder[]).filter(o => o.status === "delivered").reduce((a, o) => a + o.price, 0),
  }), [orders]);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <Wrench className="w-8 h-8 text-blue-400" /> Ordens de Serviço
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Gerencie reparos, serviços e assistência técnica</p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Link href="/rastreabilidade" className="inline-flex items-center px-3 h-9 rounded-md border border-primary/40 text-primary text-sm hover:bg-primary/10" data-testid="link-traceability">
              Rastreabilidade de peças
            </Link>
            <Button onClick={() => setOpen(true)} className="bg-blue-600 hover:bg-blue-700">
              <Plus className="w-4 h-4 mr-2" /> Nova OS
            </Button>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-4 gap-3">
          {[
            { label: "Total", value: stats.total, color: "text-blue-400", bg: "bg-blue-400/10 border-blue-400/20", icon: Wrench },
            { label: "Em Aberto", value: stats.open, color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20", icon: Clock },
            { label: "Prontas", value: stats.ready, color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20", icon: CheckCircle },
            { label: "Faturado", value: stats.totalRevenue, color: "text-violet-400", bg: "bg-violet-400/10 border-violet-400/20", icon: DollarSign, fmt: formatCurrency },
          ].map(s => (
            <Card key={s.label} className={`border ${s.bg}`}>
              <CardContent className="p-3 flex items-center gap-2">
                <s.icon className={`w-6 h-6 ${s.color} shrink-0`} />
                <div>
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                  <p className={`text-lg font-bold ${s.color}`}>{s.fmt ? s.fmt(s.value as number) : s.value}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Filter */}
        <div className="flex gap-2 flex-wrap">
          {[["all", "Todas"], ...Object.entries(STATUS_LABELS)].map(([k, v]) => (
            <Button key={k} size="sm" variant={filter === k ? "default" : "outline"}
              className={filter !== k ? "border-white/10 text-muted-foreground" : ""}
              onClick={() => setFilter(k)}>{v}</Button>
          ))}
        </div>

        {/* Orders */}
        <div className="space-y-3">
          {filtered.length === 0 && (
            <div className="py-12 text-center text-muted-foreground border border-dashed border-white/10 rounded-2xl">
              <Wrench className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p>Nenhuma OS encontrada.</p>
            </div>
          )}
          {filtered.map(order => (
            <Card key={order.id} className="bg-black/20 border-white/5 hover:border-blue-400/20 transition-all cursor-pointer"
              onClick={() => setSelected(order)}>
              <CardContent className="p-4">
                <div className="flex items-start gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-white font-semibold font-mono text-sm">{order.orderNumber}</p>
                      <span className={cn("text-xs px-1.5 py-0.5 rounded-full border font-medium", STATUS_STYLES[order.status] || "text-muted-foreground bg-white/5 border-white/10")}>
                        {STATUS_LABELS[order.status] || order.status}
                      </span>
                      {order.priority === "high" && <AlertTriangle className="w-3.5 h-3.5 text-red-400" />}
                    </div>
                    <div className="flex gap-3 mt-1 text-xs text-muted-foreground flex-wrap">
                      {order.clientName && <span className="flex items-center gap-1"><User className="w-3 h-3" />{order.clientName}</span>}
                      {order.clientPhone && <span className="flex items-center gap-1"><Phone className="w-3 h-3" />{order.clientPhone}</span>}
                      {order.serviceType && <span className="text-blue-400/80">{order.serviceType}</span>}
                      {order.technicianName && <span className="flex items-center gap-1"><Wrench className="w-3 h-3" />{order.technicianName}</span>}
                      {order.estimatedDelivery && (
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {new Date(order.estimatedDelivery + "T12:00:00").toLocaleDateString("pt-BR")}
                        </span>
                      )}
                    </div>
                    {order.description && <p className="text-xs text-muted-foreground mt-1 truncate">{order.description}</p>}
                  </div>
                  <div className="text-right shrink-0">
                    {order.price > 0 && <p className="text-base font-bold text-white">{formatCurrency(order.price)}</p>}
                    <p className="text-xs text-muted-foreground">{new Date(order.createdAt).toLocaleDateString("pt-BR")}</p>
                  </div>
                  <div className="flex gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                    {order.status !== "delivered" && order.status !== "cancelled" && (() => {
                      const idx = STATUS_FLOW.indexOf(order.status);
                      const next = STATUS_FLOW[idx + 1];
                      return next ? (
                        <Button size="sm" variant="outline" className="border-white/10 text-muted-foreground hover:text-white h-7 px-2 text-xs"
                          onClick={() => updateStatus.mutate({ id: order.id, status: next })}>
                          → {STATUS_LABELS[next]}
                        </Button>
                      ) : null;
                    })()}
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

      {/* Detail dialog */}
      {selected && (
        <Dialog open={!!selected} onOpenChange={v => { if (!v) setSelected(null); }}>
          <DialogContent className="bg-zinc-900 border-white/10 max-w-lg max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-white flex items-center gap-2">
                <Wrench className="w-5 h-5 text-blue-400" /> {selected.orderNumber}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4 pt-2">
              <div className="flex gap-2 flex-wrap">
                <span className={cn("text-xs px-2 py-1 rounded-full border font-medium", STATUS_STYLES[selected.status])}>
                  {STATUS_LABELS[selected.status]}
                </span>
                <span className={cn("text-xs px-2 py-1 rounded-full border font-medium", PRIORITY_STYLES[selected.priority || "medium"], "bg-white/5 border-white/10")}>
                  <Flag className="w-3 h-3 inline mr-1" />
                  {selected.priority === "high" ? "Alta" : selected.priority === "low" ? "Baixa" : "Média"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                {selected.clientName && <div><p className="text-xs text-muted-foreground">Cliente</p><p className="text-white">{selected.clientName}</p></div>}
                {!selected.clientId && (
                  <div className="col-span-full space-y-2">
                    <label htmlFor="os-link-client" className="text-xs text-muted-foreground">Vincular cliente cadastrado para rastreabilidade</label>
                    <select id="os-link-client" data-testid="select-os-link-client" defaultValue="" disabled={updateStatus.isPending}
                      className="w-full rounded-lg border border-white/10 bg-background px-3 py-2 text-sm text-white"
                      onChange={e => {
                        if (!e.target.value) return;
                        updateStatus.mutate({ id: selected.id, clientId: Number(e.target.value) }, {
                          onSuccess: (saved: ServiceOrder) => { setSelected(saved); toast({ title: "Cliente vinculado à ordem de serviço" }); },
                          onError: () => toast({ title: "Não foi possível vincular o cliente", variant: "destructive" }),
                        });
                      }}>
                      <option value="">Selecione o cliente correto</option>
                      {clientList.map(client => <option key={client.id} value={client.id}>{client.name}</option>)}
                    </select>
                    <p className="text-xs text-muted-foreground">O vínculo deve ser escolhido; não é feito automaticamente pelo nome.</p>
                  </div>
                )}
                {selected.clientPhone && <div><p className="text-xs text-muted-foreground">Telefone</p><p className="text-white">{selected.clientPhone}</p></div>}
                {selected.serviceType && <div><p className="text-xs text-muted-foreground">Tipo</p><p className="text-white">{selected.serviceType}</p></div>}
                {selected.technicianName && <div><p className="text-xs text-muted-foreground">Técnico</p><p className="text-white">{selected.technicianName}</p></div>}
                {selected.price > 0 && <div><p className="text-xs text-muted-foreground">Valor</p><p className="text-white font-bold">{formatCurrency(selected.price)}</p></div>}
                {selected.estimatedDelivery && <div><p className="text-xs text-muted-foreground">Entrega Prevista</p><p className="text-white">{new Date(selected.estimatedDelivery + "T12:00:00").toLocaleDateString("pt-BR")}</p></div>}
              </div>

              {selected.description && <div><p className="text-xs text-muted-foreground mb-1">Descrição</p><p className="text-sm text-white bg-white/5 rounded-lg p-3">{selected.description}</p></div>}
              {selected.diagnosis && <div><p className="text-xs text-muted-foreground mb-1">Diagnóstico</p><p className="text-sm text-white bg-white/5 rounded-lg p-3">{selected.diagnosis}</p></div>}
              {selected.resolution && <div><p className="text-xs text-muted-foreground mb-1">Resolução</p><p className="text-sm text-white bg-white/5 rounded-lg p-3">{selected.resolution}</p></div>}

              {/* Status flow */}
              {selected.status !== "delivered" && selected.status !== "cancelled" && (
                <div>
                  <p className="text-xs text-muted-foreground mb-2">Avançar status</p>
                  <div className="flex gap-2 flex-wrap">
                    {STATUS_FLOW.filter(s => s !== selected.status && STATUS_FLOW.indexOf(s) > STATUS_FLOW.indexOf(selected.status)).map(s => (
                      <Button key={s} size="sm" variant="outline" className="border-white/10 text-muted-foreground hover:text-white text-xs"
                        onClick={() => { updateStatus.mutate({ id: selected.id, status: s }); setSelected({ ...selected, status: s }); }}>
                        {STATUS_LABELS[s]}
                      </Button>
                    ))}
                    <Button size="sm" variant="outline" className="border-red-500/20 text-red-400 hover:bg-red-500/10 text-xs"
                      onClick={() => { updateStatus.mutate({ id: selected.id, status: "cancelled" }); setSelected(null); }}>
                      Cancelar OS
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Create dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <Wrench className="w-5 h-5 text-blue-400" /> Nova Ordem de Serviço
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="text-xs text-muted-foreground mb-1 block">Cliente cadastrado (vincula peças rastreadas)</label>
                <select value={form.clientId} data-testid="select-os-client"
                  onChange={e => {
                    const c = clientList.find(x => String(x.id) === e.target.value);
                    setForm(f => ({ ...f, clientId: e.target.value, ...(c ? { clientName: c.name, clientPhone: c.phone || f.clientPhone } : {}) }));
                  }}
                  className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  <option value="">Sem vínculo (digitar nome)</option>
                  {clientList.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Cliente</label>
                <Input value={form.clientName} onChange={e => setForm(f => ({ ...f, clientName: e.target.value }))}
                  placeholder="Nome do cliente" className="bg-black/30 border-white/10 text-white" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Telefone</label>
                <Input value={form.clientPhone} onChange={e => setForm(f => ({ ...f, clientPhone: e.target.value }))}
                  placeholder="(xx) xxxxx-xxxx" className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Tipo de Serviço</label>
                <Input value={form.serviceType} onChange={e => setForm(f => ({ ...f, serviceType: e.target.value }))}
                  placeholder="ex: Reparo de celular" className="bg-black/30 border-white/10 text-white" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Técnico</label>
                <Input value={form.technicianName} onChange={e => setForm(f => ({ ...f, technicianName: e.target.value }))}
                  placeholder="Nome do técnico" className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Descrição do problema</label>
              <textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                placeholder="Descreva o problema relatado pelo cliente..."
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white resize-none h-20" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Valor (R$)</label>
                <Input type="number" step="0.01" value={form.price} onChange={e => setForm(f => ({ ...f, price: e.target.value }))}
                  placeholder="0,00" className="bg-black/30 border-white/10 text-white" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Entrega prevista</label>
                <Input type="date" value={form.estimatedDelivery} onChange={e => setForm(f => ({ ...f, estimatedDelivery: e.target.value }))}
                  className="bg-black/30 border-white/10 text-white" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Prioridade</label>
                <select value={form.priority} onChange={e => setForm(f => ({ ...f, priority: e.target.value }))}
                  className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  <option value="low">Baixa</option>
                  <option value="medium">Média</option>
                  <option value="high">Alta</option>
                </select>
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => { setOpen(false); setForm(emptyForm); }}>Cancelar</Button>
              <Button className="flex-1 bg-blue-600 hover:bg-blue-700"
                disabled={!form.clientName || create.isPending}
                onClick={() => { const { clientId, ...rest } = form; create.mutate({ ...rest, ...(clientId ? { clientId: Number(clientId) } : {}), price: parseFloat(form.price) || 0 }); }}>
                {create.isPending ? "Criando..." : "Criar OS"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
