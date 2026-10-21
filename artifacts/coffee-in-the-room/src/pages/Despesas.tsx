import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  TrendingDown, Plus, Trash2, Pencil, Download,
  Calendar, DollarSign, Tag, RefreshCw, PieChart,
} from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Expense {
  id: number;
  category: string;
  description: string;
  amount: number;
  date: string;
  paymentMethod: string | null;
  supplierName: string | null;
  notes: string | null;
  recurring: boolean;
  recurringCycle: string | null;
}

const CATEGORIES = ["Aluguel", "Salários", "Fornecedores", "Energia/Água", "Internet/Tel", "Marketing", "Equipamentos", "Manutenção", "Impostos", "Outros"];
const PAYMENT_METHODS = ["Dinheiro", "PIX", "Cartão", "Boleto", "Transferência", "Débito Automático"];

const CATEGORY_COLORS: Record<string, string> = {
  "Aluguel": "text-red-400 bg-red-400/10 border-red-400/20",
  "Salários": "text-orange-400 bg-orange-400/10 border-orange-400/20",
  "Fornecedores": "text-amber-400 bg-amber-400/10 border-amber-400/20",
  "Energia/Água": "text-blue-400 bg-blue-400/10 border-blue-400/20",
  "Internet/Tel": "text-cyan-400 bg-cyan-400/10 border-cyan-400/20",
  "Marketing": "text-pink-400 bg-pink-400/10 border-pink-400/20",
  "Equipamentos": "text-violet-400 bg-violet-400/10 border-violet-400/20",
  "Manutenção": "text-yellow-400 bg-yellow-400/10 border-yellow-400/20",
  "Impostos": "text-red-500 bg-red-500/10 border-red-500/20",
};

function exportCSV(expenses: Expense[]) {
  const rows = [
    ["Data", "Categoria", "Descrição", "Valor", "Pagamento", "Fornecedor", "Recorrente"].join(","),
    ...expenses.map(e => [
      e.date, e.category, `"${e.description}"`, e.amount.toFixed(2),
      e.paymentMethod || "", e.supplierName || "", e.recurring ? "Sim" : "Não",
    ].join(","))
  ];
  const blob = new Blob([rows.join("\n")], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `despesas_${new Date().toISOString().split("T")[0]}.csv`;
  a.click();
}

const emptyForm = {
  category: "Outros", description: "", amount: "", date: new Date().toISOString().split("T")[0],
  paymentMethod: "PIX", supplierName: "", notes: "", recurring: false, recurringCycle: "monthly",
};

export default function Despesas() {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [form, setForm] = useState<typeof emptyForm>(emptyForm);
  const [filterMonth, setFilterMonth] = useState(() => new Date().toISOString().substring(0, 7));
  const [filterCat, setFilterCat] = useState("Todas");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: expenses = [] } = useQuery<Expense[]>({
    queryKey: ["expenses"],
    queryFn: () => apiFetch("/api/expenses"),
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/expenses", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["expenses"] }); toast({ title: "Despesa registrada!" }); handleClose(); },
  });

  const update = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => apiFetch(`/api/expenses/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["expenses"] }); toast({ title: "Despesa atualizada!" }); handleClose(); },
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/expenses/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["expenses"] }),
  });

  const handleClose = () => { setOpen(false); setEditing(null); setForm(emptyForm); };
  const handleEdit = (e: Expense) => {
    setEditing(e);
    setForm({ category: e.category, description: e.description, amount: String(e.amount),
      date: e.date, paymentMethod: e.paymentMethod || "PIX", supplierName: e.supplierName || "",
      notes: e.notes || "", recurring: e.recurring, recurringCycle: e.recurringCycle || "monthly" });
    setOpen(true);
  };

  const filtered = useMemo(() => (expenses as Expense[]).filter(e => {
    const matchMonth = !filterMonth || e.date.startsWith(filterMonth);
    const matchCat = filterCat === "Todas" || e.category === filterCat;
    return matchMonth && matchCat;
  }), [expenses, filterMonth, filterCat]);

  const stats = useMemo(() => {
    const total = filtered.reduce((a, e) => a + e.amount, 0);
    const byCategory = filtered.reduce((acc, e) => {
      acc[e.category] = (acc[e.category] || 0) + e.amount;
      return acc;
    }, {} as Record<string, number>);
    const topCategory = Object.entries(byCategory).sort((a, b) => b[1] - a[1])[0];
    return { total, byCategory, topCategory };
  }, [filtered]);

  const months = useMemo(() => {
    const set = new Set<string>();
    (expenses as Expense[]).forEach(e => set.add(e.date.substring(0, 7)));
    return [...set].sort().reverse();
  }, [expenses]);

  const f = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm(p => ({ ...p, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));

  const formatMonth = (m: string) => {
    const [y, mo] = m.split("-");
    const months = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
    return `${months[parseInt(mo) - 1]}/${y}`;
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <TrendingDown className="w-8 h-8 text-red-400" /> Despesas
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Controle detalhado de gastos e despesas operacionais</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="border-white/10 text-muted-foreground hover:text-white"
              onClick={() => exportCSV(filtered)}>
              <Download className="w-4 h-4 mr-2" /> Exportar
            </Button>
            <Button onClick={() => setOpen(true)} className="bg-red-700 hover:bg-red-800 text-white">
              <Plus className="w-4 h-4 mr-2" /> Nova Despesa
            </Button>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Card className="border bg-red-500/5 border-red-500/20 sm:col-span-2">
            <CardContent className="p-5 flex items-center gap-4">
              <TrendingDown className="w-10 h-10 text-red-400 shrink-0" />
              <div>
                <p className="text-sm text-muted-foreground">Total em despesas {filterMonth ? `— ${formatMonth(filterMonth)}` : ""}</p>
                <p className="text-3xl font-bold text-red-400">{formatCurrency(stats.total)}</p>
                {stats.topCategory && (
                  <p className="text-xs text-muted-foreground mt-1">
                    Maior gasto: {stats.topCategory[0]} ({formatCurrency(stats.topCategory[1])})
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
          <Card className="border bg-black/20 border-white/5">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground mb-3 flex items-center gap-1.5"><PieChart className="w-3.5 h-3.5" /> Por categoria</p>
              <div className="space-y-1.5 max-h-32 overflow-y-auto">
                {Object.entries(stats.byCategory).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([cat, val]) => (
                  <div key={cat} className="flex justify-between items-center gap-2">
                    <span className={cn("text-xs px-1.5 py-0.5 rounded border truncate", CATEGORY_COLORS[cat] || "text-muted-foreground bg-white/5 border-white/10")}>{cat}</span>
                    <span className="text-xs text-white font-medium shrink-0">{formatCurrency(val)}</span>
                  </div>
                ))}
                {Object.keys(stats.byCategory).length === 0 && <p className="text-xs text-muted-foreground">Nenhum dado</p>}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3">
          <select value={filterMonth} onChange={e => setFilterMonth(e.target.value)}
            className="bg-black/30 border border-white/10 rounded-xl px-3 py-2 text-sm text-white">
            <option value="">Todos os meses</option>
            {months.map(m => <option key={m} value={m}>{formatMonth(m)}</option>)}
          </select>
          <select value={filterCat} onChange={e => setFilterCat(e.target.value)}
            className="bg-black/30 border border-white/10 rounded-xl px-3 py-2 text-sm text-white">
            <option value="Todas">Todas as categorias</option>
            {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>

        {/* List */}
        <div className="space-y-2">
          {filtered.length === 0 && (
            <div className="py-12 text-center text-muted-foreground border border-dashed border-white/10 rounded-2xl">
              <TrendingDown className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p>Nenhuma despesa encontrada.</p>
            </div>
          )}
          {filtered.map(e => (
            <Card key={e.id} className="bg-black/20 border-white/5 hover:border-red-400/20 transition-all">
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className="text-center shrink-0 w-10">
                    <p className="text-xs text-muted-foreground">{new Date(e.date + "T12:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "")}</p>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-white text-sm font-medium truncate">{e.description}</p>
                      {e.recurring && (
                        <span className="text-xs text-blue-400 bg-blue-400/10 px-1.5 py-0.5 rounded-full border border-blue-400/20 flex items-center gap-1">
                          <RefreshCw className="w-2.5 h-2.5" /> Recorrente
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                      <span className={cn("text-xs px-1.5 py-0.5 rounded border", CATEGORY_COLORS[e.category] || "text-muted-foreground bg-white/5 border-white/10")}>
                        {e.category}
                      </span>
                      {e.paymentMethod && <span className="text-xs text-muted-foreground">{e.paymentMethod}</span>}
                      {e.supplierName && <span className="text-xs text-muted-foreground">{e.supplierName}</span>}
                    </div>
                  </div>
                  <p className="text-red-400 font-bold shrink-0">{formatCurrency(e.amount)}</p>
                  <div className="flex gap-1 shrink-0">
                    <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground hover:text-white" onClick={() => handleEdit(e)}>
                      <Pencil className="w-3 h-3" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground hover:text-red-400" onClick={() => remove.mutate(e.id)}>
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* Dialog */}
      <Dialog open={open} onOpenChange={v => { if (!v) handleClose(); else setOpen(true); }}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <TrendingDown className="w-5 h-5 text-red-400" /> {editing ? "Editar Despesa" : "Nova Despesa"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Descrição *</label>
              <Input value={form.description} onChange={f("description")} placeholder="Ex: Aluguel do espaço..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Valor *</label>
                <Input value={form.amount} onChange={f("amount")} type="number" step="0.01" placeholder="0,00" className="bg-black/30 border-white/10 text-white" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Data *</label>
                <Input type="date" value={form.date} onChange={f("date")} className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Categoria *</label>
                <select value={form.category} onChange={f("category")} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Pagamento</label>
                <select value={form.paymentMethod} onChange={f("paymentMethod")} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  {PAYMENT_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Fornecedor/Pagador (opcional)</label>
              <Input value={form.supplierName} onChange={f("supplierName")} placeholder="Nome do fornecedor..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="flex items-center gap-2">
              <input type="checkbox" id="recurring" checked={form.recurring}
                onChange={e => setForm(p => ({ ...p, recurring: e.target.checked }))} className="rounded" />
              <label htmlFor="recurring" className="text-sm text-muted-foreground cursor-pointer flex items-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5" /> Despesa recorrente
              </label>
            </div>
            {form.recurring && (
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Ciclo de recorrência</label>
                <select value={form.recurringCycle} onChange={f("recurringCycle")} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  <option value="weekly">Semanal</option>
                  <option value="monthly">Mensal</option>
                  <option value="quarterly">Trimestral</option>
                  <option value="yearly">Anual</option>
                </select>
              </div>
            )}
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Observações</label>
              <textarea value={form.notes} onChange={f("notes")} placeholder="Informações adicionais..."
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white resize-none h-16" />
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={handleClose}>Cancelar</Button>
              <Button className="flex-1 bg-red-700 hover:bg-red-800"
                disabled={!form.description || !form.amount || create.isPending || update.isPending}
                onClick={() => editing ? update.mutate({ id: editing.id, data: form }) : create.mutate(form)}>
                {create.isPending || update.isPending ? "Salvando..." : editing ? "Salvar" : "Registrar"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
