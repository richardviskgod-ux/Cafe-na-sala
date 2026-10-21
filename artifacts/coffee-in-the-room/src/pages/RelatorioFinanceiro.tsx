import { customFetch } from "@workspace/api-client-react";
import { useMemo, useState } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useQuery } from "@tanstack/react-query";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell, Legend } from "recharts";
import { TrendingUp, TrendingDown, DollarSign, Download, Calendar, BarChart3 } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include" }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

const COLORS = ["#f59e0b", "#3b82f6", "#10b981", "#8b5cf6", "#ef4444", "#06b6d4", "#f97316", "#84cc16"];

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload?.length) {
    return (
      <div className="bg-zinc-900 border border-white/10 rounded-lg p-3 text-xs shadow-lg">
        <p className="text-white font-semibold mb-2">{label}</p>
        {payload.map((p: any, i: number) => (
          <p key={i} style={{ color: p.color }}>
            {p.name}: {formatCurrency(p.value)}
          </p>
        ))}
      </div>
    );
  }
  return null;
};

export default function RelatorioFinanceiro() {
  const now = new Date();
  const defaultStart = new Date(now.getFullYear(), now.getMonth() - 5, 1).toISOString().substring(0, 10);
  const defaultEnd = now.toISOString().substring(0, 10);

  const [dateStart, setDateStart] = useState(defaultStart);
  const [dateEnd, setDateEnd] = useState(defaultEnd);
  const [viewMode, setViewMode] = useState<"monthly" | "weekly" | "category">("monthly");

  const { data: sales = [] } = useQuery<any[]>({ queryKey: ["sales"], queryFn: () => apiFetch("/api/sales"), initialData: [] });
  const { data: expenses = [] } = useQuery<any[]>({ queryKey: ["expenses"], queryFn: () => apiFetch("/api/expenses"), initialData: [] });
  const { data: bills = [] } = useQuery<any[]>({ queryKey: ["bills"], queryFn: () => apiFetch("/api/bills"), initialData: [] });

  const filtered = useMemo(() => {
    const s = (sales as any[]).filter(x => x.createdAt >= dateStart && x.createdAt <= dateEnd + "T23:59:59");
    const e = (expenses as any[]).filter(x => x.date >= dateStart && x.date <= dateEnd);
    const b = (bills as any[]).filter(x => x.dueDate >= dateStart && x.dueDate <= dateEnd && x.status === "paid");
    return { sales: s, expenses: e, bills: b };
  }, [sales, expenses, bills, dateStart, dateEnd]);

  const summary = useMemo(() => {
    const revenue = filtered.sales.reduce((a, s) => a + parseFloat(s.total || 0), 0);
    const expenseTotal = filtered.expenses.reduce((a, e) => a + parseFloat(e.amount || 0), 0);
    const billsPaid = filtered.bills.reduce((a, b) => a + parseFloat(b.amount || 0), 0);
    const totalCosts = expenseTotal + billsPaid;
    const profit = revenue - totalCosts;
    const margin = revenue > 0 ? (profit / revenue) * 100 : 0;
    const avgDailySales = filtered.sales.length > 0 ? revenue / (new Set(filtered.sales.map((s: any) => s.createdAt?.substring(0, 10))).size || 1) : 0;
    return { revenue, expenseTotal, billsPaid, totalCosts, profit, margin, avgDailySales, salesCount: filtered.sales.length };
  }, [filtered]);

  // Monthly chart data
  const monthlyData = useMemo(() => {
    const months: Record<string, { receita: number; despesas: number; lucro: number }> = {};
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = d.toISOString().substring(0, 7);
      months[key] = { receita: 0, despesas: 0, lucro: 0 };
    }
    filtered.sales.forEach(s => { const m = s.createdAt?.substring(0, 7); if (months[m]) months[m].receita += parseFloat(s.total || 0); });
    filtered.expenses.forEach(e => { const m = e.date?.substring(0, 7); if (months[m]) months[m].despesas += parseFloat(e.amount || 0); });
    filtered.bills.forEach(b => { const m = b.dueDate?.substring(0, 7); if (months[m]) months[m].despesas += parseFloat(b.amount || 0); });
    return Object.entries(months).map(([key, data]) => ({
      name: new Date(key + "-01").toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }),
      receita: Math.round(data.receita), despesas: Math.round(data.despesas), lucro: Math.round(data.receita - data.despesas),
    }));
  }, [filtered]);

  // Expenses by category
  const expByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    filtered.expenses.forEach(e => { const cat = e.category || "Outros"; map[cat] = (map[cat] || 0) + parseFloat(e.amount || 0); });
    filtered.bills.forEach(b => { const cat = b.category || "Contas"; map[cat] = (map[cat] || 0) + parseFloat(b.amount || 0); });
    return Object.entries(map).sort(([, a], [, b]) => b - a).slice(0, 8).map(([name, value]) => ({ name, value: Math.round(value) }));
  }, [filtered]);

  // Top selling products
  const topProducts = useMemo(() => {
    const map: Record<string, { name: string; revenue: number; qty: number }> = {};
    filtered.sales.forEach(s => {
      const k = s.productName || `Produto #${s.productId}`;
      if (!map[k]) map[k] = { name: k, revenue: 0, qty: 0 };
      map[k].revenue += parseFloat(s.total || 0);
      map[k].qty += parseFloat(s.quantity || 1);
    });
    return Object.values(map).sort((a, b) => b.revenue - a.revenue).slice(0, 8);
  }, [filtered]);

  function exportCSV() {
    const rows = [
      ["=== RESUMO FINANCEIRO ==="],
      ["Receita Total", summary.revenue.toFixed(2)],
      ["Despesas Total", summary.totalCosts.toFixed(2)],
      ["Lucro Líquido", summary.profit.toFixed(2)],
      ["Margem de Lucro", summary.margin.toFixed(2) + "%"],
      ["Vendas", summary.salesCount.toString()],
      [],
      ["=== VENDAS MENSAIS ==="],
      ["Mês", "Receita", "Despesas", "Lucro"],
      ...monthlyData.map(m => [m.name, m.receita.toFixed(2), m.despesas.toFixed(2), m.lucro.toFixed(2)]),
      [],
      ["=== DESPESAS POR CATEGORIA ==="],
      ["Categoria", "Total"],
      ...expByCategory.map(c => [c.name, c.value.toFixed(2)]),
    ];
    const csv = rows.map(r => Array.isArray(r) ? r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",") : r).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "relatorio-financeiro.csv"; a.click();
  }

  const kpiCards = [
    { icon: TrendingUp, label: "Receita Total", value: formatCurrency(summary.revenue), color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
    { icon: TrendingDown, label: "Despesas Total", value: formatCurrency(summary.totalCosts), color: "text-red-400", bg: "bg-red-400/10 border-red-400/20" },
    { icon: DollarSign, label: "Lucro Líquido", value: formatCurrency(summary.profit), color: summary.profit >= 0 ? "text-blue-400" : "text-red-400", bg: "bg-blue-400/10 border-blue-400/20" },
    { icon: BarChart3, label: "Margem", value: `${summary.margin.toFixed(1)}%`, color: summary.margin >= 20 ? "text-emerald-400" : summary.margin >= 0 ? "text-yellow-400" : "text-red-400", bg: "bg-yellow-400/10 border-yellow-400/20" },
    { icon: DollarSign, label: "Vendas Realizadas", value: summary.salesCount, color: "text-amber-400", bg: "bg-amber-400/10 border-amber-400/20" },
    { icon: TrendingUp, label: "Média/Dia", value: formatCurrency(summary.avgDailySales), color: "text-violet-400", bg: "bg-violet-400/10 border-violet-400/20" },
  ];

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <BarChart3 className="w-8 h-8 text-emerald-400" /> Relatório Financeiro
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Análise completa de receitas, despesas e lucro</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="border-white/10 text-muted-foreground" onClick={exportCSV}><Download className="w-4 h-4 mr-2" /> Exportar CSV</Button>
          </div>
        </div>

        {/* Date filters */}
        <Card className="bg-black/20 border-white/5">
          <CardContent className="p-4">
            <div className="flex items-center gap-3 flex-wrap">
              <Calendar className="w-4 h-4 text-muted-foreground shrink-0" />
              <div className="flex items-center gap-2">
                <label className="text-xs text-muted-foreground">De:</label>
                <Input type="date" value={dateStart} onChange={e => setDateStart(e.target.value)} className="bg-black/30 border-white/10 text-white h-7 text-xs w-36" />
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs text-muted-foreground">Até:</label>
                <Input type="date" value={dateEnd} onChange={e => setDateEnd(e.target.value)} className="bg-black/30 border-white/10 text-white h-7 text-xs w-36" />
              </div>
              <div className="flex gap-2 ml-auto">
                {[["monthly", "Mensal"], ["category", "Por Categoria"]].map(([k, v]) => (
                  <Button key={k} size="sm" variant={viewMode === k ? "default" : "outline"} className={cn("h-7 text-xs", viewMode !== k ? "border-white/10 text-muted-foreground" : "")} onClick={() => setViewMode(k as any)}>{v}</Button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
          {kpiCards.map(k => {
            const Icon = k.icon;
            return (
              <Card key={k.label} className={cn("border", k.bg)}>
                <CardContent className="p-4">
                  <div className="flex items-center gap-2 mb-1">
                    <Icon className={cn("w-4 h-4", k.color)} />
                    <p className="text-xs text-muted-foreground">{k.label}</p>
                  </div>
                  <p className={cn("text-xl font-bold", k.color)}>{k.value}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Profit margin bar */}
        <Card className={cn("border", summary.margin >= 20 ? "bg-emerald-400/5 border-emerald-400/20" : summary.margin >= 0 ? "bg-yellow-400/5 border-yellow-400/20" : "bg-red-400/5 border-red-400/20")}>
          <CardContent className="p-4">
            <div className="flex justify-between mb-2">
              <span className="text-sm text-white font-semibold">Margem de Lucro</span>
              <span className={cn("text-xl font-bold", summary.margin >= 20 ? "text-emerald-400" : summary.margin >= 0 ? "text-yellow-400" : "text-red-400")}>{summary.margin.toFixed(1)}%</span>
            </div>
            <div className="w-full bg-white/10 rounded-full h-3">
              <div className={cn("h-3 rounded-full transition-all", summary.margin >= 20 ? "bg-emerald-400" : summary.margin >= 0 ? "bg-yellow-400" : "bg-red-400")}
                style={{ width: `${Math.min(100, Math.max(0, summary.margin))}%` }} />
            </div>
            <div className="flex justify-between text-xs text-muted-foreground mt-1">
              <span>0%</span><span className="text-emerald-400">Meta: 20%</span><span>100%</span>
            </div>
          </CardContent>
        </Card>

        {/* Charts */}
        {viewMode === "monthly" && (
          <div className="grid lg:grid-cols-2 gap-4">
            <Card className="bg-black/20 border-white/5">
              <CardContent className="p-4">
                <h3 className="text-sm font-semibold text-white mb-4">Receita × Despesas (mensal)</h3>
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={monthlyData} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#71717a" }} />
                    <YAxis tick={{ fontSize: 10, fill: "#71717a" }} tickFormatter={v => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v} />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend wrapperStyle={{ fontSize: "10px" }} />
                    <Bar dataKey="receita" fill="#10b981" radius={[2, 2, 0, 0]} name="Receita" />
                    <Bar dataKey="despesas" fill="#ef4444" radius={[2, 2, 0, 0]} name="Despesas" />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="bg-black/20 border-white/5">
              <CardContent className="p-4">
                <h3 className="text-sm font-semibold text-white mb-4">Lucro Mensal</h3>
                <ResponsiveContainer width="100%" height={250}>
                  <LineChart data={monthlyData} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#71717a" }} />
                    <YAxis tick={{ fontSize: 10, fill: "#71717a" }} tickFormatter={v => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v} />
                    <Tooltip content={<CustomTooltip />} />
                    <Line type="monotone" dataKey="lucro" stroke="#8b5cf6" strokeWidth={2} dot={{ fill: "#8b5cf6", r: 4 }} name="Lucro" />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
        )}

        {viewMode === "category" && (
          <div className="grid lg:grid-cols-2 gap-4">
            <Card className="bg-black/20 border-white/5">
              <CardContent className="p-4">
                <h3 className="text-sm font-semibold text-white mb-4">Despesas por Categoria</h3>
                <ResponsiveContainer width="100%" height={280}>
                  <PieChart>
                    <Pie data={expByCategory} cx="50%" cy="50%" outerRadius={100} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={{ stroke: "#71717a" }}>
                      {expByCategory.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v: any) => formatCurrency(v)} />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="bg-black/20 border-white/5">
              <CardContent className="p-4">
                <h3 className="text-sm font-semibold text-white mb-4">Detalhamento por Categoria</h3>
                <div className="space-y-3 max-h-64 overflow-y-auto">
                  {expByCategory.map((cat, i) => (
                    <div key={cat.name} className="flex items-center gap-3">
                      <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-white truncate">{cat.name}</span>
                          <span className="text-muted-foreground ml-2 shrink-0">{((cat.value / summary.totalCosts) * 100).toFixed(0)}%</span>
                        </div>
                        <div className="w-full bg-white/5 rounded-full h-1">
                          <div className="h-1 rounded-full" style={{ width: `${(cat.value / (expByCategory[0]?.value || 1)) * 100}%`, backgroundColor: COLORS[i % COLORS.length] }} />
                        </div>
                      </div>
                      <span className="text-xs font-bold shrink-0" style={{ color: COLORS[i % COLORS.length] }}>{formatCurrency(cat.value)}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Top Products */}
        <Card className="bg-black/20 border-white/5">
          <CardContent className="p-4">
            <h3 className="text-sm font-semibold text-white mb-4">Top Produtos por Receita (período)</h3>
            {topProducts.length === 0 ? (
              <p className="text-center text-muted-foreground text-sm py-4">Sem dados de vendas no período.</p>
            ) : (
              <div className="space-y-3">
                {topProducts.map((p, i) => (
                  <div key={p.name} className="flex items-center gap-3">
                    <span className={cn("w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0",
                      i === 0 ? "bg-yellow-400/20 text-yellow-400" : i === 1 ? "bg-zinc-400/20 text-zinc-400" : i === 2 ? "bg-orange-700/20 text-orange-700" : "bg-white/5 text-muted-foreground"
                    )}>{i + 1}</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-white truncate">{p.name}</span>
                        <span className="text-muted-foreground ml-2 shrink-0">{p.qty.toFixed(0)} un.</span>
                      </div>
                      <div className="w-full bg-white/5 rounded-full h-1.5">
                        <div className="h-1.5 rounded-full bg-emerald-400" style={{ width: `${topProducts[0].revenue > 0 ? (p.revenue / topProducts[0].revenue) * 100 : 0}%` }} />
                      </div>
                    </div>
                    <span className="text-emerald-400 text-xs font-bold shrink-0">{formatCurrency(p.revenue)}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
