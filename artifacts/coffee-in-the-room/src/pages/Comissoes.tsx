import { customFetch } from "@workspace/api-client-react";
import { useMemo, useState } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useListSales, useListSellers } from "@workspace/api-client-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Percent, CheckCircle2, Circle, TrendingUp, Users,
  DollarSign, Calendar, Download, BadgeCheck,
} from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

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

interface SellerCommission {
  sellerId: number;
  sellerName: string;
  commissionRate: number;
  sales: number;
  baseAmount: number;
  commissionAmount: number;
  periodKey: string;
}

export default function Comissoes() {
  const [period, setPeriod] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  });
  const [paidSet, setPaidSet] = useState<Set<number>>(new Set());
  const { toast } = useToast();

  const { data: sales = [] } = useListSales();
  const { data: sellers = [] } = useListSellers();

  const months = useMemo(() => {
    const set = new Set<string>();
    (sales as any[]).forEach(s => {
      const d = new Date(s.rawDate ?? s.date);
      set.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
    });
    return [...set].sort().reverse();
  }, [sales]);

  const commissions: SellerCommission[] = useMemo(() => {
    const [year, month] = period.split("-").map(Number);
    const sellerMap = new Map<number, SellerCommission>();

    for (const seller of sellers as any[]) {
      sellerMap.set(seller.id, {
        sellerId: seller.id,
        sellerName: seller.name,
        commissionRate: parseFloat(seller.commissionRate) || 0,
        sales: 0,
        baseAmount: 0,
        commissionAmount: 0,
        periodKey: period,
      });
    }

    for (const sale of sales as any[]) {
      const d = new Date(sale.rawDate ?? sale.date);
      if (d.getFullYear() !== year || d.getMonth() + 1 !== month) continue;
      if (!sale.sellerId) continue;
      const entry = sellerMap.get(sale.sellerId);
      if (!entry) continue;
      entry.sales += 1;
      entry.baseAmount += parseFloat(sale.totalValue) || 0;
      entry.commissionAmount = entry.baseAmount * (entry.commissionRate / 100);
    }

    return [...sellerMap.values()].filter(c => c.sales > 0 || sellers.length > 0).sort((a, b) => b.commissionAmount - a.commissionAmount);
  }, [sales, sellers, period]);

  const totals = useMemo(() => ({
    sales: commissions.reduce((a, c) => a + c.sales, 0),
    base: commissions.reduce((a, c) => a + c.baseAmount, 0),
    commission: commissions.reduce((a, c) => a + c.commissionAmount, 0),
    paid: commissions.filter(c => paidSet.has(c.sellerId)).reduce((a, c) => a + c.commissionAmount, 0),
  }), [commissions, paidSet]);

  const formatPeriod = (p: string) => {
    const [y, m] = p.split("-");
    const months = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
    return `${months[parseInt(m) - 1]}/${y}`;
  };

  const togglePaid = (sellerId: number) => {
    setPaidSet(prev => {
      const next = new Set(prev);
      if (next.has(sellerId)) next.delete(sellerId); else next.add(sellerId);
      return next;
    });
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <Percent className="w-8 h-8 text-emerald-400" /> Comissões
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Cálculo e controle de comissões por vendedor</p>
          </div>
          <div className="flex gap-2">
            <select value={period} onChange={e => setPeriod(e.target.value)}
              className="bg-black/30 border border-white/10 rounded-xl px-3 py-2 text-sm text-white">
              {months.length === 0 && <option value={period}>{formatPeriod(period)}</option>}
              {months.map(m => <option key={m} value={m}>{formatPeriod(m)}</option>)}
            </select>
            <Button variant="outline" className="border-white/10 text-muted-foreground hover:text-white"
              onClick={() => exportCSV(commissions.map(c => ({
                Vendedor: c.sellerName,
                "Comissão (%)": c.commissionRate,
                Vendas: c.sales,
                "Valor Base": c.baseAmount.toFixed(2),
                Comissão: c.commissionAmount.toFixed(2),
                Pago: paidSet.has(c.sellerId) ? "Sim" : "Não",
              })), `comissoes_${period}.csv`)}>
              <Download className="w-4 h-4 mr-2" /> Exportar
            </Button>
          </div>
        </div>

        {/* Summary cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Total Vendas", value: totals.sales, icon: TrendingUp, color: "text-violet-400", bg: "bg-violet-400/10 border-violet-400/20", format: (v: number) => String(v) },
            { label: "Receita Base", value: totals.base, icon: DollarSign, color: "text-blue-400", bg: "bg-blue-400/10 border-blue-400/20", format: formatCurrency },
            { label: "Total Comissões", value: totals.commission, icon: Percent, color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20", format: formatCurrency },
            { label: "Já Pagas", value: totals.paid, icon: BadgeCheck, color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20", format: formatCurrency },
          ].map(s => (
            <Card key={s.label} className={`border ${s.bg}`}>
              <CardContent className="p-4 flex items-center gap-3">
                <s.icon className={`w-8 h-8 ${s.color} shrink-0`} />
                <div>
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                  <p className={`text-xl font-bold ${s.color}`}>{s.format(s.value)}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Commission table */}
        <div className="space-y-3">
          {commissions.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground border border-dashed border-white/10 rounded-2xl">
              <Users className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p>Nenhuma venda com vendedor associado neste período.</p>
              <p className="text-xs mt-1">Cadastre vendedores e associe-os às vendas.</p>
            </div>
          ) : (
            commissions.map(c => {
              const isPaid = paidSet.has(c.sellerId);
              return (
                <Card key={c.sellerId} className={cn("border transition-all", isPaid ? "bg-emerald-500/5 border-emerald-500/20" : "bg-black/20 border-white/5")}>
                  <CardContent className="p-5">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500/30 to-teal-500/30 flex items-center justify-center text-white font-bold shrink-0">
                        {c.sellerName[0].toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-white font-semibold">{c.sellerName}</p>
                          <span className="text-xs text-emerald-400 bg-emerald-400/10 px-1.5 py-0.5 rounded-full border border-emerald-400/20 font-medium">
                            {c.commissionRate}% comissão
                          </span>
                          {isPaid && <span className="text-xs text-yellow-400 bg-yellow-400/10 px-1.5 py-0.5 rounded-full border border-yellow-400/20 font-medium flex items-center gap-1">
                            <BadgeCheck className="w-3 h-3" /> Pago
                          </span>}
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {c.sales} venda{c.sales !== 1 ? "s" : ""} · Base: {formatCurrency(c.baseAmount)}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className={cn("text-xl font-bold", isPaid ? "text-emerald-400" : "text-white")}>
                          {formatCurrency(c.commissionAmount)}
                        </p>
                        <p className="text-xs text-muted-foreground">a pagar</p>
                      </div>
                      <button
                        onClick={() => togglePaid(c.sellerId)}
                        className={cn("flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-all border shrink-0",
                          isPaid ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-400 hover:bg-red-500/20 hover:border-red-500/50 hover:text-red-400"
                            : "bg-white/5 border-white/10 text-muted-foreground hover:bg-emerald-500/20 hover:border-emerald-500/50 hover:text-emerald-400"
                        )}
                      >
                        {isPaid ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Circle className="w-3.5 h-3.5" />}
                        {isPaid ? "Pago" : "Marcar Pago"}
                      </button>
                    </div>

                    {/* Progress bar */}
                    <div className="mt-3">
                      <div className="flex justify-between text-xs text-muted-foreground mb-1">
                        <span>Progresso do período</span>
                        <span>{formatCurrency(c.baseAmount)} em vendas</span>
                      </div>
                      <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                        <div className={cn("h-full rounded-full transition-all", isPaid ? "bg-emerald-500" : "bg-violet-500")}
                          style={{ width: totals.base > 0 ? `${(c.baseAmount / totals.base) * 100}%` : "0%" }} />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>

        {/* Summary total */}
        {commissions.length > 0 && (
          <Card className="bg-gradient-to-br from-emerald-500/10 to-teal-500/10 border-emerald-500/20">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Total a pagar em comissões — {formatPeriod(period)}</p>
                  <p className="text-3xl font-bold text-emerald-400 mt-1">{formatCurrency(totals.commission - totals.paid)}</p>
                  <p className="text-xs text-muted-foreground mt-1">{formatCurrency(totals.paid)} já pagos</p>
                </div>
                <Calendar className="w-12 h-12 text-emerald-400/30" />
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
}
