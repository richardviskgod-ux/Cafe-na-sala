import { useState, useRef } from "react";
import { ShoppingBag, CreditCard, Banknote, QrCode, Hash, Trash2, Printer, BarChart3 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { DashboardLayout } from "./DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency } from "@/lib/utils";
import {
  useListSales,
  useCreateSale,
  useDeleteSale,
  useListProducts,
  useListClients,
} from "@workspace/api-client-react";

function printReceipt(sale: any) {
  const w = window.open("", "_blank", "width=400,height=600");
  if (!w) return;
  w.document.write(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8"/>
<title>Comprovante</title>
<style>
  * { margin:0; padding:0; box-sizing:border-box; }
  body { font-family: 'Courier New', monospace; padding: 24px; color: #111; font-size: 13px; }
  .logo { text-align:center; margin-bottom:16px; }
  .logo h1 { font-size:20px; font-weight:bold; letter-spacing:2px; }
  .logo p { font-size:11px; color:#555; }
  .divider { border-top: 1px dashed #999; margin: 12px 0; }
  .row { display:flex; justify-content:space-between; margin: 6px 0; }
  .label { color:#555; }
  .total { font-size:18px; font-weight:bold; }
  .footer { text-align:center; margin-top:16px; font-size:11px; color:#777; }
  @media print { body { padding:8px; } }
</style>
</head>
<body>
<div class="logo">
  <h1>☕ COFFEE IN THE ROOM</h1>
  <p>Comprovante de Venda</p>
</div>
<div class="divider"></div>
<div class="row"><span class="label">Produto:</span><span>${sale.productName}</span></div>
<div class="row"><span class="label">Cliente:</span><span>${sale.clientName}</span></div>
<div class="row"><span class="label">Quantidade:</span><span>${sale.quantity}</span></div>
<div class="row"><span class="label">Pagamento:</span><span>${sale.paymentMethod}</span></div>
${sale.installments > 1 ? `<div class="row"><span class="label">Parcelas:</span><span>${sale.installments}x de R$ ${Number(sale.installmentValue).toFixed(2)}</span></div>` : ""}
<div class="divider"></div>
<div class="row total"><span>TOTAL</span><span>R$ ${Number(sale.totalValue).toFixed(2)}</span></div>
<div class="divider"></div>
<div class="row"><span class="label">Data:</span><span>${sale.date}</span></div>
<div class="footer">Obrigado pela preferência!<br/>Coffee in the Room</div>
<script>window.onload=()=>{window.print();}<\/script>
</body></html>`);
  w.document.close();
}

function getSourceLabel(method: string) {
  if (method === "Pix") return "Banco / Chave Pix recebedora";
  if (method === "Cartão") return "Banco / Bandeira do cartão";
  if (method === "Transferência") return "Banco de destino / De quem";
  return "De quem recebeu";
}

export default function Sales() {
  const pendingRequest = useRef<{ payload: string; id: string } | null>(null);
  const [formData, setFormData] = useState({
    clientName: "",
    productName: "",
    paymentMethod: "Dinheiro",
    quantity: 1,
    installments: 1,
    notes: "",
    source: "",
  });

  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: sales, isLoading: loadingSales } = useListSales();
  const { data: products } = useListProducts();
  const { data: clients } = useListClients();

  const createSale = useCreateSale({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries();
        pendingRequest.current = null;
        setFormData({ clientName: "", productName: "", paymentMethod: "Dinheiro", quantity: 1, installments: 1, notes: "", source: "" });
        toast({ title: "Venda registrada com sucesso!" });
      },
      onError: (err: unknown) => {
        const msg = err instanceof Error ? err.message : undefined;
        toast({ title: msg ?? "Erro ao registrar venda.", variant: "destructive" });
      },
    },
  });

  const deleteSale = useDeleteSale({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries();
        toast({ title: "Venda cancelada e valores estornados!" });
      },
      onError: (err: unknown) => toast({ title: err instanceof Error ? err.message : "Erro ao cancelar venda.", variant: "destructive" }),
    },
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (createSale.isPending) return;
    const payload = JSON.stringify(formData);
    if (pendingRequest.current?.payload !== payload) {
      pendingRequest.current = { payload, id: crypto.randomUUID() };
    }
    createSale.mutate({ data: { ...formData, requestId: pendingRequest.current.id } });
  };

  const selectedProduct = products?.find((p) => p.name === formData.productName);

  const getPaymentIcon = (method: string) => {
    switch (method) {
      case "Pix": return <QrCode className="w-4 h-4 text-emerald-400" />;
      case "Cartão": return <CreditCard className="w-4 h-4 text-blue-400" />;
      default: return <Banknote className="w-4 h-4 text-amber-400" />;
    }
  };

  // Summary stats
  const totalRevenue = sales?.reduce((s, sale) => s + sale.totalValue, 0) ?? 0;
  const byMethod = sales?.reduce((acc: Record<string, number>, sale) => {
    acc[sale.paymentMethod] = (acc[sale.paymentMethod] || 0) + sale.totalValue;
    return acc;
  }, {}) ?? {};

  return (
    <DashboardLayout>
      <div className="mb-8">
        <h1 className="text-4xl font-display font-bold text-white mb-2">PDV & Vendas</h1>
        <p className="text-muted-foreground">Ponto de venda e histórico</p>
      </div>

      {/* Summary Cards */}
      {sales && sales.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
          <Card className="bg-primary/10 border-primary/30">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-1">
                <BarChart3 className="w-4 h-4 text-primary" />
                <span className="text-xs text-muted-foreground">Total Geral</span>
              </div>
              <p className="text-xl font-bold text-white">{formatCurrency(totalRevenue)}</p>
              <p className="text-xs text-muted-foreground">{sales.length} venda{sales.length !== 1 ? "s" : ""}</p>
            </CardContent>
          </Card>
          {Object.entries(byMethod).map(([method, val]) => (
            <Card key={method} className="bg-white/5 border-white/10">
              <CardContent className="p-4">
                <div className="flex items-center gap-2 mb-1">
                  {getPaymentIcon(method)}
                  <span className="text-xs text-muted-foreground">{method}</span>
                </div>
                <p className="text-xl font-bold text-white">{formatCurrency(val)}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Nova Venda Form */}
        <div className="lg:col-span-1">
          <Card className="sticky top-8 border-primary/30 shadow-[0_0_30px_rgba(139,92,246,0.1)]">
            <div className="bg-gradient-to-r from-primary to-accent p-6 rounded-t-2xl">
              <h2 className="text-xl font-bold font-display flex items-center gap-2">
                <ShoppingBag className="w-5 h-5" />
                Registrar Venda
              </h2>
            </div>
            <CardContent className="p-6">
              <form onSubmit={handleCreate} className="space-y-5">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-white/80">Cliente</label>
                  <select required className="flex h-12 w-full rounded-xl border border-white/10 bg-black/20 px-4 py-2 text-sm text-foreground shadow-inner backdrop-blur-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:border-primary appearance-none"
                    value={formData.clientName} onChange={(e) => setFormData({ ...formData, clientName: e.target.value })}>
                    <option value="" disabled className="bg-[#2b0a3d]">Selecione um cliente</option>
                    <option value="Avulso" className="bg-[#2b0a3d] font-bold">Cliente Avulso</option>
                    {clients?.map((c) => (
                      <option key={c.id} value={c.name} className="bg-[#2b0a3d]">{c.name} — {c.cpf}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-white/80">Produto</label>
                  <select required className="flex h-12 w-full rounded-xl border border-white/10 bg-black/20 px-4 py-2 text-sm text-foreground shadow-inner backdrop-blur-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:border-primary appearance-none"
                    value={formData.productName} onChange={(e) => setFormData({ ...formData, productName: e.target.value })}>
                    <option value="" disabled className="bg-[#2b0a3d]">Selecione um produto</option>
                    {products?.filter((p) => p.stock > 0).map((p) => (
                      <option key={p.id} value={p.name} className="bg-[#2b0a3d]">{p.name} (R$ {p.price.toFixed(2)}) — estoque: {p.stock}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-white/80 flex items-center gap-2">
                    <Hash className="w-4 h-4" />
                    Quantidade
                    {selectedProduct && (
                      <span className="text-xs text-muted-foreground ml-auto">máx: {selectedProduct.stock}</span>
                    )}
                  </label>
                  <Input type="number" min={1} max={selectedProduct?.stock ?? 999} required
                    value={formData.quantity} onChange={(e) => setFormData({ ...formData, quantity: Math.max(1, parseInt(e.target.value) || 1) })}
                    className="text-center text-xl font-bold h-12" />
                  {selectedProduct && (
                    <p className="text-right text-sm text-primary font-semibold">
                      Subtotal: R$ {(selectedProduct.price * formData.quantity).toFixed(2)}
                      {formData.installments > 1 && (
                        <span className="text-white/50 font-normal ml-1">
                          ({formData.installments}x R$ {(selectedProduct.price * formData.quantity / formData.installments).toFixed(2)})
                        </span>
                      )}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-white/80">Forma de Pagamento</label>
                  <div className="grid grid-cols-3 gap-2">
                    {["Dinheiro", "Pix", "Cartão"].map((method) => (
                      <button key={method} type="button" onClick={() => setFormData({ ...formData, paymentMethod: method })}
                        className={`flex flex-col items-center justify-center p-3 rounded-xl border transition-all ${formData.paymentMethod === method ? "bg-primary/20 border-primary text-white" : "bg-black/20 border-white/10 text-muted-foreground hover:bg-white/5"}`}>
                        <span className="mb-1">{getPaymentIcon(method)}</span>
                        <span className="text-xs font-medium">{method}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-white/80 flex items-center gap-2">
                    <CreditCard className="w-4 h-4" />
                    Parcelas
                  </label>
                  <Input type="number" min={1} required value={formData.installments}
                    onChange={(e) => setFormData({ ...formData, installments: Math.max(1, parseInt(e.target.value) || 1) })}
                    className="text-center text-xl font-bold h-12" />
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-white/80 flex items-center gap-2">
                    {getPaymentIcon(formData.paymentMethod)}
                    <span>{getSourceLabel(formData.paymentMethod)}</span>
                    {formData.paymentMethod === "Pix" && (
                      <span className="text-xs px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-normal">Pix</span>
                    )}
                  </label>
                  <Input
                    value={formData.source}
                    onChange={(e) => setFormData({ ...formData, source: e.target.value })}
                    placeholder={
                      formData.paymentMethod === "Pix" ? "Ex: Nubank, Itaú, CPF 123..." :
                      formData.paymentMethod === "Cartão" ? "Ex: Nubank, Itaú, Visa..." :
                      formData.paymentMethod === "Transferência" ? "Ex: Nubank → Itaú, João Silva..." :
                      "Ex: João Silva, Mercado... (opcional)"
                    }
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-white/80">Observações</label>
                  <Input
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    placeholder="Nota extra sobre a venda (opcional)"
                  />
                </div>

                <Button type="submit" className="w-full h-14 text-lg mt-4" disabled={createSale.isPending}>
                  {createSale.isPending ? "Processando..." : "Finalizar Venda"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Histórico */}
        <div className="lg:col-span-2 space-y-4">
          <h3 className="text-xl font-display font-bold text-white mb-4 px-2">Histórico Recente</h3>

          {loadingSales ? (
            <div className="space-y-3">
              {[1, 2, 3, 4].map((i) => <Card key={i} className="animate-pulse h-20 bg-white/5" />)}
            </div>
          ) : (
            <div className="space-y-3">
              {sales?.slice().reverse().map((sale) => (
                <Card key={sale.id} className="bg-black/20 border-white/5 hover:bg-black/40 transition-colors">
                  <CardContent className="p-4 flex items-center justify-between gap-3">
                    <div className="flex flex-col flex-1 min-w-0">
                      <span className="font-bold text-lg text-white">
                        {sale.productName}
                        {sale.quantity > 1 && <span className="ml-2 text-sm text-primary font-normal">×{sale.quantity}</span>}
                      </span>
                      <span className="text-sm text-muted-foreground">{sale.clientName}</span>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className="font-bold text-white text-base">{formatCurrency(sale.totalValue)}</span>
                      {sale.installments > 1 && (
                        <span className="text-xs text-primary font-medium">{sale.installments}x {formatCurrency(sale.installmentValue)}</span>
                      )}
                      <div className="flex items-center gap-1 bg-white/5 px-2 py-1 rounded-md text-xs">
                        {getPaymentIcon(sale.paymentMethod)}
                        <span>{sale.paymentMethod}</span>
                      </div>
                      <span className="text-xs text-muted-foreground">{sale.date}</span>
                    </div>
                    <div className="flex flex-col gap-1">
                      <Button variant="ghost" size="icon"
                        className="shrink-0 text-muted-foreground hover:text-blue-400 hover:bg-blue-500/10"
                        title="Imprimir comprovante"
                        onClick={() => printReceipt(sale)}>
                        <Printer className="w-4 h-4" />
                      </Button>
                      <Button variant="ghost" size="icon"
                        className="shrink-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                        title="Remover venda"
                        disabled={deleteSale.isPending}
                        onClick={() => { if (confirm(`Cancelar a venda de "${sale.productName}" e estornar estoque, saldo do cliente e caixa?`)) deleteSale.mutate({ id: sale.id }); }}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
              {sales?.length === 0 && (
                <div className="py-12 text-center text-muted-foreground border border-dashed border-white/10 rounded-2xl">
                  Nenhuma venda registrada ainda.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
