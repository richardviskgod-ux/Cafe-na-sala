import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useListProducts } from "@workspace/api-client-react";
import { ClipboardList, Plus, CheckCircle, Clock, AlertTriangle, Save, ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface CountItem { productId: number; name: string; systemQty: number; countedQty: number; diff: number; }
interface InventoryCount { id: number; countDate: string; status: string; notes: string | null; items: CountItem[]; createdAt: string; }

export default function Inventario() {
  const [activeCount, setActiveCount] = useState<InventoryCount | null>(null);
  const [countItems, setCountItems] = useState<{ id: number; name: string; system: number; counted: string }[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: products = [] } = useListProducts();
  const { data: counts = [] } = useQuery<InventoryCount[]>({
    queryKey: ["inventory-counts"],
    queryFn: () => apiFetch("/api/inventory-counts"),
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/inventory-counts", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["inventory-counts"] });
      toast({ title: "Contagem iniciada!" });
      setActiveCount(data);
    },
  });

  const updateCount = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => apiFetch(`/api/inventory-counts/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["inventory-counts"] }); toast({ title: "Contagem salva!" }); },
  });

  const startNewCount = () => {
    const items = (products as any[]).map(p => ({ id: p.id, name: p.name, system: p.stock || 0, counted: String(p.stock || 0) }));
    setCountItems(items);
    create.mutate({
      countDate: new Date().toISOString().substring(0, 10),
      items: items.map(i => ({ productId: i.id, name: i.name, systemQty: i.system, countedQty: i.system, diff: 0 })),
    });
  };

  const saveCount = (status: string) => {
    if (!activeCount) return;
    const items = countItems.map(i => ({
      productId: i.id, name: i.name, systemQty: i.system,
      countedQty: parseInt(i.counted) || 0, diff: (parseInt(i.counted) || 0) - i.system,
    }));
    updateCount.mutate({ id: activeCount.id, data: { items, status } });
    if (status === "completed") setActiveCount(null);
  };

  const discrepancies = useMemo(() => countItems.filter(i => (parseInt(i.counted) || 0) !== i.system), [countItems]);

  const pending = (counts as InventoryCount[]).filter(c => c.status === "draft");
  const completed = (counts as InventoryCount[]).filter(c => c.status === "completed");

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <ClipboardList className="w-8 h-8 text-cyan-400" /> Inventário / Contagem
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Realize contagens físicas e identifique divergências</p>
          </div>
          {!activeCount && (
            <Button onClick={startNewCount} disabled={create.isPending || (products as any[]).length === 0}
              className="bg-cyan-600 hover:bg-cyan-700">
              <Plus className="w-4 h-4 mr-2" /> Iniciar Contagem
            </Button>
          )}
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Contagens Realizadas", value: completed.length, color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20", icon: CheckCircle },
            { label: "Em Andamento", value: pending.length, color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20", icon: Clock },
            { label: "Produtos", value: (products as any[]).length, color: "text-cyan-400", bg: "bg-cyan-400/10 border-cyan-400/20", icon: ClipboardList },
          ].map(s => (
            <Card key={s.label} className={`border ${s.bg}`}>
              <CardContent className="p-4 flex items-center gap-3">
                <s.icon className={`w-8 h-8 ${s.color} shrink-0`} />
                <div>
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                  <p className={`text-xl font-bold ${s.color}`}>{s.value}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Active count */}
        {activeCount && countItems.length > 0 && (
          <Card className="bg-cyan-500/5 border-cyan-500/20">
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-white font-semibold flex items-center gap-2">
                    <Clock className="w-4 h-4 text-cyan-400" /> Contagem em andamento
                  </h2>
                  <p className="text-xs text-muted-foreground">{countItems.length} produtos • {discrepancies.length} divergências</p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" className="border-white/10 text-muted-foreground h-8"
                    onClick={() => saveCount("draft")}>
                    <Save className="w-3.5 h-3.5 mr-1" /> Salvar Rascunho
                  </Button>
                  <Button size="sm" className="bg-cyan-600 hover:bg-cyan-700 h-8"
                    onClick={() => saveCount("completed")}>
                    <CheckCircle className="w-3.5 h-3.5 mr-1" /> Finalizar
                  </Button>
                </div>
              </div>

              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {countItems.map((item, i) => {
                  const counted = parseInt(item.counted) || 0;
                  const diff = counted - item.system;
                  const isDiff = diff !== 0;
                  return (
                    <div key={item.id} className={cn("flex items-center gap-3 py-2 px-3 rounded-lg border",
                      isDiff ? "border-orange-400/30 bg-orange-500/5" : "border-white/5 bg-white/2")}>
                      <p className="flex-1 text-sm text-white truncate">{item.name}</p>
                      <span className="text-xs text-muted-foreground w-16 text-right">Sistema: {item.system}</span>
                      <Input value={item.counted} onChange={e => {
                        const items = [...countItems];
                        items[i] = { ...items[i], counted: e.target.value };
                        setCountItems(items);
                      }}
                        type="number" className="bg-black/30 border-white/10 text-white w-20 h-7 text-xs text-center" />
                      {isDiff && (
                        <span className={cn("text-xs font-bold w-12 text-right", diff > 0 ? "text-emerald-400" : "text-red-400")}>
                          {diff > 0 ? "+" : ""}{diff}
                        </span>
                      )}
                      {!isDiff && <span className="w-12" />}
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}

        {/* History */}
        <Card className="bg-black/20 border-white/5">
          <CardContent className="p-4">
            <button className="flex items-center gap-2 text-sm font-semibold text-white w-full"
              onClick={() => setShowHistory(!showHistory)}>
              {showHistory ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              Histórico de Contagens ({completed.length})
            </button>
            {showHistory && (
              <div className="mt-3 space-y-2">
                {completed.length === 0 && <p className="text-xs text-muted-foreground py-2">Nenhuma contagem finalizada ainda.</p>}
                {completed.map(count => {
                  const diffs = count.items.filter(i => i.diff !== 0);
                  return (
                    <div key={count.id} className="p-3 bg-white/5 border border-white/10 rounded-xl">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm text-white font-medium">{new Date(count.countDate + "T12:00:00").toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" })}</p>
                          <p className="text-xs text-muted-foreground">{count.items.length} produtos • {diffs.length} divergências</p>
                        </div>
                        <span className="text-xs text-emerald-400 bg-emerald-400/10 px-2 py-0.5 rounded-full border border-emerald-400/20">Concluída</span>
                      </div>
                      {diffs.length > 0 && (
                        <div className="mt-2 space-y-1">
                          {diffs.map((item, i) => (
                            <div key={i} className="flex items-center justify-between text-xs">
                              <span className="text-muted-foreground">{item.name}</span>
                              <span className={cn("font-bold", item.diff > 0 ? "text-emerald-400" : "text-red-400")}>
                                {item.diff > 0 ? "+" : ""}{item.diff} un
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
