import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { Search, Package, Users, Compass, CornerDownLeft } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useListClients, useListProducts, getListClientsQueryKey, getListProductsQueryKey } from "@workspace/api-client-react";
import { cn, formatCurrency } from "@/lib/utils";
import { getAllSearchableRoutes, isItemAllowedForProfile, type BusinessProfile } from "@/lib/navigation";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  businessProfile: BusinessProfile;
}

interface SearchResult {
  id: string;
  group: "Telas" | "Produtos" | "Clientes";
  title: string;
  subtitle?: string;
  badge?: string;
  href: string;
}

export function QuickSearchPalette({ open, onOpenChange, businessProfile }: Props) {
  const [, navigate] = useLocation();
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);

  const { data: products = [] } = useListProducts({
    query: { queryKey: getListProductsQueryKey(), staleTime: 30_000, enabled: open },
  });
  const { data: clients = [] } = useListClients({
    query: { queryKey: getListClientsQueryKey(), staleTime: 30_000, enabled: open },
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIndex(0);
    }
  }, [open]);

  const allRoutes = useMemo(() => getAllSearchableRoutes(), []);

  const results = useMemo<SearchResult[]>(() => {
    const q = query.trim().toLowerCase();
    const out: SearchResult[] = [];

    const matchedRoutes = allRoutes
      .filter((r) => {
        if (!q) return isItemAllowedForProfile(r, businessProfile);
        return (
          r.name.toLowerCase().includes(q) ||
          r.href.toLowerCase().includes(q) ||
          (r.keywords ?? []).some((k) => k.toLowerCase().includes(q))
        );
      })
      .slice(0, q ? 8 : 6);

    for (const r of matchedRoutes) {
      const hiddenInProfile = !isItemAllowedForProfile(r, businessProfile);
      out.push({
        id: `route:${r.href}`,
        group: "Telas",
        title: r.name,
        subtitle: hiddenInProfile ? "Disponível via busca rápida" : undefined,
        href: r.href,
      });
    }

    if (q) {
      const matchedProducts = products
        .filter((p) => {
          const anyP = p as any;
          return (
            p.name.toLowerCase().includes(q) ||
            (anyP.sku && String(anyP.sku).toLowerCase().includes(q)) ||
            (anyP.serialNumber && String(anyP.serialNumber).toLowerCase().includes(q)) ||
            (anyP.category && String(anyP.category).toLowerCase().includes(q))
          );
        })
        .slice(0, 6);

      for (const p of matchedProducts) {
        out.push({
          id: `product:${p.id}`,
          group: "Produtos",
          title: p.name,
          subtitle: `${formatCurrency(p.price)} • ${p.stock} un`,
          href: `/products?productId=${p.id}`,
        });
      }

      const matchedClients = clients
        .filter((c) => {
          return (
            c.name.toLowerCase().includes(q) ||
            (c.cpf && c.cpf.toLowerCase().includes(q)) ||
            (c.phone && c.phone.toLowerCase().includes(q))
          );
        })
        .slice(0, 6);

      for (const c of matchedClients) {
        out.push({
          id: `client:${c.id}`,
          group: "Clientes",
          title: c.name,
          subtitle: [c.cpf, c.phone].filter(Boolean).join(" • ") || "Cliente cadastrado",
          href: `/clients?search=${encodeURIComponent(c.name)}`,
        });
      }
    }

    return out;
  }, [query, allRoutes, businessProfile, products, clients]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const handleSelect = (item: SearchResult) => {
    onOpenChange(false);
    navigate(item.href);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (results.length ? (prev + 1) % results.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (results.length ? (prev - 1 + results.length) % results.length : 0));
    } else if (e.key === "Enter" && results[selectedIndex]) {
      e.preventDefault();
      handleSelect(results[selectedIndex]);
    }
  };

  const groups: Array<"Telas" | "Produtos" | "Clientes"> = ["Telas", "Produtos", "Clientes"];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 overflow-hidden bg-[#120b24] border border-violet-500/30 shadow-2xl shadow-violet-950/60 max-w-xl">
        <DialogTitle className="sr-only">Busca rápida</DialogTitle>
        <div className="flex items-center gap-3 px-4 py-3 border-b border-white/10">
          <Search className="w-4 h-4 text-violet-400 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Buscar telas, produtos ou clientes..."
            className="flex-1 bg-transparent text-sm text-white placeholder:text-muted-foreground outline-none"
          />
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground bg-white/5 border border-white/10 rounded">
            ESC
          </kbd>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2 space-y-3">
          {results.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              Nenhum resultado encontrado para "{query}".
            </div>
          ) : (
            groups.map((group) => {
              const items = results.filter((r) => r.group === group);
              if (items.length === 0) return null;
              const GroupIcon = group === "Produtos" ? Package : group === "Clientes" ? Users : Compass;
              return (
                <div key={group}>
                  <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <GroupIcon className="w-3 h-3 text-violet-400" />
                    {group}
                  </div>
                  <div className="space-y-0.5 mt-0.5">
                    {items.map((item) => {
                      const flatIndex = results.findIndex((r) => r.id === item.id);
                      const active = flatIndex === selectedIndex;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setSelectedIndex(flatIndex)}
                          onClick={() => handleSelect(item)}
                          className={cn(
                            "w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left transition-colors",
                            active
                              ? "bg-violet-500/20 text-white border border-violet-500/30"
                              : "text-white/80 hover:bg-white/5 border border-transparent"
                          )}
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">{item.title}</p>
                            {item.subtitle && (
                              <p className="text-xs text-muted-foreground truncate">{item.subtitle}</p>
                            )}
                          </div>
                          {active && <CornerDownLeft className="w-3.5 h-3.5 text-violet-300 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-white/10 bg-black/20 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>Use as setas para navegar e Enter para abrir</span>
          <span className="font-mono">Ctrl + K</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
