import { useEffect, useRef, useState } from "react";
import { Camera, X, Star, Maximize } from "lucide-react";
import { ACCEPTED_TYPES, MAX_FILE_BYTES, clampZoom, photoSrc } from "./api";

export type DraftPhoto = {
  key: string;
  objectPath?: string;
  file?: File;
  previewUrl: string;
  zoom: number;
};

export const newDraftFromSaved = (objectPath: string, zoom: number): DraftPhoto => ({
  key: crypto.randomUUID(), objectPath, previewUrl: photoSrc(objectPath), zoom: clampZoom(zoom),
});

export function PhotoEditor({ photos, onChange, disabled }: { photos: DraftPhoto[]; onChange: (p: DraftPhoto[]) => void; disabled?: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [selKey, setSelKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(photos);
  latest.current = photos;

  useEffect(() => () => {
    latest.current.forEach(p => { if (p.file) URL.revokeObjectURL(p.previewUrl); });
  }, []);

  const selected = photos.find(p => p.key === selKey) ?? photos[0];

  const add = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    const rejected: string[] = [];
    const ok: DraftPhoto[] = [];
    for (const f of files) {
      if (!ACCEPTED_TYPES.includes(f.type)) rejected.push(`${f.name}: formato não aceito`);
      else if (f.size > MAX_FILE_BYTES) rejected.push(`${f.name}: acima de 20 MB`);
      else ok.push({ key: crypto.randomUUID(), file: f, previewUrl: URL.createObjectURL(f), zoom: 1 });
    }
    setError(rejected.length ? rejected.join(" · ") : null);
    if (ok.length) onChange([...photos, ...ok]);
  };

  const remove = (key: string) => {
    const p = photos.find(x => x.key === key);
    if (p?.file) URL.revokeObjectURL(p.previewUrl);
    onChange(photos.filter(x => x.key !== key));
  };
  const makePrimary = (key: string) => {
    const p = photos.find(x => x.key === key);
    if (p) onChange([p, ...photos.filter(x => x.key !== key)]);
  };
  const setZoom = (key: string, zoom: number) => onChange(photos.map(p => (p.key === key ? { ...p, zoom: clampZoom(zoom) } : p)));

  return (
    <div className="space-y-2" data-testid="photo-editor">
      <div className="flex items-center justify-between">
        <label className="text-sm font-medium text-white/80">Fotos do Produto ({photos.length})</label>
        <button type="button" disabled={disabled} onClick={() => inputRef.current?.click()} data-testid="button-add-photos"
          className="text-xs text-violet-300 hover:text-white flex items-center gap-1 disabled:opacity-50">
          <Camera className="w-3.5 h-3.5" /> Adicionar fotos
        </button>
      </div>
      <input ref={inputRef} type="file" multiple accept={ACCEPTED_TYPES.join(",")} className="hidden" onChange={add} data-testid="input-photos" />
      {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
      {photos.length === 0 ? (
        <button type="button" disabled={disabled} onClick={() => inputRef.current?.click()}
          className="w-full h-24 rounded-xl border-2 border-dashed border-white/10 hover:border-violet-500/50 bg-white/5 flex flex-col items-center justify-center gap-2 text-muted-foreground hover:text-violet-400 disabled:opacity-50">
          <Camera className="w-6 h-6" />
          <span className="text-xs">Clique para adicionar fotos (JPEG, PNG, WebP, GIF, AVIF; até 20 MB cada)</span>
        </button>
      ) : (
        <>
          <div className="h-44 rounded-xl overflow-hidden border border-white/10 bg-black/30 flex items-center justify-center">
            {selected && <img src={selected.previewUrl} alt="Foto selecionada" className="w-full h-full object-contain transition-transform" style={{ transform: `scale(${selected.zoom})` }} />}
          </div>
          {selected && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <label htmlFor="photo-zoom" className="shrink-0">Zoom {selected.zoom.toFixed(2)}x</label>
              <input id="photo-zoom" type="range" min={0.5} max={3} step={0.05} value={selected.zoom} disabled={disabled}
                onChange={e => setZoom(selected.key, Number(e.target.value))} className="min-w-0 flex-1 accent-violet-500" data-testid="input-photo-zoom" />
              <button type="button" disabled={disabled} onClick={() => setZoom(selected.key, 1)} data-testid="button-photo-reset"
                className="shrink-0 max-sm:w-full flex items-center justify-center gap-1 px-2 py-1 rounded border border-white/10 hover:text-white disabled:opacity-50">
                <Maximize className="w-3 h-3" /> Mostrar foto inteira
              </button>
            </div>
          )}
          <ul className="flex gap-2 overflow-x-auto pb-1">
            {photos.map((p, i) => (
              <li key={p.key} className="relative shrink-0">
                <button type="button" onClick={() => setSelKey(p.key)} aria-label={`Selecionar foto ${i + 1}`} aria-pressed={selected?.key === p.key}
                  className={`block w-16 h-16 rounded-lg overflow-hidden border bg-black/30 ${selected?.key === p.key ? "border-violet-400" : "border-white/10"}`}>
                  <img src={p.previewUrl} alt="" className="w-full h-full object-contain" />
                </button>
                <button type="button" disabled={disabled} onClick={() => remove(p.key)} aria-label={`Remover foto ${i + 1}`} data-testid={`button-remove-photo-${i}`}
                  className="absolute -top-1 -right-1 p-1 rounded-full bg-black/80 hover:bg-red-500 text-white disabled:opacity-50"><X className="w-3 h-3" /></button>
                {i === 0 ? (
                  <span className="absolute bottom-0 inset-x-0 text-[9px] text-center bg-violet-600/90 text-white">Principal</span>
                ) : (
                  <button type="button" disabled={disabled} onClick={() => makePrimary(p.key)} aria-label={`Tornar foto ${i + 1} principal`}
                    className="absolute bottom-0 inset-x-0 text-[9px] bg-black/70 text-white hover:bg-violet-600 flex items-center justify-center gap-0.5 disabled:opacity-50">
                    <Star className="w-2.5 h-2.5" /> Principal
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
