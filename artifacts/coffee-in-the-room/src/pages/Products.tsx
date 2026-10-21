import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo, useRef } from "react";
import { Plus, Package, Trash2, Zap, Pencil, FileText, AlertTriangle, TrendingUp, Search, Camera, X, ImageOff } from "lucide-react";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import { DashboardLayout } from "./DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";
import {
  useListProducts,
  useCreateProduct,
  useDeleteProduct,
  useUpdateProduct,
  getListProductsQueryKey,
} from "@workspace/api-client-react";

type Product = { id: number; name: string; price: number; stock: number; minStock?: number; costPrice?: number; category?: string; sku?: string; imageUrl?: string | null };

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

async function uploadImage(file: File): Promise<string> {
  const urlRes = await customFetch(`${BASE}/api/storage/uploads/request-url`, { ...({
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: file.name, size: file.size, contentType: file.type }),
  }), responseType: "response" });
  if (!urlRes.ok) throw new Error("Falha ao obter URL de upload");
  const { uploadURL, objectPath } = await urlRes.json();
  const putRes = await customFetch(uploadURL, { ...({ method: "PUT", headers: { "Content-Type": file.type }, body: file }), responseType: "response" });
  if (!putRes.ok) throw new Error("Falha ao enviar imagem");
  return objectPath as string;
}

export default function Products() {
  const quickRequests = useRef(new Map<number, string>());
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [formData, setFormData] = useState({ name: "", price: "", stock: "", minStock: "", costPrice: "", category: "", sku: "" });
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<"all" | "low" | "out">("all");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: products, isLoading } = useListProducts();

  const closeForm = () => {
    setIsFormOpen(false);
    setEditingProduct(null);
    setFormData({ name: "", price: "", stock: "", minStock: "", costPrice: "", category: "", sku: "" });
    setImageFile(null);
    setImagePreview(null);
  };

  const openAdd = () => {
    setEditingProduct(null);
    setFormData({ name: "", price: "", stock: "", minStock: "5", costPrice: "", category: "", sku: "" });
    setImageFile(null);
    setImagePreview(null);
    setIsFormOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditingProduct(p);
    setFormData({ name: p.name, price: String(p.price), stock: String(p.stock), minStock: String(p.minStock ?? 0), costPrice: String(p.costPrice ?? ""), category: p.category ?? "", sku: p.sku ?? "" });
    setImageFile(null);
    setImagePreview(p.imageUrl ?? null);
    setIsFormOpen(true);
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const removeImage = () => {
    setImageFile(null);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const refetchProducts = () => queryClient.refetchQueries({ queryKey: getListProductsQueryKey() });

  const createProduct = useCreateProduct({
    mutation: {
      onSuccess: () => { refetchProducts(); closeForm(); toast({ title: "Produto cadastrado!" }); },
      onError: () => toast({ title: "Erro ao cadastrar produto.", variant: "destructive" }),
    },
  });

  const updateProduct = useUpdateProduct({
    mutation: {
      onSuccess: () => { refetchProducts(); closeForm(); toast({ title: "Produto atualizado!" }); },
      onError: () => toast({ title: "Erro ao atualizar produto.", variant: "destructive" }),
    },
  });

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsUploading(true);
    try {
      let resolvedImageUrl: string | null | undefined = undefined;

      if (imageFile) {
        resolvedImageUrl = await uploadImage(imageFile);
      } else if (imagePreview === null && editingProduct?.imageUrl) {
        resolvedImageUrl = null;
      }

      const baseData = {
        name: formData.name,
        price: parseFloat(formData.price),
        stock: parseInt(formData.stock, 10),
      };

      const extraData = {
        minStock: parseInt(formData.minStock || "0"),
        costPrice: parseFloat(formData.costPrice || "0"),
        category: formData.category || null,
        sku: formData.sku || null,
        ...(resolvedImageUrl !== undefined ? { imageUrl: resolvedImageUrl } : {}),
      };

      if (editingProduct) {
        updateProduct.mutate({ id: editingProduct.id, data: baseData });
        await customFetch(`${BASE}/api/products/${editingProduct.id}/extra`, { ...({
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(extraData),
        }), responseType: "response" });
        refetchProducts();
      } else {
        await new Promise<void>((resolve, reject) => {
          createProduct.mutate({ data: baseData }, {
            onSuccess: async (created: any) => {
              await customFetch(`${BASE}/api/products/${created.id}/extra`, { ...({
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(extraData),
              }), responseType: "response" });
              refetchProducts();
              resolve();
            },
            onError: reject,
          });
        });
      }
    } catch {
      toast({ title: "Erro ao salvar produto.", variant: "destructive" });
    } finally {
      setIsUploading(false);
    }
  };

  const filteredProducts = useMemo(() => {
    let list = products ?? [];
    if (search) list = list.filter(p => p.name.toLowerCase().includes(search.toLowerCase()) || (p as any).sku?.toLowerCase().includes(search.toLowerCase()) || (p as any).category?.toLowerCase().includes(search.toLowerCase()));
    if (filterStatus === "out") list = list.filter(p => p.stock === 0);
    if (filterStatus === "low") list = list.filter(p => (p as any).minStock > 0 && p.stock > 0 && p.stock <= (p as any).minStock);
    return list;
  }, [products, search, filterStatus]);

  const outOfStock = useMemo(() => (products ?? []).filter(p => p.stock === 0).length, [products]);
  const lowStock = useMemo(() => (products ?? []).filter(p => (p as any).minStock > 0 && p.stock > 0 && p.stock <= (p as any).minStock).length, [products]);

  const isPending = createProduct.isPending || updateProduct.isPending || isUploading;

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
<div class="header"><h1>☕ COFFEE IN THE ROOM</h1><p>Cardápio — ${new Date().toLocaleDateString("pt-BR")}</p></div>
<table><thead><tr><th>Produto</th><th>Estoque</th><th>Preço</th></tr></thead>
<tbody>${rows}</tbody></table>
<div class="footer">Coffee in the Room — Todos os preços em R$</div>
<script>window.onload=()=>{window.print();}<\/script>
</body></html>`);
    w.document.close();
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-display font-bold text-white">Produtos</h1>
            <p className="text-muted-foreground text-sm">Gerencie o estoque e cardápio</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="border-white/10 text-muted-foreground hover:text-white" onClick={printCardapio}>
              <FileText className="w-4 h-4 mr-2" /> Cardápio PDF
            </Button>
            <Button onClick={openAdd} className="bg-violet-600 hover:bg-violet-500">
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
                    <div className={cn("absolute top-3 right-3 z-10 text-xs font-bold px-2 py-0.5 rounded-full",
                      isOut ? "bg-red-500/20 text-red-400" : "bg-orange-500/20 text-orange-400"
                    )}>
                      {isOut ? "SEM ESTOQUE" : "ESTOQUE BAIXO"}
                    </div>
                  )}

                  {p.imageUrl ? (
                    <div className="w-full h-36 overflow-hidden bg-black/20">
                      <img
                        src={`${BASE}/api/storage${p.imageUrl}`}
                        alt={p.name}
                        className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity"
                      />
                    </div>
                  ) : (
                    <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                      <Package className="w-24 h-24 text-primary" />
                    </div>
                  )}

                  <CardHeader>
                    <CardTitle className="truncate pr-8 text-base">{product.name}</CardTitle>
                    {p.category && <p className="text-xs text-muted-foreground">{p.category}</p>}
                    <div className="text-3xl font-display font-bold text-primary mt-1">
                      {formatCurrency(product.price)}
                    </div>
                    {margin !== null && (
                      <div className="flex items-center gap-1 text-xs text-emerald-400">
                        <TrendingUp className="w-3 h-3" />
                        Margem: {margin.toFixed(1)}%
                      </div>
                    )}
                  </CardHeader>
                  <CardContent>
                    <div className="flex justify-between items-center mb-4">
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
                    <div className="flex gap-2">
                      <Button
                        variant="secondary"
                        className="flex-1 bg-white/5 hover:bg-primary/20 hover:text-primary border border-white/10"
                        onClick={() => quickSell.mutate({ id: product.id })}
                        disabled={product.stock <= 0 || quickSell.isPending}
                      >
                        <Zap className="w-4 h-4 mr-2" /> Venda Rápida
                      </Button>
                      <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-primary hover:bg-primary/10"
                        onClick={() => openEdit(product as Product)}>
                        <Pencil className="w-4 h-4" />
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

      <Dialog open={isFormOpen} onOpenChange={(open) => !open && closeForm()}>
        <DialogContent onClose={closeForm} className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingProduct ? `Editar: ${editingProduct.name}` : "Novo Produto"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">

            <div className="space-y-2">
              <label className="text-sm font-medium text-white/80">Foto do Produto</label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleImageChange}
              />
              {imagePreview ? (
                <div className="relative w-full h-40 rounded-xl overflow-hidden border border-white/10 bg-black/20">
                  <img src={imagePreview.startsWith("/objects/") ? `${BASE}/api/storage${imagePreview}` : imagePreview} alt="preview" className="w-full h-full object-cover" />
                  <button type="button" onClick={removeImage}
                    className="absolute top-2 right-2 p-1.5 rounded-full bg-black/70 hover:bg-red-500/80 text-white transition-colors">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button type="button" onClick={() => fileInputRef.current?.click()}
                  className="w-full h-24 rounded-xl border-2 border-dashed border-white/10 hover:border-violet-500/50 bg-white/5 hover:bg-violet-500/5 transition-all flex flex-col items-center justify-center gap-2 text-muted-foreground hover:text-violet-400">
                  <Camera className="w-6 h-6" />
                  <span className="text-xs">Clique para adicionar foto</span>
                </button>
              )}
              {imagePreview && (
                <button type="button" onClick={() => fileInputRef.current?.click()}
                  className="text-xs text-muted-foreground hover:text-white flex items-center gap-1">
                  <Camera className="w-3 h-3" /> Trocar foto
                </button>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-white/80">Nome *</label>
              <Input required value={formData.name} onChange={e => setFormData(f => ({ ...f, name: e.target.value }))} placeholder="Ex: Cappuccino Duplo" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-2">
                <label className="text-sm font-medium text-white/80">Preço (R$) *</label>
                <Input required type="number" step="0.01" min="0" value={formData.price} onChange={e => setFormData(f => ({ ...f, price: e.target.value }))} placeholder="0.00" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-white/80">Custo (R$)</label>
                <Input type="number" step="0.01" min="0" value={formData.costPrice} onChange={e => setFormData(f => ({ ...f, costPrice: e.target.value }))} placeholder="0.00" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-white/80">{editingProduct ? "Estoque" : "Estoque Inicial"} *</label>
                <Input required type="number" min="0" value={formData.stock} onChange={e => setFormData(f => ({ ...f, stock: e.target.value }))} placeholder="0" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <label className="text-sm font-medium text-white/80">Estoque Mínimo</label>
                <Input type="number" min="0" value={formData.minStock} onChange={e => setFormData(f => ({ ...f, minStock: e.target.value }))} placeholder="0" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-white/80">Categoria</label>
                <Input value={formData.category} onChange={e => setFormData(f => ({ ...f, category: e.target.value }))} placeholder="Ex: Bebidas" />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-white/80">SKU</label>
              <Input value={formData.sku} onChange={e => setFormData(f => ({ ...f, sku: e.target.value }))} placeholder="Ex: CAFE-001" />
            </div>
            {formData.price && formData.costPrice && parseFloat(formData.price) > 0 && (
              <div className="flex items-center gap-2 px-3 py-2 bg-emerald-500/10 border border-emerald-500/20 rounded-lg">
                <TrendingUp className="w-4 h-4 text-emerald-400" />
                <span className="text-xs text-emerald-400">
                  Margem: {(((parseFloat(formData.price) - parseFloat(formData.costPrice || "0")) / parseFloat(formData.price)) * 100).toFixed(1)}%
                  &nbsp;·&nbsp; Lucro: {formatCurrency(parseFloat(formData.price) - parseFloat(formData.costPrice || "0"))}
                </span>
              </div>
            )}
            <Button type="submit" className="w-full mt-2" disabled={isPending}>
              {isUploading ? "Enviando foto..." : isPending ? "Salvando..." : editingProduct ? "Salvar Alterações" : "Salvar Produto"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
