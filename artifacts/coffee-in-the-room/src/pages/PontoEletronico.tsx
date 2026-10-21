import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo, useEffect } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Clock, LogIn, LogOut, Users, Timer, Download, Trash2, Coffee } from "lucide-react";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Employee { id: number; name: string; role: string | null; }
interface TimeEntry {
  id: number; employeeId: number; employeeName: string;
  clockIn: string; clockOut: string | null; breakMinutes: number;
  notes: string | null; durationHrs: number; createdAt: string;
}

function formatHrs(hrs: number) {
  const h = Math.floor(hrs); const m = Math.round((hrs - h) * 60);
  return `${h}h${m > 0 ? ` ${m}m` : ""}`;
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" });
}

function Ticker({ since }: { since: string }) {
  const [elapsed, setElapsed] = useState("");
  useEffect(() => {
    const update = () => {
      const ms = Date.now() - new Date(since).getTime();
      const h = Math.floor(ms / 3600000); const m = Math.floor((ms % 3600000) / 60000);
      const s = Math.floor((ms % 60000) / 1000);
      setElapsed(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`);
    };
    update(); const t = setInterval(update, 1000); return () => clearInterval(t);
  }, [since]);
  return <span className="font-mono text-2xl font-bold text-emerald-400">{elapsed}</span>;
}

export default function PontoEletronico() {
  const [selectedEmployee, setSelectedEmployee] = useState<string>("");
  const [breakMins, setBreakMins] = useState("60");
  const [filterEmp, setFilterEmp] = useState("all");
  const [viewPeriod, setViewPeriod] = useState("today");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: employees = [] } = useQuery<Employee[]>({
    queryKey: ["employees"], queryFn: () => apiFetch("/api/employees"),
  });
  const { data: activeEntries = [] } = useQuery<TimeEntry[]>({
    queryKey: ["time-clock-active"], queryFn: () => apiFetch("/api/time-clock/active"),
    refetchInterval: 30000,
  });
  const { data: allEntries = [] } = useQuery<TimeEntry[]>({
    queryKey: ["time-clock"], queryFn: () => apiFetch("/api/time-clock"),
  });

  const clockIn = useMutation({
    mutationFn: ({ employeeId, employeeName }: any) => apiFetch("/api/time-clock/clock-in", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ employeeId, employeeName }),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["time-clock"] });
      queryClient.invalidateQueries({ queryKey: ["time-clock-active"] });
      toast({ title: "Entrada registrada!" });
      setSelectedEmployee("");
    },
  });

  const clockOut = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/time-clock/${id}/clock-out`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ breakMinutes: parseInt(breakMins) || 60 }),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["time-clock"] });
      queryClient.invalidateQueries({ queryKey: ["time-clock-active"] });
      toast({ title: "Saída registrada!" });
    },
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/time-clock/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["time-clock"] }),
  });

  const filteredEntries = useMemo(() => {
    const todayStr = new Date().toISOString().substring(0, 10);
    const monthStr = new Date().toISOString().substring(0, 7);
    const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
    return (allEntries as TimeEntry[]).filter(e => {
      const matchPeriod = viewPeriod === "today" ? e.clockIn.startsWith(todayStr)
        : viewPeriod === "week" ? e.clockIn >= weekAgo
        : e.clockIn.startsWith(monthStr);
      const matchEmp = filterEmp === "all" || e.employeeId.toString() === filterEmp;
      return matchPeriod && matchEmp;
    });
  }, [allEntries, viewPeriod, filterEmp]);

  const employeeSummary = useMemo(() => {
    const map: Record<string, { name: string; totalHrs: number; days: Set<string>; entries: number }> = {};
    filteredEntries.forEach(e => {
      if (!e.clockOut) return;
      if (!map[e.employeeName]) map[e.employeeName] = { name: e.employeeName, totalHrs: 0, days: new Set(), entries: 0 };
      map[e.employeeName].totalHrs += e.durationHrs;
      map[e.employeeName].days.add(e.clockIn.substring(0, 10));
      map[e.employeeName].entries += 1;
    });
    return Object.values(map).sort((a, b) => b.totalHrs - a.totalHrs);
  }, [filteredEntries]);

  function exportCSV() {
    const rows = [
      ["Funcionário", "Entrada", "Saída", "Intervalo (min)", "Total Horas", "Data"],
      ...filteredEntries.map(e => [
        e.employeeName, formatTime(e.clockIn), e.clockOut ? formatTime(e.clockOut) : "Em andamento",
        e.breakMinutes, e.clockOut ? e.durationHrs.toFixed(2) : "–", formatDate(e.clockIn),
      ]),
    ];
    const blob = new Blob([rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "ponto.csv"; a.click();
  }

  const activeIds = (activeEntries as TimeEntry[]).map(e => e.employeeId);
  const availableToClockIn = (employees as Employee[]).filter(e => !activeIds.includes(e.id));

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <Clock className="w-8 h-8 text-emerald-400" /> Ponto Eletrônico
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Controle de entrada e saída de funcionários</p>
          </div>
          <Button variant="outline" className="border-white/10 text-muted-foreground hover:text-white" onClick={exportCSV}>
            <Download className="w-4 h-4 mr-2" /> Exportar CSV
          </Button>
        </div>

        <div className="grid lg:grid-cols-3 gap-4">
          {/* Clock In/Out panel */}
          <div className="space-y-4">
            {/* Clock In */}
            <Card className="bg-black/20 border-white/5">
              <CardContent className="p-4">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-3">
                  <LogIn className="w-4 h-4 text-emerald-400" /> Registrar Entrada
                </h2>
                <select value={selectedEmployee} onChange={e => setSelectedEmployee(e.target.value)}
                  className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white mb-3">
                  <option value="">Selecionar funcionário...</option>
                  {availableToClockIn.map(e => (
                    <option key={e.id} value={e.id}>{e.name}{e.role ? ` — ${e.role}` : ""}</option>
                  ))}
                </select>
                <Button className="w-full bg-emerald-600 hover:bg-emerald-700"
                  disabled={!selectedEmployee || clockIn.isPending}
                  onClick={() => {
                    const emp = (employees as Employee[]).find(e => e.id.toString() === selectedEmployee);
                    if (emp) clockIn.mutate({ employeeId: emp.id, employeeName: emp.name });
                  }}>
                  <LogIn className="w-4 h-4 mr-2" /> Bater Ponto — Entrada
                </Button>
                {availableToClockIn.length === 0 && (employees as Employee[]).length > 0 && (
                  <p className="text-xs text-muted-foreground mt-2 text-center">Todos os funcionários já registraram entrada.</p>
                )}
                {(employees as Employee[]).length === 0 && (
                  <p className="text-xs text-muted-foreground mt-2 text-center">Cadastre funcionários na seção Operações → Funcionários.</p>
                )}
              </CardContent>
            </Card>

            {/* Break config */}
            <Card className="bg-black/20 border-white/5">
              <CardContent className="p-4">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-3">
                  <Coffee className="w-4 h-4 text-orange-400" /> Configurar Saída
                </h2>
                <div className="mb-3">
                  <label className="text-xs text-muted-foreground mb-1 block">Intervalo (min)</label>
                  <Input type="number" value={breakMins} onChange={e => setBreakMins(e.target.value)}
                    className="bg-black/30 border-white/10 text-white" />
                </div>
                <p className="text-xs text-muted-foreground">Intervalo será descontado do tempo total ao registrar saída.</p>
              </CardContent>
            </Card>
          </div>

          {/* Active employees */}
          <Card className="bg-black/20 border-white/5 lg:col-span-2">
            <CardContent className="p-4">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-4">
                <Timer className="w-4 h-4 text-emerald-400" /> Funcionários em Turno
                {(activeEntries as TimeEntry[]).length > 0 && (
                  <span className="ml-1 px-2 py-0.5 bg-emerald-500/20 text-emerald-400 text-xs rounded-full border border-emerald-500/30">
                    {(activeEntries as TimeEntry[]).length} ativo(s)
                  </span>
                )}
              </h2>
              {(activeEntries as TimeEntry[]).length === 0 ? (
                <div className="py-8 text-center text-muted-foreground">
                  <Users className="w-10 h-10 mx-auto mb-2 opacity-20" />
                  <p>Nenhum funcionário em turno no momento.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {(activeEntries as TimeEntry[]).map(entry => (
                    <div key={entry.id} className="flex items-center gap-4 p-3 bg-emerald-500/5 border border-emerald-500/20 rounded-xl">
                      <div className="w-10 h-10 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
                        <span className="text-sm font-bold text-emerald-400">{entry.employeeName.charAt(0).toUpperCase()}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-white font-semibold text-sm truncate">{entry.employeeName}</p>
                        <p className="text-xs text-muted-foreground">
                          Entrada: {formatTime(entry.clockIn)} — {formatDate(entry.clockIn)}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <Ticker since={entry.clockIn} />
                        <p className="text-xs text-muted-foreground mt-0.5">Intervalo: {breakMins}min</p>
                      </div>
                      <Button size="sm" className="bg-red-600 hover:bg-red-700 shrink-0"
                        onClick={() => clockOut.mutate(entry.id)} disabled={clockOut.isPending}>
                        <LogOut className="w-3.5 h-3.5 mr-1" /> Saída
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Summary cards */}
        {employeeSummary.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {employeeSummary.map(s => (
              <Card key={s.name} className="bg-black/20 border-white/5">
                <CardContent className="p-3">
                  <p className="text-xs text-white font-medium truncate">{s.name}</p>
                  <p className="text-xl font-bold text-emerald-400">{formatHrs(s.totalHrs)}</p>
                  <p className="text-xs text-muted-foreground">{s.days.size} dia(s) · {s.entries} registros</p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* History */}
        <div>
          <div className="flex items-center gap-3 mb-3 flex-wrap">
            <h2 className="text-sm font-semibold text-white">Histórico</h2>
            <div className="flex gap-2">
              {[["today", "Hoje"], ["week", "Semana"], ["month", "Mês"]].map(([k, v]) => (
                <Button key={k} size="sm" variant={viewPeriod === k ? "default" : "outline"}
                  className={cn("h-7 text-xs", viewPeriod !== k ? "border-white/10 text-muted-foreground" : "")}
                  onClick={() => setViewPeriod(k)}>{v}</Button>
              ))}
            </div>
            <select value={filterEmp} onChange={e => setFilterEmp(e.target.value)}
              className="bg-black/30 border border-white/10 rounded-lg px-2 py-1 text-xs text-white">
              <option value="all">Todos</option>
              {(employees as Employee[]).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          </div>
          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-4">
              {filteredEntries.length === 0 ? (
                <p className="text-muted-foreground text-sm text-center py-8">Nenhum registro no período.</p>
              ) : (
                <div className="space-y-1 max-h-[40vh] overflow-y-auto pr-1">
                  {filteredEntries.map(e => (
                    <div key={e.id} className={cn("flex items-center gap-3 py-2 px-3 rounded-lg hover:bg-white/5 transition-colors",
                      !e.clockOut ? "bg-emerald-500/5 border-l-2 border-emerald-500" : "")}>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm text-white font-medium truncate">{e.employeeName}</p>
                          {!e.clockOut && <span className="text-xs text-emerald-400 bg-emerald-400/10 px-1.5 py-0.5 rounded-full">Em turno</span>}
                        </div>
                        <p className="text-xs text-muted-foreground">{formatDate(e.clockIn)}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs text-white">
                          {formatTime(e.clockIn)} → {e.clockOut ? formatTime(e.clockOut) : "–"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {e.clockOut ? formatHrs(e.durationHrs) : <Ticker since={e.clockIn} />}
                          {e.breakMinutes > 0 && ` (−${e.breakMinutes}min intervalo)`}
                        </p>
                      </div>
                      <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground hover:text-red-400 shrink-0"
                        onClick={() => remove.mutate(e.id)}>
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}
