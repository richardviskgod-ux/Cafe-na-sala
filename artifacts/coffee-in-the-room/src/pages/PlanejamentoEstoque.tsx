import { customFetch } from "@workspace/api-client-react";
import { useMemo, useState } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useListProducts } from "@workspace/api-client-react";
import { useQuery } from "@tanstack/react-query";
import { PackageSearch, Download, TrendingUp, ShoppingCart, AlertTriangle, Search, ArrowUpDown } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include" }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export default function PlanejamentoEstoque() {
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"need" | "name" | "value" | "daysLeft">("need");
  const [filterAlert, setFilterAlert] = useState<"all" | "critical" | "needed" | "ok">("all");

  const { data: products = [] } = useListProducts();
  const { data: sales = [] } = useQuery<any[]>({ queryKey: ["sales"], queryFn: () => apiFetch("/api/sales"), initialData: [] });

  const productPlanning = useMemo(() => {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000).toISOString();
    return (products as any[]).map(p => {
      const stock = parseFloat(p.stock) || 0;
      const minStock = parseFloat(p.minStock) || 5;
      const price = parseFloat(p.price) || 0;
      const cost = parseFloat(p.cost) || 0;
      // Sales in last 30 days
      const recentSales = (sales as any[]).filter(s => s.productId === p.id && s.createdAt > thirtyDaysAgo);
      const soldQty = recentSales.reduce((a: number, s: any) => a + (parseFloat(s.quantity) || 1), 0);
      const dailyRate = soldQty / 30;
      const daysLeft = dailyRate > 0 ? Math.floor(stock / dailyRate) : (stock > 0 ? 999 : 0);
      const monthlyDemand = Math.ceil(soldQty * 1.1); // +10% buffer
      const reorderQty = Math.max(0, monthlyDemand - stock);
      const reorderValue = reorderQty * cost;
      const urgency = stock <= 0 ? "critical" : daysLeft <= 7 ? "critical" : daysLeft <= 14 ? "needed" : daysLeft <= 30 ? "low" : "ok";
      return { ...p, stock, minStock, price, cost, soldQty, dailyRate, daysLeft, monthlyDemand, reorderQty, reorderValue, urgency };
    });
  }, [products, sales]);

  const filtered = useMemo(() => productPlanning.filter(p => {
    const matchSearch = !search || p.name.toLowerCase().includes(search.toLowerCase());
    const matchFilter = filterAlert === "all" || (filterAlert === "critical" && (p.urgency === "critical")) || (filterAlert === "needed" && p.urgency === "needed") || (filterAlert === "ok" && p.urgency === "ok");
    return matchSearch && matchFilter;
  }).sort((a, b) => {
    if (sortBy === "need") {
      const order = { critical: 0, needed: 1, low: 2, ok: 3 };
      return (order[a.urgency as keyof typeof order] ?? 3) - (order[b.urgency as keyof typeof order] ?? 3);
    }
    if (sortBy === "name") return a.name.localeCompare(b.name);
    if (sortBy === "value") return b.reorderValue - a.reorderValue;
    if (sortBy === "daysLeft") return a.daysLeft - b.daysLeft;
    return 0;
  }), [productPlanning, search, filterAlert, sortBy]);

  const totals = useMemo(() => ({
    critical: productPlanning.filter(p => p.urgency === "critical").length,
    needed: productPlanning.filter(p => p.urgency === "needed").length,
    totalReorderValue: productPlanning.reduce((a, p) => a + p.reorderValue, 0),
    totalItems: productPlanning.filter(p => p.reorderQty > 0).length,
  }), [productPlanning]);

  function exportCSV() {
    const rows = [["Produto", "Estoque", "Vendas/30d", "Dias Restantes", "Demanda Mensal", "Qtd. Repor", "Valor p/ Repor", "Urgência"],
      ...filtered.map(p => [p.name, p.stock, p.soldQty, p.daysLeft === 999 ? "–" : p.daysLeft, p.monthlyDemand, p.reorderQty, p.reorderValue.toFixed(2), p.urgency])];
    const blob = new Blob([rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "planejamento-estoque.csv"; a.click();
  }

  const urgencyCfg = {
    critical: { label: "Crítico", color: "text-red-400", bg: "bg-red-400/10 border-red-400/20" },
    needed: { label: "Repor logo", color: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/20" },
    low: { label: "Atenção", color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20" },
    ok: { label: "OK", color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <PackageSearch className="w-8 h-8 text-indigo-400" /> Planejamento de Estoque
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Previsão de reposição baseada na velocidade de vendas</p>
          </div>
          <Button variant="outline" className="border-white/10 text-muted-foreground" onClick={exportCSV}>
            <Download className="w-4 h-4 mr-2" /> Exportar CSV
          </Button>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Situação Crítica", value: totals.critical, color: "text-red-400", bg: "bg-red-400/10 border-red-400/20" },
            { label: "Repor em Breve", value: totals.needed, color: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/20" },
            { label: "Itens p/ Repor", value: totals.totalItems, color: "text-blue-400", bg: "bg-blue-400/10 border-blue-400/20" },
            { label: "Valor Total p/ Repor", value: formatCurrency(totals.totalReorderValue), color: "text-indigo-400", bg: "bg-indigo-400/10 border-indigo-400/20" },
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
        {totals.critical > 0 && (
          <Card className="bg-red-500/5 border-red-500/20">
            <CardContent className="p-3 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-red-400 font-semibold text-sm">{totals.critical} produto(s) em situação crítica</p>
                <div className="flex flex-wrap gap-2 mt-1.5">
                  {productPlanning.filter(p => p.urgency === "critical").slice(0, 6).map(p => (
                    <span key={p.id} className="text-xs px-2 py-0.5 rounded-full bg-red-400/10 border border-red-400/20 text-red-300">
                      {p.name} ({p.daysLeft === 0 ? "sem estoque" : `${p.daysLeft}d`})
                    </span>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Filters */}
        <div className="flex gap-3 flex-wrap items-center">
          <div className="relative flex-1 max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar produto..." className="bg-black/30 border-white/10 text-white pl-9 h-8 text-sm" />
          </div>
          <div className="flex gap-2">
            {[["all", "Todos"], ["critical", "Crítico"], ["needed", "Repor logo"], ["ok", "OK"]].map(([k, v]) => (
              <Button key={k} size="sm" variant={filterAlert === k ? "default" : "outline"} className={cn("h-7 text-xs", filterAlert !== k ? "border-white/10 text-muted-foreground" : "")} onClick={() => setFilterAlert(k as any)}>{v}</Button>
            ))}
          </div>
          <select value={sortBy} onChange={e => setSortBy(e.target.value as any)} className="bg-black/30 border border-white/10 rounded-lg px-2 py-1 text-xs text-white">
            <option value="need">Urgência</option>
            <option value="name">Nome</option>
            <option value="value">Valor p/ Repor</option>
            <option value="daysLeft">Dias Restantes</option>
          </select>
        </div>

        {/* Table */}
        <Card className="bg-black/20 border-white/5">
          <CardContent className="p-4">
            <div className="overflow-x-auto max-h-[60vh]">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-zinc-900/90 backdrop-blur border-b border-white/10">
                  <tr>
                    {["Produto", "Estoque", "Vendas/30d", "Dias Restantes", "Demanda Mensal", "Qtd. Repor", "Valor p/ Repor", "Urgência"].map(h => (
                      <th key={h} className="text-left py-2 px-3 text-xs text-muted-foreground font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 && (
                    <tr><td colSpan={8} className="py-8 text-center text-muted-foreground">Nenhum produto encontrado.</td></tr>
                  )}
                  {filtered.map(p => {
                    const cfg = urgencyCfg[p.urgency as keyof typeof urgencyCfg];
                    return (
                      <tr key={p.id} className="border-b border-white/5 hover:bg-white/3 transition-colors">
                        <td className="py-2 px-3">
                          <p className="text-white text-xs font-medium">{p.name}</p>
                          <p className="text-muted-foreground text-xs">{p.code || ""}</p>
                        </td>
                        <td className="py-2 px-3">
                          <span className={cn("font-bold text-sm", p.stock <= 0 ? "text-red-400" : p.stock <= p.minStock ? "text-yellow-400" : "text-white")}>{p.stock}</span>
                        </td>
                        <td className="py-2 px-3 text-muted-foreground text-xs">
                          {p.soldQty > 0 ? <span className="text-white">{p.soldQty} un.</span> : <span>–</span>}
                        </td>
                        <td className="py-2 px-3">
                          {p.daysLeft === 999 ? <span className="text-muted-foreground text-xs">Sem dados</span> :
                            <span className={cn("text-xs font-bold", p.daysLeft <= 7 ? "text-red-400" : p.daysLeft <= 14 ? "text-orange-400" : p.daysLeft <= 30 ? "text-yellow-400" : "text-emerald-400")}>
                              {p.daysLeft}d
                            </span>}
                        </td>
                        <td className="py-2 px-3 text-muted-foreground text-xs">{p.monthlyDemand > 0 ? `${p.monthlyDemand} un.` : "–"}</td>
                        <td className="py-2 px-3">
                          {p.reorderQty > 0 ? <span className="text-blue-400 font-bold text-xs">{p.reorderQty} un.</span> : <span className="text-emerald-400 text-xs">–</span>}
                        </td>
                        <td className="py-2 px-3">
                          {p.reorderValue > 0 ? <span className="text-indigo-400 font-bold text-xs">{formatCurrency(p.reorderValue)}</span> : <span className="text-emerald-400 text-xs">–</span>}
                        </td>
                        <td className="py-2 px-3">
                          <span className={cn("text-xs px-1.5 py-0.5 rounded-full border", cfg.bg, cfg.color)}>{cfg.label}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                {filtered.length > 0 && (
                  <tfoot className="sticky bottom-0 bg-zinc-900/90 backdrop-blur border-t border-white/10">
                    <tr>
                      <td colSpan={5} className="py-2 px-3 text-xs text-muted-foreground font-medium">Total ({filtered.length} produtos)</td>
                      <td className="py-2 px-3 text-blue-400 text-xs font-bold">{filtered.reduce((a, p) => a + p.reorderQty, 0)} un.</td>
                      <td className="py-2 px-3 text-indigo-400 text-xs font-bold">{formatCurrency(filtered.reduce((a, p) => a + p.reorderValue, 0))}</td>
                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
