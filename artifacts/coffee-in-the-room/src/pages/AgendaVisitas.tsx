import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useListClients } from "@workspace/api-client-react";
import { MapPin, Plus, Trash2, Pencil, Check, Clock, Phone, MessageCircle, CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Visit {
  id: number; clientId?: number; clientName: string; address?: string; phone?: string;
  scheduledDate: string; scheduledTime: string; purpose: string; status: string; notes?: string;
}

const STATUSES = [
  { key: "scheduled", label: "Agendada", color: "text-blue-400", bg: "bg-blue-400/10 border-blue-400/20" },
  { key: "completed", label: "Realizada", color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
  { key: "cancelled", label: "Cancelada", color: "text-red-400", bg: "bg-red-400/10 border-red-400/20" },
  { key: "rescheduled", label: "Remarcada", color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20" },
];

const emptyForm = { clientId: "", clientName: "", address: "", phone: "", scheduledDate: "", scheduledTime: "09:00", purpose: "", status: "scheduled", notes: "" };

const DAYS_PT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MONTHS_PT = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

export default function AgendaVisitas() {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Visit | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [filter, setFilter] = useState<"all" | "today" | "week" | "scheduled">("today");
  const [calDate, setCalDate] = useState(new Date());
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: clients = [] } = useListClients();
  const { data: visits = [] } = useQuery<Visit[]>({
    queryKey: ["visits"], queryFn: () => apiFetch("/api/visits"), retry: false, initialData: [],
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/visits", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["visits"] }); toast({ title: "Visita agendada!" }); setOpen(false); setForm(emptyForm); },
    onError: () => toast({ title: "Erro ao agendar visita", variant: "destructive" }),
  });

  const update = useMutation({
    mutationFn: (data: any) => apiFetch(`/api/visits/${editing!.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["visits"] }); toast({ title: "Visita atualizada!" }); setOpen(false); setEditing(null); setForm(emptyForm); },
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/visits/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["visits"] }),
  });

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) => apiFetch(`/api/visits/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["visits"] }),
  });

  const today = new Date().toISOString().substring(0, 10);
  const weekEnd = new Date(Date.now() + 7 * 86400000).toISOString().substring(0, 10);

  const filtered = useMemo(() => (visits as Visit[]).filter(v => {
    if (filter === "today") return v.scheduledDate === today;
    if (filter === "week") return v.scheduledDate >= today && v.scheduledDate <= weekEnd;
    if (filter === "scheduled") return v.status === "scheduled";
    return true;
  }).sort((a, b) => `${a.scheduledDate}${a.scheduledTime}`.localeCompare(`${b.scheduledDate}${b.scheduledTime}`)), [visits, filter, today, weekEnd]);

  // Calendar grid
  const calYear = calDate.getFullYear(); const calMonth = calDate.getMonth();
  const firstDay = new Date(calYear, calMonth, 1).getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const visitsByDate = useMemo(() => {
    const m: Record<string, Visit[]> = {};
    (visits as Visit[]).forEach(v => {
      if (!m[v.scheduledDate]) m[v.scheduledDate] = [];
      m[v.scheduledDate].push(v);
    });
    return m;
  }, [visits]);

  function openCreate(date?: string) {
    setEditing(null);
    setForm({ ...emptyForm, scheduledDate: date || today });
    setOpen(true);
  }

  function openEdit(v: Visit) {
    setEditing(v);
    setForm({ clientId: v.clientId?.toString() || "", clientName: v.clientName, address: v.address || "", phone: v.phone || "", scheduledDate: v.scheduledDate, scheduledTime: v.scheduledTime, purpose: v.purpose, status: v.status, notes: v.notes || "" });
    setOpen(true);
  }

  const statusCfg = (key: string) => STATUSES.find(s => s.key === key) || STATUSES[0];

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <MapPin className="w-8 h-8 text-rose-400" /> Agenda de Visitas
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Gerencie visitas comerciais e pós-venda aos clientes</p>
          </div>
          <Button onClick={() => openCreate()} className="bg-rose-600 hover:bg-rose-700">
            <Plus className="w-4 h-4 mr-2" /> Agendar Visita
          </Button>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Hoje", value: (visits as Visit[]).filter(v => v.scheduledDate === today).length, color: "text-blue-400" },
            { label: "Esta Semana", value: (visits as Visit[]).filter(v => v.scheduledDate >= today && v.scheduledDate <= weekEnd).length, color: "text-violet-400" },
            { label: "Agendadas", value: (visits as Visit[]).filter(v => v.status === "scheduled").length, color: "text-yellow-400" },
            { label: "Realizadas", value: (visits as Visit[]).filter(v => v.status === "completed").length, color: "text-emerald-400" },
          ].map(k => (
            <Card key={k.label} className="bg-black/20 border-white/5">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{k.label}</p>
                <p className={cn("text-2xl font-bold", k.color)}>{k.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="grid lg:grid-cols-3 gap-4">
          {/* Calendar */}
          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-white">{MONTHS_PT[calMonth]} {calYear}</h2>
                <div className="flex gap-1">
                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setCalDate(new Date(calYear, calMonth - 1))}>
                    <ChevronLeft className="w-4 h-4" />
                  </Button>
                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setCalDate(new Date(calYear, calMonth + 1))}>
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-7 gap-1 text-center mb-2">
                {DAYS_PT.map(d => <span key={d} className="text-xs text-muted-foreground">{d}</span>)}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {Array(firstDay).fill(null).map((_, i) => <div key={`e${i}`} />)}
                {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(day => {
                  const dateStr = `${calYear}-${String(calMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                  const dayVisits = visitsByDate[dateStr] || [];
                  const isToday = dateStr === today;
                  return (
                    <button key={day} onClick={() => openCreate(dateStr)}
                      className={cn("aspect-square rounded-lg flex flex-col items-center justify-center relative text-xs transition-colors hover:bg-white/10",
                        isToday ? "bg-rose-500/20 border border-rose-500/40 text-rose-400 font-bold" : "text-muted-foreground")}>
                      {day}
                      {dayVisits.length > 0 && (
                        <div className="flex gap-0.5 mt-0.5">
                          {dayVisits.slice(0, 3).map((v, i) => (
                            <div key={i} className={cn("w-1 h-1 rounded-full", v.status === "completed" ? "bg-emerald-400" : v.status === "cancelled" ? "bg-red-400" : "bg-blue-400")} />
                          ))}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Visit list */}
          <Card className="bg-black/20 border-white/5 lg:col-span-2">
            <CardContent className="p-4">
              <div className="flex items-center gap-3 mb-4 flex-wrap">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-rose-400" /> Visitas
                </h2>
                <div className="flex gap-2">
                  {[["today", "Hoje"], ["week", "Semana"], ["scheduled", "Agendadas"], ["all", "Todas"]].map(([k, v]) => (
                    <Button key={k} size="sm" variant={filter === k ? "default" : "outline"}
                      className={cn("h-7 text-xs", filter !== k ? "border-white/10 text-muted-foreground" : "")}
                      onClick={() => setFilter(k as any)}>{v}</Button>
                  ))}
                </div>
              </div>
              {filtered.length === 0 ? (
                <div className="py-10 text-center text-muted-foreground">
                  <MapPin className="w-10 h-10 mx-auto mb-2 opacity-20" />
                  <p>Nenhuma visita {filter === "today" ? "para hoje" : filter === "week" ? "esta semana" : filter === "scheduled" ? "agendada" : ""}.</p>
                  <Button size="sm" className="mt-3 bg-rose-600 hover:bg-rose-700" onClick={() => openCreate()}>
                    <Plus className="w-3.5 h-3.5 mr-1" /> Agendar
                  </Button>
                </div>
              ) : (
                <div className="space-y-2 max-h-[50vh] overflow-y-auto pr-1">
                  {filtered.map(v => {
                    const cfg = statusCfg(v.status);
                    return (
                      <div key={v.id} className={cn("p-3 rounded-xl border transition-colors hover:border-white/10", cfg.bg)}>
                        <div className="flex items-start gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-white font-semibold text-sm">{v.clientName}</p>
                              <span className={cn("text-xs px-1.5 py-0.5 rounded-full border", cfg.bg, cfg.color)}>{cfg.label}</span>
                            </div>
                            <p className="text-xs text-muted-foreground mt-0.5">{v.purpose}</p>
                            <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground flex-wrap">
                              <span className="flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {new Date(v.scheduledDate + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" })} às {v.scheduledTime}
                              </span>
                              {v.address && <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{v.address}</span>}
                              {v.phone && <a href={`tel:${v.phone}`} className="flex items-center gap-1 hover:text-white"><Phone className="w-3 h-3" />{v.phone}</a>}
                            </div>
                            {v.notes && <p className="text-xs text-muted-foreground italic mt-1">{v.notes}</p>}
                          </div>
                          <div className="flex flex-col gap-1 shrink-0">
                            {v.status === "scheduled" && (
                              <Button size="icon" variant="ghost" className="h-6 w-6 text-emerald-400 hover:bg-emerald-400/10"
                                title="Marcar como realizada" onClick={() => updateStatus.mutate({ id: v.id, status: "completed" })}>
                                <Check className="w-3.5 h-3.5" />
                              </Button>
                            )}
                            {v.phone && (
                              <a href={`https://wa.me/${v.phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">
                                <Button size="icon" variant="ghost" className="h-6 w-6 text-green-400 hover:bg-green-400/10">
                                  <MessageCircle className="w-3.5 h-3.5" />
                                </Button>
                              </a>
                            )}
                            <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground hover:text-white" onClick={() => openEdit(v)}>
                              <Pencil className="w-3 h-3" />
                            </Button>
                            <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground hover:text-red-400" onClick={() => remove.mutate(v.id)}>
                              <Trash2 className="w-3 h-3" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={open} onOpenChange={v => { setOpen(v); if (!v) { setEditing(null); setForm(emptyForm); } }}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <MapPin className="w-5 h-5 text-rose-400" /> {editing ? "Editar" : "Agendar"} Visita
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Cliente</label>
              <select value={form.clientId} onChange={e => {
                const id = e.target.value;
                const c = (clients as any[]).find(x => x.id.toString() === id);
                setForm(f => ({ ...f, clientId: id, clientName: c?.name || f.clientName, phone: c?.phone || f.phone, address: c?.address || f.address }));
              }} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                <option value="">Selecionar cliente...</option>
                {(clients as any[]).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Nome *</label>
              <Input value={form.clientName} onChange={e => setForm(f => ({ ...f, clientName: e.target.value }))}
                placeholder="Nome do contato..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Data *</label>
                <Input type="date" value={form.scheduledDate} onChange={e => setForm(f => ({ ...f, scheduledDate: e.target.value }))}
                  className="bg-black/30 border-white/10 text-white" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Hora *</label>
                <Input type="time" value={form.scheduledTime} onChange={e => setForm(f => ({ ...f, scheduledTime: e.target.value }))}
                  className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Objetivo *</label>
              <Input value={form.purpose} onChange={e => setForm(f => ({ ...f, purpose: e.target.value }))}
                placeholder="ex: Apresentação de produto, cobrança, suporte..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Endereço</label>
              <Input value={form.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))}
                placeholder="Endereço da visita..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Telefone</label>
              <Input value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
                placeholder="(27) 99999-9999" className="bg-black/30 border-white/10 text-white" />
            </div>
            {editing && (
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Status</label>
                <select value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))}
                  className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  {STATUSES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
                </select>
              </div>
            )}
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Observações</label>
              <textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                placeholder="Anotações sobre a visita..." rows={2}
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white resize-none" />
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => { setOpen(false); setEditing(null); setForm(emptyForm); }}>Cancelar</Button>
              <Button className="flex-1 bg-rose-600 hover:bg-rose-700"
                disabled={!form.clientName || !form.scheduledDate || !form.purpose}
                onClick={() => {
                  const data = { ...form, clientId: form.clientId ? parseInt(form.clientId) : null };
                  editing ? update.mutate(data) : create.mutate(data);
                }}>
                {editing ? "Salvar" : "Agendar Visita"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
