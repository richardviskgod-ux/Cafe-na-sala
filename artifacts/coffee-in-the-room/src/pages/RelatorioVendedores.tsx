import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useQuery } from "@tanstack/react-query";
import { useListSales } from "@workspace/api-client-react";
import { UserCheck, TrendingUp, Award, Download, Star, Target } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include" }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Seller { id: number; name: string; commissionRate: number; targetMonthly?: number; }
interface Commission { id: number; sellerId: number; amount: number; status: string; periodStart?: string; periodEnd?: string; }

export default function RelatorioVendedores() {
  const [period, setPeriod] = useState<"7" | "30" | "90" | "all">("30");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const { data: sales = [] } = useListSales();
  const { data: sellers = [] } = useQuery<Seller[]>({ queryKey: ["sellers"], queryFn: () => apiFetch("/api/sellers") });
  const { data: commissions = [] } = useQuery<Commission[]>({ queryKey: ["commissions"], queryFn: () => apiFetch("/api/commissions") });

  const filteredSales = useMemo(() => {
    const cutoff = period === "all" ? null : new Date(Date.now() - parseInt(period) * 86400000).toISOString();
    return (sales as any[]).filter(s => {
      const d = s.rawDate || s.date || "";
      if (dateFrom && d < dateFrom) return false;
      if (dateTo && d > dateTo + "T99") return false;
      if (cutoff && !dateFrom && d < cutoff) return false;
      return true;
    });
  }, [sales, period, dateFrom, dateTo]);

  const sellerStats = useMemo(() => {
    const map: Record<string, { name: string; sales: number; revenue: number; items: number; avgTicket: number; commRate: number; commEarned: number; target?: number; }> = {};
    (sellers as Seller[]).forEach(s => {
      map[s.name] = { name: s.name, sales: 0, revenue: 0, items: 0, avgTicket: 0, commRate: s.commissionRate || 0, commEarned: 0, target: s.targetMonthly };
    });
    filteredSales.forEach((s: any) => {
      if (!s.sellerName) return;
      if (!map[s.sellerName]) map[s.sellerName] = { name: s.sellerName, sales: 0, revenue: 0, items: 0, avgTicket: 0, commRate: 0, commEarned: 0 };
      map[s.sellerName].sales += 1;
      map[s.sellerName].revenue += parseFloat(s.totalValue) || 0;
      map[s.sellerName].items += s.quantity;
    });
    Object.values(map).forEach(s => {
      s.avgTicket = s.sales > 0 ? s.revenue / s.sales : 0;
      s.commEarned = (s.revenue * s.commRate) / 100;
    });
    return Object.values(map).sort((a, b) => b.revenue - a.revenue);
  }, [sellers, filteredSales]);

  const totalRevenue = sellerStats.reduce((a, s) => a + s.revenue, 0);
  const totalComm = sellerStats.reduce((a, s) => a + s.commEarned, 0);
  const topSeller = sellerStats[0];
  const maxRevenue = sellerStats[0]?.revenue || 1;

  function exportCSV() {
    const rows = [
      ["Vendedor", "Vendas", "Receita", "Ticket Médio", "Comissão %", "Comissão R$", "Meta Mensal", "% da Meta"],
      ...sellerStats.map(s => [
        s.name, s.sales, s.revenue.toFixed(2), s.avgTicket.toFixed(2), s.commRate, s.commEarned.toFixed(2),
        s.target?.toFixed(2) || "–",
        s.target ? ((s.revenue / s.target) * 100).toFixed(1) + "%" : "–",
      ]),
    ];
    const blob = new Blob([rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "vendedores.csv"; a.click();
  }

  const rankIcon = (i: number) => i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `#${i + 1}`;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <UserCheck className="w-8 h-8 text-yellow-400" /> Relatório de Vendedores
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Performance, ranking e comissões da equipe comercial</p>
          </div>
          <Button variant="outline" className="border-white/10 text-muted-foreground hover:text-white" onClick={exportCSV}>
            <Download className="w-4 h-4 mr-2" /> Exportar CSV
          </Button>
        </div>

        {/* Filters */}
        <div className="flex gap-3 flex-wrap items-center">
          <div className="flex gap-2">
            {[["7", "7 dias"], ["30", "30 dias"], ["90", "90 dias"], ["all", "Tudo"]].map(([k, v]) => (
              <Button key={k} size="sm" variant={period === k ? "default" : "outline"}
                className={period !== k ? "border-white/10 text-muted-foreground" : ""}
                onClick={() => { setPeriod(k as any); setDateFrom(""); setDateTo(""); }}>{v}</Button>
            ))}
          </div>
          <div className="flex gap-2 items-center">
            <Input type="date" value={dateFrom} onChange={e => { setDateFrom(e.target.value); setPeriod("all"); }}
              className="bg-black/30 border-white/10 text-white w-36 text-xs h-8" />
            <span className="text-muted-foreground text-sm">→</span>
            <Input type="date" value={dateTo} onChange={e => { setDateTo(e.target.value); setPeriod("all"); }}
              className="bg-black/30 border-white/10 text-white w-36 text-xs h-8" />
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Vendedores Ativos", value: sellerStats.filter(s => s.sales > 0).length, sub: `de ${sellerStats.length} cadastrados`, icon: UserCheck, color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20" },
            { label: "Receita Total", value: formatCurrency(totalRevenue), sub: "no período", icon: TrendingUp, color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
            { label: "Comissões Totais", value: formatCurrency(totalComm), sub: "a pagar", icon: Award, color: "text-violet-400", bg: "bg-violet-400/10 border-violet-400/20" },
            { label: "Top Vendedor", value: topSeller?.name || "–", sub: topSeller ? formatCurrency(topSeller.revenue) : "", icon: Star, color: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/20" },
          ].map(kpi => (
            <Card key={kpi.label} className={`border ${kpi.bg}`}>
              <CardContent className="p-4 flex items-center gap-3">
                <kpi.icon className={`w-5 h-5 ${kpi.color} shrink-0`} />
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">{kpi.label}</p>
                  <p className={cn("text-base font-bold truncate", kpi.color)}>{kpi.value}</p>
                  {kpi.sub && <p className="text-xs text-muted-foreground">{kpi.sub}</p>}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Ranking */}
        <div className="grid lg:grid-cols-3 gap-4">
          {/* Main table */}
          <Card className="bg-black/20 border-white/5 lg:col-span-2">
            <CardContent className="p-4">
              <h2 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
                <Award className="w-4 h-4 text-yellow-400" /> Ranking de Vendedores
              </h2>
              {sellerStats.length === 0 ? (
                <div className="py-8 text-center text-muted-foreground">
                  <UserCheck className="w-10 h-10 mx-auto mb-2 opacity-20" />
                  <p>Nenhum vendedor cadastrado ainda.</p>
                  <p className="text-xs mt-1">Cadastre vendedores na seção Operações → Vendedores.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {sellerStats.map((s, i) => {
                    const barPct = maxRevenue > 0 ? (s.revenue / maxRevenue) * 100 : 0;
                    const targetPct = s.target ? Math.min(100, (s.revenue / s.target) * 100) : null;
                    return (
                      <div key={s.name} className={cn("p-3 rounded-xl border",
                        i === 0 ? "border-yellow-500/30 bg-yellow-500/5" : "border-white/5 bg-white/2")}>
                        <div className="flex items-center gap-3 mb-2">
                          <span className="text-lg w-8 text-center">{rankIcon(i)}</span>
                          <div className="flex-1 min-w-0">
                            <div className="flex justify-between items-center">
                              <p className="text-white font-semibold text-sm">{s.name}</p>
                              <p className="text-emerald-400 font-bold">{formatCurrency(s.revenue)}</p>
                            </div>
                            <div className="flex gap-4 text-xs text-muted-foreground">
                              <span>{s.sales} venda(s)</span>
                              <span>TM: {formatCurrency(s.avgTicket)}</span>
                              {s.commRate > 0 && <span className="text-violet-400">Comissão: {formatCurrency(s.commEarned)} ({s.commRate}%)</span>}
                            </div>
                          </div>
                        </div>
                        {/* Revenue bar */}
                        <div className="h-1.5 bg-white/5 rounded-full overflow-hidden mb-1">
                          <div className={cn("h-full rounded-full", i === 0 ? "bg-yellow-400" : "bg-blue-500/60")}
                            style={{ width: `${barPct}%`, transition: "width 0.6s ease" }} />
                        </div>
                        {/* Target bar */}
                        {targetPct !== null && (
                          <div className="flex items-center gap-2 mt-1">
                            <Target className="w-3 h-3 text-muted-foreground shrink-0" />
                            <div className="flex-1 h-1 bg-white/5 rounded-full overflow-hidden">
                              <div className={cn("h-full rounded-full", targetPct >= 100 ? "bg-emerald-500" : targetPct >= 70 ? "bg-yellow-500" : "bg-red-500")}
                                style={{ width: `${targetPct}%` }} />
                            </div>
                            <span className={cn("text-xs shrink-0", targetPct >= 100 ? "text-emerald-400" : targetPct >= 70 ? "text-yellow-400" : "text-red-400")}>
                              {targetPct.toFixed(0)}% da meta ({formatCurrency(s.target!)})
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Commission breakdown */}
          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-4">
              <h2 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
                <Award className="w-4 h-4 text-violet-400" /> Comissões a Pagar
              </h2>
              {sellerStats.filter(s => s.commEarned > 0).length === 0 ? (
                <div className="py-6 text-center text-muted-foreground text-xs">
                  <p>Nenhuma comissão no período.</p>
                  <p className="mt-1">Configure taxas de comissão nos vendedores.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {sellerStats.filter(s => s.commEarned > 0).map(s => (
                    <div key={s.name} className="flex items-center justify-between p-2 bg-violet-500/5 border border-violet-500/20 rounded-lg">
                      <div>
                        <p className="text-white text-sm font-medium">{s.name}</p>
                        <p className="text-xs text-muted-foreground">{s.commRate}% de {formatCurrency(s.revenue)}</p>
                      </div>
                      <p className="text-violet-400 font-bold">{formatCurrency(s.commEarned)}</p>
                    </div>
                  ))}
                  <div className="pt-2 border-t border-white/10">
                    <div className="flex justify-between">
                      <span className="text-sm text-muted-foreground">Total</span>
                      <span className="text-violet-400 font-bold">{formatCurrency(totalComm)}</span>
                    </div>
                  </div>
                </div>
              )}
              <div className="mt-4 pt-3 border-t border-white/5">
                <h3 className="text-xs text-muted-foreground mb-2">Comissões Pagas (histórico)</h3>
                <p className="text-xs text-muted-foreground">
                  {(commissions as Commission[]).filter(c => c.status === "paid").length} pagamentos realizados ·{" "}
                  {formatCurrency((commissions as Commission[]).filter(c => c.status === "paid").reduce((a, c) => a + c.amount, 0))}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}
