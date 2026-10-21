import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { PieChart, Plus, Trash2, AlertTriangle, CheckCircle, TrendingDown, Target } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Budget { id: number; category: string; periodKey: string; budgetAmount: number; }
interface Expense { category: string; amount: number; date: string; }

const EXPENSE_CATEGORIES = ["Aluguel", "Salários", "Fornecedores", "Energia/Água", "Internet/Tel", "Marketing", "Equipamentos", "Manutenção", "Impostos", "Outros"];

export default function Orcamento() {
  const [period, setPeriod] = useState(() => new Date().toISOString().substring(0, 7));
  const [addCat, setAddCat] = useState("Aluguel");
  const [addAmount, setAddAmount] = useState("");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: budgets = [] } = useQuery<Budget[]>({
    queryKey: ["budgets"],
    queryFn: () => apiFetch("/api/budgets"),
  });
  const { data: expenses = [] } = useQuery<Expense[]>({
    queryKey: ["expenses"],
    queryFn: () => apiFetch("/api/expenses"),
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/budgets", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["budgets"] }); setAddAmount(""); toast({ title: "Orçamento definido!" }); },
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/budgets/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["budgets"] }),
  });

  const periodBudgets = useMemo(() => (budgets as Budget[]).filter(b => b.periodKey === period), [budgets, period]);

  const periodExpenses = useMemo(() => {
    const map: Record<string, number> = {};
    (expenses as Expense[]).filter(e => e.date.startsWith(period)).forEach(e => {
      map[e.category] = (map[e.category] || 0) + e.amount;
    });
    return map;
  }, [expenses, period]);

  const summary = useMemo(() => {
    const categories = [...new Set([...periodBudgets.map(b => b.category), ...Object.keys(periodExpenses)])];
    return categories.map(cat => {
      const budget = periodBudgets.find(b => b.category === cat)?.budgetAmount || 0;
      const spent = periodExpenses[cat] || 0;
      const remaining = budget - spent;
      const pct = budget > 0 ? Math.min(100, (spent / budget) * 100) : 100;
      return { cat, budget, spent, remaining, pct };
    }).sort((a, b) => b.spent - a.spent);
  }, [periodBudgets, periodExpenses]);

  const totals = useMemo(() => ({
    budget: summary.reduce((a, c) => a + c.budget, 0),
    spent: summary.reduce((a, c) => a + c.spent, 0),
  }), [summary]);

  const formatPeriod = (p: string) => {
    const [y, m] = p.split("-");
    const months = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
    return `${months[parseInt(m) - 1]} ${y}`;
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <PieChart className="w-8 h-8 text-teal-400" /> Orçamento de Despesas
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Defina limites de gastos por categoria e acompanhe em tempo real</p>
          </div>
          <select value={period} onChange={e => setPeriod(e.target.value)}
            className="bg-black/30 border border-white/10 rounded-xl px-3 py-2 text-sm text-white">
            {Array.from({ length: 12 }, (_, i) => {
              const d = new Date();
              d.setMonth(d.getMonth() - i);
              const key = d.toISOString().substring(0, 7);
              return <option key={key} value={key}>{formatPeriod(key)}</option>;
            })}
          </select>
        </div>

        {/* Summary */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Orçamento Total", value: totals.budget, color: "text-teal-400", bg: "bg-teal-400/10 border-teal-400/20", icon: Target },
            { label: "Gasto até agora", value: totals.spent, color: "text-red-400", bg: "bg-red-400/10 border-red-400/20", icon: TrendingDown },
            { label: "Saldo Restante", value: totals.budget - totals.spent, color: totals.budget - totals.spent >= 0 ? "text-emerald-400" : "text-red-400", bg: totals.budget - totals.spent >= 0 ? "bg-emerald-400/10 border-emerald-400/20" : "bg-red-400/10 border-red-400/20", icon: CheckCircle },
          ].map(s => (
            <Card key={s.label} className={`border ${s.bg}`}>
              <CardContent className="p-4 flex items-center gap-3">
                <s.icon className={`w-8 h-8 ${s.color} shrink-0`} />
                <div>
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                  <p className={`text-xl font-bold ${s.color}`}>{formatCurrency(s.value)}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Add budget */}
        <Card className="bg-black/20 border-white/5">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground mb-3 font-medium">Definir orçamento para {formatPeriod(period)}</p>
            <div className="flex gap-2 flex-wrap">
              <select value={addCat} onChange={e => setAddCat(e.target.value)}
                className="bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white flex-1">
                {EXPENSE_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <Input value={addAmount} onChange={e => setAddAmount(e.target.value)}
                type="number" step="0.01" placeholder="Limite (R$)"
                className="bg-black/30 border-white/10 text-white w-36" />
              <Button className="bg-teal-600 hover:bg-teal-700"
                disabled={!addAmount || create.isPending}
                onClick={() => create.mutate({ category: addCat, periodKey: period, budgetAmount: parseFloat(addAmount) })}>
                <Plus className="w-4 h-4 mr-2" /> Definir
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Budget progress */}
        <div className="space-y-3">
          {summary.length === 0 && (
            <div className="py-12 text-center text-muted-foreground border border-dashed border-white/10 rounded-2xl">
              <PieChart className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p>Nenhum orçamento ou despesa para {formatPeriod(period)}.</p>
              <p className="text-xs mt-1">Defina limites de gastos por categoria para ter controle total.</p>
            </div>
          )}
          {summary.map(({ cat, budget, spent, remaining, pct }) => {
            const isOver = remaining < 0;
            const isWarning = !isOver && pct >= 80;
            const color = isOver ? "text-red-400" : isWarning ? "text-yellow-400" : "text-emerald-400";
            const barColor = isOver ? "bg-red-500" : isWarning ? "bg-yellow-500" : "bg-teal-500";
            const budgetEntry = periodBudgets.find(b => b.category === cat);
            return (
              <Card key={cat} className={cn("border transition-all", isOver ? "bg-red-500/5 border-red-500/20" : isWarning ? "bg-yellow-500/5 border-yellow-500/20" : "bg-black/20 border-white/5")}>
                <CardContent className="p-4">
                  <div className="flex items-center gap-4 mb-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-white font-semibold text-sm">{cat}</p>
                        {isOver && <span className="text-xs text-red-400 bg-red-400/10 px-1.5 py-0.5 rounded-full border border-red-400/20 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> Acima do orçamento</span>}
                        {isWarning && <span className="text-xs text-yellow-400 bg-yellow-400/10 px-1.5 py-0.5 rounded-full border border-yellow-400/20">Atenção</span>}
                      </div>
                    </div>
                    <div className="text-right">
                      <p className={`text-sm font-bold ${color}`}>{formatCurrency(spent)}</p>
                      <p className="text-xs text-muted-foreground">{budget > 0 ? `de ${formatCurrency(budget)}` : "sem orçamento"}</p>
                    </div>
                    {budgetEntry && (
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-red-400 shrink-0"
                        onClick={() => remove.mutate(budgetEntry.id)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                  {budget > 0 && (
                    <>
                      <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                        <div className={cn("h-full rounded-full transition-all", barColor)}
                          style={{ width: `${pct}%` }} />
                      </div>
                      <div className="flex justify-between mt-1 text-xs text-muted-foreground">
                        <span>{pct.toFixed(0)}% utilizado</span>
                        <span className={color}>
                          {isOver ? `${formatCurrency(Math.abs(remaining))} acima` : `${formatCurrency(remaining)} restante`}
                        </span>
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </DashboardLayout>
  );
}
