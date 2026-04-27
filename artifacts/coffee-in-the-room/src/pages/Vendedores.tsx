import { useState } from "react";
import { Plus, Trash2, Pencil, UserCheck, Phone, Mail, Percent } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { DashboardLayout } from "./DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency } from "@/lib/utils";
import {
  useListSellers,
  useCreateSeller,
  useUpdateSeller,
  useDeleteSeller,
  useListSales,
  getListSellersQueryKey,
  type SellerEntry,
} from "@workspace/api-client-react";

type FormState = { name: string; email: string; phone: string; commissionRate: string };

const emptyForm: FormState = { name: "", email: "", phone: "", commissionRate: "5" };

export default function Vendedores() {
  const [isOpen, setIsOpen] = useState(false);
  const [editing, setEditing] = useState<SellerEntry | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);

  const { toast } = useToast();
  const queryClient = useQueryClient();
  const refetch = () => queryClient.refetchQueries({ queryKey: getListSellersQueryKey() });

  const { data: sellers = [], isLoading } = useListSellers();
  const { data: sales = [] } = useListSales();

  const openAdd = () => { setEditing(null); setForm(emptyForm); setIsOpen(true); };
  const openEdit = (s: SellerEntry) => {
    setEditing(s);
    setForm({ name: s.name, email: s.email ?? "", phone: s.phone ?? "", commissionRate: String(s.commissionRate) });
    setIsOpen(true);
  };

  const create = useCreateSeller({
    mutation: {
      onSuccess: () => { refetch(); setIsOpen(false); toast({ title: "Vendedor cadastrado!" }); },
      onError: () => toast({ title: "Erro ao cadastrar vendedor.", variant: "destructive" }),
    },
  });

  const update = useUpdateSeller({
    mutation: {
      onSuccess: () => { refetch(); setIsOpen(false); toast({ title: "Vendedor atualizado!" }); },
    },
  });

  const remove = useDeleteSeller({
    mutation: { onSuccess: () => { refetch(); toast({ title: "Vendedor removido!" }); } },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const data = { name: form.name, email: form.email || null, phone: form.phone || null, commissionRate: parseFloat(form.commissionRate) };
    if (editing) update.mutate({ id: editing.id, data });
    else create.mutate({ data });
  };

  // Calculate commissions based on sales (simplified: if seller name matches sale's sellerName or we use manual assignment)
  // For now, show total company sales split equally as reference
  const totalSalesValue = sales.reduce((s, sale) => s + sale.totalValue, 0);

  return (
    <DashboardLayout>
      <div className="flex justify-between items-start mb-8">
        <div>
          <h1 className="text-4xl font-display font-bold text-white mb-2">Vendedores</h1>
          <p className="text-muted-foreground">Cadastro de equipe de vendas e comissões</p>
        </div>
        <Button onClick={openAdd}>
          <Plus className="w-5 h-5 mr-2" />
          Novo Vendedor
        </Button>
      </div>

      {/* Team stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-8">
        <Card className="bg-primary/10 border-primary/30">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1"><UserCheck className="w-4 h-4 text-primary" /><span className="text-xs text-muted-foreground">Equipe</span></div>
            <p className="text-2xl font-bold text-white">{sellers.length}</p>
          </CardContent>
        </Card>
        <Card className="bg-emerald-500/5 border-emerald-500/20">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1"><Percent className="w-4 h-4 text-emerald-400" /><span className="text-xs text-muted-foreground">Comissão média</span></div>
            <p className="text-2xl font-bold text-emerald-400">
              {sellers.length ? (sellers.reduce((s, v) => s + v.commissionRate, 0) / sellers.length).toFixed(1) : "0"}%
            </p>
          </CardContent>
        </Card>
        <Card className="bg-white/5 border-white/10">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1"><span className="text-xs text-muted-foreground">Total Vendas (empresa)</span></div>
            <p className="text-xl font-bold text-white">{formatCurrency(totalSalesValue)}</p>
          </CardContent>
        </Card>
      </div>

      {/* Sellers list */}
      {isLoading ? (
        <div className="grid sm:grid-cols-2 gap-4">{[1,2,3].map(i => <Card key={i} className="animate-pulse h-32 bg-white/5" />)}</div>
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {sellers.length === 0 && (
            <div className="col-span-full py-12 text-center text-muted-foreground border border-dashed border-white/10 rounded-2xl">
              Nenhum vendedor cadastrado.
            </div>
          )}
          {sellers.map((s: SellerEntry) => {
            const commission = (s.commissionRate / 100) * totalSalesValue;
            return (
              <Card key={s.id} className="bg-black/20 border-white/5 hover:bg-black/40 transition-colors">
                <CardContent className="p-5">
                  <div className="flex items-start justify-between mb-3">
                    <div className="w-12 h-12 rounded-2xl bg-primary/20 flex items-center justify-center">
                      <UserCheck className="w-6 h-6 text-primary" />
                    </div>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-white" onClick={() => openEdit(s)}>
                        <Pencil className="w-4 h-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive hover:bg-destructive/10" onClick={() => { if (confirm(`Remover "${s.name}"?`)) remove.mutate({ id: s.id }); }}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                  <h3 className="font-bold text-white text-lg">{s.name}</h3>
                  {s.email && <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1"><Mail className="w-3 h-3" />{s.email}</p>}
                  {s.phone && <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5"><Phone className="w-3 h-3" />{s.phone}</p>}
                  <div className="mt-3 pt-3 border-t border-white/5 grid grid-cols-2 gap-2">
                    <div>
                      <p className="text-xs text-muted-foreground">Comissão</p>
                      <p className="text-primary font-bold text-lg">{s.commissionRate}%</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Estimativa</p>
                      <p className="text-emerald-400 font-bold text-base">{formatCurrency(commission)}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent onClose={() => setIsOpen(false)}>
          <DialogHeader><DialogTitle>{editing ? "Editar Vendedor" : "Novo Vendedor"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 mt-2">
            <div className="space-y-2">
              <label className="text-sm font-medium text-white/80">Nome</label>
              <Input required value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Nome do vendedor" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-white/80">E-mail</label>
                <Input type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} placeholder="opcional" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-white/80">Telefone</label>
                <Input value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} placeholder="opcional" />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-white/80">Taxa de Comissão (%)</label>
              <Input required type="number" min="0" max="100" step="0.1" value={form.commissionRate} onChange={e => setForm(f => ({ ...f, commissionRate: e.target.value }))} className="text-xl font-bold h-12" />
            </div>
            <Button type="submit" className="w-full h-11" disabled={create.isPending || update.isPending}>
              {create.isPending || update.isPending ? "Salvando..." : editing ? "Atualizar" : "Cadastrar"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
