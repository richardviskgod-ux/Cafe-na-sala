import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useListProducts } from "@workspace/api-client-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Package, ArrowUpCircle, ArrowDownCircle, Clock,
  AlertTriangle, Search, Filter, TrendingDown,
} from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Movement {
  id: number;
  productId: number;
  productName: string;
  type: string;
  quantity: number;
  previousStock: number;
  newStock: number;
  note: string | null;
  createdAt: string;
}

const emptyForm = { productId: "", type: "in", quantity: "", costPrice: "", note: "" };

export default function Estoque() {
  const [openMove, setOpenMove] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "low" | "out">("all");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: products = [] } = useListProducts();
  const { data: movements = [] } = useQuery<Movement[]>({
    queryKey: ["stock-movements"],
    queryFn: () => apiFetch("/api/stock-movements?limit=30"),
  });

  const addMovement = useMutation({
    mutationFn: (data: any) => apiFetch("/api/stock-movements", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["stock-movements"] });
      queryClient.invalidateQueries({ queryKey: ["products"] });
      setForm(emptyForm);
      setOpenMove(false);
      toast({ title: "Movimentação registrada!", description: "Estoque atualizado com sucesso." });
    },
    onError: (e: any) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const filtered = useMemo(() => {
    let list = products as any[];
    if (search) list = list.filter((p: any) => p.name.toLowerCase().includes(search.toLowerCase()) || (p.sku || "").toLowerCase().includes(search.toLowerCase()));
    if (filter === "out") list = list.filter((p: any) => p.stock === 0);
    if (filter === "low") list = list.filter((p: any) => p.minStock > 0 && p.stock > 0 && p.stock <= p.minStock);
    return list;
  }, [products, search, filter]);

  const stats = useMemo(() => {
    const all = products as any[];
    return {
      total: all.length,
      out: all.filter(p => p.stock === 0).length,
      low: all.filter(p => p.minStock > 0 && p.stock > 0 && p.stock <= p.minStock).length,
      value: all.reduce((acc: number, p: any) => acc + p.stock * (parseFloat(p.costPrice) || 0), 0),
    };
  }, [products]);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <Package className="w-8 h-8 text-blue-400" /> Estoque
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Controle de estoque com movimentações e histórico</p>
          </div>
          <Button onClick={() => setOpenMove(true)} className="bg-blue-600 hover:bg-blue-700 text-white">
            <ArrowUpCircle className="w-4 h-4 mr-2" /> Entrada / Saída
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Total Produtos", value: stats.total, icon: Package, color: "text-blue-400", bg: "bg-blue-400/10 border-blue-400/20" },
            { label: "Sem Estoque", value: stats.out, icon: AlertTriangle, color: "text-red-400", bg: "bg-red-400/10 border-red-400/20" },
            { label: "Estoque Baixo", value: stats.low, icon: TrendingDown, color: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/20" },
            { label: "Valor em Estoque", value: formatCurrency(stats.value), icon: Package, color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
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

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Product list */}
          <div className="lg:col-span-2 space-y-3">
            {/* Filters */}
            <div className="flex gap-2 flex-wrap">
              <div className="relative flex-1 min-w-40">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input value={search} onChange={e => setSearch(e.target.value)}
                  placeholder="Buscar produto..." className="pl-9 bg-black/30 border-white/10 text-white h-9" />
              </div>
              {(["all", "low", "out"] as const).map(f => (
                <Button key={f} size="sm" variant={filter === f ? "default" : "outline"}
                  className={filter !== f ? "border-white/10 text-muted-foreground h-9" : "h-9"}
                  onClick={() => setFilter(f)}>
                  {f === "all" ? "Todos" : f === "low" ? "Estoque Baixo" : "Sem Estoque"}
                </Button>
              ))}
            </div>

            {/* Products */}
            <div className="space-y-2">
              {filtered.length === 0 && (
                <div className="py-12 text-center text-muted-foreground border border-dashed border-white/10 rounded-2xl">
                  Nenhum produto encontrado.
                </div>
              )}
              {filtered.map((p: any) => {
                const isOut = p.stock === 0;
                const isLow = p.minStock > 0 && p.stock > 0 && p.stock <= p.minStock;
                const pct = p.minStock > 0 ? Math.min(100, (p.stock / Math.max(p.minStock * 2, p.stock)) * 100) : null;
                return (
                  <Card key={p.id} className={cn("border", isOut ? "bg-red-400/5 border-red-400/20" : isLow ? "bg-orange-400/5 border-orange-400/20" : "bg-black/20 border-white/5")}>
                    <CardContent className="p-3">
                      <div className="flex items-center gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm text-white font-medium truncate">{p.name}</p>
                            {isOut && <span className="text-[10px] font-bold text-red-400 bg-red-400/10 px-1.5 py-0.5 rounded-full shrink-0">SEM ESTOQUE</span>}
                            {isLow && <span className="text-[10px] font-bold text-orange-400 bg-orange-400/10 px-1.5 py-0.5 rounded-full shrink-0">BAIXO</span>}
                          </div>
                          {p.sku && <p className="text-xs text-muted-foreground">SKU: {p.sku}</p>}
                          {p.category && <p className="text-xs text-muted-foreground">{p.category}</p>}
                          {pct !== null && (
                            <div className="h-1 bg-white/10 rounded-full overflow-hidden mt-1.5 max-w-32">
                              <div className={cn("h-full rounded-full", isOut ? "bg-red-500" : isLow ? "bg-orange-500" : "bg-emerald-500")}
                                style={{ width: `${pct}%` }} />
                            </div>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <p className={cn("text-lg font-bold", isOut ? "text-red-400" : isLow ? "text-orange-400" : "text-white")}>
                            {p.stock}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {p.minStock > 0 ? `mín: ${p.minStock}` : "sem mínimo"}
                          </p>
                          {parseFloat(p.costPrice || "0") > 0 && (
                            <p className="text-xs text-emerald-400">{formatCurrency(p.costPrice * p.stock)}</p>
                          )}
                        </div>
                        <Button size="sm" variant="outline" className="border-white/10 text-muted-foreground hover:text-white h-7 px-2 shrink-0"
                          onClick={() => { setForm({ ...emptyForm, productId: String(p.id), type: "in" }); setOpenMove(true); }}>
                          <ArrowUpCircle className="w-3 h-3" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>

          {/* Recent movements */}
          <Card className="border-white/10 bg-white/5 h-fit">
            <CardContent className="p-4">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-4">
                <Clock className="w-4 h-4 text-blue-400" /> Últimas Movimentações
              </h2>
              {movements.length === 0 ? (
                <p className="text-muted-foreground text-xs text-center py-6">Nenhuma movimentação registrada.</p>
              ) : (
                <div className="space-y-2">
                  {movements.map(m => (
                    <div key={m.id} className="flex items-start gap-2.5 py-2 border-b border-white/5 last:border-0">
                      {m.type === "in"
                        ? <ArrowUpCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        : <ArrowDownCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-white font-medium truncate">{m.productName}</p>
                        <p className="text-xs text-muted-foreground">
                          {m.type === "in" ? "+" : "-"}{m.quantity} un · {m.previousStock}→{m.newStock}
                        </p>
                        {m.note && <p className="text-xs text-muted-foreground italic truncate">{m.note}</p>}
                      </div>
                      <p className="text-[10px] text-muted-foreground shrink-0">{new Date(m.createdAt).toLocaleDateString("pt-BR")}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Add movement dialog */}
      <Dialog open={openMove} onOpenChange={setOpenMove}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <Package className="w-5 h-5 text-blue-400" /> Movimentação de Estoque
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Produto</label>
              <select value={form.productId} onChange={e => setForm(f => ({ ...f, productId: e.target.value }))}
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                <option value="">Selecione um produto...</option>
                {(products as any[]).map((p: any) => (
                  <option key={p.id} value={p.id}>{p.name} (estoque atual: {p.stock})</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Tipo</label>
                <select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))}
                  className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  <option value="in">Entrada (+)</option>
                  <option value="out">Saída (-)</option>
                  <option value="adjustment">Ajuste</option>
                  <option value="waste">Quebra/Perda</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Quantidade</label>
                <Input value={form.quantity} onChange={e => setForm(f => ({ ...f, quantity: e.target.value }))}
                  type="number" min="1" placeholder="0" className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            {(form.type === "in") && (
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Custo unitário (opcional)</label>
                <Input value={form.costPrice} onChange={e => setForm(f => ({ ...f, costPrice: e.target.value }))}
                  type="number" step="0.01" placeholder="0,00" className="bg-black/30 border-white/10 text-white" />
              </div>
            )}
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Observação (opcional)</label>
              <Input value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))}
                placeholder="ex: Compra fornecedor, Inventário..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => setOpenMove(false)}>Cancelar</Button>
              <Button className="flex-1 bg-blue-600 hover:bg-blue-700"
                disabled={!form.productId || !form.quantity || addMovement.isPending}
                onClick={() => addMovement.mutate({
                  productId: parseInt(form.productId), type: form.type,
                  quantity: parseInt(form.quantity),
                  costPrice: form.costPrice ? parseFloat(form.costPrice) : undefined,
                  note: form.note || undefined,
                })}>
                {addMovement.isPending ? "Salvando..." : form.type === "in" ? "Registrar Entrada" : "Registrar Saída"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
