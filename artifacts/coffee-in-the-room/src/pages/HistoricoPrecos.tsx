import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useListProducts } from "@workspace/api-client-react";
import { Tag, Plus, TrendingUp, TrendingDown, History, Search } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface PriceHistory { id: number; productId: number; productName: string; oldPrice: number; newPrice: number; oldCost?: number | null; newCost?: number | null; reason?: string; createdAt: string; }

export default function HistoricoPrecos() {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedProductId, setSelectedProductId] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [newCost, setNewCost] = useState("");
  const [reason, setReason] = useState("");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: products = [] } = useListProducts();
  const { data: history = [] } = useQuery<PriceHistory[]>({
    queryKey: ["price-history"],
    queryFn: () => apiFetch("/api/price-history"),
    retry: false, initialData: [],
  });

  const update = useMutation({
    mutationFn: (data: any) => apiFetch(`/api/products/${data.productId}/price`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ price: data.price, cost: data.cost, reason: data.reason,
        expectedPrice: Number(selectedProduct?.price), expectedCost: Number(selectedProduct?.costPrice) }),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries();
      toast({ title: "Preço atualizado!" });
      setOpen(false); setSelectedProductId(""); setNewPrice(""); setNewCost(""); setReason("");
    },
    onError: (error: Error) => toast({ title: "Erro ao atualizar preço", description: error.message, variant: "destructive" }),
  });

  const filteredHistory = useMemo(() => (history as PriceHistory[]).filter(h =>
    !search || h.productName.toLowerCase().includes(search.toLowerCase())
  ), [history, search]);

  // Group by product
  const byProduct = useMemo(() => {
    const map: Record<string, { name: string; entries: PriceHistory[]; currentPrice: number; change: number }> = {};
    (history as PriceHistory[]).forEach(h => {
      if (!map[h.productName]) map[h.productName] = { name: h.productName, entries: [], currentPrice: 0, change: 0 };
      map[h.productName].entries.push(h);
    });
    Object.values(map).forEach(p => {
      p.entries.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      const first = p.entries[p.entries.length - 1];
      const last = p.entries[0];
      p.currentPrice = last.newPrice;
      p.change = first ? ((last.newPrice - first.oldPrice) / (first.oldPrice || 1)) * 100 : 0;
    });
    return Object.values(map).sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  }, [history]);

  const selectedProduct = (products as any[]).find(p => p.id.toString() === selectedProductId);

  return (
    <DashboardLayout>
      <div className="space-y-6 pb-32">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <Tag className="w-8 h-8 text-pink-400" /> Histórico de Preços
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Rastreie mudanças de preços e atualize valores</p>
          </div>
          <Button onClick={() => setOpen(true)} className="bg-pink-600 hover:bg-pink-700">
            <Plus className="w-4 h-4 mr-2" /> Atualizar Preço
          </Button>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Atualizações", value: (history as any[]).length, color: "text-pink-400" },
            { label: "Produtos com Histórico", value: byProduct.length, color: "text-blue-400" },
            { label: "Maior Alta", value: byProduct.filter(p => p.change > 0)[0] ? `+${byProduct.filter(p => p.change > 0)[0].change.toFixed(1)}%` : "–", color: "text-emerald-400" },
          ].map(k => (
            <Card key={k.label} className="bg-black/20 border-white/5">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{k.label}</p>
                <p className={cn("text-xl font-bold", k.color)}>{k.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="space-y-2">
          <h2 className="font-semibold">Produtos cadastrados</h2>
          {(products as any[]).filter(p => !search || p.name.toLowerCase().includes(search.toLowerCase())).map(p => (
            <div key={p.id} className="flex flex-wrap justify-between items-center gap-3 rounded-xl border border-white/10 p-3">
              <div className="min-w-0"><p className="break-words font-medium">{p.name}</p>
                <p className="text-sm text-muted-foreground">Compra: {formatCurrency(Number(p.costPrice))} · Venda: {formatCurrency(Number(p.price))}</p></div>
              <Button variant="outline" onClick={() => { setSelectedProductId(String(p.id)); setNewPrice(""); setNewCost(""); setReason(""); setOpen(true); }}>Atualizar Preço</Button>
            </div>
          ))}
        </div>
        <div className="grid lg:grid-cols-2 gap-4">
          {/* By product summary */}
          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-4">
              <h2 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-pink-400" /> Por Produto
              </h2>
              {byProduct.length === 0 ? (
                <div className="py-8 text-center text-muted-foreground">
                  <History className="w-10 h-10 mx-auto mb-2 opacity-20" />
                  <p>Nenhum histórico de preços ainda.</p>
                  <p className="text-xs mt-1">Use "Atualizar Preço" para registrar mudanças.</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-[50vh] overflow-y-auto">
                  {byProduct.map(p => (
                    <div key={p.name} className="flex items-center gap-3 p-2 rounded-lg hover:bg-white/3">
                      <div className="flex-1 min-w-0">
                        <p className="text-white text-sm font-medium truncate">{p.name}</p>
                        <p className="text-xs text-muted-foreground">{p.entries.length} atualização(ões)</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-white font-bold text-sm">{formatCurrency(p.currentPrice)}</p>
                        <p className={cn("text-xs flex items-center gap-0.5 justify-end", p.change > 0 ? "text-emerald-400" : p.change < 0 ? "text-red-400" : "text-muted-foreground")}>
                          {p.change > 0 ? <TrendingUp className="w-3 h-3" /> : p.change < 0 ? <TrendingDown className="w-3 h-3" /> : null}
                          {p.change > 0 ? "+" : ""}{p.change.toFixed(1)}%
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Timeline */}
          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-4">
              <div className="flex items-center gap-3 mb-3">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <History className="w-4 h-4 text-blue-400" /> Timeline de Atualizações
                </h2>
                <div className="relative flex-1">
                  <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-muted-foreground" />
                  <Input value={search} onChange={e => setSearch(e.target.value)}
                    placeholder="Filtrar produto..." className="bg-black/30 border-white/10 text-white pl-7 h-6 text-xs" />
                </div>
              </div>
              {filteredHistory.length === 0 ? (
                <p className="text-muted-foreground text-sm text-center py-8">Nenhuma alteração registrada.</p>
              ) : (
                <div className="space-y-2 max-h-[50vh] overflow-y-auto">
                  {[...filteredHistory].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).map(h => {
                    const diff = h.newPrice - h.oldPrice;
                    const pct = h.oldPrice > 0 ? (diff / h.oldPrice) * 100 : 0;
                    return (
                      <div key={h.id} className={cn("flex items-start gap-3 p-2 rounded-lg border",
                        diff > 0 ? "border-emerald-500/20 bg-emerald-500/5" : "border-red-500/20 bg-red-500/5")}>
                        <div className={cn("mt-1 w-2 h-2 rounded-full shrink-0", diff > 0 ? "bg-emerald-400" : "bg-red-400")} />
                        <div className="flex-1 min-w-0">
                          <p className="text-white text-xs font-medium truncate">{h.productName}</p>
                          {h.reason && <p className="text-xs text-muted-foreground italic">{h.reason}</p>}
                          {h.oldCost != null && <p className="text-xs text-muted-foreground">Compra: {formatCurrency(h.oldCost)} → {formatCurrency(h.newCost ?? h.oldCost)}</p>}
                          <p className="text-xs text-muted-foreground">{new Date(h.createdAt).toLocaleDateString("pt-BR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
                        </div>
                        <div className="text-right shrink-0 text-xs">
                          <p className="text-muted-foreground line-through">{formatCurrency(h.oldPrice)}</p>
                          <p className="text-white font-bold">{formatCurrency(h.newPrice)}</p>
                          <p className={cn(diff > 0 ? "text-emerald-400" : "text-red-400")}>
                            {diff > 0 ? "+" : ""}{pct.toFixed(1)}%
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Update price dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bg-zinc-900 border-white/10">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <Tag className="w-5 h-5 text-pink-400" /> Atualizar Preço de Produto
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Produto *</label>
              <select value={selectedProductId} onChange={e => setSelectedProductId(e.target.value)}
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                <option value="">Selecionar produto...</option>
                {(products as any[]).map(p => (
                  <option key={p.id} value={p.id}>{p.name} — Atual: {formatCurrency(parseFloat(p.price))}</option>
                ))}
              </select>
            </div>
            {selectedProduct && (
              <div className="p-3 bg-white/5 rounded-lg border border-white/10">
                <p className="text-xs text-muted-foreground">Preço atual</p>
                <p className="text-xl font-bold text-white">{formatCurrency(parseFloat(selectedProduct.price))}</p>
              </div>
            )}
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Novo preço de compra (R$) — deixe vazio para manter</label>
              <Input type="number" min="0" step="0.01" value={newCost} onChange={e => setNewCost(e.target.value)} placeholder="Manter custo atual" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Novo preço de venda (R$) — opcional</label>
              <Input type="number" value={newPrice} onChange={e => setNewPrice(e.target.value)}
                placeholder="0,00" className="bg-black/30 border-white/10 text-white" />
            </div>
            {selectedProduct && newPrice && (
              <div className="p-2 bg-white/5 rounded-lg text-xs">
                <span className="text-muted-foreground">Variação: </span>
                <span className={cn("font-bold", parseFloat(newPrice) > parseFloat(selectedProduct.price) ? "text-emerald-400" : "text-red-400")}>
                  {((parseFloat(newPrice) - parseFloat(selectedProduct.price)) / parseFloat(selectedProduct.price) * 100).toFixed(2)}%
                </span>
              </div>
            )}
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Motivo (opcional)</label>
              <Input value={reason} onChange={e => setReason(e.target.value)}
                placeholder="ex: Aumento de custo, promoção, reajuste..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => { setOpen(false); }}>Cancelar</Button>
              <Button className="flex-1 bg-pink-600 hover:bg-pink-700"
                disabled={!selectedProductId || (newPrice === "" && newCost === "") || update.isPending}
                onClick={() => update.mutate({ productId: parseInt(selectedProductId), price: newPrice === "" ? undefined : Number(newPrice), cost: newCost === "" ? undefined : Number(newCost), reason })}>
                Atualizar Preço
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
