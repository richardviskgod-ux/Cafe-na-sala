import { customFetch } from "@workspace/api-client-react";
import { useEffect, useState, useRef } from "react";
import { TrendingUp, TrendingDown } from "lucide-react";
import { cn } from "@/lib/utils";

interface Rate {
  code: string;
  flag: string;
  name: string;
  bid: string;
  pctChange: string;
  updated: Date;
}

export function CurrencyWidget() {
  const [rates, setRates] = useState<Rate[]>([]);
  const [loading, setLoading] = useState(true);
  const [pulse, setPulse] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const prevRates = useRef<Rate[]>([]);

  const fetchRates = async () => {
    try {
      const res = await customFetch(
        `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/exchange-rates`,
        { ...({ signal: AbortSignal.timeout(6000) }), responseType: "response" }
      );
      if (!res.ok) throw new Error("Exchange rate provider unavailable");
      const data = await res.json();
      if (!data.available) throw new Error(data.reason || "Exchange rate provider unavailable");
      if (!Number.isFinite(Number(data.USDBRL?.bid)) || !Number.isFinite(Number(data.EURBRL?.bid))) {
        throw new Error("Invalid exchange rate response");
      }
      const next: Rate[] = [
        {
          code: "USD",
          flag: "🇺🇸",
          name: "Dólar",
          bid: parseFloat(data.USDBRL?.bid || "0").toFixed(2),
          pctChange: data.USDBRL?.pctChange || "0",
          updated: new Date(),
        },
        {
          code: "EUR",
          flag: "🇪🇺",
          name: "Euro",
          bid: parseFloat(data.EURBRL?.bid || "0").toFixed(2),
          pctChange: data.EURBRL?.pctChange || "0",
          updated: new Date(),
        },
      ];

      const changed = prevRates.current.length === 0 ||
        next.some((r, i) => r.bid !== prevRates.current[i]?.bid);

      if (changed) {
        setPulse(true);
        setTimeout(() => setPulse(false), 800);
      }

      prevRates.current = next;
      setRates(next);
      setUnavailable(false);
    } catch {
      setUnavailable(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRates();
    const interval = setInterval(fetchRates, 30_000);
    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return (
      <div className="px-2 mb-1 space-y-1.5">
        {[0, 1].map(i => (
          <div key={i} className="h-12 rounded-xl bg-white/5 animate-pulse" />
        ))}
      </div>
    );
  }

  if (unavailable) {
    return (
      <div role="status" className="px-3 py-2 text-xs text-muted-foreground">
        Cotações temporariamente indisponíveis.
      </div>
    );
  }

  return (
    <div className="px-2 mb-1 space-y-1.5">
      {/* Live indicator */}
      <div className="flex items-center gap-1.5 px-1">
        <span className={cn(
          "w-1.5 h-1.5 rounded-full transition-colors",
          pulse ? "bg-yellow-400" : "bg-emerald-400"
        )} style={{ boxShadow: pulse ? "0 0 6px #facc15" : "0 0 6px #4ade80" }} />
        <span className="text-[10px] text-white/30 font-medium tracking-wide">AO VIVO</span>
        <span className="ml-auto text-[9px] text-white/20">30s</span>
      </div>

      {rates.map(r => {
        const change = parseFloat(r.pctChange);
        const up = change >= 0;
        return (
          <div
            key={r.code}
            className={cn(
              "rounded-xl border px-3 py-2 flex items-center gap-2.5 transition-all",
              pulse ? "scale-[1.01]" : "",
              up ? "bg-emerald-500/8 border-emerald-500/25" : "bg-red-500/8 border-red-500/25"
            )}
          >
            <span className="text-xl leading-none">{r.flag}</span>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1">
                <span className="text-[10px] font-bold text-white/50">{r.code}</span>
                <span className="text-[9px] text-white/25">→</span>
                <span className="text-[9px] font-bold text-white/30 flex items-center gap-0.5">🇧🇷 BRL</span>
              </div>
              <p className="text-sm font-bold text-white leading-tight">R$ {r.bid}</p>
            </div>
            <div className="text-right shrink-0">
              {up
                ? <TrendingUp className="w-3 h-3 text-emerald-400 mb-0.5 ml-auto" />
                : <TrendingDown className="w-3 h-3 text-red-400 mb-0.5 ml-auto" />}
              <p className={cn("text-[10px] font-bold leading-none", up ? "text-emerald-400" : "text-red-400")}>
                {up ? "+" : ""}{change.toFixed(2)}%
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
