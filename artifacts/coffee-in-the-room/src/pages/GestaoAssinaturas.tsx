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
import { RefreshCw, Plus, Trash2, Pencil, AlertTriangle, CheckCircle, Download, Calendar } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Subscription {
  id: number; clientId?: number; clientName: string; plan: string;
  amount: number; frequency: string; startDate: string; nextBilling: string;
  status: string; product?: string; notes?: string; createdAt: string;
}

const FREQUENCIES = ["Mensal", "Bimestral", "Trimestral", "Semestral", "Anual"];
const STATUS_CFG: Record<string, { label: string; color: string; bg: string }> = {
  active: { label: "Ativa", color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
  pending: { label: "Pendente", color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20" },
  cancelled: { label: "Cancelada", color: "text-red-400", bg: "bg-red-400/10 border-red-400/20" },
  paused: { label: "Pausada", color: "text-muted-foreground", bg: "bg-white/5 border-white/10" },
};

const emptyForm = { clientId: "", clientName: "", plan: "", amount: "", frequency: "Mensal", startDate: "", nextBilling: "", status: "active", product: "", notes: "" };

export default function GestaoAssinaturas() {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Subscription | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [filter, setFilter] = useState("all");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: clients = [] } = useListClients();
  const { data: subs = [] } = useQuery<Subscription[]>({
    queryKey: ["subscriptions"], queryFn: () => apiFetch("/api/subscriptions"), retry: false, initialData: [],
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/subscriptions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["subscriptions"] }); toast({ title: "Assinatura criada!" }); setOpen(false); setForm(emptyForm); },
    onError: () => toast({ title: "Erro ao criar assinatura", variant: "destructive" }),
  });

  const save = useMutation({
    mutationFn: (data: any) => apiFetch(`/api/subscriptions/${editing!.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["subscriptions"] }); toast({ title: "Assinatura atualizada!" }); setOpen(false); setEditing(null); setForm(emptyForm); },
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/subscriptions/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["subscriptions"] }),
  });

  const today = new Date().toISOString().substring(0, 10);
  const in7 = new Date(Date.now() + 7 * 86400000).toISOString().substring(0, 10);
  const in30 = new Date(Date.now() + 30 * 86400000).toISOString().substring(0, 10);

  const filtered = useMemo(() => (subs as Subscription[]).filter(s =>
    filter === "all" || s.status === filter
  ).sort((a, b) => a.nextBilling.localeCompare(b.nextBilling)), [subs, filter]);

  const stats = useMemo(() => {
    const active = (subs as Subscription[]).filter(s => s.status === "active");
    const mrr = active.reduce((a, s) => {
      const mul = s.frequency === "Mensal" ? 1 : s.frequency === "Bimestral" ? 0.5 : s.frequency === "Trimestral" ? 1/3 : s.frequency === "Semestral" ? 1/6 : 1/12;
      return a + s.amount * mul;
    }, 0);
    const dueSoon = (subs as Subscription[]).filter(s => s.status === "active" && s.nextBilling >= today && s.nextBilling <= in7).length;
    return { total: (subs as Subscription[]).length, active: active.length, mrr, dueSoon };
  }, [subs, today, in7]);

  function openCreate() { setEditing(null); setForm(emptyForm); setOpen(true); }
  function openEdit(s: Subscription) {
    setEditing(s);
    setForm({ clientId: s.clientId?.toString() || "", clientName: s.clientName, plan: s.plan, amount: s.amount.toString(), frequency: s.frequency, startDate: s.startDate, nextBilling: s.nextBilling, status: s.status, product: s.product || "", notes: s.notes || "" });
    setOpen(true);
  }

  function exportCSV() {
    const rows = [["Cliente", "Plano", "Valor", "Frequência", "Próx. Cobrança", "Status"],
      ...(subs as Subscription[]).map(s => [s.clientName, s.plan, s.amount.toFixed(2), s.frequency, s.nextBilling, STATUS_CFG[s.status]?.label || s.status])];
    const blob = new Blob([rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "assinaturas.csv"; a.click();
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <RefreshCw className="w-8 h-8 text-blue-400" /> Gestão de Assinaturas
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Controle planos recorrentes e cobranças de clientes</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="border-white/10 text-muted-foreground" onClick={exportCSV}><Download className="w-4 h-4 mr-2" /> CSV</Button>
            <Button onClick={openCreate} className="bg-blue-600 hover:bg-blue-700"><Plus className="w-4 h-4 mr-2" /> Nova Assinatura</Button>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Total", value: stats.total, color: "text-blue-400", bg: "bg-blue-400/10 border-blue-400/20" },
            { label: "Ativas", value: stats.active, color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
            { label: "MRR", value: formatCurrency(stats.mrr), color: "text-violet-400", bg: "bg-violet-400/10 border-violet-400/20" },
            { label: "Cobranças em 7d", value: stats.dueSoon, color: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/20" },
          ].map(k => (
            <Card key={k.label} className={`border ${k.bg}`}>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{k.label}</p>
                <p className={cn("text-xl font-bold", k.color)}>{k.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Alert */}
        {stats.dueSoon > 0 && (
          <Card className="bg-orange-500/5 border-orange-500/20">
            <CardContent className="p-3 flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-orange-400 shrink-0" />
              <p className="text-orange-400 text-sm">{stats.dueSoon} cobrança(s) vencendo nos próximos 7 dias</p>
            </CardContent>
          </Card>
        )}

        {/* Filter */}
        <div className="flex gap-2">
          {[["all", "Todas"], ["active", "Ativas"], ["pending", "Pendentes"], ["paused", "Pausadas"], ["cancelled", "Canceladas"]].map(([k, v]) => (
            <Button key={k} size="sm" variant={filter === k ? "default" : "outline"} className={filter !== k ? "border-white/10 text-muted-foreground" : ""} onClick={() => setFilter(k)}>{v}</Button>
          ))}
        </div>

        {/* Subscriptions grid */}
        {filtered.length === 0 ? (
          <Card className="bg-black/20 border-white/5">
            <CardContent className="py-12 text-center text-muted-foreground">
              <RefreshCw className="w-12 h-12 mx-auto mb-3 opacity-20" />
              <p>Nenhuma assinatura encontrada.</p>
              <Button size="sm" className="mt-3 bg-blue-600 hover:bg-blue-700" onClick={openCreate}><Plus className="w-3.5 h-3.5 mr-1" /> Criar Assinatura</Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map(s => {
              const cfg = STATUS_CFG[s.status] || STATUS_CFG.active;
              const daysToNext = Math.ceil((new Date(s.nextBilling).getTime() - Date.now()) / 86400000);
              const dueSoon = daysToNext >= 0 && daysToNext <= 7;
              const overdue = daysToNext < 0;
              return (
                <Card key={s.id} className={cn("border", overdue ? "border-red-500/30 bg-red-500/5" : dueSoon ? "border-orange-500/30 bg-orange-500/5" : "border-white/5 bg-black/20")}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex-1 min-w-0 pr-2">
                        <p className="text-white font-semibold text-sm truncate">{s.clientName}</p>
                        <p className="text-muted-foreground text-xs">{s.plan}{s.product ? ` · ${s.product}` : ""}</p>
                        <div className="flex items-center gap-2 mt-1">
                          <span className={cn("text-xs px-1.5 py-0.5 rounded-full border", cfg.bg, cfg.color)}>{cfg.label}</span>
                          <span className="text-xs text-muted-foreground">{s.frequency}</span>
                        </div>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground hover:text-white" onClick={() => openEdit(s)}><Pencil className="w-3 h-3" /></Button>
                        <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground hover:text-red-400" onClick={() => remove.mutate(s.id)}><Trash2 className="w-3 h-3" /></Button>
                      </div>
                    </div>
                    <div className="text-2xl font-bold text-blue-400 mb-3">{formatCurrency(s.amount)}<span className="text-xs text-muted-foreground font-normal">/{s.frequency.toLowerCase()}</span></div>
                    <div className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground flex items-center gap-1"><Calendar className="w-3 h-3" /> Início</span>
                        <span className="text-white">{new Date(s.startDate + "T12:00:00").toLocaleDateString("pt-BR")}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className={cn("flex items-center gap-1", overdue ? "text-red-400" : dueSoon ? "text-orange-400" : "text-muted-foreground")}>
                          <RefreshCw className="w-3 h-3" /> Próx. Cobrança
                        </span>
                        <span className={cn("font-medium", overdue ? "text-red-400" : dueSoon ? "text-orange-400" : "text-white")}>
                          {new Date(s.nextBilling + "T12:00:00").toLocaleDateString("pt-BR")}
                          {dueSoon && ` (${daysToNext}d)`}
                          {overdue && ` (${Math.abs(daysToNext)}d atrasada)`}
                        </span>
                      </div>
                    </div>
                    {s.notes && <p className="text-xs text-muted-foreground italic mt-2">{s.notes}</p>}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={open} onOpenChange={v => { setOpen(v); if (!v) { setEditing(null); setForm(emptyForm); } }}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2"><RefreshCw className="w-5 h-5 text-blue-400" /> {editing ? "Editar" : "Nova"} Assinatura</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Cliente</label>
              <select value={form.clientId} onChange={e => {
                const id = e.target.value; const c = (clients as any[]).find(x => x.id.toString() === id);
                setForm(f => ({ ...f, clientId: id, clientName: c?.name || f.clientName }));
              }} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                <option value="">Selecionar cliente...</option>
                {(clients as any[]).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div><label className="text-xs text-muted-foreground mb-1 block">Nome *</label>
              <Input value={form.clientName} onChange={e => setForm(f => ({ ...f, clientName: e.target.value }))} placeholder="Nome do assinante..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-xs text-muted-foreground mb-1 block">Plano *</label>
                <Input value={form.plan} onChange={e => setForm(f => ({ ...f, plan: e.target.value }))} placeholder="ex: Plano Premium" className="bg-black/30 border-white/10 text-white" />
              </div>
              <div><label className="text-xs text-muted-foreground mb-1 block">Produto</label>
                <Input value={form.product} onChange={e => setForm(f => ({ ...f, product: e.target.value }))} placeholder="ex: Café 1kg" className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-xs text-muted-foreground mb-1 block">Valor (R$) *</label>
                <Input type="number" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} placeholder="0,00" className="bg-black/30 border-white/10 text-white" />
              </div>
              <div><label className="text-xs text-muted-foreground mb-1 block">Frequência</label>
                <select value={form.frequency} onChange={e => setForm(f => ({ ...f, frequency: e.target.value }))} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  {FREQUENCIES.map(f => <option key={f} value={f}>{f}</option>)}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-xs text-muted-foreground mb-1 block">Início *</label>
                <Input type="date" value={form.startDate} onChange={e => setForm(f => ({ ...f, startDate: e.target.value }))} className="bg-black/30 border-white/10 text-white" />
              </div>
              <div><label className="text-xs text-muted-foreground mb-1 block">Próx. Cobrança *</label>
                <Input type="date" value={form.nextBilling} onChange={e => setForm(f => ({ ...f, nextBilling: e.target.value }))} className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            <div><label className="text-xs text-muted-foreground mb-1 block">Status</label>
              <select value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                {Object.entries(STATUS_CFG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            <div><label className="text-xs text-muted-foreground mb-1 block">Observações</label>
              <Input value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="Notas..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => { setOpen(false); setEditing(null); setForm(emptyForm); }}>Cancelar</Button>
              <Button className="flex-1 bg-blue-600 hover:bg-blue-700" disabled={!form.clientName || !form.plan || !form.amount || !form.startDate || !form.nextBilling}
                onClick={() => {
                  const data = { ...form, clientId: form.clientId ? parseInt(form.clientId) : null, amount: parseFloat(form.amount) };
                  editing ? save.mutate(data) : create.mutate(data);
                }}>
                {editing ? "Salvar" : "Criar"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
