import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ClipboardCheck, Plus, Trash2, Check, Circle, Edit, RefreshCw, Download } from "lucide-react";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface ChecklistItem { id: string; text: string; done: boolean; }
interface Checklist {
  id: number; title: string; description?: string; category: string;
  items: ChecklistItem[]; completedCount: number; totalCount: number;
  recurring: boolean; frequency?: string; lastReset?: string; createdAt: string;
}

const CATEGORIES = ["Abertura da Loja", "Fechamento", "Limpeza", "Estoque", "Atendimento", "Segurança", "Outro"];
const emptyForm = { title: "", description: "", category: "Abertura da Loja", recurring: false, frequency: "daily", items: [""] };

export default function Checklists() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [filterCat, setFilterCat] = useState("all");
  const [editingChecklist, setEditingChecklist] = useState<Checklist | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: checklists = [] } = useQuery<Checklist[]>({
    queryKey: ["checklists"], queryFn: () => apiFetch("/api/checklists"), retry: false, initialData: [],
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/checklists", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["checklists"] }); toast({ title: "Checklist criado!" }); setOpen(false); setForm(emptyForm); },
    onError: () => toast({ title: "Erro ao criar checklist", variant: "destructive" }),
  });

  const toggleItem = useMutation({
    mutationFn: ({ checklistId, itemId, done }: any) => apiFetch(`/api/checklists/${checklistId}/items/${itemId}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ done }),
    }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["checklists"] }),
  });

  const resetChecklist = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/checklists/${id}/reset`, { method: "POST" }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["checklists"] }); toast({ title: "Checklist resetado!" }); },
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/checklists/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["checklists"] }),
  });

  const filtered = useMemo(() => (checklists as Checklist[]).filter(c =>
    filterCat === "all" || c.category === filterCat
  ), [checklists, filterCat]);

  const totalDone = (checklists as Checklist[]).reduce((a, c) => a + c.completedCount, 0);
  const totalItems = (checklists as Checklist[]).reduce((a, c) => a + c.totalCount, 0);
  const completionRate = totalItems > 0 ? (totalDone / totalItems) * 100 : 0;

  function addFormItem() { setForm(f => ({ ...f, items: [...f.items, ""] })); }
  function updateFormItem(i: number, val: string) { setForm(f => ({ ...f, items: f.items.map((item, idx) => idx === i ? val : item) })); }
  function removeFormItem(i: number) { setForm(f => ({ ...f, items: f.items.filter((_, idx) => idx !== i) })); }

  function exportCSV() {
    const rows = [["Checklist", "Categoria", "Itens Concluídos", "Total Itens", "% Concluído", "Recorrente"],
      ...(checklists as Checklist[]).map(c => [c.title, c.category, c.completedCount, c.totalCount, ((c.completedCount / (c.totalCount || 1)) * 100).toFixed(0) + "%", c.recurring ? "Sim" : "Não"])];
    const blob = new Blob([rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "checklists.csv"; a.click();
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <ClipboardCheck className="w-8 h-8 text-indigo-400" /> Checklists Operacionais
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Listas de verificação para processos diários da loja</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="border-white/10 text-muted-foreground" onClick={exportCSV}><Download className="w-4 h-4 mr-2" /> CSV</Button>
            <Button onClick={() => setOpen(true)} className="bg-indigo-600 hover:bg-indigo-700"><Plus className="w-4 h-4 mr-2" /> Novo Checklist</Button>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-3 gap-3">
          <Card className="bg-black/20 border-white/5"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Checklists</p><p className="text-2xl font-bold text-indigo-400">{(checklists as Checklist[]).length}</p></CardContent></Card>
          <Card className="bg-black/20 border-white/5"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Itens Concluídos</p><p className="text-2xl font-bold text-emerald-400">{totalDone}/{totalItems}</p></CardContent></Card>
          <Card className="bg-black/20 border-white/5"><CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Progresso Geral</p>
            <p className="text-2xl font-bold text-white">{completionRate.toFixed(0)}%</p>
            <div className="mt-1 h-1.5 bg-white/5 rounded-full overflow-hidden">
              <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${completionRate}%` }} />
            </div>
          </CardContent></Card>
        </div>

        {/* Category filter */}
        <div className="flex gap-2 flex-wrap">
          <Button size="sm" variant={filterCat === "all" ? "default" : "outline"} className={filterCat !== "all" ? "border-white/10 text-muted-foreground" : ""} onClick={() => setFilterCat("all")}>Todas</Button>
          {CATEGORIES.map(c => (
            <Button key={c} size="sm" variant={filterCat === c ? "default" : "outline"} className={cn("text-xs", filterCat !== c ? "border-white/10 text-muted-foreground" : "")} onClick={() => setFilterCat(c)}>{c}</Button>
          ))}
        </div>

        {/* Checklists grid */}
        {filtered.length === 0 ? (
          <Card className="bg-black/20 border-white/5">
            <CardContent className="py-12 text-center text-muted-foreground">
              <ClipboardCheck className="w-12 h-12 mx-auto mb-3 opacity-20" />
              <p>Nenhum checklist cadastrado.</p>
              <Button size="sm" className="mt-3 bg-indigo-600 hover:bg-indigo-700" onClick={() => setOpen(true)}><Plus className="w-3.5 h-3.5 mr-1" /> Criar Checklist</Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map(c => {
              const pct = c.totalCount > 0 ? (c.completedCount / c.totalCount) * 100 : 0;
              const allDone = c.completedCount === c.totalCount && c.totalCount > 0;
              return (
                <Card key={c.id} className={cn("border", allDone ? "border-emerald-500/30 bg-emerald-500/5" : "border-white/5 bg-black/20")}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex-1 min-w-0 pr-2">
                        <p className="text-white font-semibold text-sm line-clamp-1">{c.title}</p>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-xs text-muted-foreground">{c.category}</span>
                          {c.recurring && <span className="text-xs text-blue-400 bg-blue-400/10 border border-blue-400/20 px-1.5 py-0 rounded-full">{c.frequency}</span>}
                        </div>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        {c.recurring && (
                          <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground hover:text-blue-400" title="Resetar" onClick={() => resetChecklist.mutate(c.id)}>
                            <RefreshCw className="w-3 h-3" />
                          </Button>
                        )}
                        <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground hover:text-red-400" onClick={() => remove.mutate(c.id)}>
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                    {/* Progress */}
                    <div className="flex items-center gap-2 mb-3">
                      <div className="flex-1 h-2 bg-white/5 rounded-full overflow-hidden">
                        <div className={cn("h-full rounded-full transition-all", allDone ? "bg-emerald-500" : "bg-indigo-500")} style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-xs text-muted-foreground shrink-0">{c.completedCount}/{c.totalCount}</span>
                    </div>
                    {/* Items */}
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {c.items.map(item => (
                        <button key={item.id} onClick={() => toggleItem.mutate({ checklistId: c.id, itemId: item.id, done: !item.done })}
                          className={cn("flex items-center gap-2 w-full text-left p-1.5 rounded-lg hover:bg-white/5 transition-colors", item.done ? "opacity-60" : "")}>
                          {item.done
                            ? <div className="w-4 h-4 rounded-full bg-emerald-500 flex items-center justify-center shrink-0"><Check className="w-2.5 h-2.5 text-white" /></div>
                            : <div className="w-4 h-4 rounded-full border border-white/20 shrink-0" />}
                          <span className={cn("text-xs text-left line-clamp-2", item.done ? "line-through text-muted-foreground" : "text-white")}>{item.text}</span>
                        </button>
                      ))}
                    </div>
                    {allDone && (
                      <div className="mt-3 flex items-center justify-center gap-2 text-emerald-400 text-xs">
                        <Check className="w-3.5 h-3.5" /> Tudo concluído!
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <ClipboardCheck className="w-5 h-5 text-indigo-400" /> Novo Checklist
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div><label className="text-xs text-muted-foreground mb-1 block">Título *</label>
              <Input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="ex: Abertura da Loja..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div><label className="text-xs text-muted-foreground mb-1 block">Categoria</label>
              <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Itens *</label>
              <div className="space-y-2">
                {form.items.map((item, i) => (
                  <div key={i} className="flex gap-2">
                    <Input value={item} onChange={e => updateFormItem(i, e.target.value)} placeholder={`Item ${i + 1}...`} className="bg-black/30 border-white/10 text-white text-sm" />
                    {form.items.length > 1 && (
                      <Button size="icon" variant="ghost" className="h-9 w-9 shrink-0 text-muted-foreground hover:text-red-400" onClick={() => removeFormItem(i)}><Trash2 className="w-3.5 h-3.5" /></Button>
                    )}
                  </div>
                ))}
              </div>
              <Button size="sm" variant="ghost" className="mt-2 text-indigo-400 text-xs" onClick={addFormItem}><Plus className="w-3 h-3 mr-1" /> Adicionar Item</Button>
            </div>
            <div className="flex items-center gap-3">
              <input type="checkbox" checked={form.recurring} onChange={e => setForm(f => ({ ...f, recurring: e.target.checked }))} className="w-4 h-4 rounded" />
              <label className="text-sm text-muted-foreground">Recorrente</label>
              {form.recurring && (
                <select value={form.frequency} onChange={e => setForm(f => ({ ...f, frequency: e.target.value }))} className="bg-black/30 border border-white/10 rounded px-2 py-1 text-xs text-white">
                  <option value="daily">Diário</option>
                  <option value="weekly">Semanal</option>
                  <option value="monthly">Mensal</option>
                </select>
              )}
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => { setOpen(false); setForm(emptyForm); }}>Cancelar</Button>
              <Button className="flex-1 bg-indigo-600 hover:bg-indigo-700"
                disabled={!form.title || form.items.filter(i => i.trim()).length === 0}
                onClick={() => create.mutate({ ...form, items: form.items.filter(i => i.trim()).map((text, idx) => ({ id: `item-${idx}`, text, done: false })) })}>
                Criar Checklist
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
