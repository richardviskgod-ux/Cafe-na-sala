import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { customFetch, getListProductsQueryKey } from "@workspace/api-client-react";
import {
  Package,
  ArrowDownCircle,
  ArrowUpCircle,
  TrendingUp,
  Pencil,
  Printer,
  Share2,
  History,
  Tag,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { cn, formatCurrency } from "@/lib/utils";
import { BASE, type ProductRow } from "./api";

interface StockMovementRow {
  id: number;
  productId: number;
  productName: string;
  type: "in" | "out";
  quantity: number;
  previousStock: number;
  newStock: number;
  costPrice: number | null;
  note: string | null;
  createdAt: string;
}

interface PriceHistoryRow {
  id: number;
  productId: number;
  productName: string;
  oldPrice: number;
  newPrice: number;
  oldCost: number;
  newCost: number;
  reason: string | null;
  createdAt: string;
}

interface Props {
  product: ProductRow | null;
  onClose: () => void;
  onEdit: (product: ProductRow) => void;
  onPrint: (id: number) => void;
  onShare: (id: number) => void;
}

export function ProductDetailsDrawer({ product, onClose, onEdit, onPrint, onShare }: Props) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState("details");
  const [moveType, setMoveType] = useState<"in" | "out">("in");
  const [moveQty, setMoveQty] = useState("1");
  const [moveNote, setMoveNote] = useState("");

  const [newPrice, setNewPrice] = useState("");
  const [newCost, setNewCost] = useState("");
  const [priceReason, setPriceReason] = useState("");

  useEffect(() => {
    if (!product) return;
    setTab("details");
    setMoveType("in");
    setMoveQty("1");
    setMoveNote("");
    setNewPrice(String(product.price ?? 0));
    setNewCost(String(product.costPrice ?? 0));
    setPriceReason("");
  }, [product?.id]);

  const { data: movements = [], isLoading: loadingMoves } = useQuery<StockMovementRow[]>({
    queryKey: ["stock-movements", product?.id],
    enabled: !!product,
    queryFn: () => customFetch(`${BASE}/api/stock-movements?productId=${product!.id}&limit=50`),
  });

  const { data: allPriceHistory = [], isLoading: loadingPrices } = useQuery<PriceHistoryRow[]>({
    queryKey: ["price-history"],
    enabled: !!product,
    queryFn: () => customFetch(`${BASE}/api/price-history`),
  });

  const priceHistory = product
    ? allPriceHistory.filter((item) => item.productId === product.id)
    : [];

  const moveMutation = useMutation({
    mutationFn: () =>
      customFetch(`${BASE}/api/stock-movements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product!.id,
          type: moveType,
          quantity: Number(moveQty),
          note: moveNote.trim() || undefined,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
      queryClient.invalidateQueries({ queryKey: ["stock-movements", product?.id] });
      queryClient.invalidateQueries({ queryKey: ["stock-report"] });
      setMoveQty("1");
      setMoveNote("");
      toast({ title: moveType === "in" ? "Entrada registrada!" : "Saída registrada!" });
    },
    onError: (err: unknown) => {
      toast({
        title: err instanceof Error ? err.message : "Erro ao registrar movimentação.",
        variant: "destructive",
      });
    },
  });

  const priceMutation = useMutation({
    mutationFn: () =>
      customFetch(`${BASE}/api/products/${product!.id}/price`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          newPrice: Number(newPrice),
          newCost: Number(newCost),
          reason: priceReason.trim() || undefined,
          expectedPrice: Number(product!.price),
          expectedCost: Number(product!.costPrice ?? 0),
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
      queryClient.invalidateQueries({ queryKey: ["price-history"] });
      queryClient.invalidateQueries({ queryKey: ["stock-report"] });
      setPriceReason("");
      toast({ title: "Preços atualizados e registrados no histórico!" });
    },
    onError: (err: unknown) => {
      toast({
        title: err instanceof Error ? err.message : "Erro ao atualizar preços.",
        variant: "destructive",
      });
    },
  });

  if (!product) return null;

  const costPrice = Number(product.costPrice ?? 0);
  const salePrice = Number(product.price ?? 0);
  const margin = costPrice > 0 && salePrice > 0 ? ((salePrice - costPrice) / salePrice) * 100 : null;
  const isOut = product.stock === 0;
  const isLow = (product.minStock ?? 0) > 0 && product.stock > 0 && product.stock <= (product.minStock ?? 0);
  const productDescription = (product as ProductRow & { description?: string | null }).description;

  return (
    <Sheet open={!!product} onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-xl bg-[#0f0a1d] border-l border-white/10 text-white overflow-y-auto p-6"
      >
        <SheetHeader className="pb-4 border-b border-white/10 text-left">
          <div className="flex items-start gap-3 pr-6">
            <div className="w-11 h-11 rounded-xl bg-primary/20 border border-primary/30 flex items-center justify-center shrink-0">
              <Package className="w-5 h-5 text-primary" />
            </div>
            <div className="min-w-0 flex-1">
              <SheetTitle className="text-lg font-display font-bold text-white leading-snug">
                {product.name}
              </SheetTitle>
              <SheetDescription className="text-xs text-muted-foreground mt-0.5 flex flex-wrap gap-2">
                {product.category && <span>{product.category}</span>}
                {product.sku && <span className="font-mono">SKU: {product.sku}</span>}
                {product.serialNumber && <span className="font-mono text-violet-300">{product.serialNumber}</span>}
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <Tabs value={tab} onValueChange={setTab} className="mt-5">
          <TabsList className="grid grid-cols-3 w-full bg-white/5 border border-white/10">
            <TabsTrigger value="details" className="text-xs sm:text-sm">Detalhes</TabsTrigger>
            <TabsTrigger value="movements" className="text-xs sm:text-sm">
              Movimentações ({movements.length})
            </TabsTrigger>
            <TabsTrigger value="prices" className="text-xs sm:text-sm">
              Preços ({priceHistory.length})
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: DETAILS */}
          <TabsContent value="details" className="space-y-4 mt-4">
            {product.imageUrl && (
              <div className="rounded-xl overflow-hidden border border-white/10 bg-black/30 max-h-52 flex items-center justify-center">
                <img src={product.imageUrl} alt={product.name} className="w-full h-52 object-cover" />
              </div>
            )}

            {(isOut || isLow) && (
              <div className={cn(
                "flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium",
                isOut
                  ? "bg-red-500/10 border-red-500/30 text-red-300"
                  : "bg-orange-500/10 border-orange-500/30 text-orange-300"
              )}>
                <AlertTriangle className="w-4 h-4 shrink-0" />
                {isOut ? "Produto sem estoque no momento." : "Estoque igual ou abaixo do mínimo configurado."}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                <p className="text-xs text-muted-foreground">Preço de venda</p>
                <p className="text-xl font-display font-bold text-primary mt-0.5">
                  {formatCurrency(salePrice)}
                </p>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                <p className="text-xs text-muted-foreground">Preço de compra</p>
                <p className="text-xl font-display font-bold text-white mt-0.5">
                  {formatCurrency(costPrice)}
                </p>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                <p className="text-xs text-muted-foreground">Estoque disponível</p>
                <p className={cn(
                  "text-xl font-display font-bold mt-0.5",
                  isOut ? "text-red-400" : isLow ? "text-orange-400" : "text-emerald-400"
                )}>
                  {product.stock} un
                </p>
                {(product.minStock ?? 0) > 0 && (
                  <p className="text-[11px] text-muted-foreground">Mínimo: {product.minStock} un</p>
                )}
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                <p className="text-xs text-muted-foreground">Margem estimada</p>
                <p className="text-xl font-display font-bold text-emerald-400 mt-0.5 flex items-center gap-1">
                  <TrendingUp className="w-4 h-4" />
                  {margin !== null ? `${margin.toFixed(1)}%` : "—"}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Em estoque: {formatCurrency(costPrice * product.stock)}
                </p>
              </div>
            </div>

            {productDescription && (
              <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                <p className="text-xs text-muted-foreground mb-1">Descrição</p>
                <p className="text-sm text-white/90 whitespace-pre-wrap">{productDescription}</p>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2 pt-2">
              <Button
                variant="outline"
                className="border-white/15 bg-white/5 hover:bg-primary/20 hover:text-primary"
                onClick={() => onEdit(product)}
              >
                <Pencil className="w-4 h-4 mr-1.5" /> Editar
              </Button>
              <Button
                variant="outline"
                className="border-white/15 bg-white/5 hover:bg-primary/20 hover:text-primary"
                onClick={() => onPrint(product.id)}
              >
                <Printer className="w-4 h-4 mr-1.5" /> Etiqueta
              </Button>
              <Button
                variant="outline"
                className="border-white/15 bg-white/5 hover:bg-primary/20 hover:text-primary"
                onClick={() => onShare(product.id)}
              >
                <Share2 className="w-4 h-4 mr-1.5" /> Enviar
              </Button>
            </div>
          </TabsContent>

          {/* TAB 2: STOCK MOVEMENTS */}
          <TabsContent value="movements" className="space-y-4 mt-4">
            <div className="rounded-xl bg-white/5 border border-white/10 p-4 space-y-3">
              <p className="text-sm font-semibold text-white">Registrar movimentação rápida</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMoveType("in")}
                  className={cn(
                    "flex items-center justify-center gap-2 py-2 px-3 rounded-lg border text-xs font-semibold transition-all",
                    moveType === "in"
                      ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-300"
                      : "bg-white/5 border-white/10 text-muted-foreground hover:text-white"
                  )}
                >
                  <ArrowDownCircle className="w-4 h-4" /> Entrada
                </button>
                <button
                  type="button"
                  onClick={() => setMoveType("out")}
                  className={cn(
                    "flex items-center justify-center gap-2 py-2 px-3 rounded-lg border text-xs font-semibold transition-all",
                    moveType === "out"
                      ? "bg-red-500/20 border-red-500/50 text-red-300"
                      : "bg-white/5 border-white/10 text-muted-foreground hover:text-white"
                  )}
                >
                  <ArrowUpCircle className="w-4 h-4" /> Saída
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <Label className="text-xs text-muted-foreground">Quantidade</Label>
                  <Input
                    type="number"
                    min="1"
                    value={moveQty}
                    onChange={(e) => setMoveQty(e.target.value)}
                    className="mt-1 bg-black/30 border-white/10 text-white"
                  />
                </div>
                <div className="col-span-2">
                  <Label className="text-xs text-muted-foreground">Observação (opcional)</Label>
                  <Input
                    placeholder="Ex: Reposição, perda, ajuste..."
                    value={moveNote}
                    onChange={(e) => setMoveNote(e.target.value)}
                    className="mt-1 bg-black/30 border-white/10 text-white"
                  />
                </div>
              </div>
              <Button
                className="w-full bg-violet-600 hover:bg-violet-500"
                disabled={moveMutation.isPending || !moveQty || Number(moveQty) <= 0}
                onClick={() => moveMutation.mutate()}
              >
                {moveMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Salvar movimentação
              </Button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <History className="w-3.5 h-3.5" /> Histórico recente
              </div>
              {loadingMoves ? (
                <div className="py-6 text-center text-xs text-muted-foreground">Carregando...</div>
              ) : movements.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/10 py-6 text-center text-xs text-muted-foreground">
                  Nenhuma movimentação registrada para este produto.
                </div>
              ) : (
                <div className="space-y-2">
                  {movements.map((m) => {
                    const isEntry = m.newStock >= m.previousStock;
                    return (
                      <div key={m.id} className="rounded-xl bg-white/5 border border-white/10 p-3 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className={cn(
                              "text-[11px] font-bold px-2 py-0.5 rounded-full",
                              isEntry ? "bg-emerald-500/20 text-emerald-300" : "bg-red-500/20 text-red-300"
                            )}>
                              {isEntry ? `+${m.quantity}` : `-${m.quantity}`} un
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {m.previousStock} → {m.newStock} un
                            </span>
                          </div>
                          {m.note && <p className="text-xs text-white/80 mt-1">{m.note}</p>}
                        </div>
                        <span className="text-[11px] text-muted-foreground shrink-0">
                          {new Date(m.createdAt).toLocaleDateString("pt-BR")}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </TabsContent>

          {/* TAB 3: PRICE HISTORY */}
          <TabsContent value="prices" className="space-y-4 mt-4">
            <div className="rounded-xl bg-white/5 border border-white/10 p-4 space-y-3">
              <p className="text-sm font-semibold text-white">Reajustar preços</p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs text-muted-foreground">Preço de compra (R$)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={newCost}
                    onChange={(e) => setNewCost(e.target.value)}
                    className="mt-1 bg-black/30 border-white/10 text-white"
                  />
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Preço de venda (R$)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    className="mt-1 bg-black/30 border-white/10 text-white"
                  />
                </div>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Motivo (opcional)</Label>
                <Input
                  placeholder="Ex: Reajuste de fornecedor, promoção..."
                  value={priceReason}
                  onChange={(e) => setPriceReason(e.target.value)}
                  className="mt-1 bg-black/30 border-white/10 text-white"
                />
              </div>
              <Button
                className="w-full bg-violet-600 hover:bg-violet-500"
                disabled={priceMutation.isPending}
                onClick={() => priceMutation.mutate()}
              >
                {priceMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Atualizar e salvar histórico
              </Button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <Tag className="w-3.5 h-3.5" /> Alterações registradas
              </div>
              {loadingPrices ? (
                <div className="py-6 text-center text-xs text-muted-foreground">Carregando...</div>
              ) : priceHistory.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/10 py-6 text-center text-xs text-muted-foreground">
                  Nenhuma alteração de preço registrada ainda.
                </div>
              ) : (
                <div className="space-y-2">
                  {priceHistory.map((h) => (
                    <div key={h.id} className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-white">
                          Venda: {formatCurrency(h.oldPrice)} → <span className="text-primary">{formatCurrency(h.newPrice)}</span>
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {new Date(h.createdAt).toLocaleDateString("pt-BR")}
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        Compra: {formatCurrency(h.oldCost)} → <span className="text-white/80">{formatCurrency(h.newCost)}</span>
                      </div>
                      {h.reason && <p className="text-xs text-violet-300/90">{h.reason}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}
