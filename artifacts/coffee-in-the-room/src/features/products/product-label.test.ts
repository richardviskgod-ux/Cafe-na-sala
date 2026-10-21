import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import QRCode from "qrcode";
import JsBarcode from "jsbarcode";
import { PNG } from "pngjs";
const { BitArray, BinaryBitmap, HybridBinarizer, RGBLuminanceSource, QRCodeReader, Code128Reader } =
  createRequire(import.meta.url)("@zxing/library") as typeof import("@zxing/library");
import { productScanTarget, barcodeOptions } from "./label-codes";
import { productLabelHtml } from "./product-label";

const serial = "YUKI-P-00012345";
const target = productScanTarget("https://example.com", "", serial);
const product = {
  id: 12345, serialNumber: serial, name: "Mouse Gamer", price: 129.9,
  costPrice: 80, category: "Periféricos", sku: "MOUSE-GAMER-001", stock: 12, minStock: 2,
};
function bars() {
  const sink = { encodings: [] as { data: string }[] };
  JsBarcode(sink as unknown as SVGElement, serial, barcodeOptions);
  return sink.encodings.map(e => e.data).join("");
}
test("QR aponta ao login existente com retorno ao produto exato e base correta", () => {
  const qr = new URL(productScanTarget("https://example.com", "/loja", serial));
  assert.equal(qr.pathname, "/loja/sign-in");
  const product = new URL(qr.searchParams.get("redirect_url")!);
  assert.equal(product.origin, qr.origin);
  assert.equal(product.pathname, "/loja/products");
  assert.equal(product.searchParams.get("serial"), serial);
  assert.throws(() => productScanTarget("https://example.com", "", "123"), /inválido/);
});
test("imagem QR gerada é realmente decodificável e identifica o mesmo produto", async () => {
  const data = await QRCode.toDataURL(target, { errorCorrectionLevel: "M", width: 512, margin: 4 });
  const png = PNG.sync.read(Buffer.from(data.split(",")[1], "base64"));
  const luminance = new Uint8ClampedArray(png.width * png.height);
  for (let i = 0; i < luminance.length; i++) {
    const offset = i * 4;
    luminance[i] = (306 * png.data[offset] + 601 * png.data[offset + 1] + 117 * png.data[offset + 2] + 512) >> 10;
  }
  const result = new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(luminance, png.width, png.height))));
  assert.equal(result.getText(), target);
});
test("barras Code 128 decodificam a série real, sem representar um GTIN fictício", () => {
  const pattern = bars();
  const row = new BitArray(pattern.length + 40);
  [...pattern].forEach((b, i) => { if (b === "1") row.set(i + 20); });
  assert.equal(new Code128Reader().decodeRow(0, row).getText(), serial);
});
test("cartão compacto inclui todos os dados e protege conteúdo cadastrado", () => {
  const html = productLabelHtml({ ...product, name: '<script>alert("x")</script>' }, 3, {
    logo: "logo.png", photo: "foto.png", qr: "qr.png", barcode: "barras.svg", target,
  });
  for (const text of [serial, "12", "MOUSE-GAMER-001", "Periféricos", "Fotos: 3", "Code 128", "QR Code", "76mm"]) assert.ok(html.includes(text), text);
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(!html.includes('<script>alert'));
});

// Optional generated layout fixture, not production records or a shipped page.
if (process.env.WRITE_LABEL_FIXTURE) {
  const qr = await QRCode.toDataURL(target, { errorCorrectionLevel: "M", margin: 4, width: 512 });
  const pattern = bars();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${pattern.length + 24} 78"><rect width="100%" height="100%" fill="white"/>${[...pattern].map((b, i) => b === "1" ? `<rect x="${i + 12}" y="12" width="1" height="54"/>` : "").join("")}</svg>`;
  const logo = `data:image/png;base64,${readFileSync(new URL("../../../public/images/yuki-label-logo.png", import.meta.url)).toString("base64")}`;
  const photo = `data:image/png;base64,${readFileSync(process.env.WRITE_LABEL_FIXTURE + "/label-photo.png").toString("base64")}`;
  const html = productLabelHtml(product, 3, { logo, photo, qr, barcode: `data:image/svg+xml,${encodeURIComponent(svg)}`, target });
  mkdirSync(process.env.WRITE_LABEL_FIXTURE, { recursive: true });
  writeFileSync(process.env.WRITE_LABEL_FIXTURE + "/product-label-check.html", html);
}
