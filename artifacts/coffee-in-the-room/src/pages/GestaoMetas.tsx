import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Target, Plus, Trash2, Pencil, TrendingUp, Award, Download, CheckCircle } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Goal {
  id: number; title: string; description?: string; category: string;
  targetValue: number; currentValue: number; unit: string;
  startDate: string; endDate: string; status: string; createdAt: string;
}

const CATEGORIES = ["Vendas", "Clientes", "Produto", "Financeiro", "Equipe", "Estoque", "Qualidade", "Outro"];
const UNITS = ["R$", "Unidades", "%", "Clientes", "Dias", "Horas", "Pedidos", "Avaliações"];
const emptyForm = { title: "", description: "", category: "Vendas", targetValue: "", currentValue: "0", unit: "R$", startDate: "", endDate: "", status: "active" };

export default function GestaoMetas() {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [updateOpen, setUpdateOpen] = useState<Goal | null>(null);
  const [updateValue, setUpdateValue] = useState("");
  const [filterCat, setFilterCat] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: goals = [] } = useQuery<Goal[]>({
    queryKey: ["business-goals"], queryFn: () => apiFetch("/api/business-goals"), retry: false, initialData: [],
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/business-goals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["business-goals"] }); toast({ title: "Meta criada!" }); setOpen(false); setForm(emptyForm); },
    onError: () => toast({ title: "Erro ao criar meta", variant: "destructive" }),
  });

  const update = useMutation({
    mutationFn: (data: any) => apiFetch(`/api/business-goals/${editing!.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["business-goals"] }); toast({ title: "Meta atualizada!" }); setOpen(false); setEditing(null); setForm(emptyForm); },
  });

  const updateProgress = useMutation({
    mutationFn: ({ id, currentValue }: any) => apiFetch(`/api/business-goals/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ currentValue }) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["business-goals"] }); toast({ title: "Progresso atualizado!" }); setUpdateOpen(null); setUpdateValue(""); },
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/business-goals/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["business-goals"] }),
  });

  const filtered = useMemo(() => (goals as Goal[]).filter(g =>
    (filterCat === "all" || g.category === filterCat) &&
    (filterStatus === "all" || g.status === filterStatus)
  ).sort((a, b) => {
    const pA = a.targetValue > 0 ? a.currentValue / a.targetValue : 0;
    const pB = b.targetValue > 0 ? b.currentValue / b.targetValue : 0;
    return pB - pA;
  }), [goals, filterCat, filterStatus]);

  const summary = useMemo(() => {
    const all = goals as Goal[];
    const completed = all.filter(g => g.currentValue >= g.targetValue).length;
    const avg = all.length > 0 ? all.reduce((a, g) => a + (g.targetValue > 0 ? (g.currentValue / g.targetValue) * 100 : 0), 0) / all.length : 0;
    return { total: all.length, completed, avg };
  }, [goals]);

  function openCreate() { setEditing(null); setForm(emptyForm); setOpen(true); }
  function openEdit(g: Goal) {
    setEditing(g);
    setForm({ title: g.title, description: g.description || "", category: g.category, targetValue: g.targetValue.toString(), currentValue: g.currentValue.toString(), unit: g.unit, startDate: g.startDate, endDate: g.endDate, status: g.status });
    setOpen(true);
  }

  function exportCSV() {
    const rows = [["Meta", "Categoria", "Atual", "Meta", "Unidade", "% Atingido", "Status", "Prazo"],
      ...(goals as Goal[]).map(g => [g.title, g.category, g.currentValue, g.targetValue, g.unit, ((g.currentValue / (g.targetValue || 1)) * 100).toFixed(0) + "%", g.status, g.endDate])];
    const blob = new Blob([rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "metas.csv"; a.click();
  }

  const statusCfg = (g: Goal) => {
    const pct = g.targetValue > 0 ? (g.currentValue / g.targetValue) * 100 : 0;
    const now = new Date().toISOString().substring(0, 10);
    if (pct >= 100) return { label: "Atingida!", color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20", barColor: "bg-emerald-500" };
    if (g.endDate < now && pct < 100) return { label: "Vencida", color: "text-red-400", bg: "bg-red-400/10 border-red-400/20", barColor: "bg-red-500" };
    if (pct >= 75) return { label: "Quase lá!", color: "text-blue-400", bg: "bg-blue-400/10 border-blue-400/20", barColor: "bg-blue-500" };
    return { label: "Em andamento", color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20", barColor: "bg-yellow-500" };
  };

  function formatVal(v: number | undefined | null, unit: string | undefined) {
    const num = Number.isFinite(Number(v)) ? Number(v) : 0;
    const u = unit || "";
    if (u === "R$") return formatCurrency(num);
    if (u === "%") return `${num.toFixed(1)}%`;
    return `${num.toLocaleString("pt-BR")}${u ? ` ${u}` : ""}`;
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <Target className="w-8 h-8 text-violet-400" /> Gestão de Metas
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Defina, acompanhe e conquiste as metas do negócio</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="border-white/10 text-muted-foreground" onClick={exportCSV}><Download className="w-4 h-4 mr-2" /> CSV</Button>
            <Button onClick={openCreate} className="bg-violet-600 hover:bg-violet-700"><Plus className="w-4 h-4 mr-2" /> Nova Meta</Button>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-3 gap-3">
          <Card className="bg-black/20 border-white/5"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Total de Metas</p><p className="text-2xl font-bold text-violet-400">{summary.total}</p></CardContent></Card>
          <Card className="bg-emerald-500/5 border-emerald-500/20"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Metas Atingidas</p><p className="text-2xl font-bold text-emerald-400">{summary.completed}</p></CardContent></Card>
          <Card className="bg-black/20 border-white/5"><CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Média de Progresso</p>
            <p className="text-2xl font-bold text-white">{summary.avg.toFixed(0)}%</p>
            <div className="mt-1 h-1.5 bg-white/5 rounded-full overflow-hidden">
              <div className="h-full bg-violet-500 rounded-full" style={{ width: `${Math.min(100, summary.avg)}%` }} />
            </div>
          </CardContent></Card>
        </div>

        {/* Filters */}
        <div className="flex gap-2 flex-wrap items-center">
          <div className="flex gap-1.5 flex-wrap">
            <Button size="sm" variant={filterCat === "all" ? "default" : "outline"} className={cn("text-xs h-7", filterCat !== "all" ? "border-white/10 text-muted-foreground" : "")} onClick={() => setFilterCat("all")}>Todas</Button>
            {CATEGORIES.map(c => (
              <Button key={c} size="sm" variant={filterCat === c ? "default" : "outline"} className={cn("text-xs h-7", filterCat !== c ? "border-white/10 text-muted-foreground" : "")} onClick={() => setFilterCat(c)}>{c}</Button>
            ))}
          </div>
          <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} className="bg-black/30 border border-white/10 rounded-lg px-2 py-1 text-xs text-white h-7">
            <option value="all">Todos Status</option>
            <option value="active">Ativas</option>
            <option value="paused">Pausadas</option>
          </select>
        </div>

        {/* Goals */}
        {filtered.length === 0 ? (
          <Card className="bg-black/20 border-white/5">
            <CardContent className="py-12 text-center text-muted-foreground">
              <Target className="w-12 h-12 mx-auto mb-3 opacity-20" />
              <p>Nenhuma meta cadastrada.</p>
              <Button size="sm" className="mt-3 bg-violet-600 hover:bg-violet-700" onClick={openCreate}><Plus className="w-3.5 h-3.5 mr-1" /> Criar Meta</Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map(g => {
              const pct = g.targetValue > 0 ? Math.min(100, (g.currentValue / g.targetValue) * 100) : 0;
              const cfg = statusCfg(g);
              const daysLeft = Math.ceil((new Date(g.endDate).getTime() - Date.now()) / 86400000);
              return (
                <Card key={g.id} className={cn("border transition-colors hover:border-white/10", pct >= 100 ? "bg-emerald-500/5 border-emerald-500/20" : "bg-black/20 border-white/5")}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex-1 min-w-0 pr-2">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <p className="text-white font-semibold text-sm line-clamp-1">{g.title}</p>
                          {pct >= 100 && <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={cn("text-xs px-1.5 py-0 rounded-full border", cfg.bg, cfg.color)}>{cfg.label}</span>
                          <span className="text-xs text-muted-foreground">{g.category}</span>
                        </div>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground hover:text-white" onClick={() => openEdit(g)}>
                          <Pencil className="w-3 h-3" />
                        </Button>
                        <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground hover:text-red-400" onClick={() => remove.mutate(g.id)}>
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>

                    {g.description && <p className="text-xs text-muted-foreground mb-2 line-clamp-1">{g.description}</p>}

                    {/* Progress */}
                    <div className="mb-3">
                      <div className="flex justify-between text-sm mb-1">
                        <span className={cn("font-bold", cfg.color)}>{pct.toFixed(1)}%</span>
                        <span className="text-muted-foreground text-xs">
                          {formatVal(g.currentValue, g.unit)} / {formatVal(g.targetValue, g.unit)}
                        </span>
                      </div>
                      <div className="h-3 bg-white/5 rounded-full overflow-hidden">
                        <div className={cn("h-full rounded-full transition-all", cfg.barColor)} style={{ width: `${pct}%` }} />
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="text-xs text-muted-foreground">
                        {daysLeft > 0 ? (
                          <span>{daysLeft} dias restantes</span>
                        ) : daysLeft === 0 ? (
                          <span className="text-orange-400">Vence hoje!</span>
                        ) : (
                          <span className="text-red-400">Vencida há {Math.abs(daysLeft)} dias</span>
                        )}
                      </div>
                      <Button size="sm" variant="outline" className="border-white/10 text-muted-foreground text-xs h-6 px-2"
                        onClick={() => { setUpdateOpen(g); setUpdateValue(g.currentValue.toString()); }}>
                        <TrendingUp className="w-3 h-3 mr-1" /> Atualizar
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Create/Edit dialog */}
      <Dialog open={open} onOpenChange={v => { setOpen(v); if (!v) { setEditing(null); setForm(emptyForm); } }}>
        <DialogContent className="bg-zinc-900 border-white/10">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <Target className="w-5 h-5 text-violet-400" /> {editing ? "Editar" : "Nova"} Meta
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div><label className="text-xs text-muted-foreground mb-1 block">Título *</label>
              <Input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="ex: Aumentar vendas em 20%..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div><label className="text-xs text-muted-foreground mb-1 block">Descrição</label>
              <Input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Contexto da meta..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-xs text-muted-foreground mb-1 block">Categoria</label>
                <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div><label className="text-xs text-muted-foreground mb-1 block">Unidade</label>
                <select value={form.unit} onChange={e => setForm(f => ({ ...f, unit: e.target.value }))} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-xs text-muted-foreground mb-1 block">Valor Atual</label>
                <Input type="number" value={form.currentValue} onChange={e => setForm(f => ({ ...f, currentValue: e.target.value }))} className="bg-black/30 border-white/10 text-white" />
              </div>
              <div><label className="text-xs text-muted-foreground mb-1 block">Valor da Meta *</label>
                <Input type="number" value={form.targetValue} onChange={e => setForm(f => ({ ...f, targetValue: e.target.value }))} className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-xs text-muted-foreground mb-1 block">Início *</label>
                <Input type="date" value={form.startDate} onChange={e => setForm(f => ({ ...f, startDate: e.target.value }))} className="bg-black/30 border-white/10 text-white" />
              </div>
              <div><label className="text-xs text-muted-foreground mb-1 block">Prazo *</label>
                <Input type="date" value={form.endDate} onChange={e => setForm(f => ({ ...f, endDate: e.target.value }))} className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => { setOpen(false); setEditing(null); setForm(emptyForm); }}>Cancelar</Button>
              <Button className="flex-1 bg-violet-600 hover:bg-violet-700" disabled={!form.title || !form.targetValue || !form.startDate || !form.endDate}
                onClick={() => {
                  const data = { ...form, targetValue: parseFloat(form.targetValue), currentValue: parseFloat(form.currentValue) || 0 };
                  editing ? update.mutate(data) : create.mutate(data);
                }}>
                {editing ? "Salvar" : "Criar Meta"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Update progress dialog */}
      {updateOpen && (
        <Dialog open={!!updateOpen} onOpenChange={() => setUpdateOpen(null)}>
          <DialogContent className="bg-zinc-900 border-white/10">
            <DialogHeader>
              <DialogTitle className="text-white flex items-center gap-2"><TrendingUp className="w-5 h-5 text-violet-400" /> Atualizar Progresso</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 pt-2">
              <div className="p-3 bg-white/5 rounded-lg border border-white/10">
                <p className="text-white font-medium">{updateOpen.title}</p>
                <p className="text-xs text-muted-foreground mt-0.5">Meta: {formatVal(updateOpen.targetValue, updateOpen.unit)}</p>
              </div>
              <div><label className="text-xs text-muted-foreground mb-1 block">Valor Atual ({updateOpen.unit})</label>
                <Input type="number" value={updateValue} onChange={e => setUpdateValue(e.target.value)} className="bg-black/30 border-white/10 text-white text-lg" />
              </div>
              {updateValue && (
                <div className="p-2 bg-white/5 rounded-lg text-xs">
                  <span className="text-muted-foreground">Progresso: </span>
                  <span className="font-bold text-violet-400">{Math.min(100, (parseFloat(updateValue) / (updateOpen.targetValue || 1)) * 100).toFixed(1)}%</span>
                </div>
              )}
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => setUpdateOpen(null)}>Cancelar</Button>
                <Button className="flex-1 bg-violet-600 hover:bg-violet-700" disabled={!updateValue}
                  onClick={() => updateProgress.mutate({ id: updateOpen.id, currentValue: parseFloat(updateValue) })}>
                  Atualizar
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </DashboardLayout>
  );
}
