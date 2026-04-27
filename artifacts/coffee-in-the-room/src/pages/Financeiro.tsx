import { useState } from "react";
import { TrendingUp, TrendingDown, DollarSign, Plus, Trash2, Wallet } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { DashboardLayout } from "./DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency } from "@/lib/utils";
import {
  useListCashFlow,
  useCreateCashFlow,
  useDeleteCashFlow,
  getListCashFlowQueryKey,
  type CashFlowEntry,
} from "@workspace/api-client-react";

const CATEGORIES = ["Geral", "Vendas", "Compras", "Aluguel", "Salário", "Serviços", "Outros"];
const PAYMENT_METHODS = ["Dinheiro", "Pix", "Cartão", "Transferência"];

function sourceLabel(method: string, type: "income" | "expense") {
  if (method === "Pix") return type === "income" ? "Banco / Chave Pix de origem" : "Banco / Chave Pix de destino";
  if (method === "Cartão") return type === "income" ? "Bandeira / Banco" : "Bandeira / Banco";
  if (method === "Transferência") return type === "income" ? "Banco / De quem transferiu" : "Banco / Para quem transferiu";
  return type === "income" ? "De quem recebeu" : "Para quem pagou";
}

export default function Financeiro() {
  const [isOpen, setIsOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "income" | "expense">("all");
  const [form, setForm] = useState({
    type: "income" as "income" | "expense",
    amount: "",
    description: "",
    paymentMethod: "Dinheiro",
    category: "Geral",
    source: "",
  });

  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: entries = [], isLoading } = useListCashFlow();

  const refetch = () => queryClient.refetchQueries({ queryKey: getListCashFlowQueryKey() });

  const create = useCreateCashFlow({
    mutation: {
      onSuccess: () => { refetch(); setIsOpen(false); setForm({ type: "income", amount: "", description: "", paymentMethod: "Dinheiro", category: "Geral", source: "" }); toast({ title: "Lançamento adicionado!" }); },
      onError: () => toast({ title: "Erro ao adicionar lançamento.", variant: "destructive" }),
    },
  });

  const remove = useDeleteCashFlow({
    mutation: {
      onSuccess: () => { refetch(); toast({ title: "Lançamento removido!" }); },
    },
  });

  const totalIncome = entries.filter(e => e.type === "income").reduce((s, e) => s + e.amount, 0);
  const totalExpense = entries.filter(e => e.type === "expense").reduce((s, e) => s + e.amount, 0);
  const balance = totalIncome - totalExpense;

  const filtered = entries.filter(e => filter === "all" || e.type === filter);

  const byMethod = entries.reduce((acc: Record<string, number>, e) => {
    if (e.type === "income") acc[e.paymentMethod] = (acc[e.paymentMethod] || 0) + e.amount;
    return acc;
  }, {});

  const handleSubmit = (ev: React.FormEvent) => {
    ev.preventDefault();
    create.mutate({ data: { type: form.type, amount: parseFloat(form.amount), description: form.description, paymentMethod: form.paymentMethod, category: form.category, source: form.source || null } });
  };

  return (
    <DashboardLayout>
      <div className="flex justify-between items-start mb-8">
        <div>
          <h1 className="text-4xl font-display font-bold text-white mb-2">Financeiro</h1>
          <p className="text-muted-foreground">Controle de caixa e fluxo financeiro</p>
        </div>
        <Button onClick={() => setIsOpen(true)}>
          <Plus className="w-5 h-5 mr-2" />
          Novo Lançamento
        </Button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <Card className={`border-emerald-500/30 ${balance >= 0 ? "bg-emerald-500/5" : "bg-destructive/5"}`}>
          <CardContent className="p-5 flex items-center gap-4">
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${balance >= 0 ? "bg-emerald-500/20" : "bg-destructive/20"}`}>
              <Wallet className={`w-6 h-6 ${balance >= 0 ? "text-emerald-400" : "text-destructive"}`} />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Saldo do Caixa</p>
              <p className={`text-2xl font-bold ${balance >= 0 ? "text-emerald-400" : "text-destructive"}`}>{formatCurrency(balance)}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-emerald-500/20 bg-emerald-500/5">
          <CardContent className="p-5 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-500/20 flex items-center justify-center">
              <TrendingUp className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Total Entradas</p>
              <p className="text-2xl font-bold text-emerald-400">{formatCurrency(totalIncome)}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-destructive/20 bg-destructive/5">
          <CardContent className="p-5 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-destructive/20 flex items-center justify-center">
              <TrendingDown className="w-6 h-6 text-destructive" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Total Saídas</p>
              <p className="text-2xl font-bold text-destructive">{formatCurrency(totalExpense)}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* By Payment Method */}
      {Object.keys(byMethod).length > 0 && (
        <div className="mb-8">
          <h3 className="text-sm font-semibold text-muted-foreground mb-3">Entradas por método de pagamento</h3>
          <div className="flex flex-wrap gap-3">
            {Object.entries(byMethod).map(([method, val]) => (
              <div key={method} className="bg-white/5 border border-purple-500/20 rounded-lg px-4 py-2 flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-purple-400" />
                <span className="text-sm text-muted-foreground">{method}:</span>
                <span className="text-sm font-bold text-white">{formatCurrency(val)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter */}
      <div className="flex gap-2 mb-4">
        {(["all", "income", "expense"] as const).map((f) => (
          <Button key={f} size="sm" variant={filter === f ? "default" : "outline"}
            onClick={() => setFilter(f)}
            className={filter === f ? "" : "border-white/10 text-muted-foreground"}>
            {f === "all" ? "Todos" : f === "income" ? "Entradas" : "Saídas"}
          </Button>
        ))}
      </div>

      {/* Transactions List */}
      {isLoading ? (
        <div className="space-y-3">{[1,2,3].map(i => <Card key={i} className="animate-pulse h-16 bg-white/5" />)}</div>
      ) : (
        <div className="space-y-2">
          {filtered.length === 0 && (
            <div className="py-12 text-center text-muted-foreground border border-dashed border-white/10 rounded-2xl">
              Nenhum lançamento encontrado.
            </div>
          )}
          {filtered.map((e: CashFlowEntry) => (
            <Card key={e.id} className="bg-black/20 border-white/5 hover:bg-black/40 transition-colors">
              <CardContent className="p-4 flex items-center gap-3">
                <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${e.type === "income" ? "bg-emerald-500/15" : "bg-destructive/15"}`}>
                  {e.type === "income" ? <TrendingUp className="w-4 h-4 text-emerald-400" /> : <TrendingDown className="w-4 h-4 text-destructive" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-white font-medium text-sm truncate">{e.description}</p>
                  <p className="text-xs text-muted-foreground">
                    {e.category} · {e.paymentMethod}
                    {e.source && <span className="text-purple-300/70"> · {e.source}</span>}
                    {" · "}{e.dateFormatted}
                  </p>
                </div>
                <span className={`font-bold text-base shrink-0 ${e.type === "income" ? "text-emerald-400" : "text-destructive"}`}>
                  {e.type === "income" ? "+" : "-"}{formatCurrency(e.amount)}
                </span>
                <Button variant="ghost" size="icon"
                  className="shrink-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                  onClick={() => { if (confirm("Remover este lançamento?")) remove.mutate({ id: e.id }); }}>
                  <Trash2 className="w-4 h-4" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent onClose={() => setIsOpen(false)}>
          <DialogHeader>
            <DialogTitle>Novo Lançamento</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 mt-2">
            {/* Type toggle */}
            <div className="grid grid-cols-2 gap-2">
              {(["income", "expense"] as const).map((t) => (
                <button key={t} type="button"
                  onClick={() => setForm(f => ({ ...f, type: t }))}
                  className={`py-3 rounded-xl border text-sm font-semibold transition-all ${form.type === t ? (t === "income" ? "bg-emerald-500/20 border-emerald-500 text-emerald-400" : "bg-destructive/20 border-destructive text-destructive") : "bg-black/20 border-white/10 text-muted-foreground"}`}>
                  {t === "income" ? "⬆ Entrada" : "⬇ Saída"}
                </button>
              ))}
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-white/80">Descrição</label>
              <Input required value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Ex: Venda de produto, Compra de insumos..." />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-white/80">Valor (R$)</label>
              <Input required type="number" step="0.01" min="0.01" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} placeholder="0.00" className="text-xl font-bold h-12" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-white/80">Método</label>
                <select className="flex h-10 w-full rounded-xl border border-white/10 bg-black/20 px-3 text-sm text-foreground" value={form.paymentMethod} onChange={e => setForm(f => ({ ...f, paymentMethod: e.target.value }))}>
                  {PAYMENT_METHODS.map(m => <option key={m} value={m} className="bg-[#2b0a3d]">{m}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-white/80">Categoria</label>
                <select className="flex h-10 w-full rounded-xl border border-white/10 bg-black/20 px-3 text-sm text-foreground" value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}>
                  {CATEGORIES.map(c => <option key={c} value={c} className="bg-[#2b0a3d]">{c}</option>)}
                </select>
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-white/80 flex items-center gap-1">
                {sourceLabel(form.paymentMethod, form.type)}
                {form.paymentMethod === "Pix" && (
                  <span className="ml-1 text-xs px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-normal">Pix</span>
                )}
              </label>
              <Input
                value={form.source}
                onChange={e => setForm(f => ({ ...f, source: e.target.value }))}
                placeholder={
                  form.paymentMethod === "Pix" ? "Ex: Nubank, Itaú, CPF 123..." :
                  form.paymentMethod === "Cartão" ? "Ex: Nubank, Itaú, Visa..." :
                  form.paymentMethod === "Transferência" ? "Ex: Nubank → Itaú, João Silva..." :
                  "Ex: João Silva, Mercado..."
                }
              />
            </div>
            <Button type="submit" className="w-full h-12 mt-2" disabled={create.isPending}>
              {create.isPending ? "Salvando..." : "Confirmar Lançamento"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
