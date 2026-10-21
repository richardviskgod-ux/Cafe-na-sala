import { customFetch } from "@workspace/api-client-react";
import { useState } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useListProducts } from "@workspace/api-client-react";
import { ShoppingCart, Plus, Minus, Trash2, Package, CheckCircle, Loader2, ShoppingBag } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

interface CartItem {
  id: number;
  name: string;
  price: number;
  qty: number;
  stock: number;
}

export default function Loja() {
  const { data: products = [], isLoading } = useListProducts();
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [done, setDone] = useState(false);
  const { toast } = useToast();

  const addToCart = (p: any) => {
    setCart(prev => {
      const exists = prev.find(c => c.id === p.id);
      if (exists) {
        if (exists.qty >= exists.stock) { toast({ title: "Estoque insuficiente", variant: "destructive" }); return prev; }
        return prev.map(c => c.id === p.id ? { ...c, qty: c.qty + 1 } : c);
      }
      return [...prev, { id: p.id, name: p.name, price: parseFloat(p.price), qty: 1, stock: p.stock }];
    });
  };

  const updateQty = (id: number, delta: number) => {
    setCart(prev => prev.map(c => c.id === id ? { ...c, qty: Math.max(1, Math.min(c.stock, c.qty + delta)) } : c));
  };

  const removeFromCart = (id: number) => setCart(prev => prev.filter(c => c.id !== id));

  const total = cart.reduce((s, c) => s + c.price * c.qty, 0);
  const totalItems = cart.reduce((s, c) => s + c.qty, 0);

  const finalize = async () => {
    if (cart.length === 0) return;
    setFinishing(true);
    try {
      for (const item of cart) {
        await customFetch(`${BASE}/api/sales`, { ...({
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productId: item.id,
            quantity: item.qty,
            totalPrice: (item.price * item.qty).toFixed(2),
            source: "loja_interna",
          }),
        }), responseType: "response" });
      }
      setDone(true);
      setCart([]);
      setCartOpen(false);
      toast({ title: "Compra realizada!", description: "Venda registrada no sistema com sucesso." });
      setTimeout(() => setDone(false), 3000);
    } catch {
      toast({ title: "Erro ao finalizar compra", variant: "destructive" });
    } finally {
      setFinishing(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-600 to-purple-500 flex items-center justify-center shadow-lg shadow-violet-500/20">
              <ShoppingBag className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-display font-bold text-white">Loja Interna</h1>
              <p className="text-muted-foreground text-sm">Selecione produtos e finalize a venda diretamente</p>
            </div>
          </div>

          {/* Cart button */}
          <button
            onClick={() => setCartOpen(v => !v)}
            className={cn(
              "relative flex items-center gap-2 px-4 py-2.5 rounded-xl border transition-all font-medium text-sm",
              cart.length > 0
                ? "border-primary/50 bg-primary/15 text-primary"
                : "border-white/10 bg-white/5 text-muted-foreground hover:bg-white/10"
            )}
          >
            <ShoppingCart className="w-4 h-4" />
            Carrinho
            {totalItems > 0 && (
              <span className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-primary text-white text-[10px] font-bold flex items-center justify-center">
                {totalItems}
              </span>
            )}
          </button>
        </div>

        {done && (
          <div className="flex items-center gap-3 bg-emerald-500/15 border border-emerald-500/30 rounded-2xl px-4 py-3 text-emerald-400">
            <CheckCircle className="w-5 h-5 shrink-0" />
            <p className="text-sm font-medium">Compra finalizada e venda registrada no sistema!</p>
          </div>
        )}

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Products grid */}
          <div className={cn("space-y-4", cartOpen ? "lg:col-span-2" : "lg:col-span-3")}>
            {isLoading ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
              </div>
            ) : (products as any[]).length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 gap-3 text-center">
                <Package className="w-12 h-12 text-muted-foreground/30" />
                <p className="text-muted-foreground">Nenhum produto cadastrado ainda.</p>
                <p className="text-xs text-muted-foreground/60">Cadastre produtos em Produtos para vê-los aqui.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
                {(products as any[]).map((p: any) => {
                  const inCart = cart.find(c => c.id === p.id);
                  const outOfStock = p.stock <= 0;
                  return (
                    <div key={p.id} className={cn(
                      "rounded-2xl border p-4 space-y-3 transition-all",
                      outOfStock ? "border-white/5 bg-white/2 opacity-50" : "border-white/10 bg-white/5 hover:bg-white/8 hover:border-white/20"
                    )}>
                      <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center">
                        <Package className="w-5 h-5 text-primary/70" />
                      </div>
                      <div className="space-y-0.5">
                        <p className="text-sm font-semibold text-white leading-tight line-clamp-2">{p.name}</p>
                        <p className="text-base font-bold text-primary">{formatCurrency(parseFloat(p.price))}</p>
                        <p className="text-[11px] text-muted-foreground">{p.stock} em estoque</p>
                      </div>
                      <Button
                        size="sm"
                        className="w-full h-8 text-xs"
                        disabled={outOfStock}
                        variant={inCart ? "default" : "outline"}
                        onClick={() => addToCart(p)}
                      >
                        {outOfStock ? "Sem estoque" : inCart ? `No carrinho (${inCart.qty})` : "Adicionar"}
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Cart panel */}
          {cartOpen && (
            <div className="lg:col-span-1">
              <div className="rounded-2xl border border-white/10 bg-white/5 overflow-hidden sticky top-0">
                <div className="px-4 py-3 border-b border-white/10 bg-white/3 flex items-center justify-between">
                  <p className="font-semibold text-white text-sm">Carrinho</p>
                  <span className="text-xs text-muted-foreground">{totalItems} item{totalItems !== 1 ? "s" : ""}</span>
                </div>

                {cart.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 py-10 text-center px-4">
                    <ShoppingCart className="w-8 h-8 text-muted-foreground/30" />
                    <p className="text-sm text-muted-foreground">Carrinho vazio</p>
                  </div>
                ) : (
                  <div className="p-3 space-y-2 max-h-[400px] overflow-y-auto">
                    {cart.map(item => (
                      <div key={item.id} className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-medium text-white leading-tight flex-1">{item.name}</p>
                          <button onClick={() => removeFromCart(item.id)} className="text-muted-foreground hover:text-destructive transition-colors shrink-0">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <button onClick={() => updateQty(item.id, -1)} className="w-6 h-6 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors">
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="text-sm font-bold text-white w-5 text-center">{item.qty}</span>
                            <button onClick={() => updateQty(item.id, 1)} className="w-6 h-6 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors">
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                          <span className="text-sm font-bold text-primary">{formatCurrency(item.price * item.qty)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {cart.length > 0 && (
                  <div className="p-3 border-t border-white/10 space-y-3">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-sm text-muted-foreground">Total</span>
                      <span className="text-lg font-bold text-white">{formatCurrency(total)}</span>
                    </div>
                    <Button onClick={finalize} disabled={finishing} className="w-full gap-2">
                      {finishing ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                      {finishing ? "Finalizando..." : "Finalizar Compra"}
                    </Button>
                    <p className="text-[10px] text-muted-foreground/50 text-center">
                      A venda será registrada automaticamente no sistema
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
