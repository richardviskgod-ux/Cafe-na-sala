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
  Tag, Plus, Trash2, Pencil, Copy, CheckCircle, XCircle,
  Percent, DollarSign, Calendar, Hash, TrendingDown, Share2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Coupon {
  id: number;
  code: string;
  description: string | null;
  type: string;
  value: number;
  minOrderValue: number | null;
  maxDiscount: number | null;
  usageLimit: number | null;
  usageCount: number;
  active: boolean;
  validFrom: string | null;
  validUntil: string | null;
  createdAt: string;
}

const emptyForm = {
  code: "", description: "", type: "percent", value: "",
  minOrderValue: "", maxDiscount: "", usageLimit: "",
  validFrom: "", validUntil: "",
};

export default function Cupons() {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Coupon | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [copied, setCopied] = useState<string | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: settings } = useQuery<any>({ queryKey: ["settings"], queryFn: () => apiFetch("/api/settings"), retry: false });
  const storeName: string = settings?.storeName || settings?.companyName || "nossa loja";

  const { data: coupons = [] } = useQuery<Coupon[]>({
    queryKey: ["coupons"],
    queryFn: () => apiFetch("/api/coupons"),
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/coupons", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["coupons"] }); toast({ title: "Cupom criado!" }); handleClose(); },
    onError: (e: any) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const update = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => apiFetch(`/api/coupons/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["coupons"] }); toast({ title: "Cupom atualizado!" }); handleClose(); },
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/coupons/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["coupons"] }),
  });

  const toggleActive = useMutation({
    mutationFn: ({ id, active }: { id: number; active: boolean }) => apiFetch(`/api/coupons/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ active }),
    }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["coupons"] }),
  });

  const handleClose = () => { setOpen(false); setEditing(null); setForm(emptyForm); };
  const handleEdit = (c: Coupon) => {
    setEditing(c);
    setForm({ code: c.code, description: c.description || "", type: c.type, value: String(c.value),
      minOrderValue: c.minOrderValue ? String(c.minOrderValue) : "", maxDiscount: c.maxDiscount ? String(c.maxDiscount) : "",
      usageLimit: c.usageLimit ? String(c.usageLimit) : "", validFrom: c.validFrom || "", validUntil: c.validUntil || "" });
    setOpen(true);
  };
  const handleSubmit = () => {
    if (editing) update.mutate({ id: editing.id, data: form });
    else create.mutate(form);
  };

  const copyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopied(code);
    setTimeout(() => setCopied(null), 2000);
  };

  function buildMessage(c: Coupon): string {
    const discount = c.type === "percent" ? `${c.value}% de desconto` : `${formatCurrency(c.value)} de desconto`;
    const validity = c.validUntil ? `\n📅 Válido até ${new Date(c.validUntil + "T12:00:00").toLocaleDateString("pt-BR")}` : "";
    const minOrder = c.minOrderValue ? `\n🛒 Pedido mínimo: ${formatCurrency(c.minOrderValue)}` : "";
    const desc = c.description ? `\n💬 ${c.description}` : "";
    return `🎉 *Cupom de desconto - ${storeName}*\n\n` +
      `Use o código: *${c.code}*\n` +
      `🏷️ ${discount}${desc}${minOrder}${validity}\n\n` +
      `Mostre esse cupom na hora da compra!`;
  }

  function shareWhatsApp(c: Coupon) {
    window.open(`https://wa.me/?text=${encodeURIComponent(buildMessage(c))}`, "_blank");
  }

  async function shareCoupon(c: Coupon) {
    const text = buildMessage(c);
    if (navigator.share) {
      try { await navigator.share({ title: `Cupom ${c.code}`, text }); return; } catch {}
    }
    navigator.clipboard.writeText(text);
    toast({ title: "Mensagem copiada!", description: "Cole e envie pelo app que preferir." });
  }

  const generateCode = () => {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    const code = Array.from({ length: 8 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
    setForm(f => ({ ...f, code }));
  };

  const today = new Date().toISOString().split("T")[0];
  const stats = useMemo(() => ({
    total: (coupons as Coupon[]).length,
    active: (coupons as Coupon[]).filter(c => c.active && (!c.validUntil || c.validUntil >= today)).length,
    totalUses: (coupons as Coupon[]).reduce((a, c) => a + c.usageCount, 0),
  }), [coupons, today]);

  const isExpired = (c: Coupon) => !!c.validUntil && c.validUntil < today;
  const isValid = (c: Coupon) => c.active && !isExpired(c) && (!c.usageLimit || c.usageCount < c.usageLimit);

  const f = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm(p => ({ ...p, [k]: e.target.value }));

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <Tag className="w-8 h-8 text-pink-400" /> Cupons & Descontos
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Gerencie cupons promocionais e descontos especiais</p>
          </div>
          <Button onClick={() => setOpen(true)} className="bg-pink-600 hover:bg-pink-700 text-white">
            <Plus className="w-4 h-4 mr-2" /> Novo Cupom
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Total", value: stats.total, icon: Tag, color: "text-pink-400", bg: "bg-pink-400/10 border-pink-400/20", fmt: String },
            { label: "Ativos/Válidos", value: stats.active, icon: CheckCircle, color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20", fmt: String },
            { label: "Total de Usos", value: stats.totalUses, icon: Hash, color: "text-violet-400", bg: "bg-violet-400/10 border-violet-400/20", fmt: String },
          ].map(s => (
            <Card key={s.label} className={`border ${s.bg}`}>
              <CardContent className="p-4 flex items-center gap-3">
                <s.icon className={`w-8 h-8 ${s.color} shrink-0`} />
                <div>
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                  <p className={`text-xl font-bold ${s.color}`}>{s.fmt(s.value)}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Coupons grid */}
        <div className="grid gap-3 sm:grid-cols-2">
          {(coupons as Coupon[]).length === 0 && (
            <div className="sm:col-span-2 py-12 text-center text-muted-foreground border border-dashed border-white/10 rounded-2xl">
              <Tag className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p>Nenhum cupom cadastrado.</p>
              <p className="text-xs mt-1">Crie cupons para promoções e campanhas de desconto.</p>
            </div>
          )}
          {(coupons as Coupon[]).map(c => {
            const valid = isValid(c);
            const expired = isExpired(c);
            const limitReached = !!(c.usageLimit && c.usageCount >= c.usageLimit);
            return (
              <Card key={c.id} className={cn("border transition-all", valid ? "bg-black/20 border-white/5 hover:border-pink-400/20" : "bg-black/10 border-white/5 opacity-60")}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <button onClick={() => copyCode(c.code)}
                          className="font-mono text-xl font-bold text-pink-400 hover:text-pink-300 flex items-center gap-1.5 transition-colors">
                          {c.code}
                          {copied === c.code ? <CheckCircle className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                        </button>
                        <span className={cn("text-xs px-1.5 py-0.5 rounded-full border font-medium",
                          valid ? "text-emerald-400 bg-emerald-400/10 border-emerald-400/20"
                          : expired ? "text-red-400 bg-red-400/10 border-red-400/20"
                          : limitReached ? "text-orange-400 bg-orange-400/10 border-orange-400/20"
                          : "text-gray-400 bg-gray-400/10 border-gray-400/20")}>
                          {valid ? "Válido" : expired ? "Expirado" : limitReached ? "Esgotado" : "Inativo"}
                        </span>
                      </div>
                      {c.description && <p className="text-xs text-muted-foreground mt-0.5">{c.description}</p>}
                      <div className="flex items-center gap-3 mt-2 flex-wrap">
                        <span className="flex items-center gap-1 text-sm font-semibold text-white">
                          {c.type === "percent" ? <Percent className="w-3.5 h-3.5 text-pink-400" /> : <DollarSign className="w-3.5 h-3.5 text-pink-400" />}
                          {c.type === "percent" ? `${c.value}% off` : `${formatCurrency(c.value)} off`}
                        </span>
                        {c.minOrderValue && <span className="text-xs text-muted-foreground">Mín: {formatCurrency(c.minOrderValue)}</span>}
                        {c.maxDiscount && <span className="text-xs text-muted-foreground">Máx: {formatCurrency(c.maxDiscount)}</span>}
                      </div>
                      <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground flex-wrap">
                        <span className="flex items-center gap-1">
                          <Hash className="w-3 h-3" />
                          {c.usageCount}{c.usageLimit ? `/${c.usageLimit}` : ""} usos
                        </span>
                        {c.validUntil && (
                          <span className={cn("flex items-center gap-1", expired ? "text-red-400" : "")}>
                            <Calendar className="w-3 h-3" />
                            Até {new Date(c.validUntil + "T12:00:00").toLocaleDateString("pt-BR")}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <Button size="icon" variant="ghost" className={cn("h-7 w-7 text-muted-foreground", c.active ? "hover:text-orange-400" : "hover:text-emerald-400")}
                        onClick={() => toggleActive.mutate({ id: c.id, active: !c.active })} title={c.active ? "Desativar" : "Ativar"}>
                        {c.active ? <XCircle className="w-3.5 h-3.5" /> : <CheckCircle className="w-3.5 h-3.5" />}
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-[#25D366]" onClick={() => shareWhatsApp(c)} title="Enviar pelo WhatsApp">
                        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-sky-400" onClick={() => shareCoupon(c)} title="Compartilhar">
                        <Share2 className="w-3.5 h-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-pink-400" onClick={() => handleEdit(c)} title="Editar">
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-red-400" onClick={() => remove.mutate(c.id)} title="Excluir">
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                  {/* Progress bar for usage */}
                  {c.usageLimit && (
                    <div className="mt-3">
                      <div className="h-1 bg-white/10 rounded-full overflow-hidden">
                        <div className={cn("h-full rounded-full transition-all", limitReached ? "bg-red-500" : "bg-pink-500")}
                          style={{ width: `${Math.min(100, (c.usageCount / c.usageLimit) * 100)}%` }} />
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Dialog */}
      <Dialog open={open} onOpenChange={v => { if (!v) handleClose(); else setOpen(true); }}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <Tag className="w-5 h-5 text-pink-400" /> {editing ? "Editar Cupom" : "Novo Cupom"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Código do cupom *</label>
              <div className="flex gap-2">
                <Input value={form.code} onChange={f("code")}
                  placeholder="PROMO10" className="bg-black/30 border-white/10 text-white font-mono uppercase" />
                <Button type="button" variant="outline" className="border-white/10 text-muted-foreground shrink-0" onClick={generateCode}>
                  Gerar
                </Button>
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Descrição (opcional)</label>
              <Input value={form.description} onChange={f("description")} placeholder="Promoção especial..." className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Tipo de desconto</label>
                <select value={form.type} onChange={f("type")} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  <option value="percent">Percentual (%)</option>
                  <option value="fixed">Valor fixo (R$)</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Valor *</label>
                <Input value={form.value} onChange={f("value")} type="number" step="0.01"
                  placeholder={form.type === "percent" ? "10" : "5.00"} className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Pedido mínimo (R$)</label>
                <Input value={form.minOrderValue} onChange={f("minOrderValue")} type="number" step="0.01" placeholder="0,00" className="bg-black/30 border-white/10 text-white" />
              </div>
              {form.type === "percent" && (
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Desconto máximo (R$)</label>
                  <Input value={form.maxDiscount} onChange={f("maxDiscount")} type="number" step="0.01" placeholder="50,00" className="bg-black/30 border-white/10 text-white" />
                </div>
              )}
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Limite de usos (vazio = ilimitado)</label>
              <Input value={form.usageLimit} onChange={f("usageLimit")} type="number" placeholder="100" className="bg-black/30 border-white/10 text-white" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Válido de</label>
                <Input type="date" value={form.validFrom} onChange={f("validFrom")} className="bg-black/30 border-white/10 text-white" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Válido até</label>
                <Input type="date" value={form.validUntil} onChange={f("validUntil")} className="bg-black/30 border-white/10 text-white" />
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={handleClose}>Cancelar</Button>
              <Button className="flex-1 bg-pink-600 hover:bg-pink-700"
                disabled={!form.code || !form.value || create.isPending || update.isPending}
                onClick={handleSubmit}>
                {create.isPending || update.isPending ? "Salvando..." : editing ? "Salvar" : "Criar Cupom"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
