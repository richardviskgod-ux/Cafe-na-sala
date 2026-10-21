import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { Calendar, ChevronLeft, ChevronRight, Flag, Clock, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Task { id: number; title: string; priority: string; dueDate: string | null; completed: boolean; assignedTo: string | null; }
interface PurchaseOrder { id: number; orderNumber: string; supplierName: string | null; expectedDate: string | null; status: string; }
interface ServiceOrder { id: number; orderNumber: string; clientName: string | null; estimatedDelivery: string | null; status: string; }

type CalEvent = { date: string; label: string; type: "task" | "purchase" | "service"; priority?: string; done?: boolean; };

export default function Calendario() {
  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const { data: tasks = [] } = useQuery<Task[]>({ queryKey: ["tasks"], queryFn: () => apiFetch("/api/tasks") });
  const { data: purchaseOrders = [] } = useQuery<PurchaseOrder[]>({ queryKey: ["purchase-orders"], queryFn: () => apiFetch("/api/purchase-orders") });
  const { data: serviceOrders = [] } = useQuery<ServiceOrder[]>({ queryKey: ["service-orders"], queryFn: () => apiFetch("/api/service-orders") });

  const events = useMemo((): CalEvent[] => {
    const evts: CalEvent[] = [];
    (tasks as Task[]).forEach(t => {
      if (t.dueDate) evts.push({ date: t.dueDate, label: t.title, type: "task", priority: t.priority, done: t.completed });
    });
    (purchaseOrders as PurchaseOrder[]).forEach(o => {
      if (o.expectedDate && o.status !== "received" && o.status !== "cancelled")
        evts.push({ date: o.expectedDate, label: `Entrega: ${o.supplierName || o.orderNumber}`, type: "purchase" });
    });
    (serviceOrders as ServiceOrder[]).forEach(o => {
      if (o.estimatedDelivery && o.status !== "delivered" && o.status !== "cancelled")
        evts.push({ date: o.estimatedDelivery, label: `OS: ${o.clientName || o.orderNumber}`, type: "service" });
    });
    return evts;
  }, [tasks, purchaseOrders, serviceOrders]);

  const eventsByDate = useMemo(() => {
    const map: Record<string, CalEvent[]> = {};
    events.forEach(e => { if (!map[e.date]) map[e.date] = []; map[e.date].push(e); });
    return map;
  }, [events]);

  const firstDay = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  const prevMonth = () => { if (viewMonth === 0) { setViewMonth(11); setViewYear(y => y - 1); } else setViewMonth(m => m - 1); };
  const nextMonth = () => { if (viewMonth === 11) { setViewMonth(0); setViewYear(y => y + 1); } else setViewMonth(m => m + 1); };

  const monthNames = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
  const weekDays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

  const selectedEvents = selectedDay ? (eventsByDate[selectedDay] || []) : [];

  const EVENT_COLORS: Record<string, string> = {
    task: "bg-indigo-500", purchase: "bg-cyan-500", service: "bg-blue-500",
  };

  const upcomingEvents = useMemo(() => {
    return events
      .filter(e => e.date >= todayStr && !e.done)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 8);
  }, [events, todayStr]);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
            <Calendar className="w-8 h-8 text-purple-400" /> Calendário
          </h1>
          <p className="text-muted-foreground text-sm mt-1">Visão unificada de tarefas, entregas e ordens de serviço</p>
        </div>

        <div className="grid lg:grid-cols-3 gap-4">
          {/* Calendar */}
          <Card className="lg:col-span-2 bg-black/20 border-white/5">
            <CardContent className="p-4">
              {/* Month nav */}
              <div className="flex items-center justify-between mb-4">
                <Button size="icon" variant="ghost" className="text-muted-foreground hover:text-white" onClick={prevMonth}>
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <h2 className="text-white font-semibold">{monthNames[viewMonth]} {viewYear}</h2>
                <Button size="icon" variant="ghost" className="text-muted-foreground hover:text-white" onClick={nextMonth}>
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>

              {/* Week days */}
              <div className="grid grid-cols-7 mb-2">
                {weekDays.map(d => (
                  <div key={d} className="text-xs text-muted-foreground text-center py-1 font-medium">{d}</div>
                ))}
              </div>

              {/* Days grid */}
              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: firstDay }).map((_, i) => <div key={`empty-${i}`} />)}
                {Array.from({ length: daysInMonth }).map((_, i) => {
                  const day = i + 1;
                  const dateStr = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                  const dayEvents = eventsByDate[dateStr] || [];
                  const isToday = dateStr === todayStr;
                  const isSelected = dateStr === selectedDay;
                  const hasPast = dayEvents.some(e => !e.done) && dateStr < todayStr;

                  return (
                    <button
                      key={day}
                      onClick={() => setSelectedDay(isSelected ? null : dateStr)}
                      className={cn(
                        "aspect-square rounded-lg flex flex-col items-center justify-start pt-1 text-xs font-medium transition-all relative",
                        isToday ? "bg-purple-500/20 border border-purple-500/40 text-purple-300" :
                        isSelected ? "bg-white/10 border border-white/20 text-white" :
                        "hover:bg-white/5 text-muted-foreground hover:text-white"
                      )}
                    >
                      <span className={cn("text-xs", isToday ? "text-purple-300 font-bold" : "")}>{day}</span>
                      {dayEvents.length > 0 && (
                        <div className="flex flex-wrap gap-0.5 mt-0.5 justify-center">
                          {dayEvents.slice(0, 3).map((e, j) => (
                            <div key={j} className={cn("w-1.5 h-1.5 rounded-full", EVENT_COLORS[e.type], e.done ? "opacity-40" : "")} />
                          ))}
                          {dayEvents.length > 3 && <div className="w-1.5 h-1.5 rounded-full bg-white/30" />}
                        </div>
                      )}
                      {hasPast && <div className="absolute top-0.5 right-0.5 w-1 h-1 bg-red-400 rounded-full" />}
                    </button>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="flex gap-4 mt-4 pt-3 border-t border-white/5">
                {[["task", "Tarefa", "bg-indigo-500"], ["purchase", "Pedido Compra", "bg-cyan-500"], ["service", "OS", "bg-blue-500"]].map(([type, label, color]) => (
                  <div key={type} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <div className={cn("w-2 h-2 rounded-full", color)} />
                    {label}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Side panel */}
          <div className="space-y-4">
            {/* Selected day events */}
            {selectedDay && (
              <Card className="bg-black/20 border-white/5">
                <CardContent className="p-4">
                  <h3 className="text-sm font-semibold text-white mb-3">
                    {new Date(selectedDay + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}
                  </h3>
                  {selectedEvents.length === 0 ? (
                    <p className="text-xs text-muted-foreground">Nenhum evento neste dia.</p>
                  ) : (
                    <div className="space-y-2">
                      {selectedEvents.map((e, i) => (
                        <div key={i} className={cn("flex items-start gap-2 p-2 rounded-lg border", EVENT_COLORS[e.type] + "/10",
                          e.done ? "opacity-50" : "")}>
                          <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 shrink-0", EVENT_COLORS[e.type])} />
                          <div>
                            <p className={cn("text-xs text-white", e.done ? "line-through" : "")}>{e.label}</p>
                            <p className="text-xs text-muted-foreground capitalize">
                              {e.type === "task" ? "Tarefa" : e.type === "purchase" ? "Pedido" : "OS"}
                              {e.priority === "high" && !e.done && <span className="text-red-400 ml-1">• Alta prioridade</span>}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Upcoming */}
            <Card className="bg-black/20 border-white/5">
              <CardContent className="p-4">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2 mb-3">
                  <Clock className="w-4 h-4 text-purple-400" /> Próximos Eventos
                </h3>
                {upcomingEvents.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Nenhum evento pendente.</p>
                ) : (
                  <div className="space-y-2">
                    {upcomingEvents.map((e, i) => {
                      const date = new Date(e.date + "T12:00:00");
                      const isOverdue = e.date < todayStr;
                      return (
                        <div key={i} className={cn("flex items-start gap-2 py-1.5 border-b border-white/5 last:border-0",
                          isOverdue ? "opacity-75" : "")}>
                          <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 shrink-0", EVENT_COLORS[e.type])} />
                          <div className="flex-1 min-w-0">
                            <p className="text-xs text-white truncate">{e.label}</p>
                            <p className={cn("text-xs", isOverdue ? "text-red-400" : "text-muted-foreground")}>
                              {date.toLocaleDateString("pt-BR", { day: "numeric", month: "short" })}
                              {isOverdue && " • Atrasado"}
                            </p>
                          </div>
                          {e.priority === "high" && <AlertTriangle className="w-3 h-3 text-red-400 shrink-0 mt-0.5" />}
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
