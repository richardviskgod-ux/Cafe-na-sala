import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { TrendingUp } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency } from "@/lib/utils";
import { fetchPhotos, fetchProduct, saveProduct, uploadPhoto, type ProductRow } from "./api";
import { PhotoEditor, newDraftFromSaved, type DraftPhoto } from "./PhotoEditor";

const empty = { name: "", price: "", stock: "", minStock: "5", costPrice: "", category: "", sku: "" };

export function ProductFormDialog({ product, onClose }: { product: ProductRow | null; onClose: () => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [fresh, setFresh] = useState<ProductRow | null>(null);
  const [loading, setLoading] = useState(!!product);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState(empty);
  const [photos, setPhotos] = useState<DraftPhoto[]>([]);
  const [photoVersion, setPhotoVersion] = useState(0);
  const [pending, setPending] = useState(false);
  const [phase, setPhase] = useState("");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  useEffect(() => {
    if (!product) return;
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    Promise.all([fetchProduct(product.id), fetchPhotos(product.id)])
      .then(([p, ph]) => {
        if (cancelled) return;
        setFresh(p);
        setForm({ name: p.name, price: String(p.price), stock: String(p.stock), minStock: String(p.minStock ?? 0), costPrice: String(p.costPrice ?? ""), category: p.category ?? "", sku: p.sku ?? "" });
        setPhotos(ph.photos.map(x => newDraftFromSaved(x.objectPath, x.zoom)));
        setPhotoVersion(ph.photoVersion);
        setLoading(false);
      })
      .catch(e => { if (!cancelled) { setLoadError(e instanceof Error ? e.message : "Erro ao carregar produto."); setLoading(false); } });
    return () => { cancelled = true; };
  }, [product, attempt]);

  const tracked = !!fresh?.isTracked;
  const guardedClose = () => { if (!pending) onClose(); };
  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setSaveError(null);
    try {
      // Upload sequentially; keep uploaded paths in the draft so a retry does not reupload.
      let current = photos;
      for (const p of photos) {
        if (!p.file || p.objectPath) continue;
        setPhase(`Enviando foto ${current.filter(x => x.objectPath).length + 1} de ${photos.length}...`);
        const objectPath = await uploadPhoto(p.file);
        current = current.map(x => (x.key === p.key ? { ...x, objectPath } : x));
        if (mounted.current) setPhotos(prev => prev.map(x => (x.key === p.key ? { ...x, objectPath } : x)));
      }
      setPhase("Salvando...");
      const photoPayload = current.map(x => ({ objectPath: x.objectPath as string, zoom: x.zoom }));
      let payload: Record<string, unknown>;
      if (product && tracked) {
        payload = { photos: photoPayload, photoVersion };
      } else {
        const values = {
          name: form.name.trim(),
          price: parseFloat(form.price),
          stock: parseInt(form.stock, 10),
          minStock: parseInt(form.minStock || "0", 10),
          costPrice: parseFloat(form.costPrice || "0"),
          category: form.category.trim(),
          sku: form.sku.trim(),
        };
        // A photo-only edit must not overwrite stock/prices changed by another
        // operation while this form was open.
        const original = fresh ? {
          name: fresh.name, price: fresh.price, stock: fresh.stock,
          minStock: fresh.minStock ?? 0, costPrice: fresh.costPrice ?? 0,
          category: fresh.category ?? "", sku: fresh.sku ?? "",
        } : null;
        const changed = original
          ? Object.fromEntries(Object.entries(values).filter(([key, value]) => value !== original[key as keyof typeof original]))
          : values;
        payload = {
          ...changed,
          photos: photoPayload,
          ...(product ? { photoVersion } : {}),
        };
      }
      await saveProduct(product ? product.id : null, payload);
      queryClient.invalidateQueries();
      toast({ title: product ? "Produto atualizado!" : "Produto cadastrado!" });
      onClose();
    } catch (err) {
      const status = (err as { status?: number })?.status;
      setSaveError(
        status === 409
          ? "Conflito: este produto foi alterado em outro lugar. Suas edições foram mantidas; feche, reabra para ver a versão atual e refaça a alteração."
          : err instanceof Error ? err.message : "Erro ao salvar produto.",
      );
    } finally {
      if (mounted.current) { setPending(false); setPhase(""); }
    }
  };

  const price = parseFloat(form.price);
  const cost = parseFloat(form.costPrice);
  const locked = pending || tracked;

  return createPortal(
    <div className="relative z-[10000]" role="dialog" aria-modal="true" aria-label={product ? "Editar produto" : "Novo produto"}>
    <Dialog open onOpenChange={o => !o && guardedClose()}>
      <DialogContent onClose={guardedClose} className="max-w-lg max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{product ? `Editar: ${product.name}` : "Novo Produto"}</DialogTitle>
        </DialogHeader>
        {loading ? (
          <div className="space-y-3" aria-busy="true">{[1, 2, 3].map(i => <div key={i} className="h-12 rounded-lg bg-white/5 animate-pulse" />)}</div>
        ) : loadError ? (
          <div className="space-y-3">
            <p role="alert" className="text-sm text-red-400">{loadError}</p>
            <Button type="button" variant="outline" onClick={() => setAttempt(a => a + 1)}>Tentar novamente</Button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            {product && (
              <div className="text-xs text-muted-foreground">
                N. de série do produto: <span className="font-mono text-violet-300" data-testid="text-product-serial">{fresh?.serialNumber ?? product.serialNumber}</span>
                <input type="text" readOnly aria-label="Número de série do produto" value={fresh?.serialNumber ?? product.serialNumber ?? ""} className="sr-only" tabIndex={-1} />
              </div>
            )}
            {!product && <p className="text-xs text-violet-300">O número de série interno será gerado automaticamente ao salvar o produto.</p>}
            {tracked && (
              <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2" data-testid="text-tracked-notice">
                Produto rastreado: apenas as fotos podem ser alteradas aqui. Para editar dados e estoque, use a Rastreabilidade.
              </p>
            )}
            <PhotoEditor photos={photos} onChange={setPhotos} disabled={pending} />
            <div className="space-y-2">
              <label className="text-sm font-medium text-white/80">Nome *</label>
              <Input required disabled={locked} value={form.name} onChange={set("name")} placeholder="Ex: Cappuccino Duplo" data-testid="input-product-name" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-2">
                <label className="text-sm font-medium text-white/80">Preço (R$) *</label>
                <Input required disabled={locked} type="number" step="0.01" min="0" value={form.price} onChange={set("price")} placeholder="0.00" data-testid="input-product-price" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-white/80">Custo (R$)</label>
                <Input disabled={locked} type="number" step="0.01" min="0" value={form.costPrice} onChange={set("costPrice")} placeholder="0.00" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-white/80">{product ? "Estoque" : "Estoque Inicial"} *</label>
                <Input required disabled={locked} type="number" min="0" value={form.stock} onChange={set("stock")} placeholder="0" data-testid="input-product-stock" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <label className="text-sm font-medium text-white/80">Estoque Mínimo</label>
                <Input disabled={locked} type="number" min="0" value={form.minStock} onChange={set("minStock")} placeholder="0" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-white/80">Categoria</label>
                <Input disabled={locked} value={form.category} onChange={set("category")} placeholder="Ex: Bebidas" />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-white/80">SKU</label>
              <Input disabled={locked} value={form.sku} onChange={set("sku")} placeholder="Ex: CAFE-001" />
            </div>
            {price > 0 && form.costPrice !== "" && !Number.isNaN(cost) && (
              <div className="flex items-center gap-2 px-3 py-2 bg-emerald-500/10 border border-emerald-500/20 rounded-lg">
                <TrendingUp className="w-4 h-4 text-emerald-400" />
                <span className="text-xs text-emerald-400">
                  Margem: {(((price - cost) / price) * 100).toFixed(1)}% · Lucro: {formatCurrency(price - cost)}
                </span>
              </div>
            )}
            {saveError && <p role="alert" className="text-sm text-red-400" data-testid="text-save-error">{saveError}</p>}
            <Button type="submit" className="w-full mt-2" disabled={pending} data-testid="button-save-product">
              {pending ? phase || "Salvando..." : saveError ? "Tentar novamente" : product ? "Salvar Alterações" : "Salvar Produto"}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
    </div>,
    document.body,
  );
}
