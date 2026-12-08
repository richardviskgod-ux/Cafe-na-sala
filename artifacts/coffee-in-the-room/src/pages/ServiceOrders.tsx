import { useState } from "react";
import { useLocation } from "wouter";
import {
  Plus, Wrench, Trash2, Printer, Clock, CheckCircle2, AlertCircle, XCircle,
  ChevronDown, Car, Package, ShoppingCart, RotateCcw,
} from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DashboardLayout } from "./DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency } from "@/lib/utils";
import {
  useListClients,
  useListProducts,
  getListProductsQueryKey,
} from "@workspace/api-client-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

interface OrderPart {
  id: number;
  orderId: number;
  productId: number;
  productName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  status: "reserved" | "billed" | "released";
}

interface WorkshopOrder {
  id: number;
  clientId: number | null;
  clientName: string;
  vehicleId: number | null;
  vehicleLabel: string | null;
  device: string;
  problem: string;
  service: string;
  price: number;
  partsTotal: number;
  grandTotal: number;
  status: string;
  notes: string | null;
  pdvPaidAt: string | null;
  parts: OrderPart[];
  createdAt: string;
  createdAtFormatted: string;
}

interface VehicleItem {
  id: number;
  clientId: number;
  clientName: string;
  plate: string;
  vin: string;
  model: string;
  label: string;
}

const STATUSES = [
  { value: "pendente", label: "Pendente", icon: Clock, color: "text-amber-400", bg: "bg-amber-500/15 border-amber-500/30" },
  { value: "em execução", label: "Em execução", icon: AlertCircle, color: "text-blue-400", bg: "bg-blue-500/15 border-blue-500/30" },
  { value: "pronto", label: "Pronto", icon: CheckCircle2, color: "text-emerald-400", bg: "bg-emerald-500/15 border-emerald-500/30" },
  { value: "cancelada", label: "Cancelada", icon: XCircle, color: "text-gray-400", bg: "bg-gray-500/15 border-gray-500/30" },
];

function getStatus(val: string) {
  return STATUSES.find((s) => s.value === val) ?? STATUSES[0];
}

function printOS(o: WorkshopOrder) {
  const w = window.open("", "_blank", "width=620,height=800");
  if (!w) return;
  const partsHtml = o.parts.length > 0
    ? `<div class="section"><label>Peças Reservadas / Aplicadas</label>
        <table style="width:100%;border-collapse:collapse;margin-top:6px;font-size:12px;">
          <thead><tr style="border-bottom:1px solid #ddd;"><th align="left">Peça</th><th align="center">Qtd</th><th align="right">Subtotal</th></tr></thead>
          <tbody>${o.parts.map((p) => `<tr style="border-bottom:1px solid #f3f3f3;"><td style="padding:4px 0;">${p.productName}</td><td align="center">${p.quantity}</td><td align="right">R$ ${p.subtotal.toFixed(2)}</td></tr>`).join("")}</tbody>
        </table>
      </div>`
    : "";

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
  <div class="company"><h1>Yuki Sistema</h1><p>Ordem de Serviço</p></div>
  <div class="os-num"><h2>OS #${String(o.id).padStart(4, "0")}</h2><p>Emitida em ${o.createdAtFormatted}</p></div>
</div>
<div class="grid2">
  <div class="section"><label>Cliente</label><p>${o.clientName}</p></div>
  <div class="section"><label>Veículo / Equipamento</label><p>${o.vehicleLabel || o.device}</p></div>
</div>
<div class="section"><label>Problema Relatado</label><p>${o.problem}</p></div>
${o.service ? `<div class="section"><label>Serviço a Realizar</label><p>${o.service}</p></div>` : ""}
${partsHtml}
${o.notes ? `<div class="section"><label>Observações</label><p>${o.notes}</p></div>` : ""}
<div class="price-box"><span>Total Geral (Mão de obra R$ ${o.price.toFixed(2)} + Peças R$ ${o.partsTotal.toFixed(2)})</span><strong>R$ ${o.grandTotal.toFixed(2)}</strong></div>
<div class="section"><label>Status</label><br/><span class="status">${o.status.toUpperCase()}</span></div>
<div class="footer">
  <span>Yuki Sistema</span>
  <span>OS #${String(o.id).padStart(4, "0")} · ${o.createdAtFormatted}</span>
</div>
<div style="margin-top:32px;display:flex;gap:48px;">
  <div class="sig-line">Assinatura do Técnico</div>
  <div class="sig-line">Assinatura do Cliente</div>
</div>
<script>window.onload=()=>{window.print();}<\/script>
</body></html>`);
  w.document.close();
}

const emptyForm = {
  clientId: "",
  clientName: "",
  vehicleId: "",
  device: "",
  problem: "",
  service: "",
  price: "",
  notes: "",
};

const emptyVehicle = { clientId: "", plate: "", model: "", vin: "" };

export default function ServiceOrders() {
  const [, setLocation] = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [vehicleOpen, setVehicleOpen] = useState(false);
  const [partModalOrder, setPartModalOrder] = useState<WorkshopOrder | null>(null);
  const [selectedProductId, setSelectedProductId] = useState("");
  const [partQty, setPartQty] = useState("1");
  const [busyAction, setBusyAction] = useState(false);

  const [filter, setFilter] = useState<string>("all");
  const [form, setForm] = useState(emptyForm);
  const [vehForm, setVehForm] = useState(emptyVehicle);

  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: orders = [], isLoading } = useQuery<WorkshopOrder[]>({
    queryKey: ["workshop-orders"],
    queryFn: async () => {
      const r = await fetch(`${BASE}/api/orders`, { credentials: "include" });
      if (!r.ok) throw new Error("Erro ao carregar OS");
      return r.json();
    },
  });

  const { data: vehicles = [] } = useQuery<VehicleItem[]>({
    queryKey: ["workshop-vehicles"],
    queryFn: async () => {
      const r = await fetch(`${BASE}/api/orders/vehicles`, { credentials: "include" });
      if (!r.ok) return [];
      return r.json();
    },
  });

  const { data: clients = [] } = useListClients();
  const { data: products = [] } = useListProducts();

  const refetchAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["workshop-orders"] }),
      queryClient.invalidateQueries({ queryKey: ["workshop-vehicles"] }),
      queryClient.refetchQueries({ queryKey: getListProductsQueryKey() }),
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      const chosenVehicle = vehicles.find((v) => String(v.id) === form.vehicleId);
      const res = await fetch(`${BASE}/api/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          clientId: form.clientId ? Number(form.clientId) : null,
          clientName: form.clientName.trim(),
          vehicleId: chosenVehicle?.id ?? null,
          vehicleLabel: chosenVehicle?.label ?? null,
          device: form.device.trim() || chosenVehicle?.label || "",
          problem: form.problem.trim(),
          service: form.service.trim(),
          price: parseFloat(form.price || "0"),
          notes: form.notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: data.error || "Erro ao criar OS.", variant: "destructive" });
        return;
      }
      await refetchAll();
      setIsOpen(false);
      setForm(emptyForm);
      toast({ title: "Ordem de serviço criada!" });
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      const res = await fetch(`${BASE}/api/orders/vehicles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          clientId: Number(vehForm.clientId),
          plate: vehForm.plate,
          model: vehForm.model,
          vin: vehForm.vin,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: data.error || "Erro ao cadastrar veículo.", variant: "destructive" });
        return;
      }
      await refetchAll();
      setVehicleOpen(false);
      setVehForm(emptyVehicle);
      toast({ title: `Veículo ${data.plate} cadastrado!` });
    } finally {
      setBusyAction(false);
    }
  };

  const handleReservePart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partModalOrder || !selectedProductId) return;
    setBusyAction(true);
    try {
      const res = await fetch(`${BASE}/api/orders/${partModalOrder.id}/parts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          productId: Number(selectedProductId),
          quantity: Math.max(1, parseInt(partQty || "1", 10)),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: data.error || "Erro ao reservar peça.", variant: "destructive" });
        return;
      }
      await refetchAll();
      setSelectedProductId("");
      setPartQty("1");
      setPartModalOrder(null);
      toast({ title: "Peça reservada no estoque!", description: `${data.quantity}x ${data.productName} vinculada à OS #${String(partModalOrder.id).padStart(4, "0")}.` });
    } finally {
      setBusyAction(false);
    }
  };

  const handleReleasePart = async (orderId: number, partId: number) => {
    const res = await fetch(`${BASE}/api/orders/${orderId}/parts/${partId}`, {
      method: "DELETE",
      credentials: "include",
    });
    const data = await res.json();
    if (!res.ok) {
      toast({ title: data.error || "Erro ao estornar peça.", variant: "destructive" });
      return;
    }
    await refetchAll();
    toast({ title: "Reserva estornada e devolvida ao estoque!" });
  };

  const handleUpdateStatus = async (id: number, status: string) => {
    const res = await fetch(`${BASE}/api/orders/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      await refetchAll();
      toast({ title: "Status atualizado!" });
    }
  };

  const handleDeleteOrder = async (id: number) => {
    const res = await fetch(`${BASE}/api/orders/${id}`, {
      method: "DELETE",
      credentials: "include",
    });
    if (res.ok) {
      await refetchAll();
      toast({ title: "OS removida e eventuais peças reservadas estornadas." });
    }
  };

  const filtered = filter === "all" ? orders : orders.filter((o) => o.status === filter);
  const counts = {
    all: orders.length,
    pendente: orders.filter((o) => o.status === "pendente").length,
    "em execução": orders.filter((o) => o.status === "em execução").length,
    pronto: orders.filter((o) => o.status === "pronto").length,
    cancelada: orders.filter((o) => o.status === "cancelada").length,
  };

  const filteredVehiclesForClient = form.clientId
    ? vehicles.filter((v) => String(v.clientId) === form.clientId)
    : vehicles;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <Wrench className="w-8 h-8 text-primary" />
              Oficina e Ordens de Serviço
            </h1>
            <p className="text-muted-foreground mt-1">
              Cadastre veículos, reserve peças do estoque na OS e envie direto para cobrança no PDV.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Button variant="outline" onClick={() => setVehicleOpen(true)} className="border-white/15">
              <Car className="w-4 h-4 mr-2 text-violet-400" /> Veículos ({vehicles.length})
            </Button>
            <Button onClick={() => setIsOpen(true)} className="shadow-lg shadow-primary/25">
              <Plus className="w-4 h-4 mr-2" /> Nova OS
            </Button>
          </div>
        </div>

        {/* Status filter pills */}
        <div className="flex flex-wrap gap-2">
          {[
            { value: "all", label: `Todas (${counts.all})` },
            { value: "pendente", label: `Pendente (${counts.pendente})` },
            { value: "em execução", label: `Em execução (${counts["em execução"]})` },
            { value: "pronto", label: `Pronto (${counts.pronto})` },
            { value: "cancelada", label: `Cancelada (${counts.cancelada})` },
          ].map((tab) => (
            <button
              key={tab.value}
              onClick={() => setFilter(tab.value)}
              className={`px-4 py-2 rounded-xl text-sm font-medium transition-all border ${
                filter === tab.value
                  ? "bg-primary/20 text-white border-primary/50"
                  : "bg-card/40 text-muted-foreground border-white/10 hover:text-white hover:bg-white/5"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Orders list */}
        {isLoading ? (
          <div className="text-center py-12 text-muted-foreground">Carregando...</div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">
            <Wrench className="w-12 h-12 mx-auto mb-3 opacity-20" />
            <p className="text-lg">Nenhuma ordem de serviço encontrada.</p>
            <p className="text-sm mt-1">Clique em "Nova OS" para registrar um atendimento.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filtered.map((o) => {
              const st = getStatus(o.status);
              const StatusIcon = st.icon;
              return (
                <Card key={o.id} className="bg-card/60 border-white/5 hover:border-white/10 transition-colors">
                  <CardContent className="p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-mono font-bold text-primary bg-primary/15 px-2 py-0.5 rounded">
                            OS #{String(o.id).padStart(4, "0")}
                          </span>
                          <span className="text-xs text-muted-foreground">{o.createdAtFormatted}</span>
                          {o.pdvPaidAt && (
                            <span className="text-[11px] font-semibold text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                              Cobrada no PDV
                            </span>
                          )}
                        </div>
                        <h3 className="text-white font-semibold mt-1.5 text-base">{o.clientName}</h3>
                        <p className="text-sm text-primary/90 font-medium flex items-center gap-1.5 mt-0.5">
                          {o.vehicleLabel ? <Car className="w-3.5 h-3.5 shrink-0" /> : null}
                          <span>{o.vehicleLabel || o.device}</span>
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-white" onClick={() => printOS(o)} title="Imprimir OS">
                          <Printer className="w-4 h-4" />
                        </Button>
                        <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-red-400" onClick={() => handleDeleteOrder(o.id)} title="Remover OS">
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-1.5 text-sm">
                      <div>
                        <span className="text-xs text-muted-foreground uppercase tracking-wider">Problema: </span>
                        <span className="text-white/90">{o.problem}</span>
                      </div>
                      {o.service && (
                        <div>
                          <span className="text-xs text-muted-foreground uppercase tracking-wider">Serviço: </span>
                          <span className="text-white/80">{o.service}</span>
                        </div>
                      )}
                      {o.notes && (
                        <div>
                          <span className="text-xs text-muted-foreground uppercase tracking-wider">Obs: </span>
                          <span className="text-muted-foreground">{o.notes}</span>
                        </div>
                      )}
                    </div>

                    {/* Reserved Parts Box */}
                    <div className="rounded-xl bg-black/30 border border-white/5 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-white/80 flex items-center gap-1.5">
                          <Package className="w-3.5 h-3.5 text-violet-400" />
                          Peças reservadas ({o.parts.length})
                        </p>
                        {!o.pdvPaidAt && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs border-violet-500/30 text-violet-200 hover:bg-violet-500/15"
                            onClick={() => {
                              setPartModalOrder(o);
                              setSelectedProductId("");
                              setPartQty("1");
                            }}
                          >
                            <Plus className="w-3 h-3 mr-1" /> Reservar peça
                          </Button>
                        )}
                      </div>

                      {o.parts.length === 0 ? (
                        <p className="text-xs text-muted-foreground">Nenhuma peça reservada do estoque nesta OS.</p>
                      ) : (
                        <div className="space-y-1.5">
                          {o.parts.map((part) => (
                            <div key={part.id} className="flex items-center justify-between gap-2 text-xs bg-white/5 rounded-lg px-2.5 py-1.5">
                              <div className="min-w-0">
                                <p className="text-white font-medium truncate">{part.productName}</p>
                                <p className="text-[11px] text-muted-foreground">
                                  {part.quantity}x {formatCurrency(part.unitPrice)} · {part.status === "billed" ? "Faturada" : "Reservada no estoque"}
                                </p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="font-semibold text-emerald-400">{formatCurrency(part.subtotal)}</span>
                                {part.status === "reserved" && !o.pdvPaidAt && (
                                  <button
                                    type="button"
                                    onClick={() => handleReleasePart(o.id, part.id)}
                                    title="Estornar reserva para o estoque"
                                    className="text-muted-foreground hover:text-amber-300"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Footer: Totals + Status + Send to PDV */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/5">
                      <div>
                        <p className="text-[11px] text-muted-foreground">
                          Mão de obra {formatCurrency(o.price)} + Peças {formatCurrency(o.partsTotal)}
                        </p>
                        <p className="text-lg font-display font-bold text-white">{formatCurrency(o.grandTotal)}</p>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        {!o.pdvPaidAt && o.status !== "cancelada" && o.grandTotal > 0 && (
                          <Button
                            size="sm"
                            className="h-8 text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                            onClick={() => setLocation(`/pdv?orderId=${o.id}`)}
                          >
                            <ShoppingCart className="w-3.5 h-3.5 mr-1.5" /> Cobrar no PDV
                          </Button>
                        )}

                        <div className="relative">
                          <select
                            value={o.status}
                            onChange={(e) => handleUpdateStatus(o.id, e.target.value)}
                            className={`appearance-none pl-7 pr-7 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer focus:outline-none ${st.bg} ${st.color}`}
                          >
                            {STATUSES.map((s) => (
                              <option key={s.value} value={s.value} className="bg-zinc-900 text-white">
                                {s.label}
                              </option>
                            ))}
                          </select>
                          <StatusIcon className={`w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none ${st.color}`} />
                          <ChevronDown className={`w-3 h-3 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none ${st.color}`} />
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal: Nova OS */}
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="bg-card border-white/10 text-white sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Nova Ordem de Serviço</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 mt-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Cliente *</label>
              <select
                value={form.clientId}
                onChange={(e) => {
                  const cid = e.target.value;
                  const found = (clients as any[]).find((c) => String(c.id) === cid);
                  setForm({
                    ...form,
                    clientId: cid,
                    clientName: found ? found.name : form.clientName,
                    vehicleId: "",
                  });
                }}
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white mb-2"
              >
                <option value="">Selecionar cliente cadastrado (opcional)</option>
                {(clients as any[]).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <Input
                required
                placeholder="Nome do cliente"
                value={form.clientName}
                onChange={(e) => setForm({ ...form, clientName: e.target.value })}
                className="bg-black/30 border-white/10"
              />
            </div>

            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Veículo cadastrado (opcional)</label>
              <select
                value={form.vehicleId}
                onChange={(e) => {
                  const vid = e.target.value;
                  const v = vehicles.find((x) => String(x.id) === vid);
                  setForm({
                    ...form,
                    vehicleId: vid,
                    device: v ? v.label : form.device,
                    clientId: v && !form.clientId ? String(v.clientId) : form.clientId,
                    clientName: v && !form.clientName ? v.clientName : form.clientName,
                  });
                }}
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
              >
                <option value="">Sem veículo vinculado (digitar abaixo)</option>
                {filteredVehiclesForClient.map((v) => (
                  <option key={v.id} value={v.id}>{v.label}{v.clientName ? ` · ${v.clientName}` : ""}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Veículo / Equipamento *</label>
              <Input
                required
                placeholder="Ex: ABC1D23 — Honda Civic 2020 ou iPhone 14"
                value={form.device}
                onChange={(e) => setForm({ ...form, device: e.target.value })}
                className="bg-black/30 border-white/10"
              />
            </div>

            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Problema relatado *</label>
              <Input
                required
                placeholder="Ex: Revisão de freios e troca de óleo"
                value={form.problem}
                onChange={(e) => setForm({ ...form, problem: e.target.value })}
                className="bg-black/30 border-white/10"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Serviço / Mão de obra</label>
                <Input
                  placeholder="Ex: Troca de pastilhas"
                  value={form.service}
                  onChange={(e) => setForm({ ...form, service: e.target.value })}
                  className="bg-black/30 border-white/10"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Valor mão de obra (R$)</label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0,00"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  className="bg-black/30 border-white/10"
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Observações</label>
              <Input
                placeholder="Prazo, km atual, garantia..."
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="bg-black/30 border-white/10"
              />
            </div>

            <Button type="submit" className="w-full" disabled={busyAction}>
              {busyAction ? "Salvando..." : "Criar Ordem de Serviço"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Cadastro de Veículos */}
      <Dialog open={vehicleOpen} onOpenChange={setVehicleOpen}>
        <DialogContent className="bg-card border-white/10 text-white sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Car className="w-5 h-5 text-violet-400" /> Cadastro de Veículos
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateVehicle} className="space-y-3 mt-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Cliente proprietário *</label>
              <select
                required
                value={vehForm.clientId}
                onChange={(e) => setVehForm({ ...vehForm, clientId: e.target.value })}
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
              >
                <option value="">Selecione o cliente...</option>
                {(clients as any[]).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Placa *</label>
                <Input
                  required
                  placeholder="ABC1D23"
                  value={vehForm.plate}
                  onChange={(e) => setVehForm({ ...vehForm, plate: e.target.value.toUpperCase() })}
                  className="bg-black/30 border-white/10 font-mono"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Modelo / Ano *</label>
                <Input
                  required
                  placeholder="Honda Civic 2020"
                  value={vehForm.model}
                  onChange={(e) => setVehForm({ ...vehForm, model: e.target.value })}
                  className="bg-black/30 border-white/10"
                />
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Chassi / VIN (opcional)</label>
              <Input
                placeholder="Opcional"
                value={vehForm.vin}
                onChange={(e) => setVehForm({ ...vehForm, vin: e.target.value.toUpperCase() })}
                className="bg-black/30 border-white/10 font-mono"
              />
            </div>
            <Button type="submit" className="w-full bg-violet-600 hover:bg-violet-500" disabled={busyAction}>
              {busyAction ? "Salvando..." : "Cadastrar Veículo"}
            </Button>
          </form>

          {vehicles.length > 0 && (
            <div className="mt-4 pt-4 border-t border-white/10 space-y-1.5 max-h-48 overflow-y-auto">
              <p className="text-xs font-semibold text-muted-foreground">Veículos cadastrados</p>
              {vehicles.map((v) => (
                <div key={v.id} className="flex items-center justify-between text-xs bg-white/5 rounded-lg px-3 py-2">
                  <span className="font-mono font-bold text-white">{v.plate}</span>
                  <span className="text-white/80 truncate px-2">{v.model}</span>
                  <span className="text-muted-foreground truncate">{v.clientName}</span>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal: Reservar Peça do Estoque */}
      <Dialog open={!!partModalOrder} onOpenChange={(v) => { if (!v) setPartModalOrder(null); }}>
        <DialogContent className="bg-card border-white/10 text-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Package className="w-5 h-5 text-violet-400" />
              Reservar peça para OS #{partModalOrder ? String(partModalOrder.id).padStart(4, "0") : ""}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleReservePart} className="space-y-4 mt-2">
            <p className="text-xs text-muted-foreground">
              A quantidade escolhida é reservada imediatamente no estoque e incluída no total desta OS para cobrança no PDV.
            </p>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Peça / Produto no estoque *</label>
              <select
                required
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
              >
                <option value="">Selecione a peça...</option>
                {(products as any[])
                  .filter((p) => p.stock > 0)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — Est: {p.stock} · {formatCurrency(parseFloat(p.price))}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Quantidade *</label>
              <Input
                type="number"
                min="1"
                required
                value={partQty}
                onChange={(e) => setPartQty(e.target.value)}
                className="bg-black/30 border-white/10"
              />
            </div>
            <Button type="submit" className="w-full bg-violet-600 hover:bg-violet-500" disabled={busyAction || !selectedProductId}>
              {busyAction ? "Reservando..." : "Confirmar Reserva"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
