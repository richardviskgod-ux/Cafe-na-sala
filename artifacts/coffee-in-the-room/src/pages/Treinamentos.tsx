import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Plus, Trash2, Pencil, Check, Clock, Download, Award, Users } from "lucide-react";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Training {
  id: number; title: string; description?: string; category: string;
  durationMinutes: number; mandatory: boolean; status: string;
  completedBy: number[]; totalEmployees: number; link?: string;
  createdAt: string;
}

const CATEGORIES = ["Atendimento", "Vendas", "Produto", "Segurança", "Sistema", "Processo", "Outro"];
const STATUS = [
  { key: "active", label: "Ativo", color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
  { key: "draft", label: "Rascunho", color: "text-muted-foreground", bg: "bg-white/5 border-white/10" },
  { key: "archived", label: "Arquivado", color: "text-red-400", bg: "bg-red-400/10 border-red-400/20" },
];

const emptyForm = { title: "", description: "", category: "Atendimento", durationMinutes: "30", mandatory: false, status: "active", link: "" };

export default function Treinamentos() {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Training | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [filterCat, setFilterCat] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: trainings = [] } = useQuery<Training[]>({
    queryKey: ["trainings"], queryFn: () => apiFetch("/api/trainings"), retry: false, initialData: [],
  });
  const { data: employees = [] } = useQuery<any[]>({ queryKey: ["employees"], queryFn: () => apiFetch("/api/employees") });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/trainings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["trainings"] }); toast({ title: "Treinamento criado!" }); setOpen(false); setForm(emptyForm); },
    onError: () => toast({ title: "Erro ao criar treinamento", variant: "destructive" }),
  });

  const update = useMutation({
    mutationFn: (data: any) => apiFetch(`/api/trainings/${editing!.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["trainings"] }); toast({ title: "Atualizado!" }); setOpen(false); setEditing(null); setForm(emptyForm); },
  });

  const markComplete = useMutation({
    mutationFn: ({ id, employeeId }: { id: number; employeeId: number }) => apiFetch(`/api/trainings/${id}/complete`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ employeeId }),
    }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["trainings"] }),
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/trainings/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["trainings"] }),
  });

  const filtered = useMemo(() => (trainings as Training[]).filter(t =>
    (filterCat === "all" || t.category === filterCat) &&
    (filterStatus === "all" || t.status === filterStatus)
  ), [trainings, filterCat, filterStatus]);

  const totalHours = useMemo(() => (trainings as Training[]).reduce((a, t) => a + t.durationMinutes, 0) / 60, [trainings]);
  const mandatory = (trainings as Training[]).filter(t => t.mandatory && t.status === "active").length;

  function openCreate() { setEditing(null); setForm(emptyForm); setOpen(true); }
  function openEdit(t: Training) {
    setEditing(t);
    setForm({ title: t.title, description: t.description || "", category: t.category, durationMinutes: t.durationMinutes.toString(), mandatory: t.mandatory, status: t.status, link: t.link || "" });
    setOpen(true);
  }

  function exportCSV() {
    const rows = [["Treinamento", "Categoria", "Duração (min)", "Obrigatório", "Status", "Concluídos", "% Conclusão"],
      ...(trainings as Training[]).map(t => [t.title, t.category, t.durationMinutes, t.mandatory ? "Sim" : "Não", t.status, t.completedBy.length, ((t.completedBy.length / (t.totalEmployees || 1)) * 100).toFixed(0) + "%"])];
    const blob = new Blob([rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "treinamentos.csv"; a.click();
  }

  const statusCfg = (key: string) => STATUS.find(s => s.key === key) || STATUS[0];

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <BookOpen className="w-8 h-8 text-cyan-400" /> Treinamentos
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Gerencie treinamentos e capacitações da equipe</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="border-white/10 text-muted-foreground" onClick={exportCSV}><Download className="w-4 h-4 mr-2" /> CSV</Button>
            <Button onClick={openCreate} className="bg-cyan-600 hover:bg-cyan-700"><Plus className="w-4 h-4 mr-2" /> Novo Treinamento</Button>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Treinamentos", value: (trainings as Training[]).length, color: "text-cyan-400" },
            { label: "Obrigatórios Ativos", value: mandatory, color: "text-orange-400" },
            { label: "Horas de Conteúdo", value: `${totalHours.toFixed(1)}h`, color: "text-blue-400" },
            { label: "Funcionários", value: (employees as any[]).length, color: "text-emerald-400" },
          ].map(k => (
            <Card key={k.label} className="bg-black/20 border-white/5">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{k.label}</p>
                <p className={cn("text-2xl font-bold", k.color)}>{k.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Filters */}
        <div className="flex gap-2 flex-wrap items-center">
          <div className="flex gap-1.5 flex-wrap">
            <Button size="sm" variant={filterCat === "all" ? "default" : "outline"} className={cn("text-xs h-7", filterCat !== "all" ? "border-white/10 text-muted-foreground" : "")} onClick={() => setFilterCat("all")}>Todas Cat.</Button>
            {CATEGORIES.map(c => (
              <Button key={c} size="sm" variant={filterCat === c ? "default" : "outline"} className={cn("text-xs h-7", filterCat !== c ? "border-white/10 text-muted-foreground" : "")} onClick={() => setFilterCat(c)}>{c}</Button>
            ))}
          </div>
          <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} className="bg-black/30 border border-white/10 rounded-lg px-2 py-1 text-xs text-white h-7">
            <option value="all">Todos Status</option>
            {STATUS.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </div>

        {/* Trainings grid */}
        {filtered.length === 0 ? (
          <Card className="bg-black/20 border-white/5">
            <CardContent className="py-12 text-center text-muted-foreground">
              <BookOpen className="w-12 h-12 mx-auto mb-3 opacity-20" />
              <p>Nenhum treinamento cadastrado.</p>
              <Button size="sm" className="mt-3 bg-cyan-600 hover:bg-cyan-700" onClick={openCreate}><Plus className="w-3.5 h-3.5 mr-1" /> Criar Treinamento</Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map(t => {
              const cfg = statusCfg(t.status);
              const completionPct = t.totalEmployees > 0 ? (t.completedBy.length / t.totalEmployees) * 100 : 0;
              return (
                <Card key={t.id} className="bg-black/20 border-white/5 hover:border-white/10 transition-colors">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex-1 min-w-0 pr-2">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <p className="text-white font-semibold text-sm line-clamp-1">{t.title}</p>
                          {t.mandatory && <span className="text-xs text-orange-400 bg-orange-400/10 border border-orange-400/20 px-1.5 py-0 rounded-full">Obrig.</span>}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={cn("text-xs px-1.5 py-0 rounded-full border", cfg.bg, cfg.color)}>{cfg.label}</span>
                          <span className="text-xs text-muted-foreground">{t.category}</span>
                          <span className="text-xs text-muted-foreground flex items-center gap-0.5"><Clock className="w-3 h-3" />{t.durationMinutes}min</span>
                        </div>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground hover:text-white" onClick={() => openEdit(t)}>
                          <Pencil className="w-3 h-3" />
                        </Button>
                        <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground hover:text-red-400" onClick={() => remove.mutate(t.id)}>
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                    {t.description && <p className="text-xs text-muted-foreground line-clamp-2 mb-2">{t.description}</p>}
                    {t.link && (
                      <a href={t.link} target="_blank" rel="noreferrer" className="text-xs text-blue-400 hover:underline block mb-2 truncate">{t.link}</a>
                    )}
                    {/* Completion progress */}
                    {t.totalEmployees > 0 && (
                      <div className="mb-2">
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-muted-foreground">Progresso da Equipe</span>
                          <span className="text-white">{t.completedBy.length}/{t.totalEmployees}</span>
                        </div>
                        <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                          <div className={cn("h-full rounded-full", completionPct === 100 ? "bg-emerald-500" : "bg-cyan-500")} style={{ width: `${completionPct}%` }} />
                        </div>
                      </div>
                    )}
                    {/* Employee completion */}
                    {(employees as any[]).length > 0 && (
                      <div>
                        <p className="text-xs text-muted-foreground mb-1.5">Concluído por:</p>
                        <div className="flex flex-wrap gap-1.5">
                          {(employees as any[]).map(emp => {
                            const done = t.completedBy.includes(emp.id);
                            return (
                              <button key={emp.id} title={done ? `${emp.name} — Concluído` : `${emp.name} — Marcar como concluído`}
                                onClick={() => !done && markComplete.mutate({ id: t.id, employeeId: emp.id })}
                                className={cn("flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border transition-all",
                                  done ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400" : "border-white/10 bg-white/3 text-muted-foreground hover:border-cyan-500/30 hover:text-cyan-400 cursor-pointer")}>
                                {done ? <Check className="w-2.5 h-2.5" /> : <Users className="w-2.5 h-2.5" />}
                                <span className="max-w-[80px] truncate">{emp.name.split(" ")[0]}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={open} onOpenChange={v => { setOpen(v); if (!v) { setEditing(null); setForm(emptyForm); } }}>
        <DialogContent className="bg-zinc-900 border-white/10">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-cyan-400" /> {editing ? "Editar" : "Novo"} Treinamento
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div><label className="text-xs text-muted-foreground mb-1 block">Título *</label>
              <Input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="ex: Atendimento ao Cliente Padrão..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div><label className="text-xs text-muted-foreground mb-1 block">Descrição</label>
              <textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} rows={2}
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white resize-none" placeholder="Objetivos e conteúdo..." />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-xs text-muted-foreground mb-1 block">Categoria</label>
                <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div><label className="text-xs text-muted-foreground mb-1 block">Duração (minutos)</label>
                <Input type="number" value={form.durationMinutes} onChange={e => setForm(f => ({ ...f, durationMinutes: e.target.value }))} className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            <div><label className="text-xs text-muted-foreground mb-1 block">Link (material/vídeo)</label>
              <Input value={form.link} onChange={e => setForm(f => ({ ...f, link: e.target.value }))} placeholder="https://..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div><label className="text-xs text-muted-foreground mb-1 block">Status</label>
              <select value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                {STATUS.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            </div>
            <div className="flex items-center gap-3">
              <input type="checkbox" checked={form.mandatory} onChange={e => setForm(f => ({ ...f, mandatory: e.target.checked }))} className="w-4 h-4 rounded" />
              <label className="text-sm text-muted-foreground">Treinamento Obrigatório</label>
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => { setOpen(false); setEditing(null); setForm(emptyForm); }}>Cancelar</Button>
              <Button className="flex-1 bg-cyan-600 hover:bg-cyan-700" disabled={!form.title}
                onClick={() => {
                  const data = { ...form, durationMinutes: parseInt(form.durationMinutes) || 30, totalEmployees: (employees as any[]).length };
                  editing ? update.mutate(data) : create.mutate({ ...data, completedBy: [] });
                }}>
                {editing ? "Salvar" : "Criar Treinamento"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
