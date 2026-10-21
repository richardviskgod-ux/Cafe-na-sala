import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Megaphone, Plus, Trash2, ToggleLeft, ToggleRight, Percent, DollarSign, Calendar } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Promotion {
  id: number; name: string; description: string | null; discountType: string;
  discountValue: number; minPurchase: number; startDate: string | null;
  endDate: string | null; active: boolean; appliesTo: string; usageCount: number; createdAt: string;
}

const emptyForm = { name: "", description: "", discountType: "percent", discountValue: "", minPurchase: "", startDate: "", endDate: "", appliesTo: "all" };

export default function Promocoes() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: promotions = [] } = useQuery<Promotion[]>({
    queryKey: ["promotions"],
    queryFn: () => apiFetch("/api/promotions"),
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/promotions", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["promotions"] }); toast({ title: "Promoção criada!" }); setOpen(false); setForm(emptyForm); },
  });

  const toggle = useMutation({
    mutationFn: ({ id, active }: { id: number; active: boolean }) => apiFetch(`/api/promotions/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ active }),
    }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["promotions"] }),
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/promotions/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["promotions"] }),
  });

  const stats = useMemo(() => ({
    total: (promotions as Promotion[]).length,
    active: (promotions as Promotion[]).filter(p => p.active).length,
    totalUsage: (promotions as Promotion[]).reduce((a, p) => a + p.usageCount, 0),
  }), [promotions]);

  const isExpired = (endDate: string | null) => endDate ? new Date(endDate + "T23:59:59") < new Date() : false;
  const isValid = (p: Promotion) => p.active && !isExpired(p.endDate);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <Megaphone className="w-8 h-8 text-orange-400" /> Promoções
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Gerencie descontos e ofertas especiais</p>
          </div>
          <Button onClick={() => setOpen(true)} className="bg-orange-600 hover:bg-orange-700 text-white">
            <Plus className="w-4 h-4 mr-2" /> Nova Promoção
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Total", value: stats.total, color: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/20", icon: Megaphone },
            { label: "Ativas", value: stats.active, color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20", icon: ToggleRight },
            { label: "Usos Totais", value: stats.totalUsage, color: "text-violet-400", bg: "bg-violet-400/10 border-violet-400/20", icon: Percent },
          ].map(s => (
            <Card key={s.label} className={`border ${s.bg}`}>
              <CardContent className="p-4 flex items-center gap-3">
                <s.icon className={`w-8 h-8 ${s.color} shrink-0`} />
                <div>
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                  <p className={`text-xl font-bold ${s.color}`}>{s.value}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Promotions list */}
        <div className="space-y-3">
          {(promotions as Promotion[]).length === 0 && (
            <div className="py-12 text-center text-muted-foreground border border-dashed border-white/10 rounded-2xl">
              <Megaphone className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p>Nenhuma promoção criada ainda.</p>
            </div>
          )}
          {(promotions as Promotion[]).map(promo => (
            <Card key={promo.id} className={cn(
              "border transition-all",
              isValid(promo) ? "bg-orange-500/5 border-orange-500/20" :
              isExpired(promo.endDate) ? "bg-white/2 border-white/5 opacity-60" : "bg-black/20 border-white/5"
            )}>
              <CardContent className="p-4">
                <div className="flex items-start gap-4">
                  <div className={cn("w-12 h-12 rounded-xl flex items-center justify-center shrink-0",
                    promo.discountType === "percent" ? "bg-orange-400/10 text-orange-400" : "bg-emerald-400/10 text-emerald-400")}>
                    {promo.discountType === "percent"
                      ? <Percent className="w-6 h-6" />
                      : <DollarSign className="w-6 h-6" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-white font-semibold">{promo.name}</p>
                      {isValid(promo) && <span className="text-xs text-emerald-400 bg-emerald-400/10 px-1.5 py-0.5 rounded-full border border-emerald-400/20">Ativa</span>}
                      {isExpired(promo.endDate) && <span className="text-xs text-red-400 bg-red-400/10 px-1.5 py-0.5 rounded-full border border-red-400/20">Expirada</span>}
                      {!promo.active && !isExpired(promo.endDate) && <span className="text-xs text-muted-foreground bg-white/5 px-1.5 py-0.5 rounded-full border border-white/10">Inativa</span>}
                    </div>
                    {promo.description && <p className="text-xs text-muted-foreground mt-0.5">{promo.description}</p>}
                    <div className="flex gap-3 mt-1 text-xs text-muted-foreground flex-wrap">
                      <span className="font-semibold text-orange-400">
                        {promo.discountType === "percent" ? `${promo.discountValue}% off` : `R$ ${promo.discountValue.toFixed(2)} off`}
                      </span>
                      {promo.minPurchase > 0 && <span>Mín: {formatCurrency(promo.minPurchase)}</span>}
                      {promo.startDate && <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{new Date(promo.startDate + "T12:00:00").toLocaleDateString("pt-BR")}</span>}
                      {promo.endDate && <span>até {new Date(promo.endDate + "T12:00:00").toLocaleDateString("pt-BR")}</span>}
                      <span>{promo.usageCount} usos</span>
                    </div>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <Button size="icon" variant="ghost" className={cn("h-8 w-8", promo.active ? "text-emerald-400 hover:text-muted-foreground" : "text-muted-foreground hover:text-emerald-400")}
                      onClick={() => toggle.mutate({ id: promo.id, active: !promo.active })}>
                      {promo.active ? <ToggleRight className="w-5 h-5" /> : <ToggleLeft className="w-5 h-5" />}
                    </Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-red-400"
                      onClick={() => remove.mutate(promo.id)}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* Dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-orange-400" /> Nova Promoção
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Nome *</label>
              <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                placeholder="ex: Desconto de Natal" className="bg-black/30 border-white/10 text-white" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Descrição</label>
              <Input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                placeholder="Detalhes da promoção..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Tipo de desconto</label>
                <select value={form.discountType} onChange={e => setForm(f => ({ ...f, discountType: e.target.value }))}
                  className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  <option value="percent">Percentual (%)</option>
                  <option value="fixed">Valor fixo (R$)</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">{form.discountType === "percent" ? "Percentual *" : "Valor (R$) *"}</label>
                <Input type="number" step={form.discountType === "percent" ? "1" : "0.01"}
                  value={form.discountValue} onChange={e => setForm(f => ({ ...f, discountValue: e.target.value }))}
                  placeholder="0" className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Compra mínima (R$)</label>
              <Input type="number" step="0.01" value={form.minPurchase} onChange={e => setForm(f => ({ ...f, minPurchase: e.target.value }))}
                placeholder="0,00 (sem mínimo)" className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Data de início</label>
                <Input type="date" value={form.startDate} onChange={e => setForm(f => ({ ...f, startDate: e.target.value }))}
                  className="bg-black/30 border-white/10 text-white" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Data de término</label>
                <Input type="date" value={form.endDate} onChange={e => setForm(f => ({ ...f, endDate: e.target.value }))}
                  className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button className="flex-1 bg-orange-600 hover:bg-orange-700"
                disabled={!form.name || !form.discountValue || create.isPending}
                onClick={() => create.mutate({ ...form, discountValue: parseFloat(form.discountValue), minPurchase: parseFloat(form.minPurchase) || 0 })}>
                {create.isPending ? "Criando..." : "Criar Promoção"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
