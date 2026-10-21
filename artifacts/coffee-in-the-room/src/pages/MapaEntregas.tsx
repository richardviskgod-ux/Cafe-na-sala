import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useListClients } from "@workspace/api-client-react";
import { Truck, Plus, Trash2, Pencil, CheckCircle, Clock, MapPin, Phone, MessageCircle, Download, Package } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Delivery {
  id: number; clientId?: number; clientName: string; address: string; phone?: string;
  products: string; amount: number; driver?: string; scheduledDate: string; scheduledTime: string;
  status: string; notes?: string; saleId?: number; createdAt: string;
}

const STATUS_CFG: Record<string, { label: string; color: string; bg: string; icon: any }> = {
  pending: { label: "Pendente", color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20", icon: Clock },
  out_for_delivery: { label: "Saiu p/ Entrega", color: "text-blue-400", bg: "bg-blue-400/10 border-blue-400/20", icon: Truck },
  delivered: { label: "Entregue", color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20", icon: CheckCircle },
  failed: { label: "Falhou", color: "text-red-400", bg: "bg-red-400/10 border-red-400/20", icon: Truck },
  rescheduled: { label: "Remarcada", color: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/20", icon: Clock },
};

const emptyForm = { clientId: "", clientName: "", address: "", phone: "", products: "", amount: "", driver: "", scheduledDate: "", scheduledTime: "08:00", status: "pending", notes: "", saleId: "" };

export default function MapaEntregas() {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Delivery | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [filter, setFilter] = useState<"all" | "today" | "pending" | "out_for_delivery" | "delivered">("today");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: clients = [] } = useListClients();
  const { data: deliveries = [] } = useQuery<Delivery[]>({
    queryKey: ["deliveries"], queryFn: () => apiFetch("/api/deliveries"), retry: false, initialData: [],
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/deliveries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["deliveries"] }); toast({ title: "Entrega agendada!" }); setOpen(false); setForm(emptyForm); },
    onError: () => toast({ title: "Erro ao agendar entrega", variant: "destructive" }),
  });

  const save = useMutation({
    mutationFn: (data: any) => apiFetch(`/api/deliveries/${editing!.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["deliveries"] }); toast({ title: "Entrega atualizada!" }); setOpen(false); setEditing(null); setForm(emptyForm); },
  });

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: any) => apiFetch(`/api/deliveries/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["deliveries"] }),
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/deliveries/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["deliveries"] }),
  });

  const today = new Date().toISOString().substring(0, 10);

  const filtered = useMemo(() => (deliveries as Delivery[]).filter(d => {
    if (filter === "today") return d.scheduledDate === today;
    if (filter === "pending") return d.status === "pending";
    if (filter === "out_for_delivery") return d.status === "out_for_delivery";
    if (filter === "delivered") return d.status === "delivered";
    return true;
  }).sort((a, b) => `${a.scheduledDate}${a.scheduledTime}`.localeCompare(`${b.scheduledDate}${b.scheduledTime}`)), [deliveries, filter, today]);

  const stats = useMemo(() => ({
    today: (deliveries as Delivery[]).filter(d => d.scheduledDate === today).length,
    pending: (deliveries as Delivery[]).filter(d => d.status === "pending").length,
    outForDelivery: (deliveries as Delivery[]).filter(d => d.status === "out_for_delivery").length,
    delivered: (deliveries as Delivery[]).filter(d => d.status === "delivered").length,
  }), [deliveries, today]);

  function openCreate() { setEditing(null); setForm({ ...emptyForm, scheduledDate: today }); setOpen(true); }
  function openEdit(d: Delivery) {
    setEditing(d);
    setForm({ clientId: d.clientId?.toString() || "", clientName: d.clientName, address: d.address, phone: d.phone || "", products: d.products, amount: d.amount.toString(), driver: d.driver || "", scheduledDate: d.scheduledDate, scheduledTime: d.scheduledTime, status: d.status, notes: d.notes || "", saleId: d.saleId?.toString() || "" });
    setOpen(true);
  }

  function exportCSV() {
    const rows = [["Cliente", "Endereço", "Produtos", "Valor", "Entregador", "Data", "Hora", "Status"],
      ...filtered.map(d => [d.clientName, d.address, d.products, d.amount.toFixed(2), d.driver || "", d.scheduledDate, d.scheduledTime, STATUS_CFG[d.status]?.label || d.status])];
    const blob = new Blob([rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "entregas.csv"; a.click();
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <Truck className="w-8 h-8 text-amber-400" /> Mapa de Entregas
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Controle e acompanhe as entregas em campo</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="border-white/10 text-muted-foreground" onClick={exportCSV}><Download className="w-4 h-4 mr-2" /> CSV</Button>
            <Button onClick={openCreate} className="bg-amber-600 hover:bg-amber-700"><Plus className="w-4 h-4 mr-2" /> Nova Entrega</Button>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Entregas Hoje", value: stats.today, color: "text-amber-400", bg: "bg-amber-400/10 border-amber-400/20" },
            { label: "Pendentes", value: stats.pending, color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20" },
            { label: "Em Rota", value: stats.outForDelivery, color: "text-blue-400", bg: "bg-blue-400/10 border-blue-400/20" },
            { label: "Entregues", value: stats.delivered, color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
          ].map(k => (
            <Card key={k.label} className={`border ${k.bg}`}>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{k.label}</p>
                <p className={cn("text-2xl font-bold", k.color)}>{k.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Filter */}
        <div className="flex gap-2 flex-wrap">
          {[["today", "Hoje"], ["all", "Todas"], ["pending", "Pendentes"], ["out_for_delivery", "Em Rota"], ["delivered", "Entregues"]].map(([k, v]) => (
            <Button key={k} size="sm" variant={filter === k ? "default" : "outline"} className={filter !== k ? "border-white/10 text-muted-foreground" : ""} onClick={() => setFilter(k as any)}>{v}</Button>
          ))}
        </div>

        {/* Deliveries list */}
        {filtered.length === 0 ? (
          <Card className="bg-black/20 border-white/5">
            <CardContent className="py-12 text-center text-muted-foreground">
              <Truck className="w-12 h-12 mx-auto mb-3 opacity-20" />
              <p>Nenhuma entrega {filter === "today" ? "para hoje" : "encontrada"}.</p>
              <Button size="sm" className="mt-3 bg-amber-600 hover:bg-amber-700" onClick={openCreate}><Plus className="w-3.5 h-3.5 mr-1" /> Agendar Entrega</Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {filtered.map(d => {
              const cfg = STATUS_CFG[d.status] || STATUS_CFG.pending;
              const Icon = cfg.icon;
              return (
                <Card key={d.id} className={cn("border", cfg.bg)}>
                  <CardContent className="p-4">
                    <div className="flex items-start gap-4 flex-wrap">
                      <div className={cn("w-10 h-10 rounded-full flex items-center justify-center shrink-0", cfg.bg)}>
                        <Icon className={cn("w-5 h-5", cfg.color)} />
                      </div>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-white font-semibold">{d.clientName}</p>
                          <span className={cn("text-xs px-1.5 py-0.5 rounded-full border", cfg.bg, cfg.color)}>{cfg.label}</span>
                        </div>
                        <p className="text-xs text-muted-foreground flex items-center gap-1"><MapPin className="w-3 h-3" />{d.address}</p>
                        <p className="text-xs text-muted-foreground flex items-center gap-1"><Package className="w-3 h-3" />{d.products}</p>
                        <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                          <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{new Date(d.scheduledDate + "T12:00:00").toLocaleDateString("pt-BR")} às {d.scheduledTime}</span>
                          {d.driver && <span>Entregador: <span className="text-white">{d.driver}</span></span>}
                          {d.amount > 0 && <span className="text-blue-400 font-bold">{formatCurrency(d.amount)}</span>}
                        </div>
                        {d.notes && <p className="text-xs text-muted-foreground italic">{d.notes}</p>}
                      </div>
                      <div className="flex flex-col gap-1.5 shrink-0">
                        {d.status === "pending" && (
                          <Button size="sm" className="bg-blue-600 hover:bg-blue-700 text-xs h-7" onClick={() => updateStatus.mutate({ id: d.id, status: "out_for_delivery" })}>
                            <Truck className="w-3 h-3 mr-1" /> Saiu
                          </Button>
                        )}
                        {d.status === "out_for_delivery" && (
                          <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-xs h-7" onClick={() => updateStatus.mutate({ id: d.id, status: "delivered" })}>
                            <CheckCircle className="w-3 h-3 mr-1" /> Entregue
                          </Button>
                        )}
                        {d.phone && (
                          <a href={`https://wa.me/${d.phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">
                            <Button size="icon" variant="ghost" className="h-7 w-7 text-green-400 hover:bg-green-400/10"><MessageCircle className="w-3.5 h-3.5" /></Button>
                          </a>
                        )}
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-white" onClick={() => openEdit(d)}><Pencil className="w-3.5 h-3.5" /></Button>
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-red-400" onClick={() => remove.mutate(d.id)}><Trash2 className="w-3.5 h-3.5" /></Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={open} onOpenChange={v => { setOpen(v); if (!v) { setEditing(null); setForm(emptyForm); } }}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <Truck className="w-5 h-5 text-amber-400" /> {editing ? "Editar" : "Nova"} Entrega
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Cliente</label>
              <select value={form.clientId} onChange={e => {
                const id = e.target.value; const c = (clients as any[]).find(x => x.id.toString() === id);
                setForm(f => ({ ...f, clientId: id, clientName: c?.name || f.clientName, phone: c?.phone || f.phone, address: c?.address || f.address }));
              }} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                <option value="">Selecionar cliente...</option>
                {(clients as any[]).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Nome *</label>
              <Input value={form.clientName} onChange={e => setForm(f => ({ ...f, clientName: e.target.value }))} placeholder="Nome do destinatário..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Endereço *</label>
              <Input value={form.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))} placeholder="Rua, número, bairro..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Telefone</label>
              <Input value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} placeholder="(27) 99999-9999" className="bg-black/30 border-white/10 text-white" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Produtos *</label>
              <Input value={form.products} onChange={e => setForm(f => ({ ...f, products: e.target.value }))} placeholder="ex: 2x Café 1kg, 1x Filtro" className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Valor (R$)</label>
                <Input type="number" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} placeholder="0,00" className="bg-black/30 border-white/10 text-white" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Entregador</label>
                <Input value={form.driver} onChange={e => setForm(f => ({ ...f, driver: e.target.value }))} placeholder="Nome..." className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Data *</label>
                <Input type="date" value={form.scheduledDate} onChange={e => setForm(f => ({ ...f, scheduledDate: e.target.value }))} className="bg-black/30 border-white/10 text-white" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Hora</label>
                <Input type="time" value={form.scheduledTime} onChange={e => setForm(f => ({ ...f, scheduledTime: e.target.value }))} className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            {editing && (
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Status</label>
                <select value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  {Object.entries(STATUS_CFG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </div>
            )}
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Observações</label>
              <Input value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="Referência, instruções de entrega..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => { setOpen(false); setEditing(null); setForm(emptyForm); }}>Cancelar</Button>
              <Button className="flex-1 bg-amber-600 hover:bg-amber-700" disabled={!form.clientName || !form.address || !form.products || !form.scheduledDate}
                onClick={() => {
                  const data = { ...form, clientId: form.clientId ? parseInt(form.clientId) : null, amount: parseFloat(form.amount) || 0, saleId: form.saleId ? parseInt(form.saleId) : null };
                  editing ? save.mutate(data) : create.mutate(data);
                }}>
                {editing ? "Salvar" : "Agendar Entrega"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
