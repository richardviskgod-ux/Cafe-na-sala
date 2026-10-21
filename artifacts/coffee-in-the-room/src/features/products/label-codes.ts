import QRCode from "qrcode";
import JsBarcode from "jsbarcode";

export const barcodeOptions = {
  format: "CODE128", displayValue: false, width: 2, height: 54,
  margin: 12, background: "#ffffff", lineColor: "#000000",
};

export function productScanTarget(origin: string, base: string, serial: string) {
  if (!/^YUKI-P-\d{8,}$/.test(serial)) throw new Error("Número de série interno inválido.");
  const product = new URL(`${base}/products`, origin);
  product.searchParams.set("serial", serial);
  // Enter through Clerk's existing sign-in route so redirect_url survives even
  // when the camera opens a browser with no active session.
  const entry = new URL(`${base}/sign-in`, origin);
  entry.searchParams.set("redirect_url", product.href);
  return entry.href;
}

export async function createLabelCodes(serial: string, target: string, doc: Document) {
  const qr = await QRCode.toDataURL(target, {
    errorCorrectionLevel: "M", margin: 4, width: 512,
    color: { dark: "#000000", light: "#ffffff" },
  });
  const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
  JsBarcode(svg, serial, barcodeOptions);
  const barcode = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
  return { qr, barcode };
}
