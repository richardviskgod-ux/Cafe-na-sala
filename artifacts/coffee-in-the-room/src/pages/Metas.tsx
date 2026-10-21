import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useListSales } from "@workspace/api-client-react";
import { Target, Plus, Pencil, Trash2, TrendingUp, AlertTriangle, CheckCircle, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Goal {
  id: number; category: string; periodKey: string;
  targetAmount: number; label: string | null; createdAt: string;
}

const CATEGORIES = [
  { key: "revenue", label: "Receita Total", color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
  { key: "sales_count", label: "Número de Vendas", color: "text-blue-400", bg: "bg-blue-400/10 border-blue-400/20" },
  { key: "new_clients", label: "Novos Clientes", color: "text-purple-400", bg: "bg-purple-400/10 border-purple-400/20" },
  { key: "avg_ticket", label: "Ticket Médio", color: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/20" },
];

const MONTHS_PT = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

function getPeriods() {
  const today = new Date();
  const periods = [];
  for (let i = 0; i < 6; i++) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = `${MONTHS_PT[d.getMonth()]}/${d.getFullYear()}`;
    periods.push({ key, label });
  }
  return periods;
}

const emptyForm = { category: "revenue", periodKey: "", targetAmount: "", label: "" };

export default function Metas() {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [form, setForm] = useState({ ...emptyForm, periodKey: new Date().toISOString().substring(0, 7) });
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: goals = [] } = useQuery<Goal[]>({
    queryKey: ["financial-goals"],
    queryFn: () => apiFetch("/api/financial-goals"),
  });

  const { data: sales = [] } = useListSales();
  const { data: clients = [] } = useQuery<any[]>({ queryKey: ["clients"], queryFn: () => apiFetch("/api/clients") });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/financial-goals", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["financial-goals"] }); toast({ title: "Meta criada!" }); handleClose(); },
  });

  const update = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => apiFetch(`/api/financial-goals/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["financial-goals"] }); toast({ title: "Meta atualizada!" }); handleClose(); },
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/financial-goals/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["financial-goals"] }),
  });

  const handleClose = () => { setOpen(false); setEditing(null); setForm({ ...emptyForm, periodKey: new Date().toISOString().substring(0, 7) }); };
  const handleEdit = (g: Goal) => { setEditing(g); setForm({ category: g.category, periodKey: g.periodKey, targetAmount: g.targetAmount.toString(), label: g.label || "" }); setOpen(true); };

  // Compute actuals by period
  const actualsByPeriod = useMemo(() => {
    const map: Record<string, { revenue: number; salesCount: number; newClients: number; avgTicket: number; totalSales: number }> = {};
    const ensure = (k: string) => { if (!map[k]) map[k] = { revenue: 0, salesCount: 0, newClients: 0, avgTicket: 0, totalSales: 0 }; };
    (sales as any[]).forEach(s => {
      const d = new Date(s.rawDate || s.date);
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      ensure(k);
      map[k].revenue += parseFloat(s.totalValue) || 0;
      map[k].salesCount += 1;
    });
    Object.keys(map).forEach(k => {
      if (map[k].salesCount > 0) map[k].avgTicket = map[k].revenue / map[k].salesCount;
    });
    return map;
  }, [sales]);

  const getActual = (category: string, period: string): number => {
    const a = actualsByPeriod[period];
    if (!a) return 0;
    if (category === "revenue") return a.revenue;
    if (category === "sales_count") return a.salesCount;
    if (category === "avg_ticket") return a.avgTicket;
    return 0;
  };

  const periods = getPeriods();
  const currentPeriod = new Date().toISOString().substring(0, 7);

  const currentGoals = (goals as Goal[]).filter(g => g.periodKey === currentPeriod);
  const historicalGoals = (goals as Goal[]).filter(g => g.periodKey !== currentPeriod);

  const getPerf = (actual: number, target: number) => target > 0 ? Math.min(100, (actual / target) * 100) : 0;

  const formatValue = (category: string, val: number) => {
    if (category === "sales_count" || category === "new_clients") return val.toFixed(0);
    return formatCurrency(val);
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <Target className="w-8 h-8 text-violet-400" /> Metas
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Defina e acompanhe metas de vendas e performance</p>
          </div>
          <Button onClick={() => setOpen(true)} className="bg-violet-600 hover:bg-violet-700">
            <Plus className="w-4 h-4 mr-2" /> Nova Meta
          </Button>
        </div>

        {/* Current period summary */}
        {currentGoals.length > 0 && (
          <div>
            <h2 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-violet-400" /> Metas do Mês Atual
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {currentGoals.map(g => {
                const actual = getActual(g.category, g.periodKey);
                const pct = getPerf(actual, g.targetAmount);
                const catInfo = CATEGORIES.find(c => c.key === g.category) || CATEGORIES[0];
                const done = pct >= 100;
                const warn = pct < 50 && new Date().getDate() > 15;
                return (
                  <Card key={g.id} className={cn("border transition-all", done ? "bg-emerald-500/5 border-emerald-500/20" : warn ? "bg-red-500/5 border-red-500/20" : catInfo.bg)}>
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between mb-3">
                        <div>
                          <p className="text-xs text-muted-foreground">{catInfo.label}</p>
                          <p className="text-white font-semibold text-sm">{g.label || catInfo.label}</p>
                        </div>
                        <div className="flex gap-1">
                          <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground hover:text-blue-400" onClick={() => handleEdit(g)}>
                            <Pencil className="w-3 h-3" />
                          </Button>
                          <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground hover:text-red-400" onClick={() => remove.mutate(g.id)}>
                            <Trash2 className="w-3 h-3" />
                          </Button>
                        </div>
                      </div>
                      <div className="flex justify-between items-end mb-2">
                        <div>
                          <p className={cn("text-xl font-bold", catInfo.color)}>{formatValue(g.category, actual)}</p>
                          <p className="text-xs text-muted-foreground">de {formatValue(g.category, g.targetAmount)}</p>
                        </div>
                        <div className="text-right">
                          <p className={cn("text-2xl font-bold", done ? "text-emerald-400" : warn ? "text-red-400" : catInfo.color)}>{pct.toFixed(0)}%</p>
                          {done && <CheckCircle className="w-4 h-4 text-emerald-400 ml-auto" />}
                          {warn && !done && <AlertTriangle className="w-4 h-4 text-red-400 ml-auto" />}
                        </div>
                      </div>
                      <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                        <div className={cn("h-full rounded-full transition-all", done ? "bg-emerald-500" : warn ? "bg-red-500" : "bg-violet-500")}
                          style={{ width: `${pct}%` }} />
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        )}

        {/* No current goals */}
        {currentGoals.length === 0 && (
          <div className="py-12 text-center border border-dashed border-white/10 rounded-2xl">
            <Target className="w-12 h-12 mx-auto mb-3 opacity-20" />
            <p className="text-muted-foreground">Nenhuma meta para o mês atual.</p>
            <Button className="mt-4 bg-violet-600 hover:bg-violet-700" onClick={() => setOpen(true)}>
              <Plus className="w-4 h-4 mr-2" /> Criar Meta para este Mês
            </Button>
          </div>
        )}

        {/* Historical goals */}
        {historicalGoals.length > 0 && (
          <div>
            <h2 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
              <Trophy className="w-4 h-4 text-yellow-400" /> Histórico de Metas
            </h2>
            <Card className="bg-black/20 border-white/5">
              <CardContent className="p-4">
                <div className="space-y-2 max-h-[40vh] overflow-y-auto pr-1">
                  {historicalGoals.sort((a, b) => b.periodKey.localeCompare(a.periodKey)).map(g => {
                    const actual = getActual(g.category, g.periodKey);
                    const pct = getPerf(actual, g.targetAmount);
                    const catInfo = CATEGORIES.find(c => c.key === g.category) || CATEGORIES[0];
                    const done = pct >= 100;
                    const period = periods.find(p => p.key === g.periodKey);
                    const periodLabel = period?.label || g.periodKey;
                    return (
                      <div key={g.id} className="flex items-center gap-3 py-2 border-b border-white/5 last:border-0">
                        <div className="w-16 text-xs text-muted-foreground shrink-0">{periodLabel}</div>
                        <span className={cn("text-xs px-1.5 py-0.5 rounded-full border shrink-0", catInfo.bg, catInfo.color)}>
                          {catInfo.label}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                            <div className={cn("h-full rounded-full", done ? "bg-emerald-500" : pct < 50 ? "bg-red-500" : "bg-violet-500")}
                              style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className={cn("text-sm font-bold", done ? "text-emerald-400" : pct < 50 ? "text-red-400" : "text-white")}>{pct.toFixed(0)}%</p>
                        </div>
                        <div className="shrink-0">
                          <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground hover:text-red-400" onClick={() => remove.mutate(g.id)}>
                            <Trash2 className="w-3 h-3" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>

      {/* Form dialog */}
      <Dialog open={open} onOpenChange={v => { if (!v) handleClose(); else setOpen(true); }}>
        <DialogContent className="bg-zinc-900 border-white/10">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <Target className="w-5 h-5 text-violet-400" />
              {editing ? "Editar Meta" : "Nova Meta"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Tipo de Meta *</label>
              <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                {CATEGORIES.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Período *</label>
                <select value={form.periodKey} onChange={e => setForm(f => ({ ...f, periodKey: e.target.value }))}
                  className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  {getPeriods().map(p => <option key={p.key} value={p.key}>{p.label}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Valor Alvo *</label>
                <Input type="number" value={form.targetAmount} onChange={e => setForm(f => ({ ...f, targetAmount: e.target.value }))}
                  placeholder="ex: 5000" className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Label (opcional)</label>
              <Input value={form.label} onChange={e => setForm(f => ({ ...f, label: e.target.value }))}
                placeholder="ex: Meta de Receita — Equipe Alfa" className="bg-black/30 border-white/10 text-white" />
            </div>
            {/* Preview */}
            {form.periodKey && form.targetAmount && (
              <div className="p-3 bg-violet-500/10 border border-violet-500/20 rounded-xl">
                <p className="text-xs text-muted-foreground mb-1">Progresso atual:</p>
                <p className="text-sm text-white">
                  {formatValue(form.category, getActual(form.category, form.periodKey))} / {formatValue(form.category, parseFloat(form.targetAmount) || 0)}
                  {" "}= <span className="text-violet-400 font-bold">{getPerf(getActual(form.category, form.periodKey), parseFloat(form.targetAmount) || 1).toFixed(0)}%</span>
                </p>
              </div>
            )}
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={handleClose}>Cancelar</Button>
              <Button className="flex-1 bg-violet-600 hover:bg-violet-700"
                disabled={!form.periodKey || !form.targetAmount || create.isPending || update.isPending}
                onClick={() => {
                  const data = { category: form.category, periodKey: form.periodKey, targetAmount: form.targetAmount, label: form.label || null };
                  editing ? update.mutate({ id: editing.id, data }) : create.mutate(data);
                }}>
                {editing ? "Salvar" : "Criar Meta"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
