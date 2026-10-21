import { customFetch } from "@workspace/api-client-react";
import { useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { useQuery } from "@tanstack/react-query";
import { useListProducts, useListClients } from "@workspace/api-client-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell } from "recharts";
import { TrendingUp, TrendingDown, Users, Package, ShoppingBag, DollarSign, Star, Target, Zap, Award } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include" }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

const COLORS = ["#f59e0b", "#3b82f6", "#10b981", "#8b5cf6", "#ef4444", "#06b6d4"];

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload?.length) {
    return (
      <div className="bg-zinc-900 border border-white/10 rounded-lg p-2 text-xs">
        <p className="text-muted-foreground mb-1">{label}</p>
        {payload.map((p: any, i: number) => (
          <p key={i} style={{ color: p.color }} className="font-semibold">
            {p.name}: {typeof p.value === "number" && p.value > 100 ? formatCurrency(p.value) : p.value}
          </p>
        ))}
      </div>
    );
  }
  return null;
};

export default function KPIPanel() {
  const { data: products = [] } = useListProducts();
  const { data: clients = [] } = useListClients();
  const { data: sales = [] } = useQuery<any[]>({ queryKey: ["sales"], queryFn: () => apiFetch("/api/sales"), initialData: [] });
  const { data: expenses = [] } = useQuery<any[]>({ queryKey: ["expenses"], queryFn: () => apiFetch("/api/expenses"), initialData: [] });
  const { data: goals = [] } = useQuery<any[]>({ queryKey: ["goals"], queryFn: () => apiFetch("/api/goals"), initialData: [] });
  const { data: reviews = [] } = useQuery<any[]>({ queryKey: ["reviews"], queryFn: () => apiFetch("/api/reviews"), initialData: [] });

  const now = new Date();
  const thisMonth = now.toISOString().substring(0, 7);
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString().substring(0, 7);

  const kpis = useMemo(() => {
    const allSales = sales as any[];
    const allExpenses = expenses as any[];

    const salesThisMonth = allSales.filter(s => s.createdAt?.startsWith(thisMonth));
    const salesLastMonth = allSales.filter(s => s.createdAt?.startsWith(lastMonth));
    const revenueThisMonth = salesThisMonth.reduce((a, s) => a + parseFloat(s.total || 0), 0);
    const revenueLastMonth = salesLastMonth.reduce((a, s) => a + parseFloat(s.total || 0), 0);
    const revenueDelta = revenueLastMonth > 0 ? ((revenueThisMonth - revenueLastMonth) / revenueLastMonth) * 100 : 0;

    const expThisMonth = allExpenses.filter(e => e.date?.startsWith(thisMonth)).reduce((a, e) => a + parseFloat(e.amount || 0), 0);
    const profit = revenueThisMonth - expThisMonth;
    const margin = revenueThisMonth > 0 ? (profit / revenueThisMonth) * 100 : 0;

    const avgTicket = salesThisMonth.length > 0 ? revenueThisMonth / salesThisMonth.length : 0;
    const avgRating = (reviews as any[]).length > 0 ? (reviews as any[]).reduce((a, r) => a + (r.rating || 0), 0) / (reviews as any[]).length : 0;

    const lowStock = (products as any[]).filter(p => {
      const s = parseFloat(p.stock || 0); const m = parseFloat(p.minStock || 5); return s <= m;
    }).length;

    const goalsActive = (goals as any[]).filter(g => g.status === "active" || g.status === "em_andamento").length;

    return { revenueThisMonth, revenueLastMonth, revenueDelta, expThisMonth, profit, margin, avgTicket, avgRating, lowStock, goalsActive, salesCount: salesThisMonth.length, clientsTotal: (clients as any[]).length };
  }, [sales, expenses, products, reviews, goals, clients, thisMonth, lastMonth]);

  // Monthly revenue chart
  const monthlyData = useMemo(() => {
    const months: Record<string, { receita: number; despesas: number }> = {};
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = d.toISOString().substring(0, 7);
      const label = d.toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });
      months[key] = { receita: 0, despesas: 0 };
      months[`_label_${key}`] = label as any;
    }
    (sales as any[]).forEach(s => { const m = s.createdAt?.substring(0, 7); if (months[m]) months[m].receita += parseFloat(s.total || 0); });
    (expenses as any[]).forEach(e => { const m = e.date?.substring(0, 7); if (months[m]) months[m].despesas += parseFloat(e.amount || 0); });
    return Object.entries(months).filter(([k]) => !k.startsWith("_label_")).map(([key, data]) => ({
      name: (months as any)[`_label_${key}`] || key,
      receita: Math.round((data as any).receita), despesas: Math.round((data as any).despesas),
      lucro: Math.round((data as any).receita - (data as any).despesas),
    }));
  }, [sales, expenses]);

  // Top products
  const topProducts = useMemo(() => {
    const map: Record<number, { name: string; qty: number; revenue: number }> = {};
    (sales as any[]).filter(s => s.createdAt?.startsWith(thisMonth)).forEach(s => {
      const pid = s.productId || 0;
      if (!map[pid]) map[pid] = { name: s.productName || `#${pid}`, qty: 0, revenue: 0 };
      map[pid].qty += parseFloat(s.quantity || 1);
      map[pid].revenue += parseFloat(s.total || 0);
    });
    return Object.values(map).sort((a, b) => b.revenue - a.revenue).slice(0, 5);
  }, [sales, thisMonth]);

  // Sales by day of week
  const byDow = useMemo(() => {
    const days = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
    const counts = new Array(7).fill(0);
    const revenue = new Array(7).fill(0);
    (sales as any[]).forEach(s => {
      if (!s.createdAt) return;
      const d = new Date(s.createdAt).getDay();
      counts[d]++; revenue[d] += parseFloat(s.total || 0);
    });
    return days.map((d, i) => ({ name: d, vendas: counts[i], receita: Math.round(revenue[i]) }));
  }, [sales]);

  const kpiCards = [
    { icon: TrendingUp, label: "Receita do Mês", value: formatCurrency(kpis.revenueThisMonth), delta: kpis.revenueDelta, color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
    { icon: TrendingDown, label: "Despesas do Mês", value: formatCurrency(kpis.expThisMonth), color: "text-red-400", bg: "bg-red-400/10 border-red-400/20" },
    { icon: DollarSign, label: "Lucro Bruto", value: formatCurrency(kpis.profit), color: kpis.profit >= 0 ? "text-blue-400" : "text-red-400", bg: "bg-blue-400/10 border-blue-400/20" },
    { icon: ShoppingBag, label: "Vendas (mês)", value: kpis.salesCount, color: "text-amber-400", bg: "bg-amber-400/10 border-amber-400/20" },
    { icon: DollarSign, label: "Ticket Médio", value: formatCurrency(kpis.avgTicket), color: "text-violet-400", bg: "bg-violet-400/10 border-violet-400/20" },
    { icon: Users, label: "Total Clientes", value: kpis.clientsTotal, color: "text-cyan-400", bg: "bg-cyan-400/10 border-cyan-400/20" },
    { icon: Star, label: "Avaliação Média", value: kpis.avgRating > 0 ? `${kpis.avgRating.toFixed(1)} ★` : "–", color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20" },
    { icon: Package, label: "Estoque Baixo", value: kpis.lowStock, color: kpis.lowStock > 0 ? "text-orange-400" : "text-emerald-400", bg: kpis.lowStock > 0 ? "bg-orange-400/10 border-orange-400/20" : "bg-emerald-400/10 border-emerald-400/20" },
  ];

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
            <Zap className="w-8 h-8 text-yellow-400" /> Painel de KPIs
          </h1>
          <p className="text-muted-foreground text-sm mt-1">Indicadores-chave de desempenho do negócio</p>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {kpiCards.map(k => {
            const Icon = k.icon;
            return (
              <Card key={k.label} className={cn("border", k.bg)}>
                <CardContent className="p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <Icon className={cn("w-4 h-4", k.color)} />
                    <p className="text-xs text-muted-foreground">{k.label}</p>
                  </div>
                  <p className={cn("text-xl font-bold", k.color)}>{k.value}</p>
                  {k.delta !== undefined && (
                    <p className={cn("text-xs mt-1", k.delta >= 0 ? "text-emerald-400" : "text-red-400")}>
                      {k.delta >= 0 ? "+" : ""}{k.delta.toFixed(1)}% vs mês anterior
                    </p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Margin indicator */}
        <Card className={cn("border", kpis.margin >= 20 ? "bg-emerald-400/5 border-emerald-400/20" : kpis.margin >= 0 ? "bg-yellow-400/5 border-yellow-400/20" : "bg-red-400/5 border-red-400/20")}>
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-semibold text-white">Margem de Lucro</span>
              <span className={cn("text-2xl font-bold", kpis.margin >= 20 ? "text-emerald-400" : kpis.margin >= 0 ? "text-yellow-400" : "text-red-400")}>{kpis.margin.toFixed(1)}%</span>
            </div>
            <div className="w-full bg-white/10 rounded-full h-2">
              <div className={cn("h-2 rounded-full transition-all", kpis.margin >= 20 ? "bg-emerald-400" : kpis.margin >= 0 ? "bg-yellow-400" : "bg-red-400")}
                style={{ width: `${Math.min(100, Math.max(0, kpis.margin))}%` }} />
            </div>
            <p className="text-xs text-muted-foreground mt-1">Meta recomendada: ≥ 20%</p>
          </CardContent>
        </Card>

        {/* Charts row */}
        <div className="grid lg:grid-cols-2 gap-4">
          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-4">
              <h3 className="text-sm font-semibold text-white mb-4">Receita × Despesas (6 meses)</h3>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={monthlyData} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#71717a" }} />
                  <YAxis tick={{ fontSize: 10, fill: "#71717a" }} tickFormatter={v => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="receita" fill="#10b981" radius={[2, 2, 0, 0]} name="Receita" />
                  <Bar dataKey="despesas" fill="#ef4444" radius={[2, 2, 0, 0]} name="Despesas" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-4">
              <h3 className="text-sm font-semibold text-white mb-4">Lucro Mensal</h3>
              <ResponsiveContainer width="100%" height={220}>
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

        <div className="grid lg:grid-cols-2 gap-4">
          {/* Top products */}
          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-4">
              <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2"><Award className="w-4 h-4 text-amber-400" /> Top Produtos (mês)</h3>
              {topProducts.length === 0 ? (
                <p className="text-muted-foreground text-sm text-center py-8">Sem dados de vendas este mês.</p>
              ) : (
                <div className="space-y-3">
                  {topProducts.map((p, i) => (
                    <div key={i} className="flex items-center gap-3">
                      <span className={cn("w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0", i === 0 ? "bg-yellow-400/20 text-yellow-400" : i === 1 ? "bg-zinc-400/20 text-zinc-400" : "bg-orange-700/20 text-orange-700")}>{i + 1}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-white text-xs font-medium truncate">{p.name}</p>
                        <div className="w-full bg-white/5 rounded-full h-1 mt-1">
                          <div className="h-1 rounded-full bg-amber-400" style={{ width: `${topProducts[0].revenue > 0 ? (p.revenue / topProducts[0].revenue) * 100 : 0}%` }} />
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-amber-400 text-xs font-bold">{formatCurrency(p.revenue)}</p>
                        <p className="text-muted-foreground text-xs">{p.qty} un.</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Sales by day of week */}
          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-4">
              <h3 className="text-sm font-semibold text-white mb-4">Vendas por Dia da Semana</h3>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={byDow} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#71717a" }} />
                  <YAxis tick={{ fontSize: 10, fill: "#71717a" }} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="vendas" name="Vendas" radius={[3, 3, 0, 0]}>
                    {byDow.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}
