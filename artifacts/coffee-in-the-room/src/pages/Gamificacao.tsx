import { useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { useListSales, useListSellers } from "@workspace/api-client-react";
import { formatCurrency } from "@/lib/utils";
import { Trophy, Medal, Star, Zap, TrendingUp, ShoppingBag, Crown, Award, Flame } from "lucide-react";
import { cn } from "@/lib/utils";

const BADGES = [
  { id: "first_sale", label: "Primeira Venda", icon: Star, color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20", minSales: 1 },
  { id: "ten_sales", label: "10 Vendas", icon: ShoppingBag, color: "text-blue-400", bg: "bg-blue-400/10 border-blue-400/20", minSales: 10 },
  { id: "fifty_sales", label: "50 Vendas", icon: Flame, color: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/20", minSales: 50 },
  { id: "hundred_sales", label: "100 Vendas", icon: Trophy, color: "text-amber-400", bg: "bg-amber-400/10 border-amber-400/20", minSales: 100 },
  { id: "revenue_1k", label: "R$ 1.000 vendidos", icon: TrendingUp, color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20", minRevenue: 1000 },
  { id: "revenue_10k", label: "R$ 10.000 vendidos", icon: Crown, color: "text-violet-400", bg: "bg-violet-400/10 border-violet-400/20", minRevenue: 10000 },
];

const MEDALS = [
  { pos: 1, icon: Crown, color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/30", label: "1º Lugar" },
  { pos: 2, icon: Medal, color: "text-zinc-300", bg: "bg-zinc-300/10 border-zinc-300/30", label: "2º Lugar" },
  { pos: 3, icon: Award, color: "text-amber-600", bg: "bg-amber-600/10 border-amber-600/30", label: "3º Lugar" },
];

interface SellerStats {
  id: number | string;
  name: string;
  totalSales: number;
  totalRevenue: number;
  avgTicket: number;
  badges: typeof BADGES;
  points: number;
}

export default function Gamificacao() {
  const { data: sales = [] } = useListSales();
  const { data: sellers = [] } = useListSellers();

  const ranking: SellerStats[] = useMemo(() => {
    const map = new Map<string, SellerStats>();

    for (const sale of sales as any[]) {
      const key = sale.sellerName || "Sem vendedor";
      if (!map.has(key)) {
        map.set(key, { id: sale.sellerId || key, name: key, totalSales: 0, totalRevenue: 0, avgTicket: 0, badges: [], points: 0 });
      }
      const s = map.get(key)!;
      s.totalSales += 1;
      s.totalRevenue += parseFloat(sale.totalValue) || 0;
    }

    for (const [, stat] of map) {
      stat.avgTicket = stat.totalSales > 0 ? stat.totalRevenue / stat.totalSales : 0;
      stat.badges = BADGES.filter(b => {
        if (b.minSales && stat.totalSales < b.minSales) return false;
        if (b.minRevenue && stat.totalRevenue < b.minRevenue) return false;
        return true;
      });
      stat.points = Math.floor(stat.totalSales * 10 + stat.totalRevenue * 0.1 + stat.badges.length * 50);
    }

    return [...map.values()].sort((a, b) => b.points - a.points);
  }, [sales]);

  const maxPoints = ranking[0]?.points || 1;
  const thisMonth = new Date().getMonth();
  const thisYear = new Date().getFullYear();

  const monthRanking = useMemo(() => {
    const map = new Map<string, { name: string; rev: number; qty: number }>();
    for (const sale of sales as any[]) {
      const d = new Date(sale.rawDate ?? sale.date);
      if (d.getMonth() !== thisMonth || d.getFullYear() !== thisYear) continue;
      const key = sale.sellerName || "Sem vendedor";
      if (!map.has(key)) map.set(key, { name: key, rev: 0, qty: 0 });
      const s = map.get(key)!;
      s.rev += parseFloat(sale.totalValue) || 0;
      s.qty += 1;
    }
    return [...map.values()].sort((a, b) => b.rev - a.rev);
  }, [sales, thisMonth, thisYear]);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
            <Trophy className="w-8 h-8 text-yellow-400" /> Gamificação
          </h1>
          <p className="text-muted-foreground text-sm mt-1">Ranking de vendedores, conquistas e recompensas</p>
        </div>

        {/* Podium top 3 */}
        {ranking.length >= 1 && (
          <div className="grid grid-cols-3 gap-3 items-end">
            {/* 2nd place */}
            <div className={cn("flex flex-col items-center p-4 rounded-2xl border order-1", ranking[1] ? "bg-zinc-300/5 border-zinc-300/20" : "opacity-0")}>
              {ranking[1] && (
                <>
                  <Medal className="w-8 h-8 text-zinc-300 mb-2" />
                  <div className="w-12 h-12 rounded-full bg-gradient-to-br from-zinc-400 to-zinc-600 flex items-center justify-center text-white font-bold text-lg mb-2">
                    {ranking[1].name[0].toUpperCase()}
                  </div>
                  <p className="text-sm font-semibold text-white text-center truncate w-full text-center">{ranking[1].name}</p>
                  <p className="text-xs text-zinc-300 mt-1">{ranking[1].points} pts</p>
                  <p className="text-xs text-muted-foreground">{ranking[1].totalSales} vendas</p>
                  <p className="text-xs text-emerald-400 font-medium">{formatCurrency(ranking[1].totalRevenue)}</p>
                </>
              )}
            </div>

            {/* 1st place */}
            <div className="flex flex-col items-center p-4 rounded-2xl border bg-yellow-400/10 border-yellow-400/30 order-2 -mt-4 shadow-lg shadow-yellow-400/10">
              <Crown className="w-10 h-10 text-yellow-400 mb-2" />
              <div className="w-14 h-14 rounded-full bg-gradient-to-br from-yellow-400 to-amber-600 flex items-center justify-center text-white font-bold text-xl mb-2 ring-2 ring-yellow-400/50">
                {ranking[0].name[0].toUpperCase()}
              </div>
              <p className="text-sm font-bold text-yellow-400 text-center truncate w-full">{ranking[0].name}</p>
              <p className="text-xs text-yellow-300 mt-1 font-bold">{ranking[0].points} pts</p>
              <p className="text-xs text-muted-foreground">{ranking[0].totalSales} vendas</p>
              <p className="text-sm text-emerald-400 font-bold">{formatCurrency(ranking[0].totalRevenue)}</p>
            </div>

            {/* 3rd place */}
            <div className={cn("flex flex-col items-center p-4 rounded-2xl border order-3", ranking[2] ? "bg-amber-600/5 border-amber-600/20" : "opacity-0")}>
              {ranking[2] && (
                <>
                  <Award className="w-8 h-8 text-amber-600 mb-2" />
                  <div className="w-12 h-12 rounded-full bg-gradient-to-br from-amber-600 to-amber-800 flex items-center justify-center text-white font-bold text-lg mb-2">
                    {ranking[2].name[0].toUpperCase()}
                  </div>
                  <p className="text-sm font-semibold text-white text-center truncate w-full">{ranking[2].name}</p>
                  <p className="text-xs text-amber-600 mt-1">{ranking[2].points} pts</p>
                  <p className="text-xs text-muted-foreground">{ranking[2].totalSales} vendas</p>
                  <p className="text-xs text-emerald-400 font-medium">{formatCurrency(ranking[2].totalRevenue)}</p>
                </>
              )}
            </div>
          </div>
        )}

        <div className="grid lg:grid-cols-2 gap-6">
          {/* Full ranking */}
          <Card className="border-white/10 bg-white/5">
            <CardContent className="p-4">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-4">
                <Trophy className="w-4 h-4 text-yellow-400" /> Ranking Geral (por pontos)
              </h2>
              {ranking.length === 0 ? (
                <p className="text-muted-foreground text-sm text-center py-8">Nenhuma venda registrada ainda.</p>
              ) : (
                <div className="space-y-3">
                  {ranking.map((seller, idx) => {
                    const medal = MEDALS.find(m => m.pos === idx + 1);
                    const pct = maxPoints > 0 ? (seller.points / maxPoints) * 100 : 0;
                    return (
                      <div key={seller.id} className="space-y-1.5">
                        <div className="flex items-center gap-3">
                          <span className={cn(
                            "text-xs font-bold w-5 text-center shrink-0",
                            idx === 0 ? "text-yellow-400" : idx === 1 ? "text-zinc-300" : idx === 2 ? "text-amber-600" : "text-muted-foreground"
                          )}>{idx + 1}º</span>
                          <div className="w-7 h-7 rounded-full bg-gradient-to-br from-primary/60 to-accent/60 flex items-center justify-center text-white text-xs font-bold shrink-0">
                            {seller.name[0].toUpperCase()}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex justify-between items-center">
                              <p className="text-sm text-white font-medium truncate">{seller.name}</p>
                              <span className={cn("text-xs font-bold shrink-0 ml-2",
                                idx === 0 ? "text-yellow-400" : idx === 1 ? "text-zinc-300" : idx === 2 ? "text-amber-600" : "text-muted-foreground"
                              )}>{seller.points} pts</span>
                            </div>
                            <div className="h-1.5 bg-white/10 rounded-full overflow-hidden mt-1">
                              <div
                                className={cn("h-full rounded-full transition-all",
                                  idx === 0 ? "bg-yellow-400" : idx === 1 ? "bg-zinc-300" : idx === 2 ? "bg-amber-600" : "bg-primary"
                                )}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </div>
                        {seller.badges.length > 0 && (
                          <div className="flex gap-1 flex-wrap pl-8">
                            {seller.badges.map(b => (
                              <span key={b.id} className={cn("text-[10px] px-1.5 py-0.5 rounded-full border font-medium", b.color, b.bg)}>
                                {b.label}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="space-y-4">
            {/* Month ranking */}
            <Card className="border-white/10 bg-white/5">
              <CardContent className="p-4">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-4">
                  <Zap className="w-4 h-4 text-violet-400" /> Destaque do Mês
                </h2>
                {monthRanking.length === 0 ? (
                  <p className="text-muted-foreground text-sm text-center py-4">Nenhuma venda este mês.</p>
                ) : (
                  <div className="space-y-2">
                    {monthRanking.slice(0, 5).map((s, i) => (
                      <div key={s.name} className="flex items-center gap-3 py-1.5 border-b border-white/5 last:border-0">
                        <span className={cn("text-xs font-bold w-5 text-center", i === 0 ? "text-yellow-400" : "text-muted-foreground")}>{i + 1}º</span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-white">{s.name}</p>
                          <p className="text-xs text-muted-foreground">{s.qty} vendas</p>
                        </div>
                        <p className="text-sm font-semibold text-emerald-400 shrink-0">{formatCurrency(s.rev)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* How points work */}
            <Card className="border-white/10 bg-white/5">
              <CardContent className="p-4">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-3">
                  <Star className="w-4 h-4 text-violet-400" /> Como os Pontos Funcionam
                </h2>
                <div className="space-y-2">
                  {[
                    { label: "Por venda realizada", pts: "+10 pts", color: "text-emerald-400" },
                    { label: "Por R$ 10 em receita", pts: "+1 pt", color: "text-blue-400" },
                    { label: "Por conquista desbloqueada", pts: "+50 pts", color: "text-yellow-400" },
                  ].map(row => (
                    <div key={row.label} className="flex justify-between items-center text-xs">
                      <span className="text-muted-foreground">{row.label}</span>
                      <span className={cn("font-bold", row.color)}>{row.pts}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* All badges */}
            <Card className="border-white/10 bg-white/5">
              <CardContent className="p-4">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-3">
                  <Award className="w-4 h-4 text-orange-400" /> Todas as Conquistas
                </h2>
                <div className="grid grid-cols-2 gap-2">
                  {BADGES.map(b => {
                    const earned = ranking.some(r => r.badges.some(rb => rb.id === b.id));
                    return (
                      <div key={b.id} className={cn("flex items-center gap-2 p-2 rounded-xl border text-xs", earned ? b.bg : "bg-white/5 border-white/10 opacity-50")}>
                        <b.icon className={cn("w-3.5 h-3.5 shrink-0", earned ? b.color : "text-muted-foreground")} />
                        <span className={earned ? "text-white font-medium" : "text-muted-foreground"}>{b.label}</span>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
