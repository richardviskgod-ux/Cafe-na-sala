import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { fetchPhotos, photoSrc, clampZoom, type ProductRow } from "./api";

export function CardGallery({ product }: { product: ProductRow }) {
  const [index, setIndex] = useState(0);
  const [wanted, setWanted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const count = product.photoCount ?? (product.imageUrl ? 1 : 0);
  const { data, refetch, isFetching } = useQuery({
    queryKey: ["product-photos", product.id, product.photoVersion ?? 0],
    queryFn: () => fetchPhotos(product.id),
    enabled: wanted && count > 1,
    staleTime: 30_000,
  });
  const photos = data?.photos ?? [];
  const cur = photos.length > 0 ? photos[Math.min(index, photos.length - 1)] : null;
  const src = cur ? photoSrc(cur.objectPath) : product.imageUrl ? photoSrc(product.imageUrl) : null;
  const zoom = clampZoom(cur ? cur.zoom : product.imageZoom ?? 1);
  if (!src) return null;
  const step = async (d: number) => {
    setWanted(true);
    setError(null);
    const result = data ?? (await refetch()).data;
    if (!result) { setError("Não foi possível carregar as fotos. Tente novamente."); return; }
    if (result.photos.length) setIndex(i => (i + d + result.photos.length) % result.photos.length);
  };
  return (
    <div className="relative w-full h-32 overflow-hidden bg-black/30 flex items-center justify-center" data-testid={`gallery-product-${product.id}`}>
      <img src={src} alt={product.name} className="w-full h-full object-contain opacity-90" style={{ transform: `scale(${zoom})` }} />
      {count > 1 && (
        <>
          <button type="button" disabled={isFetching} onClick={() => step(-1)} aria-label="Foto anterior" data-testid={`button-photo-prev-${product.id}`}
            className="absolute left-1 top-1/2 -translate-y-1/2 p-1 rounded-full bg-black/60 text-white hover:bg-violet-600"><ChevronLeft className="w-4 h-4" /></button>
          <button type="button" disabled={isFetching} onClick={() => step(1)} aria-label="Próxima foto" data-testid={`button-photo-next-${product.id}`}
            className="absolute right-1 top-1/2 -translate-y-1/2 p-1 rounded-full bg-black/60 text-white hover:bg-violet-600"><ChevronRight className="w-4 h-4" /></button>
          <span className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[10px] px-1.5 rounded-full bg-black/60 text-white">{photos.length ? Math.min(index, photos.length - 1) + 1 : 1}/{count}</span>
        </>
      )}
      {error && <span role="alert" className="absolute bottom-1 inset-x-1 bg-red-950/90 rounded px-2 py-1 text-[10px] text-white">{error}</span>}
    </div>
  );
}
