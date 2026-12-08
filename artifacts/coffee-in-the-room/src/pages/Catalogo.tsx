import { customFetch } from "@workspace/api-client-react";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ShoppingCart, Plus, Minus, X, ChevronRight, CheckCircle2, Package, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { CoffeeScene } from "@/components/CoffeeScene";
import { Link } from "wouter";
import { ModalPortal } from "@/components/ui/modal-portal";

interface Product {
  id: number;
  name: string;
  price: number;
  stock: number;
}

interface CartItem extends Product {
  qty: number;
}

type Step = "catalog" | "form" | "success";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

async function fetchProducts(): Promise<Product[]> {
  const res = await customFetch(`${BASE}/api/catalog/products`, { responseType: "response" });
  if (!res.ok) return [];
  return res.json();
}

async function submitOrder(payload: object): Promise<boolean> {
  const res = await customFetch(`${BASE}/api/catalog/order`, { ...({
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }), responseType: "response" });
  return res.ok;
}

function formatCurrency(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

interface StoreSettings { companyName?: string; }

export default function Catalogo() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [step, setStep] = useState<Step>("catalog");
  const [showCart, setShowCart] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({ clientName: "", phone: "", device: "", problem: "" });
  const [storeSettings, setStoreSettings] = useState<StoreSettings>({});

  useEffect(() => {
    customFetch(`${BASE}/api/settings`, { responseType: "response" })
      .then(r => r.ok ? r.json() : {})
      .then(d => setStoreSettings(d))
      .catch(() => {});
  }, []);

  const storeName = storeSettings.companyName || "Yuki Sistema";

  if (products === null && !loading) {
    setLoading(true);
    fetchProducts().then(p => { setProducts(p); setLoading(false); });
  }

  const addToCart = (product: Product) => {
    setCart(prev => {
      const existing = prev.find(i => i.id === product.id);
      if (existing) return prev.map(i => i.id === product.id ? { ...i, qty: i.qty + 1 } : i);
      return [...prev, { ...product, qty: 1 }];
    });
  };

  const removeFromCart = (id: number) => {
    setCart(prev => {
      const item = prev.find(i => i.id === id);
      if (!item) return prev;
      if (item.qty === 1) return prev.filter(i => i.id !== id);
      return prev.map(i => i.id === id ? { ...i, qty: i.qty - 1 } : i);
    });
  };

  const getQty = (id: number) => cart.find(i => i.id === id)?.qty ?? 0;
  const totalItems = cart.reduce((s, i) => s + i.qty, 0);
  const totalPrice = cart.reduce((s, i) => s + i.price * i.qty, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const ok = await submitOrder({
      clientName: form.clientName,
      phone: form.phone,
      device: form.device,
      problem: form.problem,
      items: cart.map(i => ({ name: i.name, qty: i.qty })),
      totalPrice,
    });
    setSubmitting(false);
    if (ok) setStep("success");
  };

  return (
    <div className="min-h-screen bg-background relative overflow-hidden">
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-primary/20 rounded-full mix-blend-screen filter blur-[120px] opacity-40 animate-pulse" />
      <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-accent/20 rounded-full mix-blend-screen filter blur-[120px] opacity-40 animate-pulse delay-1000" />

      <AnimatePresence mode="wait">

        {step === "success" && (
          <motion.div
            key="success"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="min-h-screen flex items-center justify-center p-6"
          >
            <div className="text-center space-y-6 max-w-sm">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", delay: 0.2 }}
                className="w-24 h-24 rounded-full bg-green-500/20 flex items-center justify-center mx-auto"
              >
                <CheckCircle2 className="w-12 h-12 text-green-400" />
              </motion.div>
              <h1 className="text-3xl font-bold text-white">Pedido Enviado!</h1>
              <p className="text-white/60">
                Recebemos seu pedido e entraremos em contato em breve.
              </p>
              <Button
                className="w-full h-12"
                onClick={() => { setStep("catalog"); setCart([]); setForm({ clientName: "", phone: "", device: "", problem: "" }); }}
              >
                Fazer Novo Pedido
              </Button>
            </div>
          </motion.div>
        )}

        {step === "form" && (
          <motion.div
            key="form"
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -40 }}
            className="min-h-screen flex flex-col"
          >
            <div className="sticky top-0 z-10 bg-background/80 backdrop-blur-xl border-b border-white/5 px-4 py-4 flex items-center gap-3">
              <button onClick={() => setStep("catalog")} className="text-white/60 hover:text-white transition-colors">
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h1 className="text-lg font-bold text-white">Finalizar Pedido</h1>
            </div>

            <div className="flex-1 p-4 max-w-lg mx-auto w-full space-y-6">
              <Card className="bg-white/5 border-white/10">
                <CardContent className="p-4 space-y-2">
                  <p className="text-xs text-white/50 font-medium uppercase tracking-wider mb-3">Resumo do Pedido</p>
                  {cart.map(item => (
                    <div key={item.id} className="flex justify-between text-sm">
                      <span className="text-white/80">{item.name} <span className="text-white/40">x{item.qty}</span></span>
                      <span className="text-white font-medium">{formatCurrency(item.price * item.qty)}</span>
                    </div>
                  ))}
                  <div className="border-t border-white/10 pt-2 mt-2 flex justify-between font-bold">
                    <span className="text-white">Total</span>
                    <span className="text-primary text-lg">{formatCurrency(totalPrice)}</span>
                  </div>
                </CardContent>
              </Card>

              <form onSubmit={handleSubmit} className="space-y-4">
                <p className="text-xs text-white/50 font-medium uppercase tracking-wider">Seus Dados</p>
                <div className="space-y-1">
                  <label className="text-sm text-white/70">Nome completo *</label>
                  <Input required value={form.clientName} onChange={e => setForm(f => ({ ...f, clientName: e.target.value }))} placeholder="Seu nome" />
                </div>
                <div className="space-y-1">
                  <label className="text-sm text-white/70">WhatsApp / Telefone</label>
                  <Input value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} placeholder="(00) 00000-0000" type="tel" />
                </div>
                <div className="space-y-1">
                  <label className="text-sm text-white/70">Aparelho *</label>
                  <Input required value={form.device} onChange={e => setForm(f => ({ ...f, device: e.target.value }))} placeholder="Ex: iPhone 14, Samsung A54, Notebook Dell..." />
                </div>
                <div className="space-y-1">
                  <label className="text-sm text-white/70">Descrição do problema / observações</label>
                  <Input value={form.problem} onChange={e => setForm(f => ({ ...f, problem: e.target.value }))} placeholder="Descreva o problema ou deixe uma observação..." />
                </div>

                <Button type="submit" className="w-full h-14 text-base mt-4" disabled={submitting}>
                  {submitting ? "Enviando..." : "Confirmar Pedido"}
                </Button>
              </form>
            </div>
          </motion.div>
        )}

        {step === "catalog" && (
          <motion.div
            key="catalog"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="min-h-screen flex flex-col"
          >
            <div className="sticky top-0 z-10 bg-background/80 backdrop-blur-xl border-b border-white/5 px-4 py-4 flex items-center justify-between">
              <div>
                <h1 className="text-xl font-bold text-white">{storeName}</h1>
                <p className="text-xs text-white/40">Catálogo de produtos</p>
              </div>
              <div className="flex items-center gap-3">
                <Link href="/portal">
                  <span className="text-xs text-white/40 hover:text-white/70 transition-colors cursor-pointer">Área do Cliente</span>
                </Link>
                {totalItems > 0 && (
                  <button
                    onClick={() => setShowCart(true)}
                    className="relative bg-primary hover:bg-primary/90 text-white rounded-full w-11 h-11 flex items-center justify-center transition-all shadow-lg shadow-primary/30"
                  >
                    <ShoppingCart className="w-5 h-5" />
                    <span className="absolute -top-1 -right-1 bg-white text-primary text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center">
                      {totalItems}
                    </span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 p-4 pb-32">
              {loading ? (
                <div className="grid grid-cols-2 gap-3">
                  {[1,2,3,4].map(i => <div key={i} className="h-36 rounded-2xl bg-white/5 animate-pulse" />)}
                </div>
              ) : !products?.length ? (
                <div className="flex flex-col items-center justify-center py-20 text-center">
                  <Package className="w-12 h-12 text-white/20 mb-4" />
                  <p className="text-white/40">Nenhum item disponível no momento.</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  {products.map(product => {
                    const qty = getQty(product.id);
                    return (
                      <motion.div
                        key={product.id}
                        layout
                        className={`rounded-2xl border p-4 flex flex-col gap-3 transition-all ${qty > 0 ? "border-primary/50 bg-primary/10" : "border-white/10 bg-white/5"}`}
                      >
                        <div className="flex-1">
                          <p className="text-white font-semibold text-sm leading-tight">{product.name}</p>
                          <p className="text-primary font-bold text-lg mt-1">{formatCurrency(product.price)}</p>
                        </div>
                        {qty === 0 ? (
                          <button
                            onClick={() => addToCart(product)}
                            className="w-full bg-white/10 hover:bg-primary hover:shadow-lg hover:shadow-primary/20 text-white text-sm font-medium py-2 rounded-xl transition-all flex items-center justify-center gap-1"
                          >
                            <Plus className="w-4 h-4" /> Adicionar
                          </button>
                        ) : (
                          <div className="flex items-center justify-between bg-black/20 rounded-xl px-2 py-1">
                            <button onClick={() => removeFromCart(product.id)} className="w-8 h-8 flex items-center justify-center text-white/70 hover:text-white transition-colors">
                              <Minus className="w-4 h-4" />
                            </button>
                            <span className="text-white font-bold">{qty}</span>
                            <button onClick={() => addToCart(product)} className="w-8 h-8 flex items-center justify-center text-primary hover:text-white transition-colors">
                              <Plus className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>

            <AnimatePresence>
              {totalItems > 0 && (
                <motion.div
                  initial={{ y: 100, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 100, opacity: 0 }}
                  className="fixed bottom-0 left-0 right-0 p-4 bg-background/80 backdrop-blur-xl border-t border-white/5"
                >
                  <button
                    onClick={() => setStep("form")}
                    className="w-full max-w-lg mx-auto flex items-center justify-between bg-primary hover:bg-primary/90 text-white font-bold py-4 px-6 rounded-2xl shadow-xl shadow-primary/30 transition-all"
                  >
                    <span className="bg-white/20 rounded-lg px-2 py-0.5 text-sm">{totalItems} {totalItems === 1 ? "item" : "itens"}</span>
                    <span>Ver Pedido</span>
                    <span className="text-white/80">{formatCurrency(totalPrice)}</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      <ModalPortal open={showCart} onClose={() => setShowCart(false)}>
        <AnimatePresence>
          {showCart && (
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
              onClick={() => setShowCart(false)}
            >
              <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" />
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 16 }}
                transition={{ type: "spring", damping: 30 }}
                onClick={e => e.stopPropagation()}
                className="relative z-10 bg-[#1a0a2e] border border-white/10 rounded-3xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-4"
              >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-white">Carrinho</h2>
                <button onClick={() => setShowCart(false)} className="text-white/40 hover:text-white transition-colors"><X className="w-5 h-5" /></button>
              </div>
              <div className="space-y-3 max-h-60 overflow-y-auto">
                {cart.map(item => (
                  <div key={item.id} className="flex items-center justify-between">
                    <div>
                      <p className="text-white text-sm font-medium">{item.name}</p>
                      <p className="text-white/40 text-xs">{formatCurrency(item.price)} cada</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex items-center bg-black/20 rounded-lg">
                        <button onClick={() => removeFromCart(item.id)} className="px-2 py-1 text-white/60 hover:text-white"><Minus className="w-3 h-3" /></button>
                        <span className="text-white text-sm px-2">{item.qty}</span>
                        <button onClick={() => addToCart(item)} className="px-2 py-1 text-primary hover:text-white"><Plus className="w-3 h-3" /></button>
                      </div>
                      <span className="text-white text-sm font-bold w-20 text-right">{formatCurrency(item.price * item.qty)}</span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="border-t border-white/10 pt-3 flex justify-between items-center">
                <span className="text-white/60">Total</span>
                <span className="text-primary font-bold text-xl">{formatCurrency(totalPrice)}</span>
              </div>
              <Button className="w-full h-12" onClick={() => { setShowCart(false); setStep("form"); }}>
                Finalizar Pedido <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </ModalPortal>
    </div>
  );
}
