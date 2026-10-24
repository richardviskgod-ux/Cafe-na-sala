import { customFetch } from "@workspace/api-client-react";
import { useState } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Wallet, Play, StopCircle, Clock, TrendingUp, TrendingDown,
  ShoppingBag, AlertTriangle, History, CheckCircle,
} from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { useListSales } from "@workspace/api-client-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  try { return await r.json(); } catch { return null; }
}

interface Shift {
  id: number;
  operatorName: string | null;
  openedAt: string;
  closedAt: string | null;
  openingBalance: number;
  closingBalance: number | null;
  totalSales: number;
  totalExpenses: number;
  salesCount: number;
  notes: string | null;
  status: string;
}

function duration(from: string, to?: string | null) {
  const ms = new Date(to || new Date()).getTime() - new Date(from).getTime();
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return `${h}h ${m}m`;
}

export default function Caixa() {
  const [openDialog, setOpenDialog] = useState<"open" | "close" | null>(null);
  const [openBalance, setOpenBalance] = useState("0");
  const [closeBalance, setCloseBalance] = useState("");
  const [closeNotes, setCloseNotes] = useState("");
  const [operatorName, setOperatorName] = useState("");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: currentShift, isLoading } = useQuery<Shift | null>({
    queryKey: ["shifts", "current"],
    queryFn: () => apiFetch("/api/shifts/current"),
    refetchInterval: 30000,
  });

  const { data: shifts = [] } = useQuery<Shift[]>({
    queryKey: ["shifts"],
    queryFn: () => apiFetch("/api/shifts"),
  });

  const { data: sales = [] } = useListSales();

  const openShift = useMutation({
    mutationFn: () => apiFetch("/api/shifts/open", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ openingBalance: parseFloat(openBalance) || 0, operatorName: operatorName || null }),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["shifts"] });
      toast({ title: "Caixa aberto!" });
      setOpenDialog(null);
      setOpenBalance("0");
      setOperatorName("");
    },
  });

  const closeShift = useMutation({
    mutationFn: () => apiFetch(`/api/shifts/${currentShift!.id}/close`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ closingBalance: parseFloat(closeBalance) || 0, notes: closeNotes }),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["shifts"] });
      toast({ title: "Caixa fechado!" });
      setOpenDialog(null);
      setCloseBalance("");
      setCloseNotes("");
    },
  });

  // Sales during current shift
  const shiftSales = currentShift ? (sales as any[]).filter(s => {
    const sDate = new Date(s.rawDate ?? s.date);
    return sDate >= new Date(currentShift.openedAt);
  }) : [];

  const shiftRevenue = shiftSales.reduce((a, s) => a + parseFloat(s.totalValue || "0"), 0);
  const { data: cashEntries = [] } = useQuery<any[]>({
    queryKey: ["shift-cash-flow"], queryFn: () => apiFetch("/api/cashflow"), refetchInterval: 15000,
  });
  const shiftCash = currentShift ? cashEntries.filter(c => new Date(c.date) >= new Date(currentShift.openedAt)) : [];
  const shiftNet = shiftCash.reduce((s, c) => s + (c.type === "income" ? 1 : -1) * Math.round(Number(c.amount) * 100), 0) / 100;
  const expectedBalance = currentShift
    ? (Math.round(currentShift.openingBalance * 100) + Math.round(shiftNet * 100)) / 100
    : 0;

  const closedShifts = (shifts as Shift[]).filter(s => s.status === "closed").slice(0, 10);

  const formatTime = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <Wallet className="w-8 h-8 text-emerald-400" /> Turno de Caixa
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Controle de abertura e fechamento do caixa</p>
          </div>
          {!currentShift ? (
            <Button onClick={() => setOpenDialog("open")} className="bg-emerald-600 hover:bg-emerald-700 text-white">
              <Play className="w-4 h-4 mr-2" /> Abrir Caixa
            </Button>
          ) : (
            <Button onClick={() => setOpenDialog("close")} className="bg-red-700 hover:bg-red-800 text-white">
              <StopCircle className="w-4 h-4 mr-2" /> Fechar Caixa
            </Button>
          )}
        </div>

        {/* Current shift status */}
        {isLoading ? (
          <div className="text-center text-muted-foreground py-8">Carregando...</div>
        ) : currentShift ? (
          <Card className="bg-emerald-500/5 border-emerald-500/30">
            <CardContent className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-3 h-3 rounded-full bg-emerald-400 animate-pulse" />
                <h2 className="text-white font-semibold">Caixa Aberto</h2>
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <Clock className="w-3 h-3" /> {duration(currentShift.openedAt)} em operação
                </span>
                {currentShift.operatorName && (
                  <span className="text-xs text-emerald-400 bg-emerald-400/10 px-1.5 py-0.5 rounded-full border border-emerald-400/20 ml-auto">
                    {currentShift.operatorName}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  { label: "Saldo Inicial", value: formatCurrency(currentShift.openingBalance), icon: Wallet, color: "text-blue-400" },
                  { label: "Vendas no Turno", value: formatCurrency(shiftRevenue), icon: TrendingUp, color: "text-emerald-400" },
                  { label: "Nº de Vendas", value: String(shiftSales.length), icon: ShoppingBag, color: "text-violet-400" },
                  { label: "Saldo geral esperado (todos os meios)", value: formatCurrency(expectedBalance), icon: CheckCircle, color: "text-yellow-400" },
                ].map(s => (
                  <div key={s.label} className="text-center">
                    <s.icon className={`w-5 h-5 ${s.color} mx-auto mb-1`} />
                    <p className={`text-xl font-bold ${s.color}`}>{s.value}</p>
                    <p className="text-xs text-muted-foreground">{s.label}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 pt-4 border-t border-white/10 text-xs text-muted-foreground">
                Aberto em {formatTime(currentShift.openedAt)}
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="bg-orange-500/5 border-orange-500/20">
            <CardContent className="p-6 flex items-center gap-4">
              <AlertTriangle className="w-8 h-8 text-orange-400 shrink-0" />
              <div>
                <p className="text-white font-semibold">Caixa Fechado</p>
                <p className="text-muted-foreground text-sm">Nenhum turno ativo. Abra o caixa para iniciar as operações do dia.</p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Shift history */}
        {closedShifts.length > 0 && (
          <div>
            <h2 className="text-white font-semibold mb-3 flex items-center gap-2">
              <History className="w-4 h-4 text-muted-foreground" /> Histórico de Turnos
            </h2>
            <div className="space-y-2">
              {closedShifts.map(shift => {
                const diff = shift.closingBalance !== null
                  ? shift.closingBalance - (shift.openingBalance + shift.totalSales - shift.totalExpenses)
                  : null;
                return (
                  <Card key={shift.id} className="bg-black/20 border-white/5">
                    <CardContent className="p-4">
                      <div className="flex items-center gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-white text-sm font-medium">{formatTime(shift.openedAt)}</p>
                            <span className="text-xs text-muted-foreground">→ {shift.closedAt ? formatTime(shift.closedAt) : "—"}</span>
                            <span className="text-xs text-muted-foreground">({duration(shift.openedAt, shift.closedAt)})</span>
                            {shift.operatorName && <span className="text-xs text-violet-400">{shift.operatorName}</span>}
                          </div>
                          <div className="flex gap-4 mt-1 text-xs text-muted-foreground">
                            <span className="text-emerald-400">+{formatCurrency(shift.totalSales)} vendas</span>
                            <span>{shift.salesCount} operações</span>
                            {diff !== null && (
                              <span className={diff >= 0 ? "text-emerald-400" : "text-red-400"}>
                                {diff >= 0 ? "+" : ""}{formatCurrency(diff)} diferença
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-white font-bold">{formatCurrency(shift.closingBalance ?? 0)}</p>
                          <p className="text-xs text-muted-foreground">fechamento</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Open shift dialog */}
      <Dialog open={openDialog === "open"} onOpenChange={v => !v && setOpenDialog(null)}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <Play className="w-5 h-5 text-emerald-400" /> Abrir Caixa
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Operador (opcional)</label>
              <Input value={operatorName} onChange={e => setOperatorName(e.target.value)}
                placeholder="Seu nome..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Saldo inicial em caixa</label>
              <Input value={openBalance} onChange={e => setOpenBalance(e.target.value)}
                type="number" step="0.01" placeholder="0,00" className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => setOpenDialog(null)}>Cancelar</Button>
              <Button className="flex-1 bg-emerald-600 hover:bg-emerald-700" disabled={openShift.isPending}
                onClick={() => openShift.mutate()}>
                {openShift.isPending ? "Abrindo..." : "Abrir Caixa"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Close shift dialog */}
      <Dialog open={openDialog === "close"} onOpenChange={v => !v && setOpenDialog(null)}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <StopCircle className="w-5 h-5 text-red-400" /> Fechar Caixa
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            {currentShift && (
              <div className="bg-black/30 rounded-xl p-3 space-y-1 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Saldo inicial</span>
                  <span className="text-white">{formatCurrency(currentShift.openingBalance)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Vendas</span>
                  <span className="text-emerald-400">+{formatCurrency(shiftRevenue)}</span>
                </div>
                <div className="flex justify-between border-t border-white/10 pt-1 font-semibold">
                  <span className="text-muted-foreground">Saldo esperado</span>
                  <span className="text-yellow-400">{formatCurrency(expectedBalance)}</span>
                </div>
              </div>
            )}
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Saldo contado em caixa</label>
              <Input value={closeBalance} onChange={e => setCloseBalance(e.target.value)}
                type="number" step="0.01" placeholder={String(expectedBalance.toFixed(2))} className="bg-black/30 border-white/10 text-white" />
            </div>
            {closeBalance && expectedBalance > 0 && (
              <div className={cn("text-sm px-3 py-2 rounded-lg border", parseFloat(closeBalance) >= expectedBalance
                ? "text-emerald-400 bg-emerald-400/10 border-emerald-400/20"
                : "text-red-400 bg-red-400/10 border-red-400/20")}>
                Diferença: {formatCurrency(parseFloat(closeBalance) - expectedBalance)}
              </div>
            )}
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Observações</label>
              <textarea value={closeNotes} onChange={e => setCloseNotes(e.target.value)}
                placeholder="Ocorrências do turno..."
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white resize-none h-16" />
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => setOpenDialog(null)}>Cancelar</Button>
              <Button className="flex-1 bg-red-700 hover:bg-red-800" disabled={closeShift.isPending}
                onClick={() => closeShift.mutate()}>
                {closeShift.isPending ? "Fechando..." : "Fechar Caixa"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
