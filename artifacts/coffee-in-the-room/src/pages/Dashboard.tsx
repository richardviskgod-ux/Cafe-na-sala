import { customFetch } from "@workspace/api-client-react";
import { useMemo, useState } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatCurrency } from "@/lib/utils";
import { useListSales, useListCashFlow, useListProducts, useListSellers } from "@workspace/api-client-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  TrendingUp, ShoppingBag, Package,
  AlertTriangle, Trophy, Flame, DollarSign, BarChart3,
  Target, Plus, Trash2, Settings, TrendingDown, RefreshCw, Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const res = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

interface Goal { id: number; type: string; period: string; targetValue: number; label: string | null; }

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function isToday(dateStr: string) {
  return dateStr?.startsWith(today());
}

function isThisMonth(dateStr: string) {
  const d = new Date();
  const prefix = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  return dateStr?.startsWith(prefix);
}

export default function Dashboard() {
  const [showGoals, setShowGoals] = useState(false);
  const [goalForm, setGoalForm] = useState({ type: "revenue_monthly", targetValue: "", label: "" });
  const { data: sales = [] } = useListSales();
  const { data: cashflow = [] } = useListCashFlow();
  const { data: products = [] } = useListProducts();
  const { data: sellers = [] } = useListSellers();
  const queryClient = useQueryClient();

  const { data: goals = [] } = useQuery<Goal[]>({
    queryKey: ["goals"],
    queryFn: () => apiFetch("/api/goals"),
  });

  const { data: expenses = [] } = useQuery<any[]>({
    queryKey: ["expenses"],
    queryFn: () => apiFetch("/api/expenses"),
  });

  const { data: subscriptions = [] } = useQuery<any[]>({
    queryKey: ["subscriptions"],
    queryFn: () => apiFetch("/api/subscriptions"),
  });

  const { data: currentShift } = useQuery<any | null>({
    queryKey: ["shifts", "current"],
    queryFn: () => apiFetch("/api/shifts/current"),
    refetchInterval: 60000,
  });

  const createGoal = useMutation({
    mutationFn: (data: any) => apiFetch("/api/goals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["goals"] }); setGoalForm({ type: "revenue_monthly", targetValue: "", label: "" }); },
  });

  const deleteGoal = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/goals/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["goals"] }),
  });

  const todaySales = useMemo(() => sales.filter(s => isToday(s.rawDate ?? s.date)), [sales]);
  const monthSales = useMemo(() => sales.filter(s => isThisMonth(s.rawDate ?? s.date)), [sales]);

  const todayRevenue = useMemo(() => todaySales.reduce((s, sale) => s + sale.totalValue, 0), [todaySales]);
  const monthRevenue = useMemo(() => monthSales.reduce((s, sale) => s + sale.totalValue, 0), [monthSales]);

  const cashBalance = useMemo(() =>
    (cashflow as any[]).reduce((acc: number, e: any) =>
      e.type === "income" ? acc + e.amount : acc - e.amount, 0), [cashflow]);

  const lowStockProducts = useMemo(() =>
    (products as any[]).filter(p => p.minStock > 0 && p.stock <= p.minStock), [products]);

  const criticalProducts = useMemo(() =>
    (products as any[]).filter(p => p.stock === 0), [products]);

  const topProducts = useMemo(() => {
    const map: Record<string, { name: string; qty: number; revenue: number }> = {};
    sales.forEach(s => {
      if (!map[s.productName]) map[s.productName] = { name: s.productName, qty: 0, revenue: 0 };
      map[s.productName].qty += s.quantity;
      map[s.productName].revenue += s.totalValue;
    });
    return Object.values(map).sort((a, b) => b.revenue - a.revenue).slice(0, 5);
  }, [sales]);

  const topSellers = useMemo(() => {
    const map: Record<string, { name: string; revenue: number; qty: number }> = {};
    sales.forEach(s => {
      const seller = (s as any).sellerName || "Sem vendedor";
      if (!map[seller]) map[seller] = { name: seller, revenue: 0, qty: 0 };
      map[seller].revenue += s.totalValue;
      map[seller].qty += s.quantity;
    });
    return Object.values(map).sort((a, b) => b.revenue - a.revenue).slice(0, 3);
  }, [sales]);

  const recentSales = useMemo(() => [...sales].sort((a, b) =>
    new Date(b.rawDate ?? b.date).getTime() - new Date(a.rawDate ?? a.date).getTime()
  ).slice(0, 8), [sales]);

  const monthExpenses = useMemo(() => {
    const prefix = new Date().toISOString().substring(0, 7);
    return (expenses as any[]).filter(e => e.date.startsWith(prefix)).reduce((a, e) => a + e.amount, 0);
  }, [expenses]);

  const monthProfit = monthRevenue - monthExpenses;

  const mrr = useMemo(() => {
    return (subscriptions as any[]).filter(s => s.status === "active").reduce((acc, s) => {
      if (s.billingCycle === "monthly") return acc + s.amount;
      if (s.billingCycle === "weekly") return acc + s.amount * 4.33;
      if (s.billingCycle === "quarterly") return acc + s.amount / 3;
      if (s.billingCycle === "yearly") return acc + s.amount / 12;
      return acc;
    }, 0);
  }, [subscriptions]);

  const kpis = [
    {
      label: "Vendas Hoje",
      value: todaySales.length,
      sub: `${monthSales.length} no mês`,
      icon: ShoppingBag,
      color: "text-violet-400",
      bg: "bg-violet-400/10 border-violet-400/20",
    },
    {
      label: "Receita Hoje",
      value: formatCurrency(todayRevenue),
      sub: `${formatCurrency(monthRevenue)} no mês`,
      icon: TrendingUp,
      color: "text-emerald-400",
      bg: "bg-emerald-400/10 border-emerald-400/20",
    },
    {
      label: "Despesas do Mês",
      value: formatCurrency(monthExpenses),
      sub: monthProfit >= 0 ? `Lucro: ${formatCurrency(monthProfit)}` : `Prejuízo: ${formatCurrency(Math.abs(monthProfit))}`,
      icon: TrendingDown,
      color: "text-red-400",
      bg: "bg-red-400/10 border-red-400/20",
    },
    {
      label: "Saldo Caixa",
      value: formatCurrency(cashBalance),
      sub: cashBalance >= 0 ? "Em dia" : "Atenção!",
      icon: DollarSign,
      color: cashBalance >= 0 ? "text-emerald-400" : "text-red-400",
      bg: cashBalance >= 0 ? "bg-emerald-400/10 border-emerald-400/20" : "bg-red-400/10 border-red-400/20",
    },
    {
      label: "MRR (Assinaturas)",
      value: formatCurrency(mrr),
      sub: `${(subscriptions as any[]).filter(s => s.status === "active").length} ativas`,
      icon: RefreshCw,
      color: "text-blue-400",
      bg: "bg-blue-400/10 border-blue-400/20",
    },
    {
      label: "Turno de Caixa",
      value: currentShift ? "Aberto" : "Fechado",
      sub: currentShift ? `Desde ${new Date(currentShift.openedAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "Clique para abrir",
      icon: Wallet,
      color: currentShift ? "text-emerald-400" : "text-orange-400",
      bg: currentShift ? "bg-emerald-400/10 border-emerald-400/20" : "bg-orange-400/10 border-orange-400/20",
    },
    {
      label: "Estoque Crítico",
      value: criticalProducts.length,
      sub: `${lowStockProducts.length} com estoque baixo`,
      icon: AlertTriangle,
      color: criticalProducts.length > 0 ? "text-red-400" : "text-emerald-400",
      bg: criticalProducts.length > 0 ? "bg-red-400/10 border-red-400/20" : "bg-emerald-400/10 border-emerald-400/20",
    },
  ];

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-display font-bold text-white flex items-center gap-3">
            <BarChart3 className="w-7 h-7 text-violet-400" />
            Dashboard
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Visão geral do seu negócio — {new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}
          </p>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-4 gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))" }}>
          {kpis.map(kpi => (
            <Card key={kpi.label} className={`border ${kpi.bg}`}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground">{kpi.label}</p>
                    <p className={`text-xl font-bold mt-1 ${kpi.color}`}>{kpi.value}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{kpi.sub}</p>
                  </div>
                  <kpi.icon className={`w-5 h-5 ${kpi.color} shrink-0`} />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="grid lg:grid-cols-3 gap-4">
          {/* Top Produtos */}
          <Card className="border-white/10 bg-white/5 lg:col-span-2">
            <CardContent className="p-4">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-4">
                <Flame className="w-4 h-4 text-orange-400" /> Produtos Mais Vendidos
              </h2>
              {topProducts.length === 0 ? (
                <p className="text-muted-foreground text-sm text-center py-6">Nenhuma venda registrada ainda.</p>
              ) : (
                <div className="space-y-2">
                  {topProducts.map((p, i) => {
                    const max = topProducts[0].revenue;
                    const pct = max > 0 ? (p.revenue / max) * 100 : 0;
                    return (
                      <div key={p.name}>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-white flex items-center gap-2">
                            <span className={cn("w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold",
                              i === 0 ? "bg-yellow-400/20 text-yellow-400" :
                              i === 1 ? "bg-slate-400/20 text-slate-400" :
                              i === 2 ? "bg-orange-400/20 text-orange-400" : "bg-white/10 text-muted-foreground"
                            )}>{i + 1}</span>
                            {p.name}
                          </span>
                          <span className="text-emerald-400 font-semibold">{formatCurrency(p.revenue)}</span>
                        </div>
                        <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                          <div className="h-full bg-gradient-to-r from-violet-500 to-emerald-400 rounded-full transition-all" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Vendedor Destaque */}
          <Card className="border-white/10 bg-white/5">
            <CardContent className="p-4">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-4">
                <Trophy className="w-4 h-4 text-yellow-400" /> Destaque Vendedores
              </h2>
              {topSellers.length === 0 ? (
                <p className="text-muted-foreground text-sm text-center py-6">Sem dados ainda.</p>
              ) : (
                <div className="space-y-3">
                  {topSellers.map((s, i) => (
                    <div key={s.name} className="flex items-center gap-3">
                      <div className={cn("w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0",
                        i === 0 ? "bg-yellow-400/20 text-yellow-400" :
                        i === 1 ? "bg-slate-300/20 text-slate-300" : "bg-orange-400/20 text-orange-400"
                      )}>
                        {i === 0 ? "🥇" : i === 1 ? "🥈" : "🥉"}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-white truncate">{s.name}</p>
                        <p className="text-xs text-muted-foreground">{s.qty} vendas</p>
                      </div>
                      <p className="text-sm font-semibold text-emerald-400 shrink-0">{formatCurrency(s.revenue)}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Metas */}
        <Card className="border-white/10 bg-white/5">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Target className="w-4 h-4 text-violet-400" /> Metas
              </h2>
              <Button size="sm" variant="outline" className="border-white/10 text-muted-foreground hover:text-white h-7 px-2" onClick={() => setShowGoals(true)}>
                <Settings className="w-3 h-3 mr-1" /> Configurar
              </Button>
            </div>
            {goals.length === 0 ? (
              <div className="flex flex-col items-center py-4 gap-2">
                <Target className="w-8 h-8 text-violet-400/40" />
                <p className="text-sm text-muted-foreground text-center">Nenhuma meta definida.</p>
                <Button size="sm" variant="outline" className="border-violet-400/30 text-violet-400 hover:bg-violet-400/10 h-7" onClick={() => setShowGoals(true)}>
                  <Plus className="w-3 h-3 mr-1" /> Adicionar Meta
                </Button>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {goals.map(goal => {
                  const currentVal = goal.type === "revenue_daily" ? todayRevenue
                    : goal.type === "revenue_monthly" ? monthRevenue
                    : goal.type === "sales_daily" ? todaySales.length
                    : goal.type === "sales_monthly" ? monthSales.length
                    : 0;
                  const pct = Math.min(100, goal.targetValue > 0 ? (currentVal / goal.targetValue) * 100 : 0);
                  const done = pct >= 100;
                  const typeLabel: Record<string, string> = {
                    revenue_daily: "Receita Hoje", revenue_monthly: "Receita Mensal",
                    sales_daily: "Vendas Hoje", sales_monthly: "Vendas do Mês",
                  };
                  const isCurrency = goal.type.startsWith("revenue");
                  return (
                    <div key={goal.id} className={cn("rounded-xl p-3 border", done ? "bg-emerald-500/10 border-emerald-500/20" : "bg-white/5 border-white/10")}>
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <p className="text-xs text-muted-foreground">{goal.label || typeLabel[goal.type] || goal.type}</p>
                          <p className={cn("text-base font-bold", done ? "text-emerald-400" : "text-white")}>
                            {isCurrency ? formatCurrency(currentVal) : currentVal}
                            <span className="text-xs font-normal text-muted-foreground ml-1">
                              / {isCurrency ? formatCurrency(goal.targetValue) : goal.targetValue}
                            </span>
                          </p>
                        </div>
                        <span className={cn("text-xs font-bold px-1.5 py-0.5 rounded-lg", done ? "bg-emerald-500/20 text-emerald-400" : "bg-violet-500/20 text-violet-400")}>
                          {pct.toFixed(0)}%
                        </span>
                      </div>
                      <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                        <div className={cn("h-full rounded-full transition-all", done ? "bg-emerald-500" : "bg-violet-500")} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="grid lg:grid-cols-2 gap-4">
          {/* Últimas Vendas */}
          <Card className="border-white/10 bg-white/5">
            <CardContent className="p-4">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-4">
                <ShoppingBag className="w-4 h-4 text-violet-400" /> Últimas Vendas
              </h2>
              {recentSales.length === 0 ? (
                <p className="text-muted-foreground text-sm text-center py-6">Nenhuma venda ainda.</p>
              ) : (
                <div className="space-y-2">
                  {recentSales.map(s => (
                    <div key={s.id} className="flex items-center justify-between py-1.5 border-b border-white/5 last:border-0">
                      <div className="min-w-0">
                        <p className="text-sm text-white truncate">{s.productName}</p>
                        <p className="text-xs text-muted-foreground">{s.clientName}</p>
                      </div>
                      <div className="text-right shrink-0 ml-2">
                        <p className="text-sm font-semibold text-emerald-400">{formatCurrency(s.totalValue)}</p>
                        <p className="text-xs text-muted-foreground">{new Date(s.rawDate ?? s.date).toLocaleDateString("pt-BR")}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Alertas de Estoque */}
          <Card className="border-white/10 bg-white/5">
            <CardContent className="p-4">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-4">
                <Package className="w-4 h-4 text-orange-400" /> Alertas de Estoque
              </h2>
              {criticalProducts.length === 0 && lowStockProducts.length === 0 ? (
                <div className="flex flex-col items-center py-6 gap-2">
                  <Package className="w-8 h-8 text-emerald-400" />
                  <p className="text-emerald-400 text-sm font-medium">Estoque em dia!</p>
                  <p className="text-muted-foreground text-xs">Todos os produtos estão com estoque normal.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {criticalProducts.slice(0, 4).map(p => (
                    <div key={p.id} className="flex items-center justify-between py-1.5 border-b border-white/5 last:border-0">
                      <p className="text-sm text-white truncate">{p.name}</p>
                      <span className="text-xs font-bold text-red-400 bg-red-400/10 px-2 py-0.5 rounded-full shrink-0">SEM ESTOQUE</span>
                    </div>
                  ))}
                  {lowStockProducts.filter(p => p.stock > 0).slice(0, 4).map(p => (
                    <div key={p.id} className="flex items-center justify-between py-1.5 border-b border-white/5 last:border-0">
                      <p className="text-sm text-white truncate">{p.name}</p>
                      <span className="text-xs font-bold text-orange-400 bg-orange-400/10 px-2 py-0.5 rounded-full shrink-0">{p.stock} un</span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Goals Dialog */}
      <Dialog open={showGoals} onOpenChange={setShowGoals}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <Target className="w-5 h-5 text-violet-400" /> Configurar Metas
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            {/* Current goals list */}
            {goals.length > 0 && (
              <div className="space-y-2">
                {goals.map(goal => {
                  const typeLabel: Record<string, string> = {
                    revenue_daily: "Receita Diária", revenue_monthly: "Receita Mensal",
                    sales_daily: "Vendas Diárias", sales_monthly: "Vendas Mensais",
                  };
                  return (
                    <div key={goal.id} className="flex items-center justify-between p-3 bg-white/5 border border-white/10 rounded-xl">
                      <div>
                        <p className="text-sm text-white font-medium">{goal.label || typeLabel[goal.type] || goal.type}</p>
                        <p className="text-xs text-muted-foreground">
                          Meta: {goal.type.startsWith("revenue") ? formatCurrency(goal.targetValue) : goal.targetValue}
                        </p>
                      </div>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-red-400"
                        onClick={() => deleteGoal.mutate(goal.id)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Add goal form */}
            <div className="border border-dashed border-white/15 rounded-xl p-4 space-y-3">
              <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">Nova Meta</p>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Tipo</label>
                <select value={goalForm.type} onChange={e => setGoalForm(f => ({ ...f, type: e.target.value }))}
                  className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  <option value="revenue_monthly">Receita Mensal</option>
                  <option value="revenue_daily">Receita Diária</option>
                  <option value="sales_monthly">Vendas Mensais (quantidade)</option>
                  <option value="sales_daily">Vendas Diárias (quantidade)</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Valor alvo</label>
                <Input value={goalForm.targetValue} onChange={e => setGoalForm(f => ({ ...f, targetValue: e.target.value }))}
                  placeholder="ex: 5000" type="number" className="bg-black/30 border-white/10 text-white" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Rótulo (opcional)</label>
                <Input value={goalForm.label} onChange={e => setGoalForm(f => ({ ...f, label: e.target.value }))}
                  placeholder="ex: Meta do Dono" className="bg-black/30 border-white/10 text-white" />
              </div>
              <Button className="w-full" disabled={!goalForm.targetValue || createGoal.isPending}
                onClick={() => createGoal.mutate({ type: goalForm.type, period: goalForm.type.includes("monthly") ? "monthly" : "daily", targetValue: goalForm.targetValue, label: goalForm.label || null })}>
                <Plus className="w-4 h-4 mr-2" />
                {createGoal.isPending ? "Salvando..." : "Adicionar Meta"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
