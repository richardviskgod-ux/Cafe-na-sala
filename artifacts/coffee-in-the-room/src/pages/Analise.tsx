import { customFetch } from "@workspace/api-client-react";
import { useMemo, useState } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useListSales, useListProducts } from "@workspace/api-client-react";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, TrendingUp, Clock, Calendar, Package, Users, Zap, Download } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include" }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const DAYS_PT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MONTHS_PT = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

function exportCSV(data: any[], filename: string) {
  if (!data.length) return;
  const keys = Object.keys(data[0]);
  const rows = [keys.join(","), ...data.map(row => keys.map(k => `"${String(row[k] ?? "").replace(/"/g, '""')}"`).join(","))];
  const blob = new Blob([rows.join("\n")], { type: "text/csv" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = filename; a.click();
}

export default function Analise() {
  const [tab, setTab] = useState<"heatmap" | "trends" | "clients" | "products">("heatmap");
  const [period, setPeriod] = useState<"all" | "30" | "90" | "7">("30");

  const { data: sales = [] } = useListSales();
  const { data: products = [] } = useListProducts();
  const { data: clients = [] } = useQuery<any[]>({ queryKey: ["clients"], queryFn: () => apiFetch("/api/clients") });

  const filteredSales = useMemo(() => {
    if (period === "all") return sales as any[];
    const cutoff = new Date(Date.now() - parseInt(period) * 86400000).toISOString();
    return (sales as any[]).filter(s => (s.rawDate || s.date) >= cutoff);
  }, [sales, period]);

  // Sales heatmap by day/hour
  const heatmap = useMemo(() => {
    const grid: number[][] = Array.from({ length: 7 }, () => Array(24).fill(0));
    filteredSales.forEach(s => {
      const d = new Date(s.rawDate || s.date);
      grid[d.getDay()][d.getHours()] += 1;
    });
    return grid;
  }, [filteredSales]);
  const maxHeat = Math.max(...heatmap.flat(), 1);

  // Sales by hour
  const byHour = useMemo(() => {
    const map: Record<number, { count: number; revenue: number }> = {};
    HOURS.forEach(h => { map[h] = { count: 0, revenue: 0 }; });
    filteredSales.forEach(s => {
      const h = new Date(s.rawDate || s.date).getHours();
      map[h].count += 1;
      map[h].revenue += parseFloat(s.totalValue) || 0;
    });
    return HOURS.map(h => ({ hour: `${String(h).padStart(2, "0")}:00`, ...map[h] }));
  }, [filteredSales]);
  const maxHourRevenue = Math.max(...byHour.map(h => h.revenue), 1);

  // Monthly trends
  const monthlyTrends = useMemo(() => {
    const map: Record<string, { month: string; revenue: number; count: number; avgTicket: number }> = {};
    (sales as any[]).forEach(s => {
      const d = new Date(s.rawDate || s.date);
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      if (!map[k]) map[k] = { month: k, revenue: 0, count: 0, avgTicket: 0 };
      map[k].revenue += parseFloat(s.totalValue) || 0;
      map[k].count += 1;
    });
    Object.values(map).forEach(m => { m.avgTicket = m.count > 0 ? m.revenue / m.count : 0; });
    return Object.values(map).sort((a, b) => a.month.localeCompare(b.month)).slice(-12);
  }, [sales]);
  const maxMonthRevenue = Math.max(...monthlyTrends.map(m => m.revenue), 1);

  // Top clients
  const topClients = useMemo(() => {
    const map: Record<string, { name: string; count: number; revenue: number; lastDate: string }> = {};
    filteredSales.forEach(s => {
      const k = s.clientName || "Consumidor Final";
      if (!map[k]) map[k] = { name: k, count: 0, revenue: 0, lastDate: "" };
      map[k].count += 1;
      map[k].revenue += parseFloat(s.totalValue) || 0;
      const d = s.rawDate || s.date;
      if (!map[k].lastDate || d > map[k].lastDate) map[k].lastDate = d;
    });
    return Object.values(map).sort((a, b) => b.revenue - a.revenue).slice(0, 15);
  }, [filteredSales]);

  // Product performance
  const productPerf = useMemo(() => {
    const map: Record<string, { name: string; qty: number; revenue: number; txns: number }> = {};
    filteredSales.forEach(s => {
      if (!map[s.productName]) map[s.productName] = { name: s.productName, qty: 0, revenue: 0, txns: 0 };
      map[s.productName].qty += s.quantity;
      map[s.productName].revenue += parseFloat(s.totalValue) || 0;
      map[s.productName].txns += 1;
    });
    const total = Object.values(map).reduce((a, p) => a + p.revenue, 0);
    let cum = 0;
    return Object.values(map).sort((a, b) => b.revenue - a.revenue).map(p => {
      cum += p.revenue;
      return { ...p, pct: total > 0 ? (p.revenue / total) * 100 : 0, cumPct: total > 0 ? (cum / total) * 100 : 0, curve: cum / total <= 0.8 ? "A" : cum / total <= 0.95 ? "B" : "C" };
    });
  }, [filteredSales]);
  const maxProdRevenue = productPerf[0]?.revenue || 1;

  const totalRevenue = filteredSales.reduce((a, s) => a + parseFloat(s.totalValue), 0);
  const avgTicket = filteredSales.length > 0 ? totalRevenue / filteredSales.length : 0;
  const peakHour = byHour.reduce((max, h) => h.count > max.count ? h : max, byHour[0]);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <BarChart3 className="w-8 h-8 text-violet-400" /> Análise de Desempenho
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Insights avançados sobre vendas, clientes e produtos</p>
          </div>
          <div className="flex gap-2">
            {[["7", "7 dias"], ["30", "30 dias"], ["90", "90 dias"], ["all", "Tudo"]].map(([k, v]) => (
              <Button key={k} size="sm" variant={period === k ? "default" : "outline"}
                className={period !== k ? "border-white/10 text-muted-foreground" : ""}
                onClick={() => setPeriod(k as any)}>{v}</Button>
            ))}
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Total de Vendas", value: filteredSales.length, sub: "", icon: Zap, color: "text-violet-400", bg: "bg-violet-400/10 border-violet-400/20" },
            { label: "Receita Total", value: formatCurrency(totalRevenue), sub: "", icon: TrendingUp, color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
            { label: "Ticket Médio", value: formatCurrency(avgTicket), sub: "", icon: BarChart3, color: "text-blue-400", bg: "bg-blue-400/10 border-blue-400/20" },
            { label: "Horário de Pico", value: peakHour?.hour || "–", sub: `${peakHour?.count || 0} vendas`, icon: Clock, color: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/20" },
          ].map(kpi => (
            <Card key={kpi.label} className={`border ${kpi.bg}`}>
              <CardContent className="p-4 flex items-center gap-3">
                <kpi.icon className={`w-6 h-6 ${kpi.color} shrink-0`} />
                <div>
                  <p className="text-xs text-muted-foreground">{kpi.label}</p>
                  <p className={`text-xl font-bold ${kpi.color}`}>{kpi.value}</p>
                  {kpi.sub && <p className="text-xs text-muted-foreground">{kpi.sub}</p>}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Tabs */}
        <div className="flex gap-2 flex-wrap">
          {[["heatmap", "Mapa de Calor"], ["trends", "Tendências"], ["clients", "Clientes"], ["products", "Curva ABC"]].map(([k, v]) => (
            <Button key={k} size="sm" variant={tab === k ? "default" : "outline"}
              className={tab !== k ? "border-white/10 text-muted-foreground" : ""}
              onClick={() => setTab(k as any)}>{v}</Button>
          ))}
        </div>

        {/* Heatmap tab */}
        {tab === "heatmap" && (
          <div className="space-y-4">
            <Card className="bg-black/20 border-white/5">
              <CardContent className="p-4">
                <h2 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-violet-400" /> Mapa de Calor — Dia da Semana × Hora
                </h2>
                <div className="overflow-x-auto">
                  <div className="min-w-[600px]">
                    {/* Hour headers */}
                    <div className="flex mb-1">
                      <div className="w-10 shrink-0" />
                      {HOURS.filter((_, i) => i % 2 === 0).map(h => (
                        <div key={h} className="flex-1 text-xs text-muted-foreground text-center">{String(h).padStart(2, "0")}</div>
                      ))}
                    </div>
                    {/* Rows */}
                    {heatmap.map((dayRow, dayIdx) => (
                      <div key={dayIdx} className="flex items-center mb-1">
                        <div className="w-10 text-xs text-muted-foreground shrink-0">{DAYS_PT[dayIdx]}</div>
                        {dayRow.map((count, hourIdx) => {
                          const intensity = maxHeat > 0 ? count / maxHeat : 0;
                          return (
                            <div key={hourIdx} className="flex-1 mx-0.5" title={`${DAYS_PT[dayIdx]} ${String(hourIdx).padStart(2, "0")}:00 — ${count} vendas`}>
                              <div className="h-6 rounded-sm" style={{
                                backgroundColor: intensity > 0
                                  ? `rgba(139, 92, 246, ${0.1 + intensity * 0.9})`
                                  : "rgba(255,255,255,0.03)"
                              }} />
                            </div>
                          );
                        })}
                      </div>
                    ))}
                    {/* Legend */}
                    <div className="flex items-center gap-2 mt-3 justify-end">
                      <span className="text-xs text-muted-foreground">Baixo</span>
                      {[0.1, 0.3, 0.5, 0.7, 0.9].map(v => (
                        <div key={v} className="w-4 h-4 rounded-sm" style={{ backgroundColor: `rgba(139, 92, 246, ${v})` }} />
                      ))}
                      <span className="text-xs text-muted-foreground">Alto</span>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* By hour bars */}
            <Card className="bg-black/20 border-white/5">
              <CardContent className="p-4">
                <h2 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-orange-400" /> Receita por Hora do Dia
                </h2>
                <div className="flex items-end gap-1 h-32 overflow-x-auto pb-4">
                  {byHour.map(h => {
                    const pct = maxHourRevenue > 0 ? (h.revenue / maxHourRevenue) * 100 : 0;
                    const isPeak = h.hour === peakHour?.hour;
                    return (
                      <div key={h.hour} className="flex flex-col items-center gap-1 shrink-0 w-8" title={`${h.hour} — ${formatCurrency(h.revenue)}`}>
                        <div className={cn("w-full rounded-t-sm transition-all", isPeak ? "bg-orange-500" : "bg-violet-500/60")}
                          style={{ height: `${Math.max(2, pct)}%` }} />
                        <span className="text-xs text-muted-foreground" style={{ fontSize: 9 }}>{h.hour.split(":")[0]}</span>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Trends tab */}
        {tab === "trends" && (
          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-emerald-400" /> Tendências Mensais (12 meses)
                </h2>
                <Button size="sm" variant="outline" className="border-white/10 text-muted-foreground text-xs h-7"
                  onClick={() => exportCSV(monthlyTrends.map(m => ({ Mês: m.month, Receita: m.revenue.toFixed(2), Vendas: m.count, "Ticket Médio": m.avgTicket.toFixed(2) })), "tendencias.csv")}>
                  <Download className="w-3 h-3 mr-1" /> CSV
                </Button>
              </div>
              {monthlyTrends.length === 0 ? (
                <p className="text-muted-foreground text-sm text-center py-8">Nenhum dado de vendas ainda.</p>
              ) : (
                <div className="space-y-2">
                  {monthlyTrends.map((m, i) => {
                    const prev = monthlyTrends[i - 1];
                    const growth = prev ? ((m.revenue - prev.revenue) / (prev.revenue || 1)) * 100 : 0;
                    return (
                      <div key={m.month}>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-muted-foreground">{MONTHS_PT[parseInt(m.month.split("-")[1]) - 1]}/{m.month.split("-")[0]}</span>
                          <div className="flex gap-4 items-center">
                            {prev && <span className={cn("text-xs", growth >= 0 ? "text-emerald-400" : "text-red-400")}>
                              {growth >= 0 ? "+" : ""}{growth.toFixed(1)}%
                            </span>}
                            <span className="text-white font-bold">{formatCurrency(m.revenue)}</span>
                            <span className="text-muted-foreground">{m.count} vendas</span>
                            <span className="text-blue-400">{formatCurrency(m.avgTicket)}/venda</span>
                          </div>
                        </div>
                        <div className="h-2 bg-white/5 rounded-full overflow-hidden">
                          <div className={cn("h-full rounded-full", i === monthlyTrends.length - 1 ? "bg-emerald-500" : "bg-violet-500/70")}
                            style={{ width: `${(m.revenue / maxMonthRevenue) * 100}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Clients tab */}
        {tab === "clients" && (
          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-blue-400" /> Top Clientes por Receita
                </h2>
                <Button size="sm" variant="outline" className="border-white/10 text-muted-foreground text-xs h-7"
                  onClick={() => exportCSV(topClients.map(c => ({ Cliente: c.name, Compras: c.count, Receita: c.revenue.toFixed(2), "Última Compra": c.lastDate })), "clientes-analise.csv")}>
                  <Download className="w-3 h-3 mr-1" /> CSV
                </Button>
              </div>
              {topClients.length === 0 ? (
                <p className="text-muted-foreground text-sm text-center py-8">Nenhuma venda com clientes no período.</p>
              ) : (
                <div className="space-y-2">
                  {topClients.map((c, i) => {
                    const maxRev = topClients[0].revenue;
                    const pct = maxRev > 0 ? (c.revenue / maxRev) * 100 : 0;
                    return (
                      <div key={c.name} className="flex items-center gap-3 py-1">
                        <span className="text-xs text-muted-foreground w-5 text-right shrink-0">#{i + 1}</span>
                        <div className="w-8 h-8 rounded-full bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                          <span className="text-xs font-bold text-white">{c.name.charAt(0).toUpperCase()}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between text-xs mb-1">
                            <span className="text-white font-medium truncate">{c.name}</span>
                            <div className="flex gap-3 shrink-0">
                              <span className="text-muted-foreground">{c.count}x</span>
                              <span className="text-emerald-400 font-bold">{formatCurrency(c.revenue)}</span>
                            </div>
                          </div>
                          <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                            <div className={cn("h-full rounded-full", i === 0 ? "bg-emerald-500" : "bg-blue-500/60")}
                              style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Products ABC tab */}
        {tab === "products" && (
          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Package className="w-4 h-4 text-orange-400" /> Curva ABC de Produtos
                </h2>
                <Button size="sm" variant="outline" className="border-white/10 text-muted-foreground text-xs h-7"
                  onClick={() => exportCSV(productPerf.map(p => ({ Produto: p.name, Curva: p.curve, Qtd: p.qty, Receita: p.revenue.toFixed(2), "% Receita": p.pct.toFixed(1), "% Acumulado": p.cumPct.toFixed(1) })), "curva-abc.csv")}>
                  <Download className="w-3 h-3 mr-1" /> CSV
                </Button>
              </div>
              <div className="flex gap-3 mb-3">
                {[["A", "text-emerald-400 bg-emerald-400/10 border-emerald-400/20", "80% da receita"], ["B", "text-yellow-400 bg-yellow-400/10 border-yellow-400/20", "15% da receita"], ["C", "text-red-400 bg-red-400/10 border-red-400/20", "5% da receita"]].map(([curve, style, desc]) => {
                  const count = productPerf.filter(p => p.curve === curve).length;
                  return (
                    <div key={curve} className={cn("px-3 py-2 rounded-xl border text-xs", style)}>
                      <span className="font-bold">Classe {curve}</span> · {count} produtos · {desc}
                    </div>
                  );
                })}
              </div>
              {productPerf.length === 0 ? (
                <p className="text-muted-foreground text-sm text-center py-8">Nenhuma venda no período.</p>
              ) : (
                <div className="space-y-1.5 max-h-[50vh] overflow-y-auto pr-1">
                  {productPerf.map((p, i) => {
                    const curveBg = p.curve === "A" ? "border-emerald-500/20" : p.curve === "B" ? "border-yellow-500/20" : "border-red-500/20";
                    const curveColor = p.curve === "A" ? "text-emerald-400 bg-emerald-400/10 border-emerald-400/20" : p.curve === "B" ? "text-yellow-400 bg-yellow-400/10 border-yellow-400/20" : "text-red-400 bg-red-400/10 border-red-400/20";
                    return (
                      <div key={p.name} className={cn("flex items-center gap-3 py-2 px-3 rounded-lg border hover:bg-white/3", curveBg)}>
                        <span className="text-xs text-muted-foreground w-5 text-right shrink-0">#{i + 1}</span>
                        <span className={cn("text-xs px-1.5 py-0.5 rounded-full border font-bold shrink-0", curveColor)}>{p.curve}</span>
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between text-xs mb-1">
                            <span className="text-white truncate">{p.name}</span>
                            <div className="flex gap-3 shrink-0">
                              <span className="text-muted-foreground">{p.qty} unid.</span>
                              <span className="text-white font-bold">{formatCurrency(p.revenue)}</span>
                              <span className="text-muted-foreground">{p.pct.toFixed(1)}%</span>
                            </div>
                          </div>
                          <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                            <div className={cn("h-full rounded-full", p.curve === "A" ? "bg-emerald-500" : p.curve === "B" ? "bg-yellow-500" : "bg-red-500/60")}
                              style={{ width: `${(p.revenue / maxProdRevenue) * 100}%` }} />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
}
