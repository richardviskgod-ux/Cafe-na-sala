import { useEffect, useState } from "react";
import { toDataURL } from "qrcode";

export function UnitQr({ serial }: { serial: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const payload = `YUKI:UNIT:${serial}`;
  useEffect(() => {
    let alive = true;
    toDataURL(payload, { margin: 1, width: 240, color: { dark: "#1b102a", light: "#f4effa" } })
      .then((u) => alive && setSrc(u))
      .catch(() => alive && setSrc(null));
    return () => { alive = false; };
  }, [payload]);
  return (
    <div className="flex items-center gap-3">
      <div className="w-28 h-28 rounded-xl bg-[#f4effa] p-1 shrink-0 flex items-center justify-center">
        {src ? <img src={src} alt={`QR ${payload}`} className="w-full h-full" /> : <span className="text-[10px] text-[#1b102a]">QR indisponível</span>}
      </div>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">Conteúdo do QR</p>
        <p className="font-mono text-xs text-primary break-all" data-testid="text-qr-payload">{payload}</p>
        {src && (
          <a href={src} download={`${serial}.png`} className="text-xs underline text-white/80 mt-1 inline-block" data-testid="link-download-qr">
            Baixar PNG
          </a>
        )}
      </div>
    </div>
  );
}
