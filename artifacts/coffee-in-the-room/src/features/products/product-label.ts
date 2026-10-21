import type { ProductRow } from "./api";

export const escapeLabel = (value: unknown) => String(value ?? "").replace(/[&<>"']/g,
  c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const money = (n: number) => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function productLabelHtml(p: ProductRow, photos: number, media: {
  logo: string; photo: string | null; qr: string; barcode: string; target: string;
}) {
  const e = escapeLabel;
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(p.name)} — ${e(p.serialNumber)}</title>
<style>
*{box-sizing:border-box}body{margin:0;padding:24px;background:#eee;font-family:Arial,Helvetica,sans-serif;color:#111}
.label{width:76mm;max-width:100%;margin:0 auto;background:#fff;border:.45mm solid #35204d;padding:3mm;break-inside:avoid}
.brand{height:9mm;display:flex;justify-content:center;align-items:center;margin-bottom:2mm}.brand img{height:100%;width:auto;max-width:100%;object-fit:contain}
.photo{height:30mm;width:100%;border:.25mm solid #999;display:flex;align-items:center;justify-content:center;margin-bottom:2mm;background:#fff}
.photo img{width:100%;height:100%;object-fit:contain}
h1{font-size:10pt;line-height:1.25;margin:0 0 1mm;overflow-wrap:anywhere}
.data{font-size:8.5pt;line-height:1.45;overflow-wrap:anywhere}.data p{margin:0}.serial{font-family:Arial,Helvetica,sans-serif;font-weight:600}
.qr-row{display:flex;align-items:center;gap:2mm;border-top:.2mm solid #ddd;margin-top:2mm;padding-top:2mm}
.qr{width:32mm;height:32mm;flex-shrink:0;image-rendering:pixelated}
.scan-info{font-size:7pt;line-height:1.45;overflow-wrap:anywhere}.scan-info strong{display:block;margin-bottom:1mm}.scan-info a{color:#111;text-decoration:none}
.barcode{display:block;width:100%;height:auto;margin-top:2mm}.barcode-serial{text-align:center;font:7pt monospace;overflow-wrap:anywhere;margin-top:.5mm}
.tools{max-width:76mm;margin:0 auto 14px;display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:11px;color:#444}
button{padding:8px 12px;border:0;border-radius:5px;background:#503078;color:#fff;cursor:pointer}
@page{size:auto;margin:3mm}@media print{body{padding:0;background:#fff}.label{margin:0;box-shadow:none}.tools{display:none}img{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
</style></head><body>
<div class="tools"><span>Escala de impressão: 100%</span><button type="button" onclick="window.print()">Imprimir</button></div>
<article class="label" aria-label="Cartão do produto">
<div class="brand"><img src="${e(media.logo)}" alt="Yuki Tecnologia"></div>
${media.photo ? `<div class="photo"><img src="${e(media.photo)}" alt="${e(p.name)}"></div>` : ""}
<h1>${e(p.name)}</h1><div class="data">
<p>Série: <span class="serial">${e(p.serialNumber)}</span></p>
<p>ID: ${e(p.id)}</p>
<p>Preço: ${e(money(p.price))} | Custo: ${e(money(p.costPrice ?? 0))}</p>
<p>Categoria: ${e(p.category || "Não informada")}</p>
<p>SKU: ${e(p.sku || "Não informado")}</p>
<p>Estoque: ${e(p.stock)} | Mínimo: ${e(p.minStock ?? 0)}</p>
<p>Fotos: ${e(photos)}</p></div>
<div class="qr-row"><img class="qr" src="${e(media.qr)}" alt="QR Code do cadastro">
<div class="scan-info"><strong>Escaneie para abrir o produto</strong><a href="${e(media.target)}">Consultar no sistema</a><p>Acesso protegido por login.</p><span>Identificação interna do cadastro.</span></div></div>
<img class="barcode" src="${e(media.barcode)}" alt="Código de barras Code 128: ${e(p.serialNumber)}">
<div class="barcode-serial">${e(p.serialNumber)}</div></article></body></html>`;
}
