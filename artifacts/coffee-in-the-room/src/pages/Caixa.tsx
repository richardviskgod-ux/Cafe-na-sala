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
  Wallet, Play, StopCircle, Clock,
  ShoppingBag, AlertTriangle, History, CheckCircle, EyeOff, ShieldCheck,
} from "lucide-react";
import { formatCurrency, cn } from "@/lib/utils";
import { useListSales } from "@workspace/api-client-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  try { return await r.json(); } catch { return null; }
}

interface BlindBreakdown {
  blindClosing: boolean;
  counted: { cash: number; card: number; pix: number; total: number };
  system: {
    openingBalance: number;
    salesDinheiro: number;
    salesCard: number;
    salesPix: number;
    totalSales: number;
    totalExpenses: number;
    expectedTotal: number;
  };
  difference: number;
}

interface Shift {
  id: number;
  operatorName: string | null;
  openedAt: string;
  closedAt: string | null;
  openingBalance: number;
  closingBalance: number | null;
  expectedBalance: number | null;
  blindCountBreakdown: BlindBreakdown | null;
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
  const [operatorName, setOperatorName] = useState("");

  // Blind closing inputs
  const [countedCash, setCountedCash] = useState("");
  const [countedCard, setCountedCard] = useState("0");
  const [countedPix, setCountedPix] = useState("0");
  const [closeNotes, setCloseNotes] = useState("");
  const [closedResult, setClosedResult] = useState<Shift | null>(null);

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
    onError: (e: any) => toast({ title: "Erro ao abrir caixa", description: e?.message, variant: "destructive" }),
  });

  const closeShift = useMutation<Shift>({
    mutationFn: () => apiFetch(`/api/shifts/${currentShift!.id}/close`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        countedCash: parseFloat(countedCash),
        countedCard: parseFloat(countedCard) || 0,
        countedPix: parseFloat(countedPix) || 0,
        notes: closeNotes,
      }),
    }),
    onSuccess: (closedShift) => {
      queryClient.invalidateQueries({ queryKey: ["shifts"] });
      setClosedResult(closedShift);
      toast({ title: "Contagem registrada e caixa fechado!" });
    },
    onError: (e: any) => toast({ title: "Erro ao fechar caixa", description: e?.message, variant: "destructive" }),
  });

  const shiftSalesCount = currentShift
    ? (sales as any[]).filter((s) => new Date(s.rawDate ?? s.date) >= new Date(currentShift.openedAt)).length
    : 0;

  const countedCashNum = parseFloat(countedCash);
  const countedCardNum = parseFloat(countedCard) || 0;
  const countedPixNum = parseFloat(countedPix) || 0;
  const blindFormValid = countedCash.trim() !== "" && Number.isFinite(countedCashNum) && countedCashNum >= 0 && countedCardNum >= 0 && countedPixNum >= 0;
  const manualTotal = (Number.isFinite(countedCashNum) ? countedCashNum : 0) + countedCardNum + countedPixNum;

  const closedShifts = (shifts as Shift[]).filter(s => s.status === "closed").slice(0, 10);

  const formatTime = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

  function handleOpenCloseDialog() {
    setCountedCash("");
    setCountedCard("0");
    setCountedPix("0");
    setCloseNotes("");
    setClosedResult(null);
    setOpenDialog("close");
  }

  function handleDismissCloseDialog() {
    setOpenDialog(null);
    setClosedResult(null);
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <Wallet className="w-8 h-8 text-emerald-400" /> Turno de Caixa
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Abertura de turno e fechamento cego com conferência automática</p>
          </div>
          {!currentShift ? (
            <Button onClick={() => setOpenDialog("open")} className="bg-emerald-600 hover:bg-emerald-700 text-white">
              <Play className="w-4 h-4 mr-2" /> Abrir Caixa
            </Button>
          ) : (
            <Button onClick={handleOpenCloseDialog} className="bg-red-700 hover:bg-red-800 text-white">
              <StopCircle className="w-4 h-4 mr-2" /> Fechar Caixa (Cego)
            </Button>
          )}
        </div>

        {/* Current shift status (blind — does not reveal expected balance before closing) */}
        {isLoading ? (
          <div className="text-center text-muted-foreground py-8">Carregando...</div>
        ) : currentShift ? (
          <Card className="bg-emerald-500/5 border-emerald-500/30">
            <CardContent className="p-6">
              <div className="flex items-center gap-3 mb-4 flex-wrap">
                <div className="w-3 h-3 rounded-full bg-emerald-400 animate-pulse" />
                <h2 className="text-white font-semibold">Caixa Aberto</h2>
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <Clock className="w-3 h-3" /> {duration(currentShift.openedAt)} em operação
                </span>
                <span className="text-xs text-violet-300 bg-violet-500/15 px-2.5 py-0.5 rounded-full border border-violet-500/30 flex items-center gap-1">
                  <EyeOff className="w-3 h-3" /> Fechamento cego ativo
                </span>
                {currentShift.operatorName && (
                  <span className="text-xs text-emerald-400 bg-emerald-400/10 px-2 py-0.5 rounded-full border border-emerald-400/20 ml-auto">
                    {currentShift.operatorName}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="text-center rounded-xl bg-black/25 border border-white/5 p-4">
                  <Wallet className="w-5 h-5 text-blue-400 mx-auto mb-1" />
                  <p className="text-xl font-bold text-blue-400">{formatCurrency(currentShift.openingBalance)}</p>
                  <p className="text-xs text-muted-foreground">Saldo Inicial</p>
                </div>
                <div className="text-center rounded-xl bg-black/25 border border-white/5 p-4">
                  <ShoppingBag className="w-5 h-5 text-violet-400 mx-auto mb-1" />
                  <p className="text-xl font-bold text-violet-400">{shiftSalesCount}</p>
                  <p className="text-xs text-muted-foreground">Vendas no Turno</p>
                </div>
                <div className="text-center rounded-xl bg-black/25 border border-violet-500/20 p-4">
                  <EyeOff className="w-5 h-5 text-violet-300 mx-auto mb-1" />
                  <p className="text-sm font-semibold text-violet-200 mt-1">Oculto até o fechamento</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Conte o caixa antes de ver o saldo calculado</p>
                </div>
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
                const expected = shift.expectedBalance !== null
                  ? shift.expectedBalance
                  : shift.openingBalance + shift.totalSales - shift.totalExpenses;
                const diff = shift.closingBalance !== null ? shift.closingBalance - expected : null;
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
                            {shift.blindCountBreakdown?.blindClosing && (
                              <span className="text-[10px] text-violet-300 bg-violet-500/15 border border-violet-500/30 px-1.5 py-0.5 rounded">
                                Fechamento cego
                              </span>
                            )}
                          </div>
                          <div className="flex gap-4 mt-1 text-xs text-muted-foreground flex-wrap">
                            <span className="text-emerald-400">+{formatCurrency(shift.totalSales)} vendas</span>
                            <span>{shift.salesCount} operações</span>
                            <span>Esperado: {formatCurrency(expected)}</span>
                            {diff !== null && (
                              <span className={Math.abs(diff) < 0.01 ? "text-emerald-400" : diff > 0 ? "text-emerald-400" : "text-red-400"}>
                                {Math.abs(diff) < 0.01
                                  ? "Caixa batido"
                                  : `${diff > 0 ? "+" : ""}${formatCurrency(diff)} diferença`}
                              </span>
                            )}
                          </div>
                          {shift.notes && <p className="text-xs text-white/60 mt-1">{shift.notes}</p>}
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-white font-bold">{formatCurrency(shift.closingBalance ?? 0)}</p>
                          <p className="text-xs text-muted-foreground">contado</p>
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
              <label className="text-xs text-muted-foreground mb-1 block">Saldo inicial em caixa (troco)</label>
              <Input value={openBalance} onChange={e => setOpenBalance(e.target.value)}
                type="number" step="0.01" min="0" placeholder="0,00" className="bg-black/30 border-white/10 text-white" />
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

      {/* Blind close shift dialog */}
      <Dialog open={openDialog === "close"} onOpenChange={v => !v && handleDismissCloseDialog()}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              {closedResult ? (
                <><ShieldCheck className="w-5 h-5 text-violet-400" /> Conferência de Fechamento</>
              ) : (
                <><EyeOff className="w-5 h-5 text-violet-400" /> Fechamento Cego de Caixa</>
              )}
            </DialogTitle>
          </DialogHeader>

          {!closedResult ? (
            <div className="space-y-4 pt-2">
              <div className="rounded-xl bg-violet-500/10 border border-violet-500/30 p-3 text-xs text-violet-200">
                Informe exatamente os valores conferidos manualmente antes de visualizar o saldo calculado pelo sistema.
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Dinheiro contado na gaveta (R$) *</label>
                  <Input
                    value={countedCash}
                    onChange={e => setCountedCash(e.target.value)}
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0,00"
                    autoFocus
                    className="bg-black/40 border-white/15 text-white text-base font-semibold"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">Cartão Crédito/Débito (R$)</label>
                    <Input
                      value={countedCard}
                      onChange={e => setCountedCard(e.target.value)}
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="0,00"
                      className="bg-black/40 border-white/15 text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">PIX recebido (R$)</label>
                    <Input
                      value={countedPix}
                      onChange={e => setCountedPix(e.target.value)}
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="0,00"
                      className="bg-black/40 border-white/15 text-white"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-black/30 border border-white/10 p-3 flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Total contado manualmente</span>
                <span className="text-lg font-bold text-white">{formatCurrency(manualTotal)}</span>
              </div>

              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Observações (opcional)</label>
                <textarea
                  value={closeNotes}
                  onChange={e => setCloseNotes(e.target.value)}
                  placeholder="Sangrias, ocorrências ou justificativa..."
                  className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white resize-none h-16"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={handleDismissCloseDialog}>
                  Cancelar
                </Button>
                <Button
                  className="flex-1 bg-red-700 hover:bg-red-800 font-semibold"
                  disabled={!blindFormValid || closeShift.isPending}
                  onClick={() => closeShift.mutate()}
                >
                  {closeShift.isPending ? "Conferindo..." : "Conferir e Fechar"}
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4 pt-2">
              {(() => {
                const bd = closedResult.blindCountBreakdown;
                const countedTotal = bd?.counted.total ?? closedResult.closingBalance ?? 0;
                const expectedTotal = bd?.system.expectedTotal ?? closedResult.expectedBalance ?? 0;
                const diff = bd?.difference ?? (countedTotal - expectedTotal);
                const isExact = Math.abs(diff) < 0.01;
                return (
                  <>
                    <div className={cn(
                      "rounded-xl p-4 border text-center",
                      isExact
                        ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-300"
                        : diff > 0
                          ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                          : "bg-red-500/10 border-red-500/40 text-red-300"
                    )}>
                      <CheckCircle className="w-6 h-6 mx-auto mb-1" />
                      <p className="text-xs uppercase tracking-wider font-semibold">
                        {isExact ? "Caixa batido" : diff > 0 ? "Sobra de caixa" : "Falta de caixa"}
                      </p>
                      <p className="text-2xl font-bold mt-0.5">
                        {diff > 0 ? "+" : ""}{formatCurrency(diff)}
                      </p>
                    </div>

                    <div className="rounded-xl bg-black/30 border border-white/10 p-3 space-y-2 text-xs">
                      <div className="grid grid-cols-3 text-muted-foreground font-semibold pb-1 border-b border-white/10">
                        <span>Resumo</span>
                        <span className="text-right">Contado</span>
                        <span className="text-right">Sistema</span>
                      </div>
                      {bd && (
                        <>
                          <div className="grid grid-cols-3 text-white/90">
                            <span>Dinheiro + Troco</span>
                            <span className="text-right">{formatCurrency(bd.counted.cash)}</span>
                            <span className="text-right">{formatCurrency(bd.system.openingBalance + bd.system.salesDinheiro - bd.system.totalExpenses)}</span>
                          </div>
                          <div className="grid grid-cols-3 text-white/90">
                            <span>Cartões</span>
                            <span className="text-right">{formatCurrency(bd.counted.card)}</span>
                            <span className="text-right">{formatCurrency(bd.system.salesCard)}</span>
                          </div>
                          <div className="grid grid-cols-3 text-white/90">
                            <span>PIX</span>
                            <span className="text-right">{formatCurrency(bd.counted.pix)}</span>
                            <span className="text-right">{formatCurrency(bd.system.salesPix)}</span>
                          </div>
                        </>
                      )}
                      <div className="grid grid-cols-3 font-bold text-sm pt-2 border-t border-white/10 text-white">
                        <span>Total Geral</span>
                        <span className="text-right">{formatCurrency(countedTotal)}</span>
                        <span className="text-right text-violet-300">{formatCurrency(expectedTotal)}</span>
                      </div>
                    </div>

                    <Button className="w-full bg-violet-600 hover:bg-violet-500" onClick={handleDismissCloseDialog}>
                      Concluir
                    </Button>
                  </>
                );
              })()}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
