import { customFetch } from "@workspace/api-client-react";
import { useMemo, useState } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useListClients, useListSales } from "@workspace/api-client-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Star, Gift, Crown, Users, TrendingUp, Award,
  Plus, Minus, Search, Zap,
} from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

const TIERS = [
  { name: "Bronze", minPts: 0, maxPts: 499, color: "text-amber-600", bg: "bg-amber-600/10 border-amber-600/20", icon: Award },
  { name: "Prata", minPts: 500, maxPts: 1999, color: "text-zinc-300", bg: "bg-zinc-300/10 border-zinc-300/20", icon: Star },
  { name: "Ouro", minPts: 2000, maxPts: 4999, color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20", icon: Crown },
  { name: "Diamante", minPts: 5000, maxPts: Infinity, color: "text-cyan-400", bg: "bg-cyan-400/10 border-cyan-400/20", icon: Zap },
];

function getTier(pts: number) {
  return TIERS.find(t => pts >= t.minPts && pts <= t.maxPts) || TIERS[0];
}

function cashbackToPoints(balance: number) {
  return Math.round(balance * 10);
}

export default function Fidelidade() {
  const [search, setSearch] = useState("");
  const [adjustClient, setAdjustClient] = useState<any>(null);
  const [adjustForm, setAdjustForm] = useState({ type: "add", amount: "", note: "" });
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: clients = [] } = useListClients();
  const { data: sales = [] } = useListSales();

  const clientStats = useMemo(() => {
    return (clients as any[]).map(c => {
      const clientSales = (sales as any[]).filter(s => s.clientId === c.id);
      const totalSpent = clientSales.reduce((acc: number, s: any) => acc + (parseFloat(s.totalValue) || 0), 0);
      const cashback = parseFloat(c.cashbackBalance || "0");
      const points = cashbackToPoints(cashback);
      const tier = getTier(points);
      return { ...c, clientSales: clientSales.length, totalSpent, cashback, points, tier };
    }).sort((a, b) => b.points - a.points);
  }, [clients, sales]);

  const filtered = useMemo(() =>
    clientStats.filter(c => !search || c.name?.toLowerCase().includes(search.toLowerCase()) || c.phone?.includes(search)),
    [clientStats, search]);

  const adjustCashback = useMutation({
    mutationFn: ({ id, delta }: { id: number; delta: number }) =>
      apiFetch(`/api/clients/${id}/cashback`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ delta }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["clients"] });
      setAdjustClient(null);
      toast({ title: "Cashback ajustado!", description: "Saldo do cliente atualizado." });
    },
    onError: (e: any) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const totalDistributed = useMemo(() =>
    (clients as any[]).reduce((acc, c) => acc + parseFloat(c.cashbackBalance || "0"), 0), [clients]);

  const stats = {
    members: clients.length,
    vip: clientStats.filter(c => c.points >= 2000).length,
    distributed: totalDistributed,
    avgPoints: clients.length > 0 ? Math.round(clientStats.reduce((a, c) => a + c.points, 0) / clients.length) : 0,
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
            <Star className="w-8 h-8 text-yellow-400" /> Programa de Fidelidade
          </h1>
          <p className="text-muted-foreground text-sm mt-1">Cashback, pontos e níveis de fidelidade por cliente</p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Membros", value: stats.members, icon: Users, color: "text-violet-400", bg: "bg-violet-400/10 border-violet-400/20" },
            { label: "Clientes VIP+", value: stats.vip, icon: Crown, color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20" },
            { label: "Cashback Total", value: formatCurrency(stats.distributed), icon: Gift, color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
            { label: "Média de Pontos", value: stats.avgPoints, icon: TrendingUp, color: "text-blue-400", bg: "bg-blue-400/10 border-blue-400/20" },
          ].map(s => (
            <Card key={s.label} className={`border ${s.bg}`}>
              <CardContent className="p-4 flex items-center gap-3">
                <s.icon className={`w-8 h-8 ${s.color} shrink-0`} />
                <div>
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                  <p className={`text-xl font-bold ${s.color}`}>{s.value}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Tiers */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {TIERS.map(tier => {
            const count = clientStats.filter(c => c.points >= tier.minPts && c.points <= tier.maxPts).length;
            return (
              <div key={tier.name} className={`flex items-center gap-3 p-3 rounded-xl border ${tier.bg}`}>
                <tier.icon className={`w-5 h-5 ${tier.color} shrink-0`} />
                <div>
                  <p className={`text-sm font-bold ${tier.color}`}>{tier.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {tier.maxPts === Infinity ? `${tier.minPts}+ pts` : `${tier.minPts}–${tier.maxPts} pts`}
                  </p>
                  <p className="text-xs text-white">{count} clientes</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Search */}
        <div className="relative max-w-sm">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Buscar cliente..." className="pl-9 bg-black/30 border-white/10 text-white h-9" />
        </div>

        {/* Client list */}
        <div className="space-y-2">
          {filtered.length === 0 && (
            <div className="py-12 text-center text-muted-foreground border border-dashed border-white/10 rounded-2xl">
              Nenhum cliente encontrado.
            </div>
          )}
          {filtered.map((c: any, idx: number) => {
            const Tier = c.tier;
            const nextTier = TIERS.find(t => t.minPts > c.points);
            const pctToNext = nextTier
              ? Math.min(100, ((c.points - c.tier.minPts) / (nextTier.minPts - c.tier.minPts)) * 100)
              : 100;
            return (
              <Card key={c.id} className="bg-black/20 border-white/5">
                <CardContent className="p-4">
                  <div className="flex items-center gap-4">
                    <div className="flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-br from-violet-500/40 to-primary/40 text-white text-sm font-bold shrink-0">
                      {idx + 1}
                    </div>
                    <div className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border ${c.tier.bg} shrink-0`}>
                      <Tier.icon className={`w-3 h-3 ${c.tier.color}`} />
                      <span className={`text-xs font-bold ${c.tier.color}`}>{c.tier.name}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{c.name || "Cliente"}</p>
                      <div className="flex items-center gap-3 mt-0.5">
                        <p className="text-xs text-muted-foreground">{c.clientSales} compras</p>
                        {nextTier && (
                          <p className="text-xs text-muted-foreground">
                            {nextTier.minPts - c.points} pts para {nextTier.name}
                          </p>
                        )}
                      </div>
                      {nextTier && (
                        <div className="h-1 bg-white/10 rounded-full overflow-hidden mt-1.5 max-w-48">
                          <div className={cn("h-full rounded-full", c.tier.color.replace("text-", "bg-"))}
                            style={{ width: `${pctToNext}%` }} />
                        </div>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-base font-bold text-emerald-400">{c.points} pts</p>
                      <p className="text-xs text-muted-foreground">{formatCurrency(c.cashback)} saldo</p>
                    </div>
                    <Button size="sm" variant="outline" className="border-white/10 text-muted-foreground hover:text-white h-8 px-2 shrink-0"
                      onClick={() => { setAdjustClient(c); setAdjustForm({ type: "add", amount: "", note: "" }); }}>
                      <Plus className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Adjust cashback dialog */}
      <Dialog open={!!adjustClient} onOpenChange={v => !v && setAdjustClient(null)}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <Gift className="w-5 h-5 text-yellow-400" /> Ajustar Cashback
            </DialogTitle>
          </DialogHeader>
          {adjustClient && (
            <div className="space-y-4 pt-2">
              <div className="p-3 bg-white/5 border border-white/10 rounded-xl">
                <p className="text-sm font-semibold text-white">{adjustClient.name}</p>
                <p className="text-xs text-muted-foreground">Saldo atual: {formatCurrency(adjustClient.cashback)} · {adjustClient.points} pts</p>
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Operação</label>
                <div className="flex gap-2">
                  {(["add", "subtract"] as const).map(t => (
                    <button key={t} onClick={() => setAdjustForm(f => ({ ...f, type: t }))}
                      className={cn("flex-1 flex items-center justify-center gap-2 py-2 rounded-xl border text-sm font-medium transition-all",
                        adjustForm.type === t
                          ? t === "add" ? "bg-emerald-500/20 border-emerald-500 text-emerald-400" : "bg-red-500/20 border-red-500 text-red-400"
                          : "bg-white/5 border-white/10 text-muted-foreground")}>
                      {t === "add" ? <Plus className="w-4 h-4" /> : <Minus className="w-4 h-4" />}
                      {t === "add" ? "Adicionar" : "Subtrair"}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Valor (R$)</label>
                <Input value={adjustForm.amount} onChange={e => setAdjustForm(f => ({ ...f, amount: e.target.value }))}
                  type="number" step="0.01" placeholder="0,00" className="bg-black/30 border-white/10 text-white" />
              </div>
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => setAdjustClient(null)}>Cancelar</Button>
                <Button
                  className={cn("flex-1", adjustForm.type === "add" ? "bg-emerald-600 hover:bg-emerald-700" : "bg-red-600 hover:bg-red-700")}
                  disabled={!adjustForm.amount || adjustCashback.isPending}
                  onClick={() => adjustCashback.mutate({
                    id: adjustClient.id,
                    delta: adjustForm.type === "add" ? parseFloat(adjustForm.amount) : -parseFloat(adjustForm.amount),
                  })}>
                  {adjustCashback.isPending ? "Salvando..." : adjustForm.type === "add" ? "Adicionar Cashback" : "Subtrair Cashback"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
