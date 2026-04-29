import { useEffect, useState } from "react";
import { TrendingUp, TrendingDown } from "lucide-react";
import { cn } from "@/lib/utils";

interface Rate {
  code: string;
  name: string;
  bid: string;
  pctChange: string;
}

export function CurrencyWidget() {
  const [rates, setRates] = useState<Rate[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchRates = async () => {
    try {
      const res = await fetch(
        "https://economia.awesomeapi.com.br/json/last/USD-BRL,EUR-BRL",
        { signal: AbortSignal.timeout(5000) }
      );
      const data = await res.json();
      setRates([
        {
          code: "USD",
          name: "Dólar",
          bid: parseFloat(data.USDBRL?.bid || "0").toFixed(2),
          pctChange: data.USDBRL?.pctChange || "0",
        },
        {
          code: "EUR",
          name: "Euro",
          bid: parseFloat(data.EURBRL?.bid || "0").toFixed(2),
          pctChange: data.EURBRL?.pctChange || "0",
        },
      ]);
    } catch {
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRates();
    const interval = setInterval(fetchRates, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return (
      <div className="grid grid-cols-2 gap-1.5 px-2 mb-1">
        {[0, 1].map(i => (
          <div key={i} className="h-14 rounded-xl bg-white/5 animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-1.5 px-2 mb-1">
      {rates.map(r => {
        const change = parseFloat(r.pctChange);
        const up = change >= 0;
        return (
          <div
            key={r.code}
            className={cn(
              "rounded-xl border px-2.5 py-2 space-y-0.5 transition-colors",
              up
                ? "bg-emerald-500/8 border-emerald-500/20"
                : "bg-destructive/8 border-destructive/20"
            )}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-white/60">{r.code}/BRL</span>
              {up
                ? <TrendingUp className="w-3 h-3 text-emerald-400" />
                : <TrendingDown className="w-3 h-3 text-destructive" />}
            </div>
            <p className="text-sm font-bold text-white leading-none">R$ {r.bid}</p>
            <p className={cn("text-[10px] font-medium leading-none", up ? "text-emerald-400" : "text-destructive")}>
              {up ? "+" : ""}{change.toFixed(2)}%
            </p>
          </div>
        );
      })}
    </div>
  );
}
