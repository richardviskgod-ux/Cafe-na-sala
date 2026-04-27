import { useState } from "react";
import { Plus, Trash2, Printer, ClipboardList, Check, X, Clock } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { DashboardLayout } from "./DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency } from "@/lib/utils";
import {
  useListQuotes,
  useCreateQuote,
  useUpdateQuoteStatus,
  useDeleteQuote,
  getListQuotesQueryKey,
  type QuoteEntry,
  type QuoteItem,
} from "@workspace/api-client-react";

function printQuote(q: QuoteEntry) {
  const w = window.open("", "_blank", "width=800,height=900");
  if (!w) return;
  const rows = q.items.map(item => `
    <tr>
      <td style="padding:8px 12px;">${item.description}</td>
      <td style="padding:8px 12px;text-align:center;">${item.quantity}</td>
      <td style="padding:8px 12px;text-align:right;">R$ ${item.unitPrice.toFixed(2)}</td>
      <td style="padding:8px 12px;text-align:right;font-weight:700;">R$ ${(item.quantity * item.unitPrice).toFixed(2)}</td>
    </tr>`).join("");
  w.document.write(`<!DOCTYPE html>
<html><head><meta charset="utf-8"/><title>Proposta</title>
<style>*{margin:0;padding:0;box-sizing:border-box;}body{font-family:'Segoe UI',sans-serif;padding:40px;color:#111;font-size:13px;}
.header{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:28px;}
.company h1{font-size:22px;font-weight:800;color:#6d28d9;}
.company p{color:#666;font-size:12px;}
.meta{text-align:right;}
.meta h2{font-size:16px;font-weight:700;color:#6d28d9;}
.meta p{color:#666;font-size:12px;margin-top:2px;}
.client{background:#f5f3ff;border-left:4px solid #6d28d9;padding:12px 16px;border-radius:4px;margin-bottom:24px;}
.client strong{font-size:14px;color:#6d28d9;}
table{width:100%;border-collapse:collapse;margin-bottom:20px;}
thead th{background:#6d28d9;color:#fff;padding:8px 12px;text-align:left;font-size:12px;text-transform:uppercase;}
thead th:nth-child(2){text-align:center;}thead th:nth-child(3),thead th:nth-child(4){text-align:right;}
tbody tr:nth-child(even){background:#f9f7ff;}
.total-row td{background:#6d28d9;color:#fff;font-weight:700;padding:10px 12px;text-align:right;font-size:15px;}
.total-row td:first-child{text-align:left;}
.notes{margin-top:16px;padding:12px;border:1px solid #e9e5ff;border-radius:8px;}
.notes strong{color:#6d28d9;}
.footer{text-align:center;margin-top:32px;color:#aaa;font-size:11px;border-top:1px solid #eee;padding-top:12px;}
@media print{body{padding:20px}}</style>
</head><body>
<div class="header">
  <div class="company"><h1>☕ Coffee in the Room</h1><p>Sistema de Gestão Comercial</p></div>
  <div class="meta"><h2>PROPOSTA / ORÇAMENTO</h2><p>#${q.id} · Emitido em ${q.createdAtFormatted}</p>${q.validUntilFormatted ? `<p>Válido até: ${q.validUntilFormatted}</p>` : ""}</div>
</div>
<div class="client"><strong>Cliente: ${q.clientName}</strong><br/><span style="color:#555;font-size:12px;">${q.title}</span></div>
<table>
  <thead><tr><th>Descrição</th><th>Qtd</th><th>Vlr Unit.</th><th>Total</th></tr></thead>
  <tbody>${rows}</tbody>
  <tfoot><tr class="total-row"><td colspan="3">TOTAL GERAL</td><td>R$ ${q.total.toFixed(2)}</td></tr></tfoot>
</table>
${q.notes ? `<div class="notes"><strong>Observações:</strong><br/>${q.notes}</div>` : ""}
<div class="footer">Coffee in the Room · Esta proposta não tem valor fiscal</div>
<script>window.onload=()=>{window.print();}<\/script>
</body></html>`);
  w.document.close();
}

const emptyItem: QuoteItem = { description: "", quantity: 1, unitPrice: 0 };

export default function Propostas() {
  const [isOpen, setIsOpen] = useState(false);
  const [form, setForm] = useState({ clientName: "", title: "", notes: "", validUntil: "", items: [{ ...emptyItem }] });
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "accepted" | "rejected">("all");

  const { toast } = useToast();
  const queryClient = useQueryClient();
  const refetch = () => queryClient.refetchQueries({ queryKey: getListQuotesQueryKey() });

  const { data: quotes = [], isLoading } = useListQuotes();

  const create = useCreateQuote({
    mutation: {
      onSuccess: (q) => {
        refetch();
        setIsOpen(false);
        setForm({ clientName: "", title: "", notes: "", validUntil: "", items: [{ ...emptyItem }] });
        toast({ title: "Proposta criada!", description: `#${q.id} — ${formatCurrency(q.total)}` });
      },
      onError: () => toast({ title: "Erro ao criar proposta.", variant: "destructive" }),
    },
  });

  const updateStatus = useUpdateQuoteStatus({
    mutation: { onSuccess: () => { refetch(); toast({ title: "Status atualizado!" }); } },
  });

  const remove = useDeleteQuote({
    mutation: { onSuccess: () => { refetch(); toast({ title: "Proposta removida!" }); } },
  });

  const addItem = () => setForm(f => ({ ...f, items: [...f.items, { ...emptyItem }] }));
  const removeItem = (i: number) => setForm(f => ({ ...f, items: f.items.filter((_, idx) => idx !== i) }));
  const updateItem = (i: number, field: keyof QuoteItem, value: string) =>
    setForm(f => ({ ...f, items: f.items.map((it, idx) => idx !== i ? it : { ...it, [field]: field === "description" ? value : parseFloat(value) || 0 }) }));

  const formTotal = form.items.reduce((s, it) => s + it.quantity * it.unitPrice, 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    create.mutate({ data: { clientName: form.clientName, title: form.title, items: form.items, notes: form.notes || null, validUntil: form.validUntil ? new Date(form.validUntil + "T12:00:00").toISOString() : null, status: "pending" } });
  };

  const filtered = quotes.filter((q: QuoteEntry) => statusFilter === "all" || q.status === statusFilter);

  const statusBadge = (status: string) => {
    if (status === "accepted") return <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center gap-1"><Check className="w-3 h-3" />Aceito</span>;
    if (status === "rejected") return <span className="text-xs px-2 py-0.5 rounded-full bg-destructive/20 text-destructive flex items-center gap-1"><X className="w-3 h-3" />Recusado</span>;
    return <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 flex items-center gap-1"><Clock className="w-3 h-3" />Pendente</span>;
  };

  return (
    <DashboardLayout>
      <div className="flex justify-between items-start mb-8">
        <div>
          <h1 className="text-4xl font-display font-bold text-white mb-2">Propostas</h1>
          <p className="text-muted-foreground">Orçamentos e propostas comerciais</p>
        </div>
        <Button onClick={() => setIsOpen(true)}>
          <Plus className="w-5 h-5 mr-2" />
          Nova Proposta
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4 mb-8">
        {(["pending", "accepted", "rejected"] as const).map(s => {
          const items = quotes.filter(q => q.status === s);
          const total = items.reduce((acc, q) => acc + q.total, 0);
          return (
            <Card key={s} className={`${s === "accepted" ? "bg-emerald-500/5 border-emerald-500/20" : s === "rejected" ? "bg-destructive/5 border-destructive/20" : "bg-amber-500/5 border-amber-500/20"}`}>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground mb-1">{s === "pending" ? "Pendentes" : s === "accepted" ? "Aceitas" : "Recusadas"}</p>
                <p className={`text-xl font-bold ${s === "accepted" ? "text-emerald-400" : s === "rejected" ? "text-destructive" : "text-amber-400"}`}>{formatCurrency(total)}</p>
                <p className="text-xs text-muted-foreground">{items.length} proposta{items.length !== 1 ? "s" : ""}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Filter */}
      <div className="flex gap-2 mb-4">
        {(["all", "pending", "accepted", "rejected"] as const).map(f => (
          <Button key={f} size="sm" variant={statusFilter === f ? "default" : "outline"}
            className={statusFilter !== f ? "border-white/10 text-muted-foreground" : ""}
            onClick={() => setStatusFilter(f)}>
            {f === "all" ? "Todas" : f === "pending" ? "Pendentes" : f === "accepted" ? "Aceitas" : "Recusadas"}
          </Button>
        ))}
      </div>

      {/* List */}
      {isLoading ? (
        <div className="space-y-3">{[1,2,3].map(i => <Card key={i} className="animate-pulse h-24 bg-white/5" />)}</div>
      ) : (
        <div className="space-y-3">
          {filtered.length === 0 && (
            <div className="py-12 text-center text-muted-foreground border border-dashed border-white/10 rounded-2xl">
              Nenhuma proposta encontrada.
            </div>
          )}
          {filtered.map((q: QuoteEntry) => (
            <Card key={q.id} className="bg-black/20 border-white/5 hover:bg-black/40 transition-colors">
              <CardContent className="p-4 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
                  <ClipboardList className="w-5 h-5 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-white font-semibold text-sm">{q.clientName}</p>
                    {statusBadge(q.status)}
                  </div>
                  <p className="text-xs text-muted-foreground truncate">{q.title}</p>
                  <p className="text-xs text-muted-foreground">{q.items.length} item(ns) · {q.createdAtFormatted}{q.validUntilFormatted ? ` · válido até ${q.validUntilFormatted}` : ""}</p>
                </div>
                <p className="text-white font-bold text-base shrink-0">{formatCurrency(q.total)}</p>
                <div className="flex gap-1 shrink-0">
                  {q.status === "pending" && (
                    <>
                      <Button variant="ghost" size="icon" className="text-emerald-400 hover:bg-emerald-500/10" title="Aceitar" onClick={() => updateStatus.mutate({ id: q.id, status: "accepted" })}><Check className="w-4 h-4" /></Button>
                      <Button variant="ghost" size="icon" className="text-destructive hover:bg-destructive/10" title="Recusar" onClick={() => updateStatus.mutate({ id: q.id, status: "rejected" })}><X className="w-4 h-4" /></Button>
                    </>
                  )}
                  {q.status !== "pending" && (
                    <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-amber-400" title="Marcar como pendente" onClick={() => updateStatus.mutate({ id: q.id, status: "pending" })}><Clock className="w-4 h-4" /></Button>
                  )}
                  <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-blue-400" title="Imprimir proposta" onClick={() => printQuote(q)}><Printer className="w-4 h-4" /></Button>
                  <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive" title="Remover" onClick={() => { if (confirm("Remover esta proposta?")) remove.mutate({ id: q.id }); }}><Trash2 className="w-4 h-4" /></Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* New Quote Dialog */}
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent onClose={() => setIsOpen(false)} className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Nova Proposta / Orçamento</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 mt-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-white/80">Cliente</label>
                <Input required value={form.clientName} onChange={e => setForm(f => ({ ...f, clientName: e.target.value }))} placeholder="Nome do cliente" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-white/80">Título / Assunto</label>
                <Input required value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="Ex: Orçamento serviços de março" />
              </div>
            </div>

            {/* Items */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-white/80">Itens</label>
                <Button type="button" size="sm" variant="outline" className="border-white/10 text-muted-foreground hover:text-white h-7 text-xs" onClick={addItem}>
                  <Plus className="w-3 h-3 mr-1" />Adicionar Item
                </Button>
              </div>
              <div className="space-y-2 bg-black/20 rounded-xl p-3">
                <div className="grid grid-cols-12 gap-2 text-xs text-muted-foreground px-1 mb-1">
                  <span className="col-span-6">Descrição</span><span className="col-span-2 text-center">Qtd</span><span className="col-span-3 text-right">Valor Unit.</span><span className="col-span-1" />
                </div>
                {form.items.map((it, i) => (
                  <div key={i} className="grid grid-cols-12 gap-2 items-center">
                    <Input className="col-span-6 h-9 text-sm" placeholder="Descrição" required value={it.description} onChange={e => updateItem(i, "description", e.target.value)} />
                    <Input className="col-span-2 h-9 text-sm text-center" type="number" min="1" required value={it.quantity} onChange={e => updateItem(i, "quantity", e.target.value)} />
                    <Input className="col-span-3 h-9 text-sm text-right" type="number" min="0" step="0.01" required value={it.unitPrice || ""} placeholder="0.00" onChange={e => updateItem(i, "unitPrice", e.target.value)} />
                    <Button type="button" variant="ghost" size="icon" className="col-span-1 h-9 w-9 text-muted-foreground hover:text-destructive" onClick={() => removeItem(i)} disabled={form.items.length === 1}>
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </div>
                ))}
                <div className="flex justify-end pt-2 border-t border-white/10">
                  <span className="text-white font-bold">Total: {formatCurrency(formTotal)}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-white/80">Validade — opcional</label>
                <Input type="date" value={form.validUntil} onChange={e => setForm(f => ({ ...f, validUntil: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-white/80">Observações — opcional</label>
                <Input value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="Condições, prazo de entrega..." />
              </div>
            </div>

            <Button type="submit" className="w-full h-12 text-base" disabled={create.isPending}>
              {create.isPending ? "Salvando..." : `Criar Proposta · ${formatCurrency(formTotal)}`}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
