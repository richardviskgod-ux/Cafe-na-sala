import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo, useRef, useEffect } from "react";
import { useSearch } from "wouter";
import { Plus, Package, Trash2, Zap, Pencil, FileText, AlertTriangle, TrendingUp, Search, Printer, Share2, SlidersHorizontal, FileCode2 } from "lucide-react";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import { DashboardLayout } from "./DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { useListProducts, useDeleteProduct, getListProductsQueryKey } from "@workspace/api-client-react";
import { BASE, type ProductRow } from "@/features/products/api";
import { ProductFormDialog } from "@/features/products/ProductFormDialog";
import { ProductDetailsDrawer } from "@/features/products/ProductDetailsDrawer";
import { CardGallery } from "@/features/products/CardGallery";
import { printProduct } from "@/features/products/printProduct";
import { ShareProductDialog } from "@/features/products/ShareProductDialog";
import { NfeImportDialog } from "@/features/products/NfeImportDialog";

export default function Products() {
  const searchParams = new URLSearchParams(useSearch());
  const scanQuery = searchParams.get("serial")?.trim().toUpperCase() ?? "";
  const productIdParam = searchParams.get("productId");
  const scannedSerial = /^YUKI-P-\d{8,}$/.test(scanQuery) ? scanQuery : "";
  const quickRequests = useRef(new Map<number, string>());
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductRow | null>(null);
  const [detailsProductId, setDetailsProductId] = useState<number | null>(null);
  const [sharingProduct, setSharingProduct] = useState<number | null>(null);
  const [nfeOpen, setNfeOpen] = useState(false);
  const [search, setSearch] = useState(scannedSerial);
  const [filterStatus, setFilterStatus] = useState<"all" | "low" | "out">("all");
  const [printingId, setPrintingId] = useState<number | null>(null);
  useEffect(() => {
    if (scannedSerial) { setSearch(scannedSerial); setFilterStatus("all"); }
  }, [scannedSerial]);
  useEffect(() => {
    const parsedId = productIdParam ? Number(productIdParam) : NaN;
    if (Number.isSafeInteger(parsedId) && parsedId > 0) {
      setDetailsProductId(parsedId);
    }
  }, [productIdParam]);

  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: products, isLoading } = useListProducts({ query: { queryKey: getListProductsQueryKey(), staleTime: 15_000 } });

  const closeForm = () => { setIsFormOpen(false); setEditingProduct(null); };
  const openAdd = () => { setEditingProduct(null); setIsFormOpen(true); };
  const openEdit = (p: ProductRow) => { setEditingProduct(p); setIsFormOpen(true); };

  const handlePrint = async (id: number) => {
    if (printingId !== null) return;
    setPrintingId(id);
    try { await printProduct(id); }
    catch (e) { toast({ title: e instanceof Error ? e.message : "Falha ao imprimir.", variant: "destructive" }); }
    finally { setPrintingId(null); }
  };

  const refetchProducts = () => queryClient.refetchQueries({ queryKey: getListProductsQueryKey() });

  const deleteProduct = useDeleteProduct({
    mutation: {
      onSuccess: () => { refetchProducts(); toast({ title: "Produto removido!" }); },
    },
  });

  const quickSell = useMutation({
    mutationFn: ({ id }: { id: number }) => {
      const key = quickRequests.current.get(id) ?? crypto.randomUUID();
      quickRequests.current.set(id, key);
      return customFetch(`${BASE}/api/products/${id}/sell`, {
        method: "POST", headers: { "Idempotency-Key": key },
      });
    },
    onSuccess: (_data, { id }) => {
      quickRequests.current.delete(id);
      queryClient.invalidateQueries();
      toast({ title: "Venda rápida registrada!" });
    },
    onError: (err: unknown) => toast({ title: err instanceof Error ? err.message : "Erro ao registrar venda rápida.", variant: "destructive" }),
  });

  const filteredProducts = useMemo(() => {
    let list = products ?? [];
    if (/^YUKI-P-\d{8,}$/.test(search.trim().toUpperCase())) {
      list = list.filter(p => p.serialNumber === search.trim().toUpperCase());
    } else if (search) list = list.filter(p => p.name.toLowerCase().includes(search.toLowerCase()) || p.serialNumber?.toLowerCase().includes(search.toLowerCase()) || p.sku?.toLowerCase().includes(search.toLowerCase()) || p.category?.toLowerCase().includes(search.toLowerCase()));
    if (filterStatus === "out") list = list.filter(p => p.stock === 0);
    if (filterStatus === "low") list = list.filter(p => (p as any).minStock > 0 && p.stock > 0 && p.stock <= (p as any).minStock);
    return list;
  }, [products, search, filterStatus]);

  const outOfStock = useMemo(() => (products ?? []).filter(p => p.stock === 0).length, [products]);
  const lowStock = useMemo(() => (products ?? []).filter(p => (p as any).minStock > 0 && p.stock > 0 && p.stock <= (p as any).minStock).length, [products]);

  const printCardapio = () => {
    const w = window.open("", "_blank", "width=700,height=900");
    if (!w) return;
    const rows = products?.map(p => `
      <tr>
        <td style="padding:10px 16px;font-weight:600;color:#111;">${p.name}</td>
        <td style="padding:10px 16px;text-align:center;color:#555;">${p.stock} un.</td>
        <td style="padding:10px 16px;text-align:right;font-weight:700;color:#6d28d9;font-size:15px;">R$ ${p.price.toFixed(2)}</td>
      </tr>`).join("") ?? "";
    w.document.write(`<!DOCTYPE html>
<html><head><meta charset="utf-8"/><title>Cardápio</title>
<style>*{margin:0;padding:0;box-sizing:border-box;}body{font-family:Georgia,serif;padding:32px;background:#fff;}
.header{text-align:center;margin-bottom:28px;border-bottom:3px solid #6d28d9;padding-bottom:16px;}
.header h1{font-size:28px;color:#6d28d9;letter-spacing:3px;}
.header p{color:#888;font-size:13px;margin-top:4px;}
table{width:100%;border-collapse:collapse;}
th{background:#6d28d9;color:#fff;padding:10px 16px;text-align:left;font-size:13px;letter-spacing:1px;text-transform:uppercase;}
th:last-child{text-align:right;}th:nth-child(2){text-align:center;}
tr:nth-child(even){background:#f5f3ff;}
tr:last-child td{border-bottom:2px solid #6d28d9;}
.footer{text-align:center;margin-top:24px;color:#aaa;font-size:12px;}
@media print{.no-print{display:none}}</style>
</head><body>
<div class="header"><h1>YUKI SISTEMA</h1><p>Catálogo de Produtos — ${new Date().toLocaleDateString("pt-BR")}</p></div>
<table><thead><tr><th>Produto</th><th>Estoque</th><th>Preço</th></tr></thead>
<tbody>${rows}</tbody></table>
<div class="footer">Yuki Sistema — Todos os preços em R$</div>
<script>window.onload=()=>{window.print();}<\/script>
</body></html>`);
    w.document.close();
  };

  const selectedDetailsProduct = useMemo(
    () => (detailsProductId ? ((products ?? []).find((p) => p.id === detailsProductId) as ProductRow | undefined) ?? null : null),
    [products, detailsProductId]
  );

  return (
    <DashboardLayout>
      <div className="space-y-6 pb-32">
        {scannedSerial && search === scannedSerial && (
          <div role="status" className="rounded-xl border border-violet-500/30 bg-violet-500/10 px-4 py-3 text-sm text-violet-200">
            Produto identificado pelo código: <span className="font-mono">{scannedSerial}</span>.
            {!isLoading && !filteredProducts.length && <p className="mt-1">Produto não encontrado nesta conta. Entre com a conta responsável pelo cadastro.</p>}
          </div>
        )}
        <div className="flex flex-col gap-4 sm:flex-row sm:justify-between sm:items-center">
          <div>
            <h1 className="text-2xl font-display font-bold text-white">Produtos</h1>
            <p className="text-muted-foreground text-sm">Gerencie catálogo, estoque, movimentações e histórico de preços</p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Button variant="outline" className="min-w-0 px-2 sm:px-4 text-xs sm:text-sm border-violet-500/30 text-violet-200 hover:bg-violet-500/15" onClick={() => setNfeOpen(true)}>
              <FileCode2 className="w-4 h-4 mr-2" /> Importar XML (NF-e)
            </Button>
            <Button variant="outline" className="min-w-0 px-2 sm:px-4 text-xs sm:text-sm border-white/10 text-muted-foreground hover:text-white" onClick={printCardapio}>
              <FileText className="w-4 h-4 mr-2" /> Catálogo PDF
            </Button>
            <Button onClick={openAdd} className="min-w-0 px-2 sm:px-4 text-xs sm:text-sm bg-violet-600 hover:bg-violet-500 col-span-2 sm:col-span-1">
              <Plus className="w-4 h-4 mr-2" /> Novo Produto
            </Button>
          </div>
        </div>

        {(outOfStock > 0 || lowStock > 0) && (
          <div className="flex flex-wrap gap-3">
            {outOfStock > 0 && (
              <div className="flex items-center gap-2 px-4 py-2 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-sm">
                <AlertTriangle className="w-4 h-4" />
                <span><strong>{outOfStock}</strong> produto{outOfStock > 1 ? "s" : ""} sem estoque</span>
              </div>
            )}
            {lowStock > 0 && (
              <div className="flex items-center gap-2 px-4 py-2 bg-orange-500/10 border border-orange-500/30 rounded-xl text-orange-400 text-sm">
                <AlertTriangle className="w-4 h-4" />
                <span><strong>{lowStock}</strong> produto{lowStock > 1 ? "s" : ""} com estoque baixo</span>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Buscar produto, SKU, categoria..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pl-9 bg-white/5 border-white/10 text-white placeholder:text-muted-foreground"
            />
          </div>
          <div className="flex gap-2">
            {[{ key: "all", label: "Todos" }, { key: "low", label: "Estoque Baixo" }, { key: "out", label: "Sem Estoque" }].map(f => (
              <button key={f.key} onClick={() => setFilterStatus(f.key as any)}
                className={cn("text-xs px-3 py-1.5 rounded-lg border transition-all",
                  filterStatus === f.key ? "bg-violet-500/20 border-violet-500/40 text-violet-300" : "bg-white/5 border-white/10 text-muted-foreground hover:text-white"
                )}>
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map(i => <Card key={i} className="animate-pulse h-48 bg-white/5" />)}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredProducts.map(product => {
              const p = product as any;
              const isOut = p.stock === 0;
              const isLow = p.minStock > 0 && p.stock > 0 && p.stock <= p.minStock;
              const margin = p.costPrice > 0 ? ((p.price - p.costPrice) / p.price * 100) : null;

              return (
                <Card key={product.id} className={cn("group hover:border-primary/50 transition-all relative overflow-hidden",
                  isOut ? "border-red-500/30" : isLow ? "border-orange-500/30" : "")}>
                  {(isOut || isLow) && (
                    <div className={cn("relative inline-flex mx-4 mt-3 z-10 text-xs font-bold px-2 py-0.5 rounded-full",
                      isOut ? "bg-red-500/20 text-red-400" : "bg-orange-500/20 text-orange-400"
                    )}>
                      {isOut ? "SEM ESTOQUE" : "ESTOQUE BAIXO"}
                    </div>
                  )}

                  {p.imageUrl || p.photoCount > 0 ? (
                    <CardGallery product={p as ProductRow} />
                  ) : null}

                  <CardHeader className="p-4 pb-2">
                    <div className="flex items-start gap-2">
                      <CardTitle className="min-w-0 flex-1 whitespace-normal break-words text-base leading-snug">{product.name}</CardTitle>
                      {!p.imageUrl && !(p.photoCount > 0) && <Package aria-hidden="true" className="h-5 w-5 shrink-0 text-primary/40 pointer-events-none" />}
                    </div>
                    {p.category && <p className="text-xs text-muted-foreground">{p.category}</p>}
                    {p.serialNumber && <p className="text-[11px] font-mono text-violet-300/80" data-testid={`text-serial-${product.id}`}>N. {p.serialNumber}</p>}
                    <div className="text-[1.65rem] font-display font-bold text-primary mt-1">
                      {formatCurrency(product.price)}
                    </div>
                    {margin !== null && (
                      <div className="flex items-center gap-1 text-xs text-emerald-400">
                        <TrendingUp className="w-3 h-3" />
                        Margem: {margin.toFixed(1)}%
                      </div>
                    )}
                  </CardHeader>
                  <CardContent className="p-4 pt-0">
                    <div className="flex justify-between items-center mb-3">
                      <span className="text-sm text-muted-foreground">Estoque disponível</span>
                      <div className="text-right">
                        <span className={cn("px-3 py-1 rounded-full text-xs font-bold",
                          isOut ? "bg-red-500/20 text-red-400" : isLow ? "bg-orange-500/20 text-orange-400" : "bg-accent/20 text-accent"
                        )}>
                          {product.stock} un
                        </span>
                        {p.minStock > 0 && (
                          <p className="text-xs text-muted-foreground mt-0.5">mín: {p.minStock}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="secondary"
                        className="flex-1 bg-white/5 hover:bg-primary/20 hover:text-primary border border-white/10"
                        onClick={() => quickSell.mutate({ id: product.id })}
                        disabled={product.stock <= 0 || quickSell.isPending}
                      >
                        <Zap className="w-4 h-4 mr-2" /> Venda Rápida
                      </Button>
                      <Button
                        variant="outline"
                        className="border-violet-500/30 bg-violet-500/10 text-violet-200 hover:bg-violet-500/20 hover:text-white"
                        onClick={() => setDetailsProductId(product.id)}
                        data-testid={`button-details-${product.id}`}
                      >
                        <SlidersHorizontal className="w-4 h-4 mr-1.5" /> Detalhes
                      </Button>
                      <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-primary hover:bg-primary/10"
                        onClick={() => setSharingProduct(product.id)} aria-label={`Compartilhar ${product.name}`} title="Compartilhar" data-testid={`button-share-${product.id}`}>
                        <Share2 className="w-4 h-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-primary hover:bg-primary/10"
                        onClick={() => openEdit(product as ProductRow)} aria-label={`Editar ${product.name}`} title="Editar" data-testid={`button-edit-${product.id}`}>
                        <Pencil className="w-4 h-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-primary hover:bg-primary/10"
                        onClick={() => handlePrint(product.id)} disabled={printingId !== null} aria-label={`Imprimir ${product.name}`} title="Imprimir" data-testid={`button-print-${product.id}`}>
                        <Printer className="w-4 h-4" />
                      </Button>
                      <Button variant="destructive" size="icon"
                        onClick={() => { if (confirm("Excluir produto?")) deleteProduct.mutate({ id: product.id }); }}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
            {filteredProducts.length === 0 && (
              <div className="col-span-full py-12 text-center text-muted-foreground">
                {search || filterStatus !== "all" ? "Nenhum produto encontrado para este filtro." : "Nenhum produto cadastrado."}
              </div>
            )}
          </div>
        )}
      </div>

      {isFormOpen && <ProductFormDialog product={editingProduct} onClose={closeForm} />}
      {sharingProduct !== null && <ShareProductDialog id={sharingProduct} onClose={() => setSharingProduct(null)} />}
      <ProductDetailsDrawer
        product={selectedDetailsProduct}
        onClose={() => setDetailsProductId(null)}
        onEdit={(p) => { setDetailsProductId(null); openEdit(p); }}
        onPrint={(id) => handlePrint(id)}
        onShare={(id) => setSharingProduct(id)}
      />
      <NfeImportDialog open={nfeOpen} onOpenChange={setNfeOpen} />
    </DashboardLayout>
  );
}
