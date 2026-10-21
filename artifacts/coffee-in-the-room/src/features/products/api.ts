import { customFetch } from "@workspace/api-client-react";

export type ProductRow = {
  id: number;
  name: string;
  price: number;
  stock: number;
  minStock?: number;
  costPrice?: number;
  category?: string | null;
  sku?: string | null;
  imageUrl?: string | null;
  serialNumber?: string;
  imageZoom?: number;
  photoCount?: number;
  photoVersion?: number;
  isTracked?: boolean;
};

export type SavedPhoto = { objectPath: string; zoom: number };
export type PhotosResponse = { photoVersion: number; photos: SavedPhoto[] };

export const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];

export const photoSrc = (objectPath: string) =>
  objectPath.startsWith("/objects/") ? `${BASE}/api/storage${objectPath}` : objectPath;

export const clampZoom = (z: number) => Math.min(3, Math.max(0.5, Number.isFinite(z) ? z : 1));

export async function uploadPhoto(file: File): Promise<string> {
  const meta = await customFetch<{ uploadURL: string; objectPath: string }>(
    `${BASE}/api/storage/uploads/request-url`,
    {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: file.name, size: file.size, contentType: file.type, purpose: "product-photo" }),
      responseType: "json",
    },
  );
  const put = await fetch(meta.uploadURL, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
  if (!put.ok) throw new Error(`Falha ao enviar "${file.name}" (${put.status}).`);
  return meta.objectPath;
}

export const fetchProduct = (id: number) =>
  customFetch<ProductRow>(`${BASE}/api/products/${id}`, { credentials: "include", responseType: "json", cache: "no-store" });

export const fetchPhotos = (id: number) =>
  customFetch<PhotosResponse>(`${BASE}/api/products/${id}/photos`, { credentials: "include", responseType: "json", cache: "no-store" });

export function saveProduct(id: number | null, payload: Record<string, unknown>) {
  return customFetch<ProductRow>(id === null ? `${BASE}/api/products` : `${BASE}/api/products/${id}`, {
    method: id === null ? "POST" : "PATCH",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    responseType: "json",
  });
}
