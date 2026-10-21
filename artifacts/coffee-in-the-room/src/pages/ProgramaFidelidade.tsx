import { customFetch } from "@workspace/api-client-react";
import { useMemo, useState } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useListClients } from "@workspace/api-client-react";
import { Gift, Plus, Star, Trophy, Search, Download, Award, TrendingUp, Crown, Zap } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface LoyaltyRecord {
  id: number; clientId?: number; clientName: string; points: number; totalSpent: number;
  tier: string; joinDate: string; lastActivity?: string; notes?: string;
}

const TIERS = [
  { key: "bronze", label: "Bronze", minPoints: 0, color: "text-orange-700", bg: "bg-orange-700/10 border-orange-700/20", icon: Award },
  { key: "silver", label: "Prata", minPoints: 500, color: "text-zinc-400", bg: "bg-zinc-400/10 border-zinc-400/20", icon: Star },
  { key: "gold", label: "Ouro", minPoints: 1500, color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20", icon: Trophy },
  { key: "platinum", label: "Platina", minPoints: 5000, color: "text-cyan-400", bg: "bg-cyan-400/10 border-cyan-400/20", icon: Crown },
];

function getTier(points: number) {
  for (let i = TIERS.length - 1; i >= 0; i--) {
    if (points >= TIERS[i].minPoints) return TIERS[i];
  }
  return TIERS[0];
}

function getNextTier(points: number) {
  for (const tier of TIERS) {
    if (points < tier.minPoints) return tier;
  }
  return null;
}

const emptyForm = { clientId: "", clientName: "", points: "0", totalSpent: "0", tier: "bronze", joinDate: "", notes: "" };
const emptyAdd = { clientId: "", amount: "", reason: "Compra" };

export default function ProgramaFidelidade() {
  const [open, setOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<LoyaltyRecord | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [addForm, setAddForm] = useState<typeof emptyAdd>(emptyAdd);
  const [search, setSearch] = useState("");
  const [filterTier, setFilterTier] = useState("all");
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const today = new Date().toISOString().substring(0, 10);

  const { data: clients = [] } = useListClients();
  const { data: loyalty = [] } = useQuery<LoyaltyRecord[]>({
    queryKey: ["loyalty"], queryFn: () => apiFetch("/api/loyalty"), retry: false, initialData: [],
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/loyalty", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["loyalty"] }); toast({ title: "Cliente adicionado ao programa!" }); setOpen(false); setForm(emptyForm); },
    onError: () => toast({ title: "Erro ao adicionar cliente", variant: "destructive" }),
  });

  const addPoints = useMutation({
    mutationFn: (data: any) => apiFetch(`/api/loyalty/${data.id}/points`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["loyalty"] }); toast({ title: "Pontos adicionados!" }); setAddOpen(false); setAddForm(emptyAdd); },
    onError: () => toast({ title: "Erro ao adicionar pontos", variant: "destructive" }),
  });

  const filtered = useMemo(() => (loyalty as LoyaltyRecord[])
    .filter(r => {
      const tier = getTier(r.points);
      if (filterTier !== "all" && tier.key !== filterTier) return false;
      if (search && !r.clientName.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    })
    .sort((a, b) => b.points - a.points), [loyalty, search, filterTier]);

  const stats = useMemo(() => ({
    total: (loyalty as LoyaltyRecord[]).length,
    gold: (loyalty as LoyaltyRecord[]).filter(r => getTier(r.points).key === "gold" || getTier(r.points).key === "platinum").length,
    totalPoints: (loyalty as LoyaltyRecord[]).reduce((a, r) => a + r.points, 0),
    totalSpent: (loyalty as LoyaltyRecord[]).reduce((a, r) => a + r.totalSpent, 0),
  }), [loyalty]);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <Gift className="w-8 h-8 text-pink-400" /> Programa de Fidelidade
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Gerencie pontos, níveis e recompensas dos clientes</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="border-white/10 text-muted-foreground" onClick={() => {
              const rows = [["Cliente", "Pontos", "Nível", "Total Gasto"],
                ...(loyalty as LoyaltyRecord[]).map(r => [r.clientName, r.points, getTier(r.points).label, r.totalSpent.toFixed(2)])];
              const blob = new Blob([rows.map(r => r.map(v => `"${String(v)}"`).join(",")).join("\n")], { type: "text/csv" });
              const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "fidelidade.csv"; a.click();
            }}><Download className="w-4 h-4 mr-2" /> CSV</Button>
            <Button onClick={() => { setOpen(true); setForm({ ...emptyForm, joinDate: today }); }} className="bg-pink-600 hover:bg-pink-700">
              <Plus className="w-4 h-4 mr-2" /> Adicionar Cliente
            </Button>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Total no Programa", value: stats.total, color: "text-pink-400", bg: "bg-pink-400/10 border-pink-400/20" },
            { label: "Clientes Ouro/Platina", value: stats.gold, color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20" },
            { label: "Total de Pontos", value: stats.totalPoints.toLocaleString("pt-BR"), color: "text-violet-400", bg: "bg-violet-400/10 border-violet-400/20" },
            { label: "Gasto Total Prog.", value: formatCurrency(stats.totalSpent), color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
          ].map(k => (
            <Card key={k.label} className={`border ${k.bg}`}>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{k.label}</p>
                <p className={cn("text-xl font-bold", k.color)}>{k.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Tier legend */}
        <div className="grid grid-cols-4 gap-3">
          {TIERS.map(tier => {
            const count = (loyalty as LoyaltyRecord[]).filter(r => getTier(r.points).key === tier.key).length;
            const Icon = tier.icon;
            return (
              <Card key={tier.key} className={cn("border cursor-pointer transition-colors", filterTier === tier.key ? tier.bg : "border-white/5 bg-black/20")} onClick={() => setFilterTier(filterTier === tier.key ? "all" : tier.key)}>
                <CardContent className="p-3 text-center">
                  <Icon className={cn("w-6 h-6 mx-auto mb-1", tier.color)} />
                  <p className={cn("text-sm font-semibold", tier.color)}>{tier.label}</p>
                  <p className="text-xs text-muted-foreground">{count} clientes</p>
                  <p className="text-xs text-muted-foreground">≥ {tier.minPoints} pts</p>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Search */}
        <div className="relative max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar cliente..." className="bg-black/30 border-white/10 text-white pl-9" />
        </div>

        {/* Ranking */}
        {filtered.length === 0 ? (
          <Card className="bg-black/20 border-white/5">
            <CardContent className="py-12 text-center text-muted-foreground">
              <Gift className="w-12 h-12 mx-auto mb-3 opacity-20" />
              <p>Nenhum cliente no programa ainda.</p>
              <Button size="sm" className="mt-3 bg-pink-600 hover:bg-pink-700" onClick={() => setOpen(true)}><Plus className="w-3.5 h-3.5 mr-1" /> Adicionar</Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {filtered.map((r, i) => {
              const tier = getTier(r.points);
              const nextTier = getNextTier(r.points);
              const progress = nextTier ? ((r.points - tier.minPoints) / (nextTier.minPoints - tier.minPoints)) * 100 : 100;
              const TierIcon = tier.icon;
              return (
                <Card key={r.id} className={cn("border", tier.bg)}>
                  <CardContent className="p-4">
                    <div className="flex items-center gap-4 flex-wrap">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className={cn("w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0",
                          i === 0 ? "bg-yellow-400/20 text-yellow-400" : i === 1 ? "bg-zinc-400/20 text-zinc-400" : i === 2 ? "bg-orange-700/20 text-orange-700" : "bg-white/5 text-muted-foreground")}>
                          {i + 1}
                        </div>
                        <TierIcon className={cn("w-5 h-5 shrink-0", tier.color)} />
                        <div className="min-w-0">
                          <p className="text-white font-semibold truncate">{r.clientName}</p>
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className={cn("text-xs px-1.5 py-0 rounded-full border", tier.bg, tier.color)}>{tier.label}</span>
                            {nextTier && <span className="text-xs text-muted-foreground">→ {nextTier.minPoints - r.points} pts p/ {nextTier.label}</span>}
                          </div>
                        </div>
                      </div>
                      <div className="flex-1 min-w-48">
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-muted-foreground">{r.points} pts</span>
                          {nextTier && <span className="text-muted-foreground">{nextTier.minPoints} pts</span>}
                        </div>
                        <div className="w-full bg-white/10 rounded-full h-1.5">
                          <div className={cn("h-1.5 rounded-full transition-all", tier.key === "platinum" ? "bg-cyan-400" : tier.key === "gold" ? "bg-yellow-400" : tier.key === "silver" ? "bg-zinc-400" : "bg-orange-700")}
                            style={{ width: `${Math.min(100, progress)}%` }} />
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-white font-bold">{r.points.toLocaleString("pt-BR")} pts</p>
                        <p className="text-muted-foreground text-xs">{formatCurrency(r.totalSpent)} gastos</p>
                      </div>
                      <Button size="sm" variant="outline" className="border-white/10 text-xs h-7 shrink-0" onClick={() => { setAddForm({ ...emptyAdd, clientId: r.id.toString() }); setAddOpen(true); }}>
                        <Plus className="w-3 h-3 mr-1" /> Pontos
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Add client dialog */}
      <Dialog open={open} onOpenChange={v => { setOpen(v); if (!v) setForm(emptyForm); }}>
        <DialogContent className="bg-zinc-900 border-white/10">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2"><Gift className="w-5 h-5 text-pink-400" /> Adicionar ao Programa</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Cliente</label>
              <select value={form.clientId} onChange={e => {
                const id = e.target.value; const c = (clients as any[]).find(x => x.id.toString() === id);
                setForm(f => ({ ...f, clientId: id, clientName: c?.name || f.clientName }));
              }} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                <option value="">Selecionar...</option>
                {(clients as any[]).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div><label className="text-xs text-muted-foreground mb-1 block">Nome *</label>
              <Input value={form.clientName} onChange={e => setForm(f => ({ ...f, clientName: e.target.value }))} placeholder="Nome..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-xs text-muted-foreground mb-1 block">Pontos Iniciais</label>
                <Input type="number" value={form.points} onChange={e => setForm(f => ({ ...f, points: e.target.value }))} className="bg-black/30 border-white/10 text-white" />
              </div>
              <div><label className="text-xs text-muted-foreground mb-1 block">Total Gasto (R$)</label>
                <Input type="number" value={form.totalSpent} onChange={e => setForm(f => ({ ...f, totalSpent: e.target.value }))} className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            <div><label className="text-xs text-muted-foreground mb-1 block">Data de Entrada</label>
              <Input type="date" value={form.joinDate} onChange={e => setForm(f => ({ ...f, joinDate: e.target.value }))} className="bg-black/30 border-white/10 text-white" />
            </div>
            <div><label className="text-xs text-muted-foreground mb-1 block">Observações</label>
              <Input value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="Notas..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button className="flex-1 bg-pink-600 hover:bg-pink-700" disabled={!form.clientName}
                onClick={() => create.mutate({ ...form, points: parseInt(form.points) || 0, totalSpent: parseFloat(form.totalSpent) || 0, clientId: form.clientId ? parseInt(form.clientId) : null })}>
                Adicionar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add points dialog */}
      <Dialog open={addOpen} onOpenChange={v => { setAddOpen(v); if (!v) setAddForm(emptyAdd); }}>
        <DialogContent className="bg-zinc-900 border-white/10">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2"><Zap className="w-5 h-5 text-yellow-400" /> Adicionar Pontos</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Cliente</label>
              <select value={addForm.clientId} onChange={e => setAddForm(f => ({ ...f, clientId: e.target.value }))} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                <option value="">Selecionar...</option>
                {(loyalty as LoyaltyRecord[]).map(r => <option key={r.id} value={r.id}>{r.clientName} ({r.points} pts)</option>)}
              </select>
            </div>
            <div><label className="text-xs text-muted-foreground mb-1 block">Pontos *</label>
              <Input type="number" value={addForm.amount} onChange={e => setAddForm(f => ({ ...f, amount: e.target.value }))} placeholder="ex: 100" className="bg-black/30 border-white/10 text-white" />
            </div>
            <div><label className="text-xs text-muted-foreground mb-1 block">Motivo</label>
              <select value={addForm.reason} onChange={e => setAddForm(f => ({ ...f, reason: e.target.value }))} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                {["Compra", "Aniversário", "Indicação", "Bônus", "Promoção", "Correção"].map(r => <option key={r}>{r}</option>)}
              </select>
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => setAddOpen(false)}>Cancelar</Button>
              <Button className="flex-1 bg-yellow-600 hover:bg-yellow-700" disabled={!addForm.clientId || !addForm.amount}
                onClick={() => addPoints.mutate({ id: parseInt(addForm.clientId), amount: parseInt(addForm.amount), reason: addForm.reason })}>
                Adicionar Pontos
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
