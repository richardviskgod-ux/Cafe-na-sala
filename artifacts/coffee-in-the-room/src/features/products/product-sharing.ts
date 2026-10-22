/** Explicit allowlist. Never spread a database product into a share payload. */
export type PublicProductShare = { name: string; price: number; model: string | null; photo: string | null };
export function publicProductShare(product: {
  name: string; price: number; model?: string | null; imageUrl?: string | null;
}): PublicProductShare {
  if (!Number.isFinite(product.price) || product.price < 0) throw new Error("Preço inválido para compartilhar.");
  return { name: product.name, price: product.price, model: product.model?.trim() || null, photo: product.imageUrl || null };
}
export function productShareText(product: PublicProductShare) {
  return [
    `Produto: ${product.name}`,
    ...(product.model ? [`Modelo: ${product.model}`] : []),
    `Preço: ${product.price.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
  ].join("\n");
}

/** Re-encode pixels to remove original filename and embedded image metadata. */
export async function prepareSharePhoto(url: string, signal: AbortSignal): Promise<File> {
  const response = await fetch(url, { credentials: "same-origin", referrerPolicy: "no-referrer", signal });
  if (!response.ok) throw new Error("Não foi possível carregar a foto.");
  if (Number(response.headers.get("content-length")) > 20 * 1024 * 1024) throw new Error("Foto muito grande para compartilhar.");
  const blob = await response.blob();
  if (!blob.type.startsWith("image/") || blob.size > 20 * 1024 * 1024) throw new Error("Formato ou tamanho da foto inválido.");
  const bitmap = await createImageBitmap(blob);
  try {
    const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Este navegador não consegue preparar a foto.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const clean = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
      b => b ? resolve(b) : reject(new Error("Não foi possível preparar a imagem.")), "image/jpeg", 0.92,
    ));
    return new File([clean], "produto.jpg", { type: "image/jpeg" });
  } finally { bitmap.close(); }
}
