import { useState } from "react";
import { Plus, CheckCircle2, Circle, Trash2, AlertTriangle, ArrowDownCircle, ArrowUpCircle } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { DashboardLayout } from "./DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency } from "@/lib/utils";
import { billPeriodDate, billSummary } from "@/features/bills/summary";
import {
  useListBills,
  useCreateBill,
  useMarkBillPaid,
  useDeleteBill,
  getListBillsQueryKey,
  type BillEntry,
} from "@workspace/api-client-react";

const CATEGORIES = ["Geral", "Aluguel", "Salário", "Fornecedor", "Imposto", "Serviços", "Outros"];

export default function Contas() {
  const [isOpen, setIsOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "payable" | "receivable" | "overdue" | "paid" | "pending">("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [form, setForm] = useState({
    type: "payable" as "payable" | "receivable",
    description: "",
    amount: "",
    dueDate: "",
    category: "Geral",
    clientName: "",
    notes: "",
  });

  const { toast } = useToast();
  const queryClient = useQueryClient();
  const refetch = () => queryClient.refetchQueries({ queryKey: getListBillsQueryKey() });

  const { data: bills = [], isLoading, isError } = useListBills({ query: { queryKey: getListBillsQueryKey(), staleTime: 15_000, refetchInterval: 60_000 } });

  const create = useCreateBill({
    mutation: {
      onSuccess: () => {
        refetch();
        setIsOpen(false);
        setForm({ type: "payable", description: "", amount: "", dueDate: "", category: "Geral", clientName: "", notes: "" });
        toast({ title: "Conta adicionada!" });
      },
      onError: () => toast({ title: "Erro ao adicionar conta.", variant: "destructive" }),
    },
  });

  const markPaid = useMarkBillPaid({
    mutation: {
      onSuccess: () => { queryClient.invalidateQueries(); toast({ title: "Status e caixa atualizados!" }); },
      onError: (err: unknown) => toast({ title: err instanceof Error ? err.message : "Erro ao atualizar pagamento", variant: "destructive" }),
    },
  });

  const remove = useDeleteBill({
    mutation: {
      onSuccess: () => { refetch(); toast({ title: "Conta removida!" }); },
      onError: (err: unknown) => toast({ title: err instanceof Error ? err.message : "Erro ao remover conta", variant: "destructive" }),
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    create.mutate({ data: { type: form.type, description: form.description, amount: parseFloat(form.amount), dueDate: `${form.dueDate}T12:00:00.000Z`, category: form.category, clientName: form.clientName || null, notes: form.notes || null } });
  };

  if (isError) return <DashboardLayout><p role="alert" className="text-amber-300">Não foi possível carregar as contas. Os totais não foram calculados. Recarregue a página para tentar novamente.</p></DashboardLayout>;
  if (isLoading) return <DashboardLayout><p role="status">Carregando contas e totais…</p></DashboardLayout>;

  const invalidPeriod = !!fromDate && !!toDate && fromDate > toDate;
  const periodBills = bills.filter(b => {
    const day = billPeriodDate(b.dueDate);
    return !invalidPeriod && (!fromDate || day >= fromDate) && (!toDate || day <= toDate);
  });
  const filtered = periodBills.filter((b: BillEntry) => {
    if (filter === "all") return true;
    if (filter === "overdue") return b.overdue && !b.paidAt;
    if (filter === "paid") return !!b.paidAt;
    if (filter === "pending") return !b.paidAt && !b.overdue;
    return b.type === filter;
  });

  const totals = billSummary(periodBills);
  const totalPayable = totals.payable;
  const totalReceivable = totals.receivable;
  const totalOverdue = totals.overdue;

  return (
    <DashboardLayout>
      <div className="pb-32">
      <div className="flex justify-between items-start mb-8">
        <div>
          <h1 className="text-4xl font-display font-bold text-white mb-2">Contas</h1>
          <p className="text-muted-foreground">Contas a pagar e receber</p>
        </div>
        <Button onClick={() => setIsOpen(true)}>
          <Plus className="w-5 h-5 mr-2" />
          Nova Conta
        </Button>
      </div>

      {/* Summary */}
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="text-xs text-muted-foreground">Vencimento de<Input aria-label="Vencimento de" type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} /></label>
        <label className="text-xs text-muted-foreground">Vencimento até<Input aria-label="Vencimento até" type="date" value={toDate} onChange={e => setToDate(e.target.value)} /></label>
        {(fromDate || toDate) && <Button variant="outline" onClick={() => { setFromDate(""); setToDate(""); }}>Limpar período</Button>}
        <p className="text-xs text-muted-foreground">Resumo por vencimento, independentemente do filtro de situação.</p>
        {invalidPeriod && <p role="alert" className="w-full text-sm text-amber-300">O início do período deve ser anterior ao fim.</p>}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 mb-8">
        <Card className="bg-destructive/5 border-destructive/20">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1"><ArrowDownCircle className="w-4 h-4 text-destructive" /><span className="text-xs text-muted-foreground">A Pagar</span></div>
            <p className="text-xl font-bold text-destructive">{formatCurrency(totalPayable)}</p>
          </CardContent>
        </Card>
        <Card className="bg-emerald-500/5 border-emerald-500/20">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1"><ArrowUpCircle className="w-4 h-4 text-emerald-400" /><span className="text-xs text-muted-foreground">A Receber</span></div>
            <p className="text-xl font-bold text-emerald-400">{formatCurrency(totalReceivable)}</p>
          </CardContent>
        </Card>
        <Card className="bg-amber-500/5 border-amber-500/20">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1"><AlertTriangle className="w-4 h-4 text-amber-400" /><span className="text-xs text-muted-foreground">Vencidas a Pagar</span></div>
            <p className="text-xl font-bold text-amber-400">{formatCurrency(totalOverdue)}</p>
          </CardContent>
        </Card>
        <Card className="bg-violet-500/5 border-violet-500/20">
          <CardContent className="p-4"><p className="text-xs text-muted-foreground mb-1">A Pagar dentro do prazo</p><p className="text-xl font-bold text-violet-300">{formatCurrency(totals.pending)}</p></CardContent>
        </Card>
        <Card className="bg-emerald-500/5 border-emerald-500/20">
          <CardContent className="p-4"><p className="text-xs text-muted-foreground mb-1">Pagamentos registrados</p><p className="text-xl font-bold text-emerald-400">{formatCurrency(totals.paid)}</p></CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 mb-4">
        {(["all", "payable", "receivable", "pending", "overdue", "paid"] as const).map(f => (
          <Button key={f} size="sm" variant={filter === f ? "default" : "outline"}
            className={filter !== f ? "border-white/10 text-muted-foreground" : ""}
            onClick={() => setFilter(f)}>
            {f === "all" ? "Todas" : f === "payable" ? "A Pagar" : f === "receivable" ? "A Receber" : f === "pending" ? "Pendentes no prazo" : f === "overdue" ? "⚠ Em Atraso" : "✅ Pagas"}
          </Button>
        ))}
      </div>

      {/* List */}
      {isLoading ? (
        <div className="space-y-3">{[1,2,3].map(i => <Card key={i} className="animate-pulse h-16 bg-white/5" />)}</div>
      ) : (
        <div className="space-y-2">
          {filtered.length === 0 && (
            <div className="py-12 text-center text-muted-foreground border border-dashed border-white/10 rounded-2xl">
              Nenhuma conta encontrada.
            </div>
          )}
          {filtered.map((b: BillEntry) => (
            <Card key={b.id} className={`bg-black/20 border-white/5 hover:bg-black/40 transition-colors ${b.overdue && !b.paidAt ? "border-amber-500/30" : ""}`}>
              <CardContent className="p-4 flex items-center gap-3">
                <button
                  disabled={markPaid.isPending || remove.isPending}
                  onClick={() => {
                    const prompt = b.paidAt ? "Registrar o estorno e reabrir esta conta? O histórico de caixa será preservado." : `Confirmar o registro manual de ${b.type === "payable" ? "pagamento" : "recebimento"} de ${formatCurrency(b.amount)}? Isso não é confirmação bancária.`;
                    if (confirm(prompt)) markPaid.mutate({ id: b.id, unpay: !!b.paidAt });
                  }}
                  className="shrink-0 text-muted-foreground hover:text-white transition-colors"
                  title={b.paidAt ? "Marcar como não pago" : "Marcar como pago"}>
                  {b.paidAt
                    ? <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    : <Circle className="w-5 h-5" />}
                </button>
                <div className={`w-2 h-2 rounded-full shrink-0 ${b.type === "payable" ? "bg-destructive" : "bg-emerald-500"}`} title={b.type === "payable" ? "A Pagar" : "A Receber"} />
                <div className="flex-1 min-w-0">
                  <p className={`text-sm font-medium ${b.paidAt ? "line-through text-muted-foreground" : "text-white"}`}>{b.description}</p>
                  <p className="text-xs text-muted-foreground">
                    {b.category}
                    {b.clientName ? ` · ${b.clientName}` : ""}
                    {" · Vence: "}{b.dueDateFormatted}
                    {b.overdue && !b.paidAt && <span className="text-amber-400 ml-1">⚠ Vencido</span>}
                    {b.paidAt && <span className="text-emerald-400 ml-1">✓ Pago em {new Date(b.paidAt).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</span>}
                  </p>
                </div>
                <span className={`font-bold text-base shrink-0 ${b.type === "payable" ? "text-destructive" : "text-emerald-400"}`}>
                  {b.type === "payable" ? "-" : "+"}{formatCurrency(b.amount)}
                </span>
                <Button variant="ghost" size="icon" className="shrink-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                  disabled={!!b.paidAt || remove.isPending || markPaid.isPending} title={b.paidAt ? "Histórico de conta paga preservado" : "Remover conta"}
                  onClick={() => { if (confirm("Remover esta conta?")) remove.mutate({ id: b.id }); }}>
                  <Trash2 className="w-4 h-4" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent onClose={() => setIsOpen(false)}>
          <DialogHeader><DialogTitle>Nova Conta</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 mt-2">
            <div className="grid grid-cols-2 gap-2">
              {(["payable", "receivable"] as const).map(t => (
                <button key={t} type="button" onClick={() => setForm(f => ({ ...f, type: t }))}
                  className={`py-2 rounded-xl border text-sm font-semibold transition-all ${form.type === t ? (t === "payable" ? "bg-destructive/20 border-destructive text-destructive" : "bg-emerald-500/20 border-emerald-500 text-emerald-400") : "bg-black/20 border-white/10 text-muted-foreground"}`}>
                  {t === "payable" ? "⬇ A Pagar" : "⬆ A Receber"}
                </button>
              ))}
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-white/80">Descrição</label>
              <Input required value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Ex: Aluguel de março, Fatura cliente..." />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-white/80">Valor (R$)</label>
                <Input required type="number" step="0.01" min="0.01" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} placeholder="0.00" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-white/80">Vencimento</label>
                <Input required type="date" value={form.dueDate} onChange={e => setForm(f => ({ ...f, dueDate: e.target.value }))} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-white/80">Categoria</label>
                <select className="flex h-10 w-full rounded-xl border border-white/10 bg-black/20 px-3 text-sm text-foreground" value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}>
                  {CATEGORIES.map(c => <option key={c} value={c} className="bg-[#2b0a3d]">{c}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-white/80">Cliente/Fornecedor</label>
                <Input value={form.clientName} onChange={e => setForm(f => ({ ...f, clientName: e.target.value }))} placeholder="Opcional" />
              </div>
            </div>
            <Button type="submit" className="w-full h-11" disabled={create.isPending}>
              {create.isPending ? "Salvando..." : "Confirmar"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      </div>
    </DashboardLayout>
  );
}
