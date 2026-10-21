import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useListClients } from "@workspace/api-client-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  RefreshCw, Plus, Trash2, CheckCircle2, XCircle, PauseCircle,
  DollarSign, Users, Calendar, TrendingUp, AlertTriangle,
} from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Subscription {
  id: number;
  clientId: number | null;
  clientName: string | null;
  planName: string;
  description: string | null;
  amount: number;
  billingCycle: string;
  status: string;
  startDate: string;
  nextBillingDate: string | null;
  paymentMethod: string | null;
  autoRenew: boolean;
  notes: string | null;
  createdAt: string;
}

const CYCLE_LABELS: Record<string, string> = {
  weekly: "Semanal",
  monthly: "Mensal",
  quarterly: "Trimestral",
  yearly: "Anual",
};

const STATUS_STYLES: Record<string, string> = {
  active: "text-emerald-400 bg-emerald-400/10 border-emerald-400/20",
  paused: "text-yellow-400 bg-yellow-400/10 border-yellow-400/20",
  cancelled: "text-red-400 bg-red-400/10 border-red-400/20",
};

const emptyForm = {
  clientId: "",
  clientName: "",
  planName: "",
  description: "",
  amount: "",
  billingCycle: "monthly",
  status: "active",
  startDate: new Date().toISOString().split("T")[0],
  nextBillingDate: "",
  paymentMethod: "pix",
  notes: "",
};

export default function Assinaturas() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [filter, setFilter] = useState<"all" | "active" | "paused" | "cancelled">("all");
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: clients = [] } = useListClients();

  const { data: subscriptions = [] } = useQuery<Subscription[]>({
    queryKey: ["subscriptions"],
    queryFn: () => apiFetch("/api/subscriptions"),
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/subscriptions", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["subscriptions"] });
      setForm(emptyForm);
      setOpen(false);
      toast({ title: "Assinatura criada!" });
    },
  });

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      apiFetch(`/api/subscriptions/${id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["subscriptions"] }),
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/subscriptions/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["subscriptions"] }),
  });

  const filtered = useMemo(() =>
    filter === "all" ? subscriptions : subscriptions.filter(s => s.status === filter),
    [subscriptions, filter]);

  const stats = useMemo(() => {
    const active = subscriptions.filter(s => s.status === "active");
    const mrr = active.reduce((acc, s) => {
      if (s.billingCycle === "monthly") return acc + s.amount;
      if (s.billingCycle === "weekly") return acc + s.amount * 4.33;
      if (s.billingCycle === "quarterly") return acc + s.amount / 3;
      if (s.billingCycle === "yearly") return acc + s.amount / 12;
      return acc;
    }, 0);
    const today = new Date().toISOString().split("T")[0];
    const dueThisWeek = active.filter(s => s.nextBillingDate && s.nextBillingDate <= new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0]);
    return { total: subscriptions.length, active: active.length, mrr, dueThisWeek: dueThisWeek.length };
  }, [subscriptions]);

  const today = new Date().toISOString().split("T")[0];

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <RefreshCw className="w-8 h-8 text-blue-400" /> Assinaturas
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Controle de contratos e cobranças recorrentes</p>
          </div>
          <Button onClick={() => setOpen(true)} className="bg-blue-600 hover:bg-blue-700 text-white">
            <Plus className="w-4 h-4 mr-2" /> Nova Assinatura
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Total", value: stats.total, icon: RefreshCw, color: "text-blue-400", bg: "bg-blue-400/10 border-blue-400/20", fmt: String },
            { label: "Ativas", value: stats.active, icon: CheckCircle2, color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20", fmt: String },
            { label: "MRR (Estimado)", value: stats.mrr, icon: TrendingUp, color: "text-violet-400", bg: "bg-violet-400/10 border-violet-400/20", fmt: formatCurrency },
            { label: "Vence em 7 dias", value: stats.dueThisWeek, icon: AlertTriangle, color: stats.dueThisWeek > 0 ? "text-orange-400" : "text-emerald-400", bg: stats.dueThisWeek > 0 ? "bg-orange-400/10 border-orange-400/20" : "bg-emerald-400/10 border-emerald-400/20", fmt: String },
          ].map(s => (
            <Card key={s.label} className={`border ${s.bg}`}>
              <CardContent className="p-4 flex items-center gap-3">
                <s.icon className={`w-8 h-8 ${s.color} shrink-0`} />
                <div>
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                  <p className={`text-xl font-bold ${s.color}`}>{s.fmt(s.value)}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Filter */}
        <div className="flex gap-2">
          {(["all", "active", "paused", "cancelled"] as const).map(f => (
            <Button key={f} size="sm" variant={filter === f ? "default" : "outline"}
              className={filter !== f ? "border-white/10 text-muted-foreground" : ""}
              onClick={() => setFilter(f)}>
              {f === "all" ? "Todas" : f === "active" ? "Ativas" : f === "paused" ? "Pausadas" : "Canceladas"}
            </Button>
          ))}
        </div>

        {/* List */}
        <div className="space-y-3">
          {filtered.length === 0 && (
            <div className="py-12 text-center text-muted-foreground border border-dashed border-white/10 rounded-2xl">
              <RefreshCw className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p>Nenhuma assinatura {filter !== "all" ? `com status "${filter}"` : "cadastrada"}.</p>
            </div>
          )}
          {filtered.map(sub => {
            const isOverdue = sub.status === "active" && sub.nextBillingDate && sub.nextBillingDate < today;
            return (
              <Card key={sub.id} className={cn("border", isOverdue ? "bg-red-500/5 border-red-500/20" : "bg-black/20 border-white/5")}>
                <CardContent className="p-4">
                  <div className="flex items-start gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-white font-semibold text-sm">{sub.planName}</h3>
                        <span className={cn("text-xs px-1.5 py-0.5 rounded-full border font-medium", STATUS_STYLES[sub.status] || "text-muted-foreground bg-white/5 border-white/10")}>
                          {sub.status === "active" ? "Ativa" : sub.status === "paused" ? "Pausada" : "Cancelada"}
                        </span>
                        {isOverdue && <span className="text-xs text-red-400 bg-red-400/10 px-1.5 py-0.5 rounded-full border border-red-400/20 font-medium">Vencida</span>}
                      </div>
                      {sub.clientName && <p className="text-xs text-muted-foreground mt-0.5">Cliente: {sub.clientName}</p>}
                      {sub.description && <p className="text-xs text-muted-foreground truncate">{sub.description}</p>}
                      <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                        <span>{CYCLE_LABELS[sub.billingCycle] || sub.billingCycle}</span>
                        {sub.paymentMethod && <span>{sub.paymentMethod}</span>}
                        {sub.nextBillingDate && (
                          <span className={isOverdue ? "text-red-400 font-medium" : ""}>
                            Próx: {new Date(sub.nextBillingDate + "T12:00:00").toLocaleDateString("pt-BR")}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-lg font-bold text-white">{formatCurrency(sub.amount)}</p>
                      <p className="text-xs text-muted-foreground">/{CYCLE_LABELS[sub.billingCycle]?.toLowerCase()}</p>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      {sub.status === "active" && (
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-yellow-400"
                          onClick={() => updateStatus.mutate({ id: sub.id, status: "paused" })}>
                          <PauseCircle className="w-3.5 h-3.5" />
                        </Button>
                      )}
                      {sub.status === "paused" && (
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-emerald-400"
                          onClick={() => updateStatus.mutate({ id: sub.id, status: "active" })}>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </Button>
                      )}
                      {sub.status !== "cancelled" && (
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-red-400"
                          onClick={() => updateStatus.mutate({ id: sub.id, status: "cancelled" })}>
                          <XCircle className="w-3.5 h-3.5" />
                        </Button>
                      )}
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-red-400"
                        onClick={() => remove.mutate(sub.id)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Create dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <RefreshCw className="w-5 h-5 text-blue-400" /> Nova Assinatura
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Nome do plano/serviço</label>
              <Input value={form.planName} onChange={e => setForm(f => ({ ...f, planName: e.target.value }))}
                placeholder="ex: Plano Premium Café" className="bg-black/30 border-white/10 text-white" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Cliente (opcional)</label>
              <select value={form.clientId} onChange={e => {
                const c = (clients as any[]).find(c => String(c.id) === e.target.value);
                setForm(f => ({ ...f, clientId: e.target.value, clientName: c?.name || "" }));
              }} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                <option value="">Selecione um cliente...</option>
                {(clients as any[]).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Descrição (opcional)</label>
              <Input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                placeholder="Detalhes do plano..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Valor</label>
                <Input value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))}
                  type="number" step="0.01" placeholder="0,00" className="bg-black/30 border-white/10 text-white" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Ciclo</label>
                <select value={form.billingCycle} onChange={e => setForm(f => ({ ...f, billingCycle: e.target.value }))}
                  className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  {Object.entries(CYCLE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Data início</label>
                <Input type="date" value={form.startDate} onChange={e => setForm(f => ({ ...f, startDate: e.target.value }))}
                  className="bg-black/30 border-white/10 text-white" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Próx. vencimento</label>
                <Input type="date" value={form.nextBillingDate} onChange={e => setForm(f => ({ ...f, nextBillingDate: e.target.value }))}
                  className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Forma de pagamento</label>
              <select value={form.paymentMethod} onChange={e => setForm(f => ({ ...f, paymentMethod: e.target.value }))}
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                <option value="pix">PIX</option>
                <option value="cartao">Cartão</option>
                <option value="boleto">Boleto</option>
                <option value="transferencia">Transferência</option>
                <option value="dinheiro">Dinheiro</option>
              </select>
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button className="flex-1 bg-blue-600 hover:bg-blue-700"
                disabled={!form.planName || !form.amount || create.isPending}
                onClick={() => create.mutate({
                  clientId: form.clientId ? parseInt(form.clientId) : null,
                  clientName: form.clientName || null,
                  planName: form.planName,
                  description: form.description || null,
                  amount: parseFloat(form.amount),
                  billingCycle: form.billingCycle,
                  startDate: form.startDate,
                  nextBillingDate: form.nextBillingDate || null,
                  paymentMethod: form.paymentMethod,
                })}>
                {create.isPending ? "Salvando..." : "Criar Assinatura"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
