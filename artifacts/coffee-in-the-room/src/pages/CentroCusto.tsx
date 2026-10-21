import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { FolderKanban, Plus, Trash2, Pencil, Download, TrendingUp, TrendingDown } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface CostCenter { id: number; name: string; budget?: number; description?: string; color?: string; }
interface Expense { id: number; description: string; amount: number; category?: string; date?: string; costCenter?: string; }

const COLORS = ["#6d28d9", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#ec4899", "#8b5cf6", "#14b8a6"];
const emptyForm = { name: "", budget: "", description: "", color: COLORS[0] };

export default function CentroCusto() {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<CostCenter | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [filterCenter, setFilterCenter] = useState("all");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: centers = [] } = useQuery<CostCenter[]>({
    queryKey: ["cost-centers"], queryFn: () => apiFetch("/api/cost-centers"), retry: false, initialData: [],
  });
  const { data: expenses = [] } = useQuery<Expense[]>({
    queryKey: ["expenses"], queryFn: () => apiFetch("/api/expenses"), retry: false, initialData: [],
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/cost-centers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["cost-centers"] }); toast({ title: "Centro criado!" }); setOpen(false); setForm(emptyForm); },
    onError: () => toast({ title: "Erro ao criar centro", variant: "destructive" }),
  });

  const update = useMutation({
    mutationFn: (data: any) => apiFetch(`/api/cost-centers/${editing!.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["cost-centers"] }); toast({ title: "Centro atualizado!" }); setOpen(false); setEditing(null); setForm(emptyForm); },
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/cost-centers/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cost-centers"] }),
  });

  const centerStats = useMemo(() => (centers as CostCenter[]).map(c => {
    const cExpenses = (expenses as Expense[]).filter(e => e.costCenter === c.name);
    const spent = cExpenses.reduce((a, e) => a + (parseFloat(e.amount as any) || 0), 0);
    const budget = c.budget || 0;
    const pct = budget > 0 ? (spent / budget) * 100 : 0;
    return { ...c, spent, count: cExpenses.length, pct, remaining: budget - spent };
  }), [centers, expenses]);

  const uncategorized = useMemo(() => {
    const centerNames = new Set((centers as CostCenter[]).map(c => c.name));
    return (expenses as Expense[]).filter(e => !e.costCenter || !centerNames.has(e.costCenter));
  }, [centers, expenses]);

  const totalSpent = centerStats.reduce((a, c) => a + c.spent, 0);
  const totalBudget = centerStats.reduce((a, c) => a + (c.budget || 0), 0);

  const filteredExpenses = useMemo(() => {
    if (filterCenter === "all") return expenses as Expense[];
    if (filterCenter === "uncategorized") return uncategorized;
    return (expenses as Expense[]).filter(e => e.costCenter === filterCenter);
  }, [expenses, filterCenter, uncategorized]);

  function openCreate() { setEditing(null); setForm(emptyForm); setOpen(true); }
  function openEdit(c: CostCenter) { setEditing(c); setForm({ name: c.name, budget: c.budget?.toString() || "", description: c.description || "", color: c.color || COLORS[0] }); setOpen(true); }

  function exportCSV() {
    const rows = [
      ["Centro de Custo", "Orçamento", "Gasto", "Saldo", "% Usado", "N° Despesas"],
      ...centerStats.map(c => [c.name, c.budget?.toFixed(2) || "0", c.spent.toFixed(2), c.remaining.toFixed(2), c.pct.toFixed(1), c.count]),
    ];
    const blob = new Blob([rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "centros-custo.csv"; a.click();
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <FolderKanban className="w-8 h-8 text-teal-400" /> Centros de Custo
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Organize e controle gastos por área ou departamento</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="border-white/10 text-muted-foreground" onClick={exportCSV}>
              <Download className="w-4 h-4 mr-2" /> CSV
            </Button>
            <Button onClick={openCreate} className="bg-teal-600 hover:bg-teal-700">
              <Plus className="w-4 h-4 mr-2" /> Novo Centro
            </Button>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Centros Ativos", value: centers.length, color: "text-teal-400", bg: "bg-teal-400/10 border-teal-400/20" },
            { label: "Total Orçado", value: formatCurrency(totalBudget), color: "text-blue-400", bg: "bg-blue-400/10 border-blue-400/20" },
            { label: "Total Gasto", value: formatCurrency(totalSpent), color: "text-red-400", bg: "bg-red-400/10 border-red-400/20" },
            { label: "Saldo Total", value: formatCurrency(totalBudget - totalSpent), color: totalBudget - totalSpent >= 0 ? "text-emerald-400" : "text-red-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
          ].map(k => (
            <Card key={k.label} className={`border ${k.bg}`}>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{k.label}</p>
                <p className={cn("text-xl font-bold", k.color)}>{k.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Centers grid */}
        {centerStats.length === 0 ? (
          <Card className="bg-black/20 border-white/5">
            <CardContent className="py-12 text-center text-muted-foreground">
              <FolderKanban className="w-12 h-12 mx-auto mb-3 opacity-20" />
              <p className="text-base mb-1">Nenhum centro de custo criado</p>
              <p className="text-sm">Crie centros para organizar suas despesas por área (ex: Marketing, Operações, TI)</p>
              <Button className="mt-4 bg-teal-600 hover:bg-teal-700" onClick={openCreate}>
                <Plus className="w-4 h-4 mr-2" /> Criar Primeiro Centro
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {centerStats.map(c => (
              <Card key={c.id} className="bg-black/20 border-white/5 hover:border-white/10 transition-colors">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full" style={{ backgroundColor: c.color || "#6d28d9" }} />
                      <p className="text-white font-semibold">{c.name}</p>
                    </div>
                    <div className="flex gap-1">
                      <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground hover:text-white" onClick={() => openEdit(c)}>
                        <Pencil className="w-3 h-3" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground hover:text-red-400" onClick={() => remove.mutate(c.id)}>
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </div>
                  </div>
                  {c.description && <p className="text-xs text-muted-foreground mb-3">{c.description}</p>}
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs">
                      <span className="text-muted-foreground">Gasto</span>
                      <span className={cn("font-bold", c.pct >= 100 ? "text-red-400" : c.pct >= 80 ? "text-yellow-400" : "text-emerald-400")}>
                        {formatCurrency(c.spent)}
                        {c.budget ? ` / ${formatCurrency(c.budget)}` : ""}
                      </span>
                    </div>
                    {c.budget ? (
                      <>
                        <div className="h-2 bg-white/5 rounded-full overflow-hidden">
                          <div className={cn("h-full rounded-full transition-all", c.pct >= 100 ? "bg-red-500" : c.pct >= 80 ? "bg-yellow-500" : "bg-emerald-500")}
                            style={{ width: `${Math.min(100, c.pct)}%` }} />
                        </div>
                        <div className="flex justify-between text-xs">
                          <span className="text-muted-foreground">{c.pct.toFixed(1)}% usado</span>
                          <span className={c.remaining >= 0 ? "text-emerald-400" : "text-red-400"}>
                            Saldo: {formatCurrency(c.remaining)}
                          </span>
                        </div>
                      </>
                    ) : (
                      <p className="text-xs text-muted-foreground">Sem orçamento definido</p>
                    )}
                    <p className="text-xs text-muted-foreground">{c.count} despesa(s)</p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Expenses by center */}
        {(expenses as Expense[]).length > 0 && (
          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-4">
              <div className="flex items-center gap-3 mb-4 flex-wrap">
                <h2 className="text-sm font-semibold text-white">Despesas por Centro</h2>
                <select value={filterCenter} onChange={e => setFilterCenter(e.target.value)}
                  className="bg-black/30 border border-white/10 rounded-lg px-2 py-1 text-xs text-white">
                  <option value="all">Todos</option>
                  {(centers as CostCenter[]).map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                  <option value="uncategorized">Sem Centro</option>
                </select>
              </div>
              <div className="space-y-1 max-h-[35vh] overflow-y-auto">
                {filteredExpenses.length === 0 ? (
                  <p className="text-muted-foreground text-sm text-center py-4">Nenhuma despesa no filtro.</p>
                ) : (
                  filteredExpenses.map(e => {
                    const center = (centers as CostCenter[]).find(c => c.name === e.costCenter);
                    return (
                      <div key={e.id} className="flex items-center gap-3 py-1.5 px-2 hover:bg-white/3 rounded-lg">
                        <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: center?.color || "#6b7280" }} />
                        <p className="text-sm text-white flex-1 truncate">{e.description}</p>
                        <p className="text-xs text-muted-foreground shrink-0">{e.costCenter || "Sem centro"}</p>
                        <p className="text-sm text-red-400 font-bold shrink-0">{formatCurrency(parseFloat(e.amount as any) || 0)}</p>
                      </div>
                    );
                  })
                )}
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Create/Edit dialog */}
      <Dialog open={open} onOpenChange={v => { setOpen(v); if (!v) { setEditing(null); setForm(emptyForm); } }}>
        <DialogContent className="bg-zinc-900 border-white/10">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <FolderKanban className="w-5 h-5 text-teal-400" /> {editing ? "Editar" : "Criar"} Centro de Custo
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Nome *</label>
              <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                placeholder="ex: Marketing, Operações, TI..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Orçamento Mensal (R$)</label>
              <Input type="number" value={form.budget} onChange={e => setForm(f => ({ ...f, budget: e.target.value }))}
                placeholder="0,00 (opcional)" className="bg-black/30 border-white/10 text-white" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Descrição</label>
              <Input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                placeholder="Descrição do centro de custo..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-2 block">Cor</label>
              <div className="flex gap-2 flex-wrap">
                {COLORS.map(c => (
                  <button key={c} onClick={() => setForm(f => ({ ...f, color: c }))}
                    className={cn("w-7 h-7 rounded-full border-2 transition-all", form.color === c ? "border-white scale-110" : "border-transparent hover:scale-105")}
                    style={{ backgroundColor: c }} />
                ))}
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => { setOpen(false); setEditing(null); setForm(emptyForm); }}>Cancelar</Button>
              <Button className="flex-1 bg-teal-600 hover:bg-teal-700"
                disabled={!form.name}
                onClick={() => {
                  const data = { name: form.name, budget: form.budget ? parseFloat(form.budget) : null, description: form.description || null, color: form.color };
                  editing ? update.mutate(data) : create.mutate(data);
                }}>
                {editing ? "Salvar" : "Criar Centro"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
