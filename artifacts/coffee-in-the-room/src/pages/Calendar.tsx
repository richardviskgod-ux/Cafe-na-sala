import { useState } from "react";
import Calendar from "react-calendar";
import { Plus, Trash2, Bell, CreditCard } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { DashboardLayout } from "./DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency } from "@/lib/utils";
import {
  useListSales,
  useListEvents,
  useCreateEvent,
  useDeleteEvent,
  getListEventsQueryKey,
} from "@workspace/api-client-react";

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export default function CalendarPage() {
  const [date, setDate] = useState(new Date());
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [form, setForm] = useState({ title: "", amount: "", type: "reminder" as "payment" | "reminder", notes: "", date: "" });

  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: sales } = useListSales();
  const { data: events = [] } = useListEvents();

  const refetchEvents = () => queryClient.refetchQueries({ queryKey: getListEventsQueryKey() });

  const createEvent = useCreateEvent({
    mutation: {
      onSuccess: () => {
        refetchEvents();
        setIsAddOpen(false);
        setForm({ title: "", amount: "", type: "reminder", notes: "", date: "" });
        toast({ title: "Evento adicionado ao calendário!" });
      },
      onError: () => toast({ title: "Erro ao adicionar evento.", variant: "destructive" }),
    },
  });

  const deleteEvent = useDeleteEvent({
    mutation: {
      onSuccess: () => { refetchEvents(); toast({ title: "Evento removido!" }); },
    },
  });

  const filteredSales = sales?.filter((sale: any) => {
    const d = new Date(sale.rawDate ?? sale.date);
    return sameDay(d, date);
  });

  const filteredEvents = events.filter((e: any) => sameDay(new Date(e.date), date));

  const totalSales = filteredSales?.reduce((acc: number, s: any) => acc + s.totalValue, 0) ?? 0;

  const hasSalesOnDay = (d: Date) =>
    sales?.some((sale: any) => sameDay(new Date(sale.rawDate ?? sale.date), d));

  const hasEventOnDay = (d: Date) =>
    events.some((e: any) => sameDay(new Date(e.date), d));

  const handleAddEvent = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!form.date) return;
    createEvent.mutate({
      data: {
        title: form.title,
        amount: form.amount ? parseFloat(form.amount) : null,
        type: form.type,
        notes: form.notes || null,
        date: new Date(form.date + "T12:00:00").toISOString(),
      },
    });
  };

  return (
    <DashboardLayout>
      <style>{`
        .custom-cal { background: transparent; border: none; width: 100%; font-family: inherit; }
        .custom-cal .react-calendar__navigation { display: flex; align-items: center; margin-bottom: 12px; gap: 4px; }
        .custom-cal .react-calendar__navigation button { background: rgba(139,92,246,0.15); border: 1px solid rgba(139,92,246,0.4); color: #fff; border-radius: 8px; font-size: 14px; font-weight: 600; padding: 6px 10px; cursor: pointer; transition: background 0.2s; }
        .custom-cal .react-calendar__navigation button:hover { background: rgba(139,92,246,0.35); }
        .custom-cal .react-calendar__navigation__label { flex: 1; font-size: 15px; }
        .custom-cal .react-calendar__month-view__weekdays { text-align: center; margin-bottom: 4px; }
        .custom-cal .react-calendar__month-view__weekdays__weekday abbr { text-decoration: none; color: rgba(139,92,246,0.8); font-size: 12px; font-weight: 700; text-transform: uppercase; }
        .custom-cal .react-calendar__tile { background: rgba(255,255,255,0.03); border: 1px solid rgba(139,92,246,0.15); border-radius: 8px; color: #ffffff; font-size: 14px; font-weight: 500; padding: 10px 4px; margin: 2px; cursor: pointer; transition: all 0.2s; position: relative; }
        .custom-cal .react-calendar__tile:hover { background: rgba(139,92,246,0.25); border-color: rgba(139,92,246,0.6); }
        .custom-cal .react-calendar__tile--now { background: rgba(139,92,246,0.2); border-color: rgba(139,92,246,0.5); }
        .custom-cal .react-calendar__tile--active, .custom-cal .react-calendar__tile--active:hover { background: rgba(139,92,246,0.5); border-color: #8b5cf6; box-shadow: 0 0 0 2px rgba(139,92,246,0.4); }
        .custom-cal .react-calendar__month-view__days__day--neighboringMonth abbr { color: rgba(255,255,255,0.2); }
        .custom-cal .react-calendar__tile.has-sales::after { content: ''; position: absolute; bottom: 4px; left: 42%; width: 5px; height: 5px; border-radius: 50%; background: #a78bfa; }
        .custom-cal .react-calendar__tile.has-event::before { content: ''; position: absolute; bottom: 4px; right: 28%; width: 5px; height: 5px; border-radius: 50%; background: #fb923c; }
      `}</style>

      <div className="flex items-center justify-between mb-6">
        <h1 className="text-3xl font-bold text-white">📅 Calendário</h1>
        <Button size="sm" onClick={() => setIsAddOpen(true)}>
          <Plus className="w-4 h-4 mr-2" />
          Marcar Data
        </Button>
      </div>

      <div className="grid md:grid-cols-2 gap-8">
        {/* Calendar */}
        <div className="bg-white/5 border border-purple-500/20 rounded-2xl p-5">
          <Calendar
            className="custom-cal"
            onChange={(v) => setDate(v as Date)}
            value={date}
            tileClassName={({ date: d, view }) => {
              if (view !== "month") return null;
              const cls = [];
              if (hasSalesOnDay(d)) cls.push("has-sales");
              if (hasEventOnDay(d)) cls.push("has-event");
              return cls.join(" ") || null;
            }}
          />
          <div className="flex gap-4 mt-3 px-1">
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <span className="w-3 h-3 rounded-full bg-purple-400 inline-block" /> Vendas
            </span>
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <span className="w-3 h-3 rounded-full bg-orange-400 inline-block" /> Eventos
            </span>
          </div>
        </div>

        {/* Day Panel */}
        <div className="bg-white/5 border border-purple-500/20 rounded-2xl p-5">
          <h2 className="text-lg font-semibold text-white mb-1">
            {date.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" })}
          </h2>

          {/* Sales summary */}
          {(filteredSales?.length ?? 0) > 0 && (
            <>
              <p className="text-purple-400 font-bold text-xl mb-3">Vendas: {formatCurrency(totalSales)}</p>
              <div className="space-y-2 mb-4 max-h-40 overflow-y-auto">
                {filteredSales?.map((sale: any) => (
                  <div key={sale.id} className="flex items-center justify-between bg-white/5 border border-purple-500/20 rounded-lg px-3 py-2">
                    <div>
                      <p className="text-white font-medium text-sm">{sale.productName}</p>
                      <p className="text-gray-400 text-xs">{sale.clientName}</p>
                    </div>
                    <span className="text-purple-300 font-semibold text-sm">{formatCurrency(sale.totalValue)}</span>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* Events */}
          {filteredEvents.length > 0 && (
            <>
              <p className="text-orange-400 font-semibold text-sm mb-2">Eventos / Lembretes</p>
              <div className="space-y-2 mb-4">
                {filteredEvents.map((e: any) => (
                  <div key={e.id} className="flex items-center gap-2 bg-orange-500/10 border border-orange-500/20 rounded-lg px-3 py-2">
                    {e.type === "payment" ? <CreditCard className="w-4 h-4 text-orange-400 shrink-0" /> : <Bell className="w-4 h-4 text-orange-400 shrink-0" />}
                    <div className="flex-1 min-w-0">
                      <p className="text-white text-sm font-medium">{e.title}</p>
                      {e.amount && <p className="text-orange-300 text-xs">{formatCurrency(e.amount)}</p>}
                      {e.notes && <p className="text-gray-400 text-xs">{e.notes}</p>}
                    </div>
                    <Button variant="ghost" size="icon" className="shrink-0 text-muted-foreground hover:text-destructive" onClick={() => { if (confirm("Remover evento?")) deleteEvent.mutate({ id: e.id }); }}>
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </div>
                ))}
              </div>
            </>
          )}

          {(filteredSales?.length === 0 || !filteredSales) && filteredEvents.length === 0 && (
            <p className="text-gray-500 text-sm text-center mt-8">Nenhuma atividade nesse dia</p>
          )}
        </div>
      </div>

      {/* Add Event Dialog */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent onClose={() => setIsAddOpen(false)}>
          <DialogHeader>
            <DialogTitle>Marcar Data / Lembrete</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddEvent} className="space-y-4 mt-2">
            <div className="grid grid-cols-2 gap-2">
              {(["reminder", "payment"] as const).map((t) => (
                <button key={t} type="button" onClick={() => setForm(f => ({ ...f, type: t }))}
                  className={`py-2 rounded-xl border text-sm font-semibold transition-all ${form.type === t ? "bg-orange-500/20 border-orange-500 text-orange-400" : "bg-black/20 border-white/10 text-muted-foreground"}`}>
                  {t === "reminder" ? "🔔 Lembrete" : "💳 Pagamento"}
                </button>
              ))}
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-white/80">Título</label>
              <Input required value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="Ex: Vencimento aluguel, Reunião..." />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-white/80">Data</label>
              <Input required type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} />
            </div>
            {form.type === "payment" && (
              <div className="space-y-2">
                <label className="text-sm font-medium text-white/80">Valor (R$) — opcional</label>
                <Input type="number" step="0.01" min="0" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} placeholder="0.00" />
              </div>
            )}
            <div className="space-y-2">
              <label className="text-sm font-medium text-white/80">Observações — opcional</label>
              <Input value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="Detalhes adicionais..." />
            </div>
            <Button type="submit" className="w-full h-11" disabled={createEvent.isPending}>
              {createEvent.isPending ? "Salvando..." : "Confirmar"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
