import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Share2, Copy, Download } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { fetchProduct, photoSrc } from "./api";
import { prepareSharePhoto, publicProductShare, productShareText, type PublicProductShare } from "./product-sharing";

export function ShareProductDialog({ id, onClose }: { id: number; onClose: () => void }) {
  const [product, setProduct] = useState<PublicProductShare | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoUrl, setPhotoUrl] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let objectUrl = "";
    (async () => {
      try {
        const data = publicProductShare(await fetchProduct(id));
        if (!active) return;
        setProduct(data);
        if (data.photo) {
          const file = await prepareSharePhoto(photoSrc(data.photo), controller.signal);
          if (!active) return;
          objectUrl = URL.createObjectURL(file);
          setPhoto(file); setPhotoUrl(objectUrl);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Falha ao preparar compartilhamento.");
      } finally { if (active) setBusy(false); }
    })();
    return () => { active = false; controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [id]);
  const text = product ? productShareText(product) : "";
  async function nativeShare() {
    if (!product || !navigator.share) return;
    try {
      const files = photo && navigator.canShare?.({ files: [photo] }) ? [photo] : undefined;
      // A second, explicit click keeps the user gesture after asynchronous preparation.
      await navigator.share({ title: product.name, text, ...(files ? { files } : {}) });
      setMessage(files ? "Compartilhamento aberto com a foto." : photo ? "Texto compartilhado. Use Baixar foto para anexar a imagem separadamente." : "Compartilhamento aberto.");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setMessage("Não foi possível abrir o compartilhamento. Use Copiar texto ou Baixar foto.");
    }
  }
  async function copy() {
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
      else {
        const el = document.createElement("textarea");
        el.value = text; document.body.appendChild(el); el.select();
        const copied = document.execCommand("copy"); el.remove();
        if (!copied) throw new Error("Cópia indisponível");
      }
      setMessage("Texto copiado. Nenhum dado interno foi incluído.");
    } catch { setMessage("Selecione o texto abaixo e copie manualmente."); }
  }
  return createPortal(<div className="relative z-[10000]"><Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent onClose={onClose} className="z-[10000] max-h-[90dvh] overflow-y-auto">
      <DialogHeader><DialogTitle>Compartilhar produto</DialogTitle></DialogHeader>
      <p className="text-sm text-muted-foreground">Somente nome, modelo quando cadastrado, preço de venda e foto. Dados internos não são enviados.</p>
      {busy && <p role="status">Preparando dados e foto…</p>}
      {error && <p role="alert" className="text-amber-300">{error} {product && "Você ainda pode compartilhar o texto."}</p>}
      {product && <>
        {photoUrl && <img src={photoUrl} alt={product.name} className="h-44 w-full object-contain rounded-lg bg-white" />}
        <textarea aria-label="Texto autorizado para compartilhar" readOnly value={text} rows={5} className="w-full rounded-lg border border-white/10 bg-black/20 p-3 text-sm" />
        <div className="flex flex-wrap gap-2">
          {typeof navigator.share === "function" && <Button disabled={busy} onClick={nativeShare}><Share2 className="mr-2 h-4 w-4" />Compartilhar</Button>}
          <Button variant="outline" disabled={busy} onClick={copy}><Copy className="mr-2 h-4 w-4" />Copiar texto</Button>
          <Button asChild variant="outline" disabled={busy}><a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a></Button>
          <Button asChild variant="outline"><a href={`mailto:?subject=${encodeURIComponent(product.name)}&body=${encodeURIComponent(text)}`}>E-mail</a></Button>
          {photoUrl && <Button asChild variant="outline"><a href={photoUrl} download="produto.jpg"><Download className="mr-2 h-4 w-4" />Baixar foto</a></Button>}
        </div>
        <p className="text-xs text-muted-foreground">WhatsApp e e-mail por link recebem apenas o texto. Quando a foto não acompanhar, baixe-a e anexe-a no aplicativo de destino.</p>
      </>}
      {message && <p role="status" className="text-sm text-violet-200">{message}</p>}
    </DialogContent>
  </Dialog></div>, document.body);
}
