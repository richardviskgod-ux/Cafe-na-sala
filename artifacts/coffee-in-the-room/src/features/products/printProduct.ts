import { BASE, fetchPhotos, fetchProduct, photoSrc } from "./api";
import { createLabelCodes, productScanTarget } from "./label-codes";
import { productLabelHtml } from "./product-label";

/** Prints one product using fresh server data. Throws a user-facing Error on failure. */
export async function printProduct(id: number): Promise<void> {
  const w = window.open("", "_blank", "width=600,height=800");
  if (!w) throw new Error("O navegador bloqueou a janela de impressão. Permita pop-ups e tente novamente.");
  try {
    w.document.write("<!DOCTYPE html><title>Carregando...</title><p style='font-family:sans-serif'>Carregando produto...</p>");
    const [p, photos] = await Promise.all([fetchProduct(id), fetchPhotos(id)]);
    if (!p.serialNumber) throw new Error("O produto não possui número de série interno.");
    const primary = photos?.photos[0] ?? (p.imageUrl ? { objectPath: p.imageUrl, zoom: p.imageZoom ?? 1 } : null);
    const imgSrc = primary ? new URL(photoSrc(primary.objectPath), window.location.origin).href : null;
    const target = productScanTarget(window.location.origin, BASE, p.serialNumber);
    const codes = await createLabelCodes(p.serialNumber, target, document);
    const html = productLabelHtml(p, photos.photos.length, {
      ...codes, target, photo: imgSrc,
      logo: new URL(`${BASE}/images/yuki-label-logo.png`, window.location.origin).href,
    });
    w.document.open();
    w.document.write(html);
    w.document.close();
    const imgs = Array.from(w.document.images);
    await Promise.all(
      imgs.map(img =>
        new Promise<void>((resolve, reject) => {
          if (img.complete) {
            if (img.naturalWidth > 0) resolve();
            else reject(new Error("Não foi possível carregar uma imagem do cartão."));
            return;
          }
          const timer = setTimeout(() => reject(new Error("A imagem demorou para carregar. Tente imprimir novamente.")), 15000);
          img.onload = () => { clearTimeout(timer); resolve(); };
          img.onerror = () => { clearTimeout(timer); reject(new Error("Não foi possível carregar uma imagem do cartão.")); };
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
