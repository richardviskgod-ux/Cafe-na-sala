import { useMemo, useState, useRef, useEffect } from "react";
import { Bell, AlertTriangle, Package, Wallet, Calendar } from "lucide-react";
import { useListProducts, useListCashFlow, useListClients } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/utils";

interface Alert {
  id: string;
  type: "warning" | "danger" | "info";
  icon: React.ElementType;
  title: string;
  description: string;
}

export function AlertsBell() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const { data: products = [] } = useListProducts();
  const { data: cashflow = [] } = useListCashFlow();
  const { data: clients = [] } = useListClients();

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  const alerts = useMemo((): Alert[] => {
    const list: Alert[] = [];

    // Stock alerts
    const outOfStock = (products as any[]).filter(p => p.stock === 0);
    const lowStock = (products as any[]).filter(p => p.minStock > 0 && p.stock > 0 && p.stock <= p.minStock);
    if (outOfStock.length > 0) {
      list.push({
        id: "out-stock",
        type: "danger",
        icon: Package,
        title: `${outOfStock.length} produto${outOfStock.length > 1 ? "s" : ""} sem estoque`,
        description: outOfStock.slice(0, 3).map((p: any) => p.name).join(", ") + (outOfStock.length > 3 ? "..." : ""),
      });
    }
    if (lowStock.length > 0) {
      list.push({
        id: "low-stock",
        type: "warning",
        icon: Package,
        title: `${lowStock.length} produto${lowStock.length > 1 ? "s" : ""} com estoque baixo`,
        description: lowStock.slice(0, 3).map((p: any) => `${p.name} (${p.stock} un)`).join(", "),
      });
    }

    // Cash flow alert
    const balance = (cashflow as any[]).reduce((acc: number, e: any) =>
      e.type === "income" ? acc + e.amount : acc - e.amount, 0);
    if (balance < 0) {
      list.push({
        id: "negative-cash",
        type: "danger",
        icon: Wallet,
        title: "Caixa negativo!",
        description: `Saldo atual: ${formatCurrency(balance)}`,
      });
    }

    // Birthday alert
    const today = new Date();
    const mm = String(today.getMonth() + 1).padStart(2, "0");
    const dd = String(today.getDate()).padStart(2, "0");
    const todayStr = `${mm}-${dd}`;
    const birthdays = clients.filter((c: any) => c.birthday && c.birthday.substring(5) === todayStr);
    if (birthdays.length > 0) {
      list.push({
        id: "birthdays",
        type: "info",
        icon: Calendar,
        title: `${birthdays.length} aniversariante${birthdays.length > 1 ? "s" : ""} hoje!`,
        description: birthdays.map((b: any) => b.name).join(", "),
      });
    }

    return list;
  }, [products, cashflow, clients]);

  const typeStyle: Record<string, string> = {
    danger: "text-red-400 bg-red-400/10 border-red-400/20",
    warning: "text-orange-400 bg-orange-400/10 border-orange-400/20",
    info: "text-blue-400 bg-blue-400/10 border-blue-400/20",
  };

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(v => !v)}
        className={cn(
          "relative p-2 rounded-xl transition-colors",
          open ? "bg-white/10 text-white" : "text-muted-foreground hover:text-white hover:bg-white/5"
        )}
        title="Alertas do sistema"
      >
        <Bell className="w-5 h-5" />
        {alerts.length > 0 && (
          <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full ring-2 ring-background animate-pulse" />
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-80 bg-zinc-900 border border-white/10 rounded-2xl shadow-2xl z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Alertas</h3>
            <span className={cn("text-xs px-2 py-0.5 rounded-full font-medium",
              alerts.length > 0 ? "bg-red-400/10 text-red-400" : "bg-emerald-400/10 text-emerald-400"
            )}>
              {alerts.length > 0 ? `${alerts.length} novo${alerts.length > 1 ? "s" : ""}` : "Tudo em dia"}
            </span>
          </div>
          <div className="max-h-80 overflow-y-auto">
            {alerts.length === 0 ? (
              <div className="flex flex-col items-center py-8 gap-2">
                <Bell className="w-8 h-8 text-emerald-400" />
                <p className="text-sm text-emerald-400 font-medium">Nenhum alerta</p>
                <p className="text-xs text-muted-foreground">Seu sistema está em dia!</p>
              </div>
            ) : (
              <div className="p-2 space-y-2">
                {alerts.map(alert => (
                  <div key={alert.id} className={`flex items-start gap-3 p-3 rounded-xl border ${typeStyle[alert.type]}`}>
                    <alert.icon className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold">{alert.title}</p>
                      <p className="text-xs opacity-70 truncate mt-0.5">{alert.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
