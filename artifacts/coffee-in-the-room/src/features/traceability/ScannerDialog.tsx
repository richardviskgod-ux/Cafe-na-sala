import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { inputCls } from "./ui";

type Detector = { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> };

function Body({ onResult }: { onResult: (v: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const cb = useRef(onResult);
  cb.current = onResult;
  const supported = typeof window !== "undefined" && "BarcodeDetector" in window && !!navigator.mediaDevices?.getUserMedia;
  const [msg, setMsg] = useState<string>(
    supported ? "Aguardando permissão da câmera..." : "Leitura por câmera não suportada neste navegador. Digite o código abaixo.",
  );
  const [manual, setManual] = useState("");

  useEffect(() => {
    if (!supported) return;
    let stop = false;
    let raf = 0;
    let stream: MediaStream | null = null;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } } });
        if (stop) { stream.getTracks().forEach((t) => t.stop()); return; }
        const v = videoRef.current;
        if (!v) return;
        v.srcObject = stream;
        await v.play();
        const Ctor = (window as unknown as { BarcodeDetector: new () => Detector }).BarcodeDetector;
        const det = new Ctor();
        setMsg("Aponte para o código de barras ou QR da peça.");
        const loop = async () => {
          if (stop) return;
          try {
            const r = await det.detect(v);
            if (r[0]?.rawValue) { cb.current(r[0].rawValue); return; }
          } catch { /* frame sem leitura */ }
          raf = requestAnimationFrame(loop);
        };
        loop();
      } catch (e) {
        const name = (e as { name?: string }).name;
        setMsg(name === "NotAllowedError" ? "Permissão da câmera negada. Use a digitação manual." : "Não foi possível abrir a câmera. Use a digitação manual.");
      }
    })();
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [supported]);

  return (
    <div className="space-y-3">
      {supported && (
        <div className="relative rounded-xl overflow-hidden bg-black aspect-video border border-white/10">
          <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
          <div className="absolute inset-8 border-2 border-primary/70 rounded-xl pointer-events-none" />
        </div>
      )}
      <p className="text-xs text-muted-foreground" data-testid="text-scan-status">{msg}</p>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (manual.trim()) onResult(manual.trim()); }}>
        <input className={inputCls} value={manual} onChange={(e) => setManual(e.target.value)} placeholder="Número de série, GTIN ou YUKI:UNIT:..." data-testid="input-scan-manual" />
        <Button type="submit" data-testid="button-scan-manual">Buscar</Button>
      </form>
    </div>
  );
}

export function ScannerDialog({ open, onClose, onResult }: { open: boolean; onClose: () => void; onResult: (v: string) => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="bg-[#1a0a2e] border-white/10 max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-white">Ler código</DialogTitle>
          <p className="text-xs text-muted-foreground mt-1">A leitura acontece no próprio aparelho; nada é enviado a serviços externos.</p>
        </DialogHeader>
        {open && <Body onResult={onResult} />}
      </DialogContent>
    </Dialog>
  );
}
