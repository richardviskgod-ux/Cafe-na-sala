import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Car, Plus, Trash2, Pencil, AlertTriangle, CheckCircle, Wrench, Download, Fuel } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Vehicle {
  id: number; plate: string; model: string; year: number; driver?: string;
  fuel: string; status: string; lastMaintenance?: string; nextMaintenance?: string;
  odometer: number; fuelCost: number; maintenanceCost: number; notes?: string; createdAt: string;
}

const STATUS_CFG: Record<string, { label: string; color: string; bg: string }> = {
  active: { label: "Ativo", color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
  maintenance: { label: "Manutenção", color: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/20" },
  inactive: { label: "Inativo", color: "text-muted-foreground", bg: "bg-white/5 border-white/10" },
};

const FUELS = ["Gasolina", "Diesel", "Etanol", "Flex", "Elétrico", "GNV"];
const emptyForm = { plate: "", model: "", year: new Date().getFullYear().toString(), driver: "", fuel: "Gasolina", status: "active", lastMaintenance: "", nextMaintenance: "", odometer: "0", fuelCost: "0", maintenanceCost: "0", notes: "" };

export default function ControleFrota() {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [form, setForm] = useState(emptyForm);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: vehicles = [] } = useQuery<Vehicle[]>({
    queryKey: ["fleet"], queryFn: () => apiFetch("/api/fleet"), retry: false, initialData: [],
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/fleet", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["fleet"] }); toast({ title: "Veículo cadastrado!" }); setOpen(false); setForm(emptyForm); },
    onError: () => toast({ title: "Erro ao cadastrar veículo", variant: "destructive" }),
  });

  const save = useMutation({
    mutationFn: (data: any) => apiFetch(`/api/fleet/${editing!.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["fleet"] }); toast({ title: "Veículo atualizado!" }); setOpen(false); setEditing(null); setForm(emptyForm); },
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/fleet/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["fleet"] }),
  });

  const today = new Date().toISOString().substring(0, 10);
  const in30 = new Date(Date.now() + 30 * 86400000).toISOString().substring(0, 10);

  const stats = useMemo(() => ({
    total: (vehicles as Vehicle[]).length,
    active: (vehicles as Vehicle[]).filter(v => v.status === "active").length,
    maintenance: (vehicles as Vehicle[]).filter(v => v.status === "maintenance").length,
    totalCost: (vehicles as Vehicle[]).reduce((a, v) => a + v.fuelCost + v.maintenanceCost, 0),
    maintenanceDue: (vehicles as Vehicle[]).filter(v => v.nextMaintenance && v.nextMaintenance <= in30 && v.status === "active").length,
  }), [vehicles, in30]);

  function openCreate() { setEditing(null); setForm(emptyForm); setOpen(true); }
  function openEdit(v: Vehicle) {
    setEditing(v);
    setForm({ plate: v.plate, model: v.model, year: v.year.toString(), driver: v.driver || "", fuel: v.fuel, status: v.status, lastMaintenance: v.lastMaintenance || "", nextMaintenance: v.nextMaintenance || "", odometer: v.odometer.toString(), fuelCost: v.fuelCost.toString(), maintenanceCost: v.maintenanceCost.toString(), notes: v.notes || "" });
    setOpen(true);
  }

  function exportCSV() {
    const rows = [["Placa", "Modelo", "Ano", "Motorista", "Status", "Odômetro", "Custo Combustível", "Custo Manutenção"],
      ...(vehicles as Vehicle[]).map(v => [v.plate, v.model, v.year, v.driver || "", STATUS_CFG[v.status]?.label, v.odometer, v.fuelCost.toFixed(2), v.maintenanceCost.toFixed(2)])];
    const blob = new Blob([rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "frota.csv"; a.click();
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <Car className="w-8 h-8 text-lime-400" /> Controle de Frota
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Gerencie veículos, manutenções e custos operacionais</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="border-white/10 text-muted-foreground" onClick={exportCSV}><Download className="w-4 h-4 mr-2" /> CSV</Button>
            <Button onClick={openCreate} className="bg-lime-600 hover:bg-lime-700"><Plus className="w-4 h-4 mr-2" /> Adicionar Veículo</Button>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Total Veículos", value: stats.total, color: "text-lime-400", bg: "bg-lime-400/10 border-lime-400/20" },
            { label: "Ativos", value: stats.active, color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
            { label: "Manutenção", value: stats.maintenance, color: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/20" },
            { label: "Custo Total", value: formatCurrency(stats.totalCost), color: "text-red-400", bg: "bg-red-400/10 border-red-400/20" },
          ].map(k => (
            <Card key={k.label} className={`border ${k.bg}`}>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{k.label}</p>
                <p className={cn("text-xl font-bold", k.color)}>{k.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Maintenance alert */}
        {stats.maintenanceDue > 0 && (
          <Card className="bg-orange-500/5 border-orange-500/20">
            <CardContent className="p-3">
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-5 h-5 text-orange-400 shrink-0" />
                <p className="text-orange-400 text-sm">{stats.maintenanceDue} veículo(s) com manutenção programada nos próximos 30 dias</p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Vehicles grid */}
        {(vehicles as Vehicle[]).length === 0 ? (
          <Card className="bg-black/20 border-white/5">
            <CardContent className="py-12 text-center text-muted-foreground">
              <Car className="w-12 h-12 mx-auto mb-3 opacity-20" />
              <p>Nenhum veículo cadastrado.</p>
              <Button size="sm" className="mt-3 bg-lime-600 hover:bg-lime-700" onClick={openCreate}><Plus className="w-3.5 h-3.5 mr-1" /> Adicionar Veículo</Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {(vehicles as Vehicle[]).map(v => {
              const cfg = STATUS_CFG[v.status] || STATUS_CFG.inactive;
              const maintenanceDue = v.nextMaintenance && v.nextMaintenance <= in30 && v.status === "active";
              return (
                <Card key={v.id} className={cn("border transition-colors hover:border-white/10", maintenanceDue ? "border-orange-500/30 bg-orange-500/5" : "border-white/5 bg-black/20")}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-white font-bold text-lg">{v.plate}</p>
                          <span className={cn("text-xs px-1.5 py-0.5 rounded-full border", cfg.bg, cfg.color)}>{cfg.label}</span>
                        </div>
                        <p className="text-muted-foreground text-sm">{v.model} · {v.year}</p>
                      </div>
                      <div className="flex gap-1">
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-white" onClick={() => openEdit(v)}><Pencil className="w-3.5 h-3.5" /></Button>
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-red-400" onClick={() => remove.mutate(v.id)}><Trash2 className="w-3.5 h-3.5" /></Button>
                      </div>
                    </div>
                    <div className="space-y-2 text-xs">
                      {v.driver && (
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Motorista</span>
                          <span className="text-white">{v.driver}</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground flex items-center gap-1"><Fuel className="w-3 h-3" /> Combustível</span>
                        <span className="text-white">{v.fuel}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Odômetro</span>
                        <span className="text-white">{v.odometer.toLocaleString("pt-BR")} km</span>
                      </div>
                      {v.nextMaintenance && (
                        <div className={cn("flex items-center justify-between", maintenanceDue ? "text-orange-400" : "")}>
                          <span className={maintenanceDue ? "text-orange-400" : "text-muted-foreground"}>Próx. Manutenção</span>
                          <span className="font-medium">{new Date(v.nextMaintenance + "T12:00:00").toLocaleDateString("pt-BR")}</span>
                        </div>
                      )}
                      <div className="border-t border-white/5 pt-2 mt-2 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Custo Combustível</span>
                          <span className="text-amber-400">{formatCurrency(v.fuelCost)}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Custo Manutenção</span>
                          <span className="text-orange-400">{formatCurrency(v.maintenanceCost)}</span>
                        </div>
                        <div className="flex items-center justify-between font-bold">
                          <span className="text-muted-foreground">Total</span>
                          <span className="text-red-400">{formatCurrency(v.fuelCost + v.maintenanceCost)}</span>
                        </div>
                      </div>
                    </div>
                    {v.notes && <p className="text-xs text-muted-foreground italic mt-2">{v.notes}</p>}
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
            <DialogTitle className="text-white flex items-center gap-2"><Car className="w-5 h-5 text-lime-400" /> {editing ? "Editar" : "Adicionar"} Veículo</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-xs text-muted-foreground mb-1 block">Placa *</label>
                <Input value={form.plate} onChange={e => setForm(f => ({ ...f, plate: e.target.value.toUpperCase() }))} placeholder="AAA-0000" className="bg-black/30 border-white/10 text-white" />
              </div>
              <div><label className="text-xs text-muted-foreground mb-1 block">Ano</label>
                <Input type="number" value={form.year} onChange={e => setForm(f => ({ ...f, year: e.target.value }))} className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            <div><label className="text-xs text-muted-foreground mb-1 block">Modelo *</label>
              <Input value={form.model} onChange={e => setForm(f => ({ ...f, model: e.target.value }))} placeholder="ex: Fiat Fiorino 2022" className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-xs text-muted-foreground mb-1 block">Motorista</label>
                <Input value={form.driver} onChange={e => setForm(f => ({ ...f, driver: e.target.value }))} placeholder="Nome..." className="bg-black/30 border-white/10 text-white" />
              </div>
              <div><label className="text-xs text-muted-foreground mb-1 block">Combustível</label>
                <select value={form.fuel} onChange={e => setForm(f => ({ ...f, fuel: e.target.value }))} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  {FUELS.map(f => <option key={f} value={f}>{f}</option>)}
                </select>
              </div>
            </div>
            <div><label className="text-xs text-muted-foreground mb-1 block">Status</label>
              <select value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                {Object.entries(STATUS_CFG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            <div><label className="text-xs text-muted-foreground mb-1 block">Odômetro (km)</label>
              <Input type="number" value={form.odometer} onChange={e => setForm(f => ({ ...f, odometer: e.target.value }))} className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-xs text-muted-foreground mb-1 block">Última Manutenção</label>
                <Input type="date" value={form.lastMaintenance} onChange={e => setForm(f => ({ ...f, lastMaintenance: e.target.value }))} className="bg-black/30 border-white/10 text-white" />
              </div>
              <div><label className="text-xs text-muted-foreground mb-1 block">Próxima Manutenção</label>
                <Input type="date" value={form.nextMaintenance} onChange={e => setForm(f => ({ ...f, nextMaintenance: e.target.value }))} className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-xs text-muted-foreground mb-1 block">Custo Combustível (R$)</label>
                <Input type="number" value={form.fuelCost} onChange={e => setForm(f => ({ ...f, fuelCost: e.target.value }))} className="bg-black/30 border-white/10 text-white" />
              </div>
              <div><label className="text-xs text-muted-foreground mb-1 block">Custo Manutenção (R$)</label>
                <Input type="number" value={form.maintenanceCost} onChange={e => setForm(f => ({ ...f, maintenanceCost: e.target.value }))} className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            <div><label className="text-xs text-muted-foreground mb-1 block">Observações</label>
              <Input value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="Anotações sobre o veículo..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => { setOpen(false); setEditing(null); setForm(emptyForm); }}>Cancelar</Button>
              <Button className="flex-1 bg-lime-600 hover:bg-lime-700" disabled={!form.plate || !form.model}
                onClick={() => {
                  const data = { ...form, year: parseInt(form.year), odometer: parseFloat(form.odometer) || 0, fuelCost: parseFloat(form.fuelCost) || 0, maintenanceCost: parseFloat(form.maintenanceCost) || 0 };
                  editing ? save.mutate(data) : create.mutate(data);
                }}>
                {editing ? "Salvar" : "Adicionar"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
