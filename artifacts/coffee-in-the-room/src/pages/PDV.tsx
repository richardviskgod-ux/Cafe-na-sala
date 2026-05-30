import { useState, useMemo, useRef } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useListProducts } from "@workspace/api-client-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ShoppingCart, Plus, Minus, Trash2, Search, CreditCard, Banknote, Smartphone, Printer, X, Check } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string) {
  const r = await fetch(`${BASE}${path}`, { credentials: "include" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}
async function apiPost(path: string, body: unknown) {
  const r = await fetch(`${BASE}${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface CartItem { productId: number; name: string; price: number; quantity: number; stock?: number; }
const PAYMENT_METHODS = [
  { key: "dinheiro", label: "Dinheiro", icon: Banknote },
  { key: "credito", label: "Crédito", icon: CreditCard },
  { key: "debito", label: "Débito", icon: CreditCard },
  { key: "pix", label: "PIX", icon: Smartphone },
];

export default function PDV() {
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [payMethod, setPayMethod] = useState("dinheiro");
  const [cashReceived, setCashReceived] = useState("");
  const [clientId, setClientId] = useState<number | null>(null);
  const [clientName, setClientName] = useState("");
  const [sellerId, setSellerId] = useState<number | null>(null);
  const [success, setSuccess] = useState(false);
  const [discount, setDiscount] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: products = [] } = useListProducts();
  const { data: clients = [] } = useQuery<any[]>({ queryKey: ["clients"], queryFn: () => apiFetch("/api/clients") });
  const { data: sellers = [] } = useQuery<any[]>({ queryKey: ["sellers"], queryFn: () => apiFetch("/api/sellers") });
  const { data: settings } = useQuery<any>({ queryKey: ["settings"], queryFn: () => apiFetch("/api/settings"), retry: false });

  const [isSaving, setIsSaving] = useState(false);

  const filteredProducts = useMemo(() => (products as any[]).filter(p =>
    !search || p.name.toLowerCase().includes(search.toLowerCase()) || (p.code || "").toLowerCase().includes(search.toLowerCase())
  ).slice(0, 30), [products, search]);

  const subtotal = cart.reduce((a, i) => a + i.price * i.quantity, 0);
  const discountAmt = parseFloat(discount) || 0;
  const total = Math.max(0, subtotal - discountAmt);
  const change = payMethod === "dinheiro" && cashReceived ? Math.max(0, parseFloat(cashReceived) - total) : 0;

  function addToCart(product: any) {
    setCart(prev => {
      const existing = prev.find(i => i.productId === product.id);
      if (existing) return prev.map(i => i.productId === product.id ? { ...i, quantity: i.quantity + 1 } : i);
      return [...prev, { productId: product.id, name: product.name, price: parseFloat(product.price), quantity: 1, stock: product.stock }];
    });
    setSearch("");
    searchRef.current?.focus();
  }

  function updateQty(id: number, delta: number) {
    setCart(prev => prev.map(i => i.productId === id ? { ...i, quantity: Math.max(1, i.quantity + delta) } : i).filter(i => i.quantity > 0));
  }

  function removeItem(id: number) { setCart(prev => prev.filter(i => i.productId !== id)); }
  function clearCart() { setCart([]); setClientId(null); setClientName(""); setSellerId(null); setDiscount(""); setCashReceived(""); }

  async function finalizeSale() {
    if (cart.length === 0) { toast({ title: "Carrinho vazio!", variant: "destructive" }); return; }
    setIsSaving(true);
    try {
      for (const item of cart) {
        await apiPost("/api/sales", {
          productName: item.name,
          quantity: item.quantity,
          clientName: clientName || "Avulso",
          paymentMethod: payMethod,
          installments: 1,
        });
      }
      queryClient.invalidateQueries({ queryKey: ["/api/sales"] });
      queryClient.invalidateQueries({ queryKey: ["/api/cashflow"] });
      setSuccess(true);
      setTimeout(() => { setSuccess(false); clearCart(); }, 2500);
    } catch (e: any) {
      toast({ title: "Erro ao finalizar venda", description: e.message, variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  }

  function printReceipt() {
    const company = settings?.companyName || "Minha Empresa";
    const w = window.open("", "_blank", "width=380,height=600");
    if (!w) return;
    const rows = cart.map(i => `<div style="display:flex;justify-content:space-between;margin:4px 0;">
      <span>${i.name} x${i.quantity}</span><span>R$ ${(i.price * i.quantity).toFixed(2)}</span></div>`).join("");
    w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"/><style>
*{margin:0;padding:0;box-sizing:border-box;}body{font-family:'Courier New',monospace;font-size:12px;padding:16px;max-width:320px;}
.center{text-align:center;}.bold{font-weight:700;}.line{border-top:1px dashed;margin:8px 0;}
</style></head><body>
<div class="center bold">${company}</div>
<div class="line"></div>
<div class="center bold">CUPOM NÃO FISCAL</div>
<div class="line"></div>
${clientName ? `<p>Cliente: ${clientName}</p>` : ""}
${rows}
<div class="line"></div>
${discountAmt > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Subtotal</span><span>R$ ${subtotal.toFixed(2)}</span></div><div style="display:flex;justify-content:space-between;"><span>Desconto</span><span>-R$ ${discountAmt.toFixed(2)}</span></div>` : ""}
<div style="display:flex;justify-content:space-between;" class="bold"><span>TOTAL</span><span>R$ ${total.toFixed(2)}</span></div>
<div style="display:flex;justify-content:space-between;"><span>Forma Pagto:</span><span>${PAYMENT_METHODS.find(p => p.key === payMethod)?.label}</span></div>
${change > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Troco:</span><span>R$ ${change.toFixed(2)}</span></div>` : ""}
<div class="line"></div>
<div class="center">${settings?.receiptFooter || "Obrigado pela preferência!"}</div>
<script>window.print();window.close();</script>
</body></html>`);
    w.document.close();
  }

  return (
    <DashboardLayout>
      <div className="h-[calc(100vh-5rem)] flex gap-4 overflow-hidden">
        {/* Products panel */}
        <div className="flex-1 flex flex-col min-w-0 space-y-3">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-display font-bold text-white flex items-center gap-2">
              <ShoppingCart className="w-7 h-7 text-emerald-400" /> PDV
            </h1>
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input ref={searchRef} value={search} onChange={e => setSearch(e.target.value)}
                placeholder="Buscar produto por nome ou código..." className="bg-black/30 border-white/10 text-white pl-9"
                autoFocus />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2">
              {filteredProducts.map(p => {
                const inCart = cart.find(i => i.productId === p.id);
                return (
                  <button key={p.id} onClick={() => addToCart(p)}
                    className={cn("p-3 rounded-xl border text-left transition-all hover:scale-[1.02] active:scale-[0.98]",
                      inCart ? "border-emerald-500/40 bg-emerald-500/10" : "border-white/5 bg-black/20 hover:border-white/10")}>
                    <p className="text-xs text-white font-medium leading-tight line-clamp-2 mb-1">{p.name}</p>
                    <p className="text-sm font-bold text-emerald-400">{formatCurrency(parseFloat(p.price))}</p>
                    {p.stock !== undefined && <p className="text-xs text-muted-foreground">Estoque: {p.stock}</p>}
                    {inCart && <p className="text-xs text-emerald-400 font-bold mt-1">No carrinho: {inCart.quantity}</p>}
                  </button>
                );
              })}
              {filteredProducts.length === 0 && (
                <div className="col-span-full py-12 text-center text-muted-foreground">
                  <Search className="w-10 h-10 mx-auto mb-2 opacity-20" />
                  <p>Nenhum produto encontrado.</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Cart panel */}
        <div className="w-80 shrink-0 flex flex-col gap-3">
          {/* Client & Seller */}
          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-3 space-y-2">
              <select value={clientId || ""} onChange={e => { const id = parseInt(e.target.value); const c = (clients as any[]).find(x => x.id === id); setClientId(id || null); setClientName(c?.name || ""); }}
                className="w-full bg-black/30 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white">
                <option value="">Cliente (opcional)</option>
                {(clients as any[]).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select value={sellerId || ""} onChange={e => setSellerId(parseInt(e.target.value) || null)}
                className="w-full bg-black/30 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white">
                <option value="">Vendedor (opcional)</option>
                {(sellers as any[]).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </CardContent>
          </Card>

          {/* Cart items */}
          <Card className="bg-black/20 border-white/5 flex-1 flex flex-col min-h-0">
            <CardContent className="p-3 flex flex-col h-full">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold text-white">Carrinho ({cart.length} item(s))</p>
                {cart.length > 0 && (
                  <Button size="sm" variant="ghost" className="h-6 text-xs text-muted-foreground hover:text-red-400 px-2" onClick={clearCart}>
                    <X className="w-3 h-3 mr-1" /> Limpar
                  </Button>
                )}
              </div>
              <div className="flex-1 overflow-y-auto space-y-1.5 min-h-0">
                {cart.length === 0 ? (
                  <div className="py-6 text-center text-muted-foreground">
                    <ShoppingCart className="w-8 h-8 mx-auto mb-1 opacity-20" />
                    <p className="text-xs">Selecione produtos ao lado</p>
                  </div>
                ) : (
                  cart.map(item => (
                    <div key={item.productId} className="flex items-center gap-2 p-2 bg-white/3 rounded-lg">
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-white font-medium truncate">{item.name}</p>
                        <p className="text-xs text-emerald-400">{formatCurrency(item.price)}</p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button size="icon" variant="ghost" className="h-5 w-5 hover:bg-white/10" onClick={() => updateQty(item.productId, -1)}>
                          <Minus className="w-2.5 h-2.5" />
                        </Button>
                        <span className="text-xs text-white w-5 text-center">{item.quantity}</span>
                        <Button size="icon" variant="ghost" className="h-5 w-5 hover:bg-white/10" onClick={() => updateQty(item.productId, 1)}>
                          <Plus className="w-2.5 h-2.5" />
                        </Button>
                      </div>
                      <p className="text-xs font-bold text-white w-14 text-right shrink-0">{formatCurrency(item.price * item.quantity)}</p>
                      <Button size="icon" variant="ghost" className="h-5 w-5 text-muted-foreground hover:text-red-400 shrink-0" onClick={() => removeItem(item.productId)}>
                        <Trash2 className="w-2.5 h-2.5" />
                      </Button>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          {/* Payment */}
          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-3 space-y-2">
              {/* Discount */}
              <div className="flex gap-2 items-center">
                <label className="text-xs text-muted-foreground shrink-0">Desconto R$</label>
                <Input type="number" value={discount} onChange={e => setDiscount(e.target.value)}
                  placeholder="0,00" className="bg-black/30 border-white/10 text-white h-7 text-xs" />
              </div>

              {/* Total */}
              <div className="flex justify-between items-center py-1 border-t border-white/10">
                {discountAmt > 0 && <div className="flex justify-between text-xs w-full text-muted-foreground mb-1">
                  <span>Subtotal:</span><span>{formatCurrency(subtotal)}</span>
                </div>}
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Total</span>
                <span className="text-xl font-bold text-emerald-400">{formatCurrency(total)}</span>
              </div>

              {/* Payment methods */}
              <div className="grid grid-cols-2 gap-1.5">
                {PAYMENT_METHODS.map(pm => (
                  <button key={pm.key} onClick={() => setPayMethod(pm.key)}
                    className={cn("flex items-center gap-1.5 p-2 rounded-lg text-xs border transition-all",
                      payMethod === pm.key ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-400" : "border-white/5 bg-white/3 text-muted-foreground hover:border-white/10")}>
                    <pm.icon className="w-3.5 h-3.5 shrink-0" />
                    {pm.label}
                  </button>
                ))}
              </div>

              {/* Cash change */}
              {payMethod === "dinheiro" && (
                <div className="flex gap-2 items-center">
                  <label className="text-xs text-muted-foreground shrink-0">Recebido R$</label>
                  <Input type="number" value={cashReceived} onChange={e => setCashReceived(e.target.value)}
                    placeholder={total.toFixed(2)} className="bg-black/30 border-white/10 text-white h-7 text-xs" />
                  {change > 0 && <span className="text-xs text-emerald-400 shrink-0">Troco: {formatCurrency(change)}</span>}
                </div>
              )}

              {/* Buttons */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <Button variant="outline" className="border-white/10 text-muted-foreground text-xs" onClick={printReceipt} disabled={cart.length === 0}>
                  <Printer className="w-3.5 h-3.5 mr-1" /> Imprimir
                </Button>
                <Button className={cn("text-xs font-bold", success ? "bg-emerald-600" : "bg-emerald-600 hover:bg-emerald-700")}
                  disabled={cart.length === 0 || isSaving || success} onClick={finalizeSale}>
                  {success ? <><Check className="w-3.5 h-3.5 mr-1" /> Venda OK!</> : isSaving ? "Processando..." : "Finalizar Venda"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}
