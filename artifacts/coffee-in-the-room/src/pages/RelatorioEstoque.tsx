import { customFetch } from "@workspace/api-client-react";
import { useMemo, useState } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useListProducts } from "@workspace/api-client-react";
import { useQuery } from "@tanstack/react-query";
import { Package, AlertTriangle, TrendingDown, TrendingUp, Download, Search, Archive } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include" }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface StockMovement { id: number; productId: number; productName: string; type: string; quantity: number; createdAt: string; }

export default function RelatorioEstoque() {
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<"all" | "ok" | "low" | "critical" | "out">("all");
  const [sortBy, setSortBy] = useState<"name" | "stock" | "value" | "movement">("stock");

  const { data: products = [] } = useListProducts();
  const { data: movements = [] } = useQuery<StockMovement[]>({
    queryKey: ["stock-movements"], queryFn: () => apiFetch("/api/stock-movements"), retry: false, initialData: [],
  });

  const productStats = useMemo(() => (products as any[]).map(p => {
    const pMoves = (movements as StockMovement[]).filter(m => m.productId === p.id);
    const inMoves = pMoves.filter(m => m.type === "in" || m.type === "purchase").reduce((a, m) => a + m.quantity, 0);
    const outMoves = pMoves.filter(m => m.type === "out" || m.type === "sale").reduce((a, m) => a + m.quantity, 0);
    const stock = parseFloat(p.stock) || 0;
    const minStock = parseFloat(p.minStock) || 5;
    const price = parseFloat(p.price) || 0;
    const cost = parseFloat(p.cost) || 0;
    const stockValue = stock * cost;
    const status = stock <= 0 ? "out" : stock <= minStock * 0.5 ? "critical" : stock <= minStock ? "low" : "ok";
    return { ...p, stock, minStock, price, cost, stockValue, inMoves, outMoves, status, totalMoves: pMoves.length };
  }), [products, movements]);

  const filtered = useMemo(() => productStats.filter(p => {
    const matchSearch = !search || p.name.toLowerCase().includes(search.toLowerCase()) || (p.code || "").toLowerCase().includes(search.toLowerCase());
    const matchStatus = filterStatus === "all" || p.status === filterStatus;
    return matchSearch && matchStatus;
  }).sort((a, b) => {
    if (sortBy === "name") return a.name.localeCompare(b.name);
    if (sortBy === "stock") return a.stock - b.stock;
    if (sortBy === "value") return b.stockValue - a.stockValue;
    if (sortBy === "movement") return b.totalMoves - a.totalMoves;
    return 0;
  }), [productStats, search, filterStatus, sortBy]);

  const totals = useMemo(() => ({
    totalProducts: productStats.length,
    totalValue: productStats.reduce((a, p) => a + p.stockValue, 0),
    outOfStock: productStats.filter(p => p.status === "out").length,
    critical: productStats.filter(p => p.status === "critical").length,
    low: productStats.filter(p => p.status === "low").length,
    ok: productStats.filter(p => p.status === "ok").length,
  }), [productStats]);

  function exportCSV() {
    const rows = [
      ["Produto", "Código", "Estoque", "Estoque Mínimo", "Status", "Custo Unit.", "Valor em Estoque", "Entradas", "Saídas"],
      ...filtered.map(p => [p.name, p.code || "", p.stock, p.minStock, p.status, p.cost.toFixed(2), p.stockValue.toFixed(2), p.inMoves, p.outMoves]),
    ];
    const blob = new Blob([rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "relatorio-estoque.csv"; a.click();
  }

  const statusConfig = {
    ok: { label: "Normal", color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
    low: { label: "Baixo", color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20" },
    critical: { label: "Crítico", color: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/20" },
    out: { label: "Sem Estoque", color: "text-red-400", bg: "bg-red-400/10 border-red-400/20" },
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <Archive className="w-8 h-8 text-orange-400" /> Relatório de Estoque
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Situação atual, alertas e valor do inventário</p>
          </div>
          <Button variant="outline" className="border-white/10 text-muted-foreground hover:text-white" onClick={exportCSV}>
            <Download className="w-4 h-4 mr-2" /> Exportar CSV
          </Button>
        </div>

        {/* KPI cards */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <Card className="bg-black/20 border-white/5 lg:col-span-1">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Total de Produtos</p>
              <p className="text-2xl font-bold text-white">{totals.totalProducts}</p>
            </CardContent>
          </Card>
          <Card className="bg-black/20 border-white/5 lg:col-span-1">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Valor em Estoque</p>
              <p className="text-xl font-bold text-blue-400">{formatCurrency(totals.totalValue)}</p>
            </CardContent>
          </Card>
          {[
            { ...statusConfig.out, label: "Sem Estoque", count: totals.outOfStock },
            { ...statusConfig.critical, label: "Estoque Crítico", count: totals.critical },
            { ...statusConfig.low, label: "Estoque Baixo", count: totals.low },
          ].map(s => (
            <Card key={s.label} className={cn("border", s.bg)}>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{s.label}</p>
                <p className={cn("text-2xl font-bold", s.color)}>{s.count}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Alerts */}
        {(totals.outOfStock > 0 || totals.critical > 0) && (
          <Card className="bg-red-500/5 border-red-500/20">
            <CardContent className="p-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-red-400 font-semibold text-sm">Atenção — Produtos precisam de reposição</p>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {productStats.filter(p => p.status === "out" || p.status === "critical").slice(0, 8).map(p => (
                      <span key={p.id} className={cn("text-xs px-2 py-0.5 rounded-full border", p.status === "out" ? "text-red-400 bg-red-400/10 border-red-400/20" : "text-orange-400 bg-orange-400/10 border-orange-400/20")}>
                        {p.name} ({p.stock} un.)
                      </span>
                    ))}
                    {productStats.filter(p => p.status === "out" || p.status === "critical").length > 8 && (
                      <span className="text-xs text-muted-foreground">+{productStats.filter(p => p.status === "out" || p.status === "critical").length - 8} mais</span>
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Filters */}
        <div className="flex gap-3 flex-wrap items-center">
          <div className="relative flex-1 max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Buscar produto..." className="bg-black/30 border-white/10 text-white pl-9 h-8 text-sm" />
          </div>
          <div className="flex gap-2">
            {[["all", "Todos"], ["ok", "Normal"], ["low", "Baixo"], ["critical", "Crítico"], ["out", "Zerado"]].map(([k, v]) => (
              <Button key={k} size="sm" variant={filterStatus === k ? "default" : "outline"}
                className={cn("h-7 text-xs", filterStatus !== k ? "border-white/10 text-muted-foreground" : "")}
                onClick={() => setFilterStatus(k as any)}>{v}</Button>
            ))}
          </div>
          <select value={sortBy} onChange={e => setSortBy(e.target.value as any)}
            className="bg-black/30 border border-white/10 rounded-lg px-2 py-1 text-xs text-white">
            <option value="stock">Ordenar: Estoque ↑</option>
            <option value="name">Ordenar: Nome</option>
            <option value="value">Ordenar: Valor ↓</option>
            <option value="movement">Ordenar: Movimentação</option>
          </select>
        </div>

        {/* Products table */}
        <Card className="bg-black/20 border-white/5">
          <CardContent className="p-4">
            <div className="overflow-x-auto max-h-[55vh]">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-zinc-900/90 backdrop-blur border-b border-white/10">
                  <tr>
                    {["Produto", "Código", "Estoque", "Mínimo", "Status", "Custo Unit.", "Valor Estoque", "Entradas", "Saídas"].map(h => (
                      <th key={h} className="text-left py-2 px-3 text-xs text-muted-foreground font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 && (
                    <tr><td colSpan={9} className="py-8 text-center text-muted-foreground">Nenhum produto encontrado.</td></tr>
                  )}
                  {filtered.map(p => {
                    const cfg = statusConfig[p.status as keyof typeof statusConfig];
                    const stockBarPct = p.minStock > 0 ? Math.min(100, (p.stock / (p.minStock * 2)) * 100) : 100;
                    return (
                      <tr key={p.id} className="border-b border-white/5 hover:bg-white/3 transition-colors">
                        <td className="py-2 px-3">
                          <div>
                            <p className="text-white text-xs font-medium">{p.name}</p>
                            <div className="mt-0.5 h-1 w-20 bg-white/5 rounded-full overflow-hidden">
                              <div className={cn("h-full rounded-full", p.status === "ok" ? "bg-emerald-500" : p.status === "low" ? "bg-yellow-500" : "bg-red-500")}
                                style={{ width: `${stockBarPct}%` }} />
                            </div>
                          </div>
                        </td>
                        <td className="py-2 px-3 text-muted-foreground text-xs">{p.code || "–"}</td>
                        <td className="py-2 px-3">
                          <span className={cn("font-bold text-sm", p.stock <= 0 ? "text-red-400" : p.stock <= p.minStock ? "text-yellow-400" : "text-white")}>{p.stock}</span>
                        </td>
                        <td className="py-2 px-3 text-muted-foreground text-xs">{p.minStock}</td>
                        <td className="py-2 px-3">
                          <span className={cn("text-xs px-1.5 py-0.5 rounded-full border", cfg.bg, cfg.color)}>{cfg.label}</span>
                        </td>
                        <td className="py-2 px-3 text-muted-foreground text-xs">{p.cost > 0 ? formatCurrency(p.cost) : "–"}</td>
                        <td className="py-2 px-3 text-blue-400 text-xs font-bold">{p.stockValue > 0 ? formatCurrency(p.stockValue) : "–"}</td>
                        <td className="py-2 px-3 text-xs">
                          {p.inMoves > 0 ? <span className="text-emerald-400 flex items-center gap-0.5"><TrendingUp className="w-3 h-3" />{p.inMoves}</span> : <span className="text-muted-foreground">–</span>}
                        </td>
                        <td className="py-2 px-3 text-xs">
                          {p.outMoves > 0 ? <span className="text-red-400 flex items-center gap-0.5"><TrendingDown className="w-3 h-3" />{p.outMoves}</span> : <span className="text-muted-foreground">–</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                {filtered.length > 0 && (
                  <tfoot className="sticky bottom-0 bg-zinc-900/90 backdrop-blur border-t border-white/10">
                    <tr>
                      <td colSpan={6} className="py-2 px-3 text-xs text-muted-foreground font-medium">Total ({filtered.length} produtos)</td>
                      <td className="py-2 px-3 text-blue-400 text-xs font-bold">{formatCurrency(filtered.reduce((a, p) => a + p.stockValue, 0))}</td>
                      <td className="py-2 px-3 text-emerald-400 text-xs font-bold">{filtered.reduce((a, p) => a + p.inMoves, 0)}</td>
                      <td className="py-2 px-3 text-red-400 text-xs font-bold">{filtered.reduce((a, p) => a + p.outMoves, 0)}</td>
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
