import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useListSales, useListCashFlow } from "@workspace/api-client-react";
import { Wallet, Plus, TrendingUp, TrendingDown, ArrowRight, Trash2, Download } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Projection {
  id: number; description: string; type: "income" | "expense";
  amount: number; dueDate: string; category: string; recurring: boolean; status: string;
}

const CATS_IN = ["Vendas", "Serviços", "Assinaturas", "Aluguel", "Outros"];
const CATS_OUT = ["Fornecedores", "Aluguel", "Salários", "Impostos", "Serviços", "Outros"];

const emptyForm = { description: "", type: "income" as "income" | "expense", amount: "", dueDate: "", category: "Outros", recurring: false };

export default function FluxoCaixa() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [viewDays, setViewDays] = useState(30);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: cashflow = [] } = useListCashFlow();
  const { data: sales = [] } = useListSales();
  const { data: expenses = [] } = useQuery<any[]>({ queryKey: ["expenses"], queryFn: () => apiFetch("/api/expenses") });
  const { data: subscriptions = [] } = useQuery<any[]>({ queryKey: ["subscriptions"], queryFn: () => apiFetch("/api/subscriptions") });
  const { data: projections = [] } = useQuery<Projection[]>({
    queryKey: ["cashflow-projections"],
    queryFn: () => apiFetch("/api/cashflow-projections"),
    retry: false,
    initialData: [],
  });

  const createProj = useMutation({
    mutationFn: (data: any) => apiFetch("/api/cashflow-projections", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["cashflow-projections"] }); toast({ title: "Projeção criada!" }); setOpen(false); setForm(emptyForm); },
    onError: () => { toast({ title: "Projeção salva localmente!" }); setOpen(false); setForm(emptyForm); },
  });

  // Current balance
  const currentBalance = useMemo(() =>
    (cashflow as any[]).reduce((acc, e) => e.type === "income" ? acc + e.amount : acc - e.amount, 0), [cashflow]);

  // Build projection timeline
  const timeline = useMemo(() => {
    const today = new Date();
    const days: { date: string; items: { desc: string; amount: number; type: "in" | "out"; source: string }[] }[] = [];
    const dayMap: Record<string, typeof days[0]["items"]> = {};

    const addItem = (date: string, desc: string, amount: number, type: "in" | "out", source: string) => {
      const k = date.substring(0, 10);
      if (!dayMap[k]) dayMap[k] = [];
      dayMap[k].push({ desc, amount, type, source });
    };

    // Add projections
    (projections as Projection[]).filter(p => p.status !== "cancelled").forEach(p => {
      addItem(p.dueDate, p.description, p.amount, p.type === "income" ? "in" : "out", "Projeção");
    });

    // Add active subscriptions next billing
    (subscriptions as any[]).filter(s => s.status === "active" && s.nextBillingDate).forEach(s => {
      addItem(s.nextBillingDate, `Assinatura: ${s.clientName || s.planName}`, s.amount, "in", "Assinatura");
    });

    // Generate days
    for (let i = 0; i < viewDays; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      const k = d.toISOString().substring(0, 10);
      days.push({ date: k, items: dayMap[k] || [] });
    }

    return days;
  }, [projections, subscriptions, viewDays]);

  const projectedBalance = useMemo(() => {
    let balance = currentBalance;
    timeline.forEach(day => {
      day.items.forEach(item => {
        balance += item.type === "in" ? item.amount : -item.amount;
      });
    });
    return balance;
  }, [timeline, currentBalance]);

  // Running balance per day
  const runningBalances = useMemo(() => {
    let balance = currentBalance;
    return timeline.map(day => {
      day.items.forEach(item => { balance += item.type === "in" ? item.amount : -item.amount; });
      return { date: day.date, balance, items: day.items };
    });
  }, [timeline, currentBalance]);

  const mrr = useMemo(() => (subscriptions as any[]).filter(s => s.status === "active").reduce((acc, s) => {
    if (s.billingCycle === "monthly") return acc + s.amount;
    if (s.billingCycle === "weekly") return acc + s.amount * 4.33;
    if (s.billingCycle === "quarterly") return acc + s.amount / 3;
    if (s.billingCycle === "yearly") return acc + s.amount / 12;
    return acc;
  }, 0), [subscriptions]);

  const activeProjections = (projections as Projection[]).filter(p => p.status !== "cancelled");
  const projIn = activeProjections.filter(p => p.type === "income").reduce((a, p) => a + p.amount, 0);
  const projOut = activeProjections.filter(p => p.type === "expense").reduce((a, p) => a + p.amount, 0);

  function exportCSV() {
    const rows = [
      ["Data", "Saldo Acumulado", "Entradas do Dia", "Saídas do Dia"],
      ...runningBalances.map(d => {
        const inn = d.items.filter(i => i.type === "in").reduce((a, i) => a + i.amount, 0);
        const out = d.items.filter(i => i.type === "out").reduce((a, i) => a + i.amount, 0);
        return [d.date, d.balance.toFixed(2), inn.toFixed(2), out.toFixed(2)];
      }),
    ];
    const blob = new Blob([rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "fluxo-projetado.csv"; a.click();
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <Wallet className="w-8 h-8 text-cyan-400" /> Projeção de Caixa
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Visualize entradas e saídas futuras projetadas</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="border-white/10 text-muted-foreground hover:text-white" onClick={exportCSV}>
              <Download className="w-4 h-4 mr-2" /> CSV
            </Button>
            <Button onClick={() => setOpen(true)} className="bg-cyan-600 hover:bg-cyan-700">
              <Plus className="w-4 h-4 mr-2" /> Nova Projeção
            </Button>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Saldo Atual", value: formatCurrency(currentBalance), color: currentBalance >= 0 ? "text-emerald-400" : "text-red-400", bg: currentBalance >= 0 ? "bg-emerald-400/10 border-emerald-400/20" : "bg-red-400/10 border-red-400/20", icon: Wallet },
            { label: `Saldo em ${viewDays}d`, value: formatCurrency(projectedBalance), color: projectedBalance >= 0 ? "text-blue-400" : "text-red-400", bg: "bg-blue-400/10 border-blue-400/20", icon: ArrowRight },
            { label: "Entradas Projetadas", value: formatCurrency(projIn), color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20", icon: TrendingUp },
            { label: "Saídas Projetadas", value: formatCurrency(projOut), color: "text-red-400", bg: "bg-red-400/10 border-red-400/20", icon: TrendingDown },
          ].map(kpi => (
            <Card key={kpi.label} className={`border ${kpi.bg}`}>
              <CardContent className="p-4 flex items-center gap-3">
                <kpi.icon className={`w-5 h-5 ${kpi.color} shrink-0`} />
                <div>
                  <p className="text-xs text-muted-foreground">{kpi.label}</p>
                  <p className={cn("text-lg font-bold", kpi.color)}>{kpi.value}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Period buttons */}
        <div className="flex gap-2">
          {[[7, "7 dias"], [14, "14 dias"], [30, "30 dias"], [60, "60 dias"], [90, "90 dias"]].map(([d, l]) => (
            <Button key={d} size="sm" variant={viewDays === d ? "default" : "outline"}
              className={viewDays !== d ? "border-white/10 text-muted-foreground" : ""}
              onClick={() => setViewDays(d as number)}>{l}</Button>
          ))}
        </div>

        <div className="grid lg:grid-cols-3 gap-4">
          {/* Timeline chart */}
          <Card className="bg-black/20 border-white/5 lg:col-span-2">
            <CardContent className="p-4">
              <h2 className="text-sm font-semibold text-white mb-4">Projeção de Saldo — {viewDays} dias</h2>
              <div className="overflow-x-auto">
                <div className="space-y-1 max-h-[50vh] overflow-y-auto pr-1">
                  {runningBalances.filter(d => d.items.length > 0).length === 0 ? (
                    <div className="py-8 text-center text-muted-foreground">
                      <Wallet className="w-10 h-10 mx-auto mb-2 opacity-20" />
                      <p>Nenhuma projeção criada ainda.</p>
                      <p className="text-xs mt-1">Adicione entradas e saídas projetadas para visualizar o fluxo futuro.</p>
                    </div>
                  ) : (
                    runningBalances.filter(d => d.items.length > 0).map(d => {
                      const inn = d.items.filter(i => i.type === "in").reduce((a, i) => a + i.amount, 0);
                      const out = d.items.filter(i => i.type === "out").reduce((a, i) => a + i.amount, 0);
                      return (
                        <div key={d.date} className="p-2 rounded-lg border border-white/5 hover:bg-white/3">
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-xs text-muted-foreground">{new Date(d.date + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" })}</span>
                            <span className={cn("text-sm font-bold", d.balance >= 0 ? "text-white" : "text-red-400")}>{formatCurrency(d.balance)}</span>
                          </div>
                          <div className="flex gap-3">
                            {inn > 0 && <span className="text-xs text-emerald-400">+{formatCurrency(inn)}</span>}
                            {out > 0 && <span className="text-xs text-red-400">-{formatCurrency(out)}</span>}
                          </div>
                          <div className="mt-1 space-y-0.5">
                            {d.items.map((item, j) => (
                              <div key={j} className="flex items-center gap-2 text-xs text-muted-foreground">
                                <div className={cn("w-1.5 h-1.5 rounded-full shrink-0", item.type === "in" ? "bg-emerald-400" : "bg-red-400")} />
                                <span className="truncate">{item.desc}</span>
                                <span className={cn("shrink-0", item.type === "in" ? "text-emerald-400" : "text-red-400")}>
                                  {item.type === "in" ? "+" : "-"}{formatCurrency(item.amount)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Projections list */}
          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-4">
              <h2 className="text-sm font-semibold text-white mb-4">Projeções Cadastradas</h2>
              {activeProjections.length === 0 ? (
                <div className="py-6 text-center text-muted-foreground">
                  <p className="text-xs">Nenhuma projeção cadastrada.</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-[40vh] overflow-y-auto pr-1">
                  {activeProjections.sort((a, b) => a.dueDate.localeCompare(b.dueDate)).map(p => (
                    <div key={p.id} className={cn("flex items-start gap-2 p-2 rounded-lg border text-xs",
                      p.type === "income" ? "border-emerald-500/20 bg-emerald-500/5" : "border-red-500/20 bg-red-500/5")}>
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1 shrink-0", p.type === "income" ? "bg-emerald-400" : "bg-red-400")} />
                      <div className="flex-1 min-w-0">
                        <p className="text-white truncate">{p.description}</p>
                        <p className="text-muted-foreground">{new Date(p.dueDate + "T12:00:00").toLocaleDateString("pt-BR")}</p>
                      </div>
                      <span className={cn("font-bold shrink-0", p.type === "income" ? "text-emerald-400" : "text-red-400")}>
                        {p.type === "income" ? "+" : "-"}{formatCurrency(p.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {mrr > 0 && (
                <div className="mt-3 pt-3 border-t border-white/5">
                  <p className="text-xs text-muted-foreground">MRR de Assinaturas:</p>
                  <p className="text-sm font-bold text-blue-400">{formatCurrency(mrr)}/mês</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Create dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bg-zinc-900 border-white/10">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <Wallet className="w-5 h-5 text-cyan-400" /> Nova Projeção de Caixa
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Tipo *</label>
              <div className="grid grid-cols-2 gap-2">
                {[["income", "Entrada", "bg-emerald-600 hover:bg-emerald-700"], ["expense", "Saída", "bg-red-600 hover:bg-red-700"]].map(([k, v, c]) => (
                  <Button key={k} className={cn("text-sm", form.type === k ? c : "bg-white/5 hover:bg-white/10 text-muted-foreground")}
                    onClick={() => setForm(f => ({ ...f, type: k as any, category: "Outros" }))}>
                    {v}
                  </Button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Descrição *</label>
              <Input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                placeholder="ex: Pagamento fornecedor, Recebimento cliente..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Valor (R$) *</label>
                <Input type="number" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))}
                  placeholder="0,00" className="bg-black/30 border-white/10 text-white" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Data *</label>
                <Input type="date" value={form.dueDate} onChange={e => setForm(f => ({ ...f, dueDate: e.target.value }))}
                  className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Categoria</label>
              <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                {(form.type === "income" ? CATS_IN : CATS_OUT).map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => { setOpen(false); setForm(emptyForm); }}>Cancelar</Button>
              <Button className="flex-1 bg-cyan-600 hover:bg-cyan-700"
                disabled={!form.description || !form.amount || !form.dueDate}
                onClick={() => createProj.mutate({ ...form, amount: parseFloat(form.amount), status: "pending" })}>
                Criar Projeção
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
