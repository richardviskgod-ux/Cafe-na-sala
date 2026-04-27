import { useState, useMemo } from "react";
import { BarChart3, TrendingUp, TrendingDown, DollarSign, Package, Download } from "lucide-react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils";
import { useListSales, useListCashFlow, useListProducts } from "@workspace/api-client-react";

function exportCSV(data: any[], filename: string) {
  if (!data.length) return;
  const keys = Object.keys(data[0]);
  const rows = [keys.join(","), ...data.map(row => keys.map(k => `"${String(row[k] ?? "").replace(/"/g, '""')}"`).join(","))];
  const blob = new Blob([rows.join("\n")], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
}

type MonthStat = { month: string; income: number; expense: number; net: number };

export default function Relatorios() {
  const [activeTab, setActiveTab] = useState<"dre" | "abc" | "cashflow">("dre");

  const { data: sales = [] } = useListSales();
  const { data: cashflow = [] } = useListCashFlow();
  const { data: products = [] } = useListProducts();

  // ─── DRE by month ─────────────────────────────────────────────────────────
  const dreData = useMemo(() => {
    const map: Record<string, MonthStat> = {};
    const addEntry = (dateStr: string, amount: number, type: "income" | "expense") => {
      const d = new Date(dateStr);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      if (!map[key]) map[key] = { month: key, income: 0, expense: 0, net: 0 };
      if (type === "income") map[key].income += amount;
      else map[key].expense += amount;
    };
    sales.forEach(s => addEntry(s.rawDate ?? s.date, s.totalValue, "income"));
    (cashflow as any[]).forEach(c => addEntry(c.date, c.amount, c.type));
    Object.values(map).forEach(m => { m.net = m.income - m.expense; });
    return Object.values(map).sort((a, b) => a.month.localeCompare(b.month));
  }, [sales, cashflow]);

  const totalIncome = dreData.reduce((s, m) => s + m.income, 0);
  const totalExpense = dreData.reduce((s, m) => s + m.expense, 0);
  const totalNet = totalIncome - totalExpense;

  // ─── Curva ABC ────────────────────────────────────────────────────────────
  const abcData = useMemo(() => {
    const map: Record<string, { name: string; revenue: number; qty: number }> = {};
    sales.forEach(s => {
      if (!map[s.productName]) map[s.productName] = { name: s.productName, revenue: 0, qty: 0 };
      map[s.productName].revenue += s.totalValue;
      map[s.productName].qty += s.quantity;
    });
    const sorted = Object.values(map).sort((a, b) => b.revenue - a.revenue);
    const total = sorted.reduce((s, p) => s + p.revenue, 0);
    let cumulative = 0;
    return sorted.map(p => {
      cumulative += p.revenue;
      const pct = total ? (cumulative / total) * 100 : 0;
      const cls = pct <= 80 ? "A" : pct <= 95 ? "B" : "C";
      return { ...p, pct: total ? (p.revenue / total) * 100 : 0, curve: cls };
    });
  }, [sales]);

  const formatMonth = (m: string) => {
    const [y, mo] = m.split("-");
    const months = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
    return `${months[parseInt(mo) - 1]}/${y}`;
  };

  const maxBar = Math.max(...dreData.map(m => Math.max(m.income, m.expense)), 1);

  return (
    <DashboardLayout>
      <div className="flex justify-between items-start mb-8">
        <div>
          <h1 className="text-4xl font-display font-bold text-white mb-2">Relatórios</h1>
          <p className="text-muted-foreground">DRE, Curva ABC e análise financeira</p>
        </div>
        <Button variant="outline" className="border-white/10 text-muted-foreground hover:text-white"
          onClick={() => {
            if (activeTab === "dre") exportCSV(dreData.map(m => ({ Mês: formatMonth(m.month), Receita: m.income.toFixed(2), Despesas: m.expense.toFixed(2), Resultado: m.net.toFixed(2) })), "dre.csv");
            if (activeTab === "abc") exportCSV(abcData.map(p => ({ Produto: p.name, Receita: p.revenue.toFixed(2), Quantidade: p.qty, "% Total": p.pct.toFixed(1), Curva: p.curve })), "curva_abc.csv");
          }}>
          <Download className="w-4 h-4 mr-2" />
          Exportar CSV
        </Button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-3 gap-4 mb-8">
        <Card className="bg-emerald-500/5 border-emerald-500/20">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1"><TrendingUp className="w-4 h-4 text-emerald-400" /><span className="text-xs text-muted-foreground">Total Receitas</span></div>
            <p className="text-2xl font-bold text-emerald-400">{formatCurrency(totalIncome)}</p>
          </CardContent>
        </Card>
        <Card className="bg-destructive/5 border-destructive/20">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1"><TrendingDown className="w-4 h-4 text-destructive" /><span className="text-xs text-muted-foreground">Total Despesas</span></div>
            <p className="text-2xl font-bold text-destructive">{formatCurrency(totalExpense)}</p>
          </CardContent>
        </Card>
        <Card className={`${totalNet >= 0 ? "bg-primary/5 border-primary/20" : "bg-destructive/5 border-destructive/20"}`}>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1"><DollarSign className={`w-4 h-4 ${totalNet >= 0 ? "text-primary" : "text-destructive"}`} /><span className="text-xs text-muted-foreground">Resultado Líquido</span></div>
            <p className={`text-2xl font-bold ${totalNet >= 0 ? "text-primary" : "text-destructive"}`}>{formatCurrency(totalNet)}</p>
          </CardContent>
        </Card>
      </div>

      {/* Tab nav */}
      <div className="flex gap-2 mb-6">
        {(["dre", "abc", "cashflow"] as const).map(t => (
          <Button key={t} size="sm" variant={activeTab === t ? "default" : "outline"}
            className={activeTab !== t ? "border-white/10 text-muted-foreground" : ""}
            onClick={() => setActiveTab(t)}>
            {t === "dre" ? "DRE Mensal" : t === "abc" ? "Curva ABC" : "Fluxo de Caixa"}
          </Button>
        ))}
      </div>

      {/* DRE */}
      {activeTab === "dre" && (
        <div className="space-y-4">
          {dreData.length === 0 && (
            <div className="py-12 text-center text-muted-foreground border border-dashed border-white/10 rounded-2xl">
              Nenhum dado disponível. Registre vendas e lançamentos financeiros para ver o DRE.
            </div>
          )}
          {dreData.map(m => (
            <Card key={m.month} className="bg-black/20 border-white/5">
              <CardContent className="p-5">
                <div className="flex items-start justify-between mb-4">
                  <h3 className="text-white font-bold text-lg">{formatMonth(m.month)}</h3>
                  <span className={`text-base font-bold ${m.net >= 0 ? "text-emerald-400" : "text-destructive"}`}>
                    {m.net >= 0 ? "+" : ""}{formatCurrency(m.net)}
                  </span>
                </div>
                <div className="space-y-3">
                  {/* Income bar */}
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-muted-foreground">Receitas</span>
                      <span className="text-emerald-400 font-medium">{formatCurrency(m.income)}</span>
                    </div>
                    <div className="h-2 bg-white/5 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${(m.income / maxBar) * 100}%` }} />
                    </div>
                  </div>
                  {/* Expense bar */}
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-muted-foreground">Despesas</span>
                      <span className="text-destructive font-medium">{formatCurrency(m.expense)}</span>
                    </div>
                    <div className="h-2 bg-white/5 rounded-full overflow-hidden">
                      <div className="h-full bg-destructive rounded-full transition-all" style={{ width: `${(m.expense / maxBar) * 100}%` }} />
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* ABC */}
      {activeTab === "abc" && (
        <div className="space-y-2">
          {abcData.length === 0 && (
            <div className="py-12 text-center text-muted-foreground border border-dashed border-white/10 rounded-2xl">
              Registre vendas para ver a Curva ABC dos seus produtos.
            </div>
          )}
          <div className="grid grid-cols-3 gap-4 mb-4">
            {(["A", "B", "C"] as const).map(c => {
              const items = abcData.filter(p => p.curve === c);
              const rev = items.reduce((s, p) => s + p.revenue, 0);
              return (
                <Card key={c} className={`${c === "A" ? "bg-emerald-500/10 border-emerald-500/30" : c === "B" ? "bg-blue-500/10 border-blue-500/30" : "bg-gray-500/10 border-gray-500/30"}`}>
                  <CardContent className="p-4 text-center">
                    <p className={`text-3xl font-black ${c === "A" ? "text-emerald-400" : c === "B" ? "text-blue-400" : "text-gray-400"}`}>{c}</p>
                    <p className="text-xs text-muted-foreground mt-1">{items.length} produto{items.length !== 1 ? "s" : ""}</p>
                    <p className="text-sm font-bold text-white mt-1">{formatCurrency(rev)}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
          {abcData.map((p, i) => (
            <Card key={p.name} className="bg-black/20 border-white/5">
              <CardContent className="p-4 flex items-center gap-4">
                <span className="text-lg text-muted-foreground font-mono w-6 text-right shrink-0">{i + 1}</span>
                <span className={`text-xs font-black px-2 py-1 rounded-lg shrink-0 ${p.curve === "A" ? "bg-emerald-500/20 text-emerald-400" : p.curve === "B" ? "bg-blue-500/20 text-blue-400" : "bg-gray-500/20 text-gray-400"}`}>{p.curve}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-white font-medium truncate">{p.name}</p>
                  <div className="h-1.5 bg-white/5 rounded-full mt-1 overflow-hidden">
                    <div className="h-full bg-primary rounded-full" style={{ width: `${p.pct}%` }} />
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-white font-bold">{formatCurrency(p.revenue)}</p>
                  <p className="text-xs text-muted-foreground">{p.pct.toFixed(1)}% · {p.qty} un.</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Cash flow table */}
      {activeTab === "cashflow" && (
        <div className="space-y-3">
          {(cashflow as any[]).length === 0 && sales.length === 0 && (
            <div className="py-12 text-center text-muted-foreground border border-dashed border-white/10 rounded-2xl">
              Nenhum dado de fluxo de caixa disponível.
            </div>
          )}
          {/* Combined entries sorted by date desc */}
          {[
            ...sales.map(s => ({ type: "income" as const, desc: `Venda: ${s.productName} (${s.clientName})`, amount: s.totalValue, date: s.rawDate ?? s.date, method: s.paymentMethod })),
            ...(cashflow as any[]).map(c => ({ type: c.type as "income" | "expense", desc: c.description, amount: c.amount, date: c.date, method: c.paymentMethod })),
          ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
            .map((e, i) => (
              <Card key={i} className="bg-black/20 border-white/5">
                <CardContent className="p-4 flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${e.type === "income" ? "bg-emerald-500/15" : "bg-destructive/15"}`}>
                    {e.type === "income" ? <TrendingUp className="w-4 h-4 text-emerald-400" /> : <TrendingDown className="w-4 h-4 text-destructive" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-white text-sm truncate">{e.desc}</p>
                    <p className="text-xs text-muted-foreground">{e.method} · {new Date(e.date).toLocaleDateString("pt-BR")}</p>
                  </div>
                  <span className={`font-bold shrink-0 ${e.type === "income" ? "text-emerald-400" : "text-destructive"}`}>
                    {e.type === "income" ? "+" : "-"}{formatCurrency(e.amount)}
                  </span>
                </CardContent>
              </Card>
            ))}
        </div>
      )}
    </DashboardLayout>
  );
}
