import { useState, useRef, useEffect, useCallback } from "react";
import { Minus, Square, Copy, X, GripHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";

interface FloatingWindowProps {
  title: string;
  subtitle?: string;
  icon?: React.ComponentType<{ className?: string }>;
  badge?: string;
  state: "open" | "minimized" | "closed";
  onStateChange: (next: "open" | "minimized" | "closed") => void;
  children: React.ReactNode;
}

export function FloatingWindow({
  title,
  subtitle,
  icon: Icon,
  badge,
  state,
  onStateChange,
  children,
}: FloatingWindowProps) {
  const [maximized, setMaximized] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({ dragging: false, startX: 0, startY: 0, originX: 0, originY: 0 });

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (maximized) return;
      if ((e.target as HTMLElement).closest("button")) return;
      dragRef.current = {
        dragging: true,
        startX: e.clientX,
        startY: e.clientY,
        originX: pos.x,
        originY: pos.y,
      };
      e.preventDefault();
    },
    [maximized, pos.x, pos.y],
  );

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!dragRef.current.dragging) return;
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      const maxX = Math.max(120, Math.floor(window.innerWidth * 0.35));
      const maxY = Math.max(80, Math.floor(window.innerHeight * 0.3));
      const nextX = Math.max(-maxX, Math.min(maxX, dragRef.current.originX + dx));
      const nextY = Math.max(-40, Math.min(maxY, dragRef.current.originY + dy));
      setPos({ x: nextX, y: nextY });
    };
    const onUp = () => {
      dragRef.current.dragging = false;
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, []);

  const toggleMaximize = () => {
    setMaximized((prev) => {
      if (!prev) setPos({ x: 0, y: 0 });
      return !prev;
    });
  };

  if (state === "closed") {
    return (
      <div className="flex-1 flex items-center justify-center p-6 min-h-[calc(100vh-64px)]">
        <div className="flex flex-col items-center gap-3 text-center bg-black/35 border border-white/10 backdrop-blur-xl rounded-2xl px-7 py-6 shadow-2xl max-w-md">
          <p className="text-sm text-muted-foreground">
            Janela fechada. Passe o mouse sobre qualquer aba na barra superior para abrir uma tela ou clique abaixo para restaurar <strong className="text-white">{title}</strong>.
          </p>
          <button
            type="button"
            onClick={() => onStateChange("open")}
            className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-colors shadow-lg shadow-violet-600/25"
          >
            Reabrir {title}
          </button>
        </div>
      </div>
    );
  }

  if (state === "minimized") {
    return (
      <>
        <div className="flex-1 min-h-[calc(100vh-64px)] flex items-center justify-center p-6 pointer-events-none">
          <p className="text-xs text-muted-foreground/70 bg-black/25 border border-white/5 px-4 py-2 rounded-full backdrop-blur-md">
            Janela minimizada na barra inferior
          </p>
        </div>
        {/* Windows-style taskbar dock pill */}
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40">
          <div className="flex items-center gap-2 pl-3 pr-2 py-2 rounded-2xl bg-[#130829]/95 border border-violet-500/35 shadow-2xl shadow-black/60 backdrop-blur-xl">
            <button
              type="button"
              onClick={() => onStateChange("open")}
              className="flex items-center gap-2.5 text-left hover:text-violet-200 transition-colors"
              title="Restaurar janela"
            >
              {Icon && <Icon className="w-4 h-4 text-violet-400 shrink-0" />}
              <span className="text-xs font-semibold text-white max-w-[200px] truncate">{title}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-300 font-medium">
                Restaurar
              </span>
            </button>
            <button
              type="button"
              onClick={() => onStateChange("closed")}
              className="p-1 rounded-lg text-muted-foreground hover:text-white hover:bg-red-500/20 transition-colors"
              title="Fechar janela"
              aria-label="Fechar janela"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </>
    );
  }

  return (
    <div className="fixed inset-x-0 top-[60px] bottom-0 z-10 flex items-center justify-center p-2 sm:p-4 pointer-events-none">
      <section
        aria-label={title}
        style={
          maximized
            ? undefined
            : { transform: `translate3d(${pos.x}px, ${pos.y}px, 0)` }
        }
        className={cn(
          "pointer-events-auto flex flex-col bg-[#0e061e]/92 backdrop-blur-2xl border border-white/12 shadow-[0_24px_80px_rgba(0,0,0,0.65)] overflow-hidden transition-[width,height,border-radius] duration-200",
          maximized
            ? "w-full h-full rounded-xl"
            : "w-full max-w-[1280px] h-full max-h-[calc(100vh-88px)] rounded-2xl",
        )}
      >
        {/* Windows-style title bar */}
        <div
          onMouseDown={handleMouseDown}
          onDoubleClick={toggleMaximize}
          className={cn(
            "shrink-0 flex items-center justify-between gap-3 px-3.5 py-2 bg-gradient-to-r from-[#1a0d36]/95 via-[#140a2a]/95 to-[#1a0d36]/95 border-b border-white/10 select-none",
            !maximized && "cursor-grab active:cursor-grabbing",
          )}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-6 h-6 rounded-lg bg-violet-500/20 border border-violet-500/30 flex items-center justify-center shrink-0">
              {Icon ? (
                <Icon className="w-3.5 h-3.5 text-violet-300" />
              ) : (
                <GripHorizontal className="w-3.5 h-3.5 text-violet-300" />
              )}
            </div>
            <div className="min-w-0 flex items-center gap-2">
              <span className="text-xs sm:text-sm font-semibold text-white truncate">{title}</span>
              {subtitle && (
                <span className="hidden md:inline text-[11px] text-muted-foreground truncate">
                  · {subtitle}
                </span>
              )}
              {badge && (
                <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/5 border border-white/10 text-violet-200">
                  {badge}
                </span>
              )}
            </div>
          </div>

          {/* Windows controls: Minimize, Maximize/Restore, Close */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onStateChange("minimized")}
              className="w-8 h-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-white hover:bg-white/10 transition-colors"
              title="Minimizar janela"
              aria-label="Minimizar janela"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={toggleMaximize}
              className="w-8 h-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-white hover:bg-white/10 transition-colors"
              title={maximized ? "Restaurar tamanho" : "Maximizar janela"}
              aria-label={maximized ? "Restaurar tamanho" : "Maximizar janela"}
            >
              {maximized ? <Copy className="w-3.5 h-3.5" /> : <Square className="w-3 h-3" />}
            </button>
            <button
              type="button"
              onClick={() => onStateChange("closed")}
              className="w-8 h-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-white hover:bg-red-500/80 transition-colors"
              title="Fechar janela (ESC)"
              aria-label="Fechar janela"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Window body with independent internal scroll */}
        <div
          data-app-scroll-container
          className="flex-1 overflow-y-auto overflow-x-hidden p-4 md:p-6 relative"
        >
          <div className="absolute top-[-20%] right-[-10%] w-[460px] h-[460px] bg-primary/15 rounded-full blur-[120px] pointer-events-none opacity-40" />
          <div className="relative z-10 max-w-6xl mx-auto">{children}</div>
        </div>
      </section>
    </div>
  );
}
