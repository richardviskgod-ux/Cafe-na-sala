import { useState } from "react";
import { Plus, Wrench, Trash2, Printer, Clock, CheckCircle2, AlertCircle, XCircle, ChevronDown } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { DashboardLayout } from "./DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency } from "@/lib/utils";
import {
  useListOrders,
  useCreateOrder,
  useUpdateOrderStatus,
  useDeleteOrder,
  useListClients,
  getListOrdersQueryKey,
  type ServiceOrderEntry,
} from "@workspace/api-client-react";

const STATUSES = [
  { value: "pendente",       label: "Pendente",      icon: Clock,         color: "text-amber-400",  bg: "bg-amber-500/15  border-amber-500/30"  },
  { value: "em execução",    label: "Em execução",   icon: AlertCircle,   color: "text-blue-400",   bg: "bg-blue-500/15   border-blue-500/30"   },
  { value: "pronto",         label: "Pronto",        icon: CheckCircle2,  color: "text-emerald-400", bg: "bg-emerald-500/15 border-emerald-500/30" },
  { value: "cancelada",      label: "Cancelada",     icon: XCircle,       color: "text-gray-400",   bg: "bg-gray-500/15   border-gray-500/30"   },
];

function getStatus(val: string) {
  return STATUSES.find(s => s.value === val) ?? STATUSES[0];
}

function printOS(o: ServiceOrderEntry) {
  const w = window.open("", "_blank", "width=620,height=800");
  if (!w) return;
  w.document.write(`<!DOCTYPE html>
<html><head><meta charset="utf-8"/><title>OS #${o.id}</title>
<style>*{margin:0;padding:0;box-sizing:border-box;}body{font-family:'Segoe UI',sans-serif;padding:32px;color:#111;font-size:13px;}
.header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #6d28d9;padding-bottom:14px;margin-bottom:20px;}
.company h1{font-size:20px;font-weight:800;color:#6d28d9;}
.company p{color:#888;font-size:11px;}
.os-num{text-align:right;}
.os-num h2{font-size:22px;font-weight:900;color:#6d28d9;}
.os-num p{font-size:11px;color:#888;}
.section{margin-bottom:16px;}
.section label{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#6d28d9;}
.section p{font-size:13px;margin-top:3px;color:#111;}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px;}
.status{display:inline-block;padding:4px 12px;border-radius:99px;font-size:11px;font-weight:700;border:1.5px solid #6d28d9;color:#6d28d9;text-transform:uppercase;}
.price-box{background:#f5f3ff;border:1px solid #ddd6fe;border-radius:8px;padding:12px 16px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;}
.price-box span{font-size:11px;color:#6d28d9;font-weight:600;}
.price-box strong{font-size:20px;color:#6d28d9;font-weight:900;}
.footer{margin-top:24px;border-top:1px solid #eee;padding-top:12px;display:flex;justify-content:space-between;font-size:11px;color:#aaa;}
.sig-line{border-top:1px solid #ccc;width:180px;margin-top:40px;padding-top:4px;font-size:10px;color:#888;text-align:center;}
@media print{body{padding:16px}}</style>
</head><body>
<div class="header">
  <div class="company"><h1>☕ Coffee in the Room</h1><p>Ordem de Serviço</p></div>
  <div class="os-num"><h2>OS #${String(o.id).padStart(4,"0")}</h2><p>Emitida em ${o.createdAtFormatted}</p></div>
</div>
<div class="grid2">
  <div class="section"><label>Cliente</label><p>${o.clientName}</p></div>
  <div class="section"><label>Aparelho</label><p>${o.device}</p></div>
</div>
<div class="section"><label>Problema Relatado</label><p>${o.problem}</p></div>
${o.service ? `<div class="section"><label>Serviço a Realizar</label><p>${o.service}</p></div>` : ""}
${o.notes ? `<div class="section"><label>Observações</label><p>${o.notes}</p></div>` : ""}
<div class="price-box"><span>Valor do Serviço</span><strong>R$ ${o.price.toFixed(2)}</strong></div>
<div class="section"><label>Status</label><br/><span class="status">${o.status.toUpperCase()}</span></div>
<div class="footer">
  <span>Coffee in the Room</span>
  <span>OS #${String(o.id).padStart(4,"0")} · ${o.createdAtFormatted}</span>
</div>
<div style="margin-top:32px;display:flex;gap:48px;">
  <div class="sig-line">Assinatura do Técnico</div>
  <div class="sig-line">Assinatura do Cliente</div>
</div>
<script>window.onload=()=>{window.print();}<\/script>
</body></html>`);
  w.document.close();
}

const emptyForm = { clientName: "", device: "", problem: "", service: "", price: "", notes: "" };

export default function ServiceOrders() {
  const [isOpen, setIsOpen] = useState(false);
  const [filter, setFilter] = useState<string>("all");
  const [form, setForm] = useState(emptyForm);

  const { toast } = useToast();
  const queryClient = useQueryClient();
  const refetch = () => queryClient.refetchQueries({ queryKey: getListOrdersQueryKey() });

  const { data: orders = [], isLoading } = useListOrders();
  const { data: clients = [] } = useListClients();

  const create = useCreateOrder({
    mutation: {
      onSuccess: () => {
        refetch();
        setIsOpen(false);
        setForm(emptyForm);
        toast({ title: "Ordem de serviço criada!" });
      },
      onError: () => toast({ title: "Erro ao criar OS.", variant: "destructive" }),
    },
  });

  const updateStatus = useUpdateOrderStatus({
    mutation: { onSuccess: () => { refetch(); toast({ title: "Status atualizado!" }); } },
  });

  const remove = useDeleteOrder({
    mutation: { onSuccess: () => { refetch(); toast({ title: "OS removida!" }); } },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    create.mutate({ data: { clientName: form.clientName, device: form.device, problem: form.problem, service: form.service, price: parseFloat(form.price || "0"), notes: form.notes || null } });
  };

  const filtered = filter === "all" ? orders : orders.filter(o => o.status === filter);

  // summary
  const counts = STATUSES.map(s => ({ ...s, count: orders.filter(o => o.status === s.value).length }));

  return (
    <DashboardLayout>
      <div className="flex justify-between items-start mb-8">
        <div>
          <h1 className="text-4xl font-display font-bold text-white mb-2">Ordens de Serviço</h1>
          <p className="text-muted-foreground">Gerenciamento técnico de equipamentos</p>
        </div>
        <Button onClick={() => setIsOpen(true)}>
          <Plus className="w-5 h-5 mr-2" />
          Nova OS
        </Button>
      </div>

      {/* Status summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
        {counts.map(s => {
          const Icon = s.icon;
          return (
            <button key={s.value} onClick={() => setFilter(filter === s.value ? "all" : s.value)}
              className={`rounded-2xl border p-4 text-left transition-all ${s.bg} ${filter === s.value ? "ring-2 ring-white/20" : "opacity-80 hover:opacity-100"}`}>
              <Icon className={`w-5 h-5 ${s.color} mb-2`} />
              <p className="text-white font-bold text-2xl">{s.count}</p>
              <p className="text-xs text-muted-foreground">{s.label}</p>
            </button>
          );
        })}
      </div>

      {/* Filter pills */}
      <div className="flex gap-2 mb-4 flex-wrap">
        <Button size="sm" variant={filter === "all" ? "default" : "outline"}
          className={filter !== "all" ? "border-white/10 text-muted-foreground" : ""}
          onClick={() => setFilter("all")}>Todas ({orders.length})</Button>
        {STATUSES.map(s => (
          <Button key={s.value} size="sm" variant={filter === s.value ? "default" : "outline"}
            className={filter !== s.value ? "border-white/10 text-muted-foreground" : ""}
            onClick={() => setFilter(filter === s.value ? "all" : s.value)}>
            {s.label}
          </Button>
        ))}
      </div>

      {/* List */}
      {isLoading ? (
        <div className="space-y-3">{[1,2,3].map(i => <Card key={i} className="animate-pulse h-24 bg-white/5" />)}</div>
      ) : (
        <div className="space-y-3">
          {filtered.length === 0 && (
            <div className="py-16 text-center text-muted-foreground border border-dashed border-white/10 rounded-2xl">
              <Wrench className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p>Nenhuma ordem de serviço encontrada.</p>
            </div>
          )}
          {filtered.map((o: ServiceOrderEntry) => {
            const st = getStatus(o.status);
            const Icon = st.icon;
            return (
              <Card key={o.id} className="bg-black/20 border-white/5 hover:bg-black/30 transition-colors">
                <CardContent className="p-4">
                  <div className="flex items-start gap-3">
                    {/* Status icon */}
                    <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${st.bg}`}>
                      <Icon className={`w-5 h-5 ${st.color}`} />
                    </div>

                    {/* Main info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-white text-base">OS #{String(o.id).padStart(4, "0")}</span>
                        <span className="text-sm text-muted-foreground">·</span>
                        <span className="text-sm text-white font-medium">{o.clientName}</span>
                        <span className="text-sm text-muted-foreground">·</span>
                        <span className="text-sm text-muted-foreground">{o.device}</span>
                        <span className={`ml-auto text-xs font-semibold px-2 py-0.5 rounded-full border ${st.bg} ${st.color}`}>{st.label}</span>
                      </div>
                      <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{o.problem}</p>
                      {o.service && <p className="text-xs text-primary mt-0.5">Serviço: {o.service}</p>}
                      {o.notes && <p className="text-xs text-muted-foreground/70 mt-0.5 italic">{o.notes}</p>}

                      {/* Bottom row */}
                      <div className="flex items-center gap-3 mt-3 flex-wrap">
                        <span className="text-white font-bold">{formatCurrency(o.price)}</span>
                        <span className="text-xs text-muted-foreground">{o.createdAtFormatted}</span>

                        {/* Status selector */}
                        <div className="flex items-center gap-1 ml-auto">
                          <div className="relative">
                            <select
                              value={o.status}
                              onChange={e => updateStatus.mutate({ id: o.id, status: e.target.value })}
                              className="appearance-none bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-foreground pr-7 cursor-pointer hover:bg-white/10 transition-colors focus:outline-none focus:ring-1 focus:ring-primary">
                              {STATUSES.map(s => <option key={s.value} value={s.value} className="bg-[#1a0a2e]">{s.label}</option>)}
                            </select>
                            <ChevronDown className="w-3 h-3 text-muted-foreground absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                          </div>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-blue-400 hover:bg-blue-500/10" title="Imprimir OS" onClick={() => printOS(o)}>
                            <Printer className="w-4 h-4" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10" title="Remover OS"
                            onClick={() => { if (confirm(`Remover OS #${String(o.id).padStart(4,"0")}?`)) remove.mutate({ id: o.id }); }}>
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* New OS Dialog */}
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent onClose={() => setIsOpen(false)}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Wrench className="w-5 h-5 text-primary" />
              Nova Ordem de Serviço
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 mt-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2 space-y-2">
                <label className="text-sm font-medium text-white/80">Cliente</label>
                <select
                  required
                  className="flex h-11 w-full rounded-xl border border-white/10 bg-black/20 px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  value={form.clientName}
                  onChange={e => setForm(f => ({ ...f, clientName: e.target.value }))}>
                  <option value="" disabled className="bg-[#2b0a3d]">Selecione ou digite</option>
                  <option value="Avulso" className="bg-[#2b0a3d] font-bold">Cliente Avulso</option>
                  {clients.map(c => (
                    <option key={c.id} value={c.name} className="bg-[#2b0a3d]">{c.name}</option>
                  ))}
                </select>
                {/* Allow free text override */}
                <Input
                  placeholder="Ou digite o nome do cliente..."
                  value={form.clientName === "Avulso" ? "" : form.clientName}
                  onChange={e => setForm(f => ({ ...f, clientName: e.target.value }))}
                  className="mt-1"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-white/80">Aparelho</label>
                <Input required value={form.device} onChange={e => setForm(f => ({ ...f, device: e.target.value }))} placeholder="Ex: iPhone 13, Notebook Dell..." />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-white/80">Valor (R$)</label>
                <Input type="number" min="0" step="0.01" value={form.price} onChange={e => setForm(f => ({ ...f, price: e.target.value }))} placeholder="0.00" className="text-lg font-bold" />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-white/80">Problema Relatado</label>
              <Input required value={form.problem} onChange={e => setForm(f => ({ ...f, problem: e.target.value }))} placeholder="Descreva o problema do cliente..." />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-white/80">Serviço a Realizar — opcional</label>
              <Input value={form.service} onChange={e => setForm(f => ({ ...f, service: e.target.value }))} placeholder="Ex: Troca de tela, formatação..." />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-white/80">Observações — opcional</label>
              <Input value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="Senhas, acessórios, prazo..." />
            </div>
            <Button type="submit" className="w-full h-12 text-base mt-2" disabled={create.isPending}>
              {create.isPending ? "Criando..." : "Criar Ordem de Serviço"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
