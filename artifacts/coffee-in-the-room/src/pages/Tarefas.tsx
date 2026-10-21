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
  CheckSquare, Plus, Trash2, CheckCircle2, Circle,
  Clock, AlertTriangle, Flag, User, Calendar,
} from "lucide-react";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Task {
  id: number; title: string; description: string | null; status: string;
  priority: string; assignedTo: string | null; dueDate: string | null;
  completed: boolean; completedAt: string | null; createdAt: string;
}

const PRIORITY_STYLES: Record<string, string> = {
  high: "text-red-400 bg-red-400/10 border-red-400/20",
  medium: "text-yellow-400 bg-yellow-400/10 border-yellow-400/20",
  low: "text-green-400 bg-green-400/10 border-green-400/20",
};
const PRIORITY_LABELS: Record<string, string> = { high: "Alta", medium: "Média", low: "Baixa" };

const emptyForm = { title: "", description: "", priority: "medium", assignedTo: "", dueDate: "" };

export default function Tarefas() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [filter, setFilter] = useState<"all" | "pending" | "done">("pending");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: tasks = [] } = useQuery<Task[]>({
    queryKey: ["tasks"],
    queryFn: () => apiFetch("/api/tasks"),
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/tasks", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["tasks"] }); toast({ title: "Tarefa criada!" }); setOpen(false); setForm(emptyForm); },
  });

  const toggle = useMutation({
    mutationFn: ({ id, completed }: { id: number; completed: boolean }) =>
      apiFetch(`/api/tasks/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ completed }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tasks"] }),
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/tasks/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tasks"] }),
  });

  const filtered = useMemo(() => {
    if (filter === "pending") return (tasks as Task[]).filter(t => !t.completed);
    if (filter === "done") return (tasks as Task[]).filter(t => t.completed);
    return tasks as Task[];
  }, [tasks, filter]);

  const byPriority = useMemo(() => {
    const order = { high: 0, medium: 1, low: 2 };
    return [...filtered].sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      return (order[a.priority as keyof typeof order] ?? 1) - (order[b.priority as keyof typeof order] ?? 1);
    });
  }, [filtered]);

  const stats = useMemo(() => ({
    total: (tasks as Task[]).length,
    pending: (tasks as Task[]).filter(t => !t.completed).length,
    done: (tasks as Task[]).filter(t => t.completed).length,
    highPriority: (tasks as Task[]).filter(t => !t.completed && t.priority === "high").length,
  }), [tasks]);

  const isOverdue = (dueDate: string | null) => {
    if (!dueDate) return false;
    return new Date(dueDate + "T23:59:59") < new Date();
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <CheckSquare className="w-8 h-8 text-indigo-400" /> Tarefas
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Gerencie tarefas da equipe com prioridades e prazos</p>
          </div>
          <Button onClick={() => setOpen(true)} className="bg-indigo-600 hover:bg-indigo-700">
            <Plus className="w-4 h-4 mr-2" /> Nova Tarefa
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-4 gap-3">
          {[
            { label: "Total", value: stats.total, color: "text-indigo-400", bg: "bg-indigo-400/10 border-indigo-400/20", icon: CheckSquare },
            { label: "Pendentes", value: stats.pending, color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20", icon: Clock },
            { label: "Concluídas", value: stats.done, color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20", icon: CheckCircle2 },
            { label: "Alta Prioridade", value: stats.highPriority, color: "text-red-400", bg: "bg-red-400/10 border-red-400/20", icon: AlertTriangle },
          ].map(s => (
            <Card key={s.label} className={`border ${s.bg}`}>
              <CardContent className="p-3 flex items-center gap-2">
                <s.icon className={`w-6 h-6 ${s.color} shrink-0`} />
                <div>
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                  <p className={`text-xl font-bold ${s.color}`}>{s.value}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Filter */}
        <div className="flex gap-2">
          {[["all", "Todas"], ["pending", "Pendentes"], ["done", "Concluídas"]].map(([k, v]) => (
            <Button key={k} size="sm" variant={filter === k ? "default" : "outline"}
              className={filter !== k ? "border-white/10 text-muted-foreground" : ""}
              onClick={() => setFilter(k as any)}>{v}</Button>
          ))}
        </div>

        {/* Tasks list */}
        <div className="space-y-2">
          {byPriority.length === 0 && (
            <div className="py-12 text-center text-muted-foreground border border-dashed border-white/10 rounded-2xl">
              <CheckSquare className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p>{filter === "done" ? "Nenhuma tarefa concluída ainda." : "Nenhuma tarefa pendente."}</p>
            </div>
          )}
          {byPriority.map(task => (
            <Card key={task.id} className={cn(
              "border transition-all",
              task.completed ? "bg-white/2 border-white/5 opacity-60" :
              task.priority === "high" ? "bg-red-500/5 border-red-500/10 hover:border-red-500/20" :
              "bg-black/20 border-white/5 hover:border-indigo-400/20"
            )}>
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <button onClick={() => toggle.mutate({ id: task.id, completed: !task.completed })}
                    className={cn("shrink-0 mt-0.5 transition-colors",
                      task.completed ? "text-emerald-400" : "text-muted-foreground hover:text-indigo-400")}>
                    {task.completed ? <CheckCircle2 className="w-5 h-5" /> : <Circle className="w-5 h-5" />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className={cn("text-sm font-medium", task.completed ? "line-through text-muted-foreground" : "text-white")}>
                        {task.title}
                      </p>
                      <span className={cn("text-xs px-1.5 py-0.5 rounded-full border font-medium", PRIORITY_STYLES[task.priority] || "text-muted-foreground bg-white/5 border-white/10")}>
                        <Flag className="w-2.5 h-2.5 inline mr-0.5" />
                        {PRIORITY_LABELS[task.priority] || task.priority}
                      </span>
                      {task.dueDate && isOverdue(task.dueDate) && !task.completed && (
                        <span className="text-xs text-red-400 bg-red-400/10 px-1.5 py-0.5 rounded-full border border-red-400/20">
                          Atrasada
                        </span>
                      )}
                    </div>
                    {task.description && (
                      <p className="text-xs text-muted-foreground mt-0.5 truncate">{task.description}</p>
                    )}
                    <div className="flex gap-3 mt-1 text-xs text-muted-foreground">
                      {task.assignedTo && (
                        <span className="flex items-center gap-1"><User className="w-3 h-3" />{task.assignedTo}</span>
                      )}
                      {task.dueDate && (
                        <span className={cn("flex items-center gap-1", isOverdue(task.dueDate) && !task.completed ? "text-red-400" : "")}>
                          <Calendar className="w-3 h-3" />
                          {new Date(task.dueDate + "T12:00:00").toLocaleDateString("pt-BR")}
                        </span>
                      )}
                      {task.completed && task.completedAt && (
                        <span className="text-emerald-400">
                          Concluída {new Date(task.completedAt).toLocaleDateString("pt-BR")}
                        </span>
                      )}
                    </div>
                  </div>
                  <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-red-400 shrink-0"
                    onClick={() => remove.mutate(task.id)}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* Create dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <CheckSquare className="w-5 h-5 text-indigo-400" /> Nova Tarefa
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Título *</label>
              <Input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                placeholder="O que precisa ser feito?" className="bg-black/30 border-white/10 text-white" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Descrição</label>
              <textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                placeholder="Detalhes da tarefa..."
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white resize-none h-16" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Prioridade</label>
                <select value={form.priority} onChange={e => setForm(f => ({ ...f, priority: e.target.value }))}
                  className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  <option value="low">Baixa</option>
                  <option value="medium">Média</option>
                  <option value="high">Alta</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Prazo</label>
                <Input type="date" value={form.dueDate} onChange={e => setForm(f => ({ ...f, dueDate: e.target.value }))}
                  className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Responsável</label>
              <Input value={form.assignedTo} onChange={e => setForm(f => ({ ...f, assignedTo: e.target.value }))}
                placeholder="Nome do responsável..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button className="flex-1 bg-indigo-600 hover:bg-indigo-700"
                disabled={!form.title || create.isPending}
                onClick={() => create.mutate(form)}>
                {create.isPending ? "Criando..." : "Criar Tarefa"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
