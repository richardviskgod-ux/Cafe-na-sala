import { fetchPhotos, fetchProduct, photoSrc } from "./api";

const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));

const brl = (n: number) => `R$ ${Number(n).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Prints one product using fresh server data. Throws a user-facing Error on failure. */
export async function printProduct(id: number): Promise<void> {
  const w = window.open("", "_blank", "width=600,height=800");
  if (!w) throw new Error("O navegador bloqueou a janela de impressão. Permita pop-ups e tente novamente.");
  try {
    w.document.write("<!DOCTYPE html><title>Carregando...</title><p style='font-family:sans-serif'>Carregando produto...</p>");
    const [p, photos] = await Promise.all([fetchProduct(id), fetchPhotos(id)]);
    const primary = photos?.photos[0] ?? (p.imageUrl ? { objectPath: p.imageUrl, zoom: p.imageZoom ?? 1 } : null);
    const imgSrc = primary ? new URL(photoSrc(primary.objectPath), window.location.origin).href : null;
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${esc(p.name)} - ${esc(p.serialNumber)}</title>
<style>*{box-sizing:border-box;margin:0}body{font-family:Georgia,serif;padding:32px;color:#1c1530}
.box{border:2px solid #6d28d9;border-radius:12px;padding:24px;max-width:520px;margin:0 auto}
.ph{height:240px;display:flex;align-items:center;justify-content:center;background:#f5f3ff;border-radius:8px;overflow:hidden;margin-bottom:16px}
.ph img{max-width:100%;max-height:100%;object-fit:contain}
h1{font-size:24px;margin-bottom:4px;word-break:break-word}.serial{font-family:monospace;font-size:15px;color:#6d28d9;margin-bottom:12px}
.price{font-size:30px;font-weight:700;color:#6d28d9;margin:12px 0}dl{display:grid;grid-template-columns:auto 1fr;gap:6px 16px;font-size:14px}dt{color:#777}dd{word-break:break-word}</style></head><body>
<div class="box">${imgSrc ? `<div class="ph"><img id="pimg" src="${esc(imgSrc)}" alt=""/></div>` : ""}
<h1>${esc(p.name)}</h1><div class="serial">N.º de série interno: ${esc(p.serialNumber)}</div>
<div class="price">${esc(brl(p.price))}</div>
<dl><dt>Cadastro</dt><dd>${esc(p.id)}</dd><dt>Categoria</dt><dd>${esc(p.category || "-")}</dd><dt>SKU</dt><dd>${esc(p.sku || "-")}</dd><dt>Custo</dt><dd>${esc(brl(p.costPrice ?? 0))}</dd><dt>Estoque</dt><dd>${esc(p.stock)} un.</dd><dt>Estoque mínimo</dt><dd>${esc(p.minStock ?? 0)} un.</dd><dt>Fotos anexadas</dt><dd>${esc(photos.photos.length)}</dd></dl></div></body></html>`;
    w.document.open();
    w.document.write(html);
    w.document.close();
    const imgs = Array.from(w.document.images);
    await Promise.all(
      imgs.map(img =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>(res => {
              img.onload = () => res();
              img.onerror = () => res();
              setTimeout(res, 10000);
            }),
      ),
    );
    if (w.closed) return;
    w.focus();
    w.print();
  } catch (e) {
    try { w.close(); } catch { /* ignore */ }
    throw new Error(e instanceof Error && e.message ? `Falha ao preparar impressão: ${e.message}` : "Falha ao preparar impressão.");
  }
}
