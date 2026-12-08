import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useListClients } from "@workspace/api-client-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Megaphone, Plus, Trash2, Send, Users, MessageCircle,
  Star, Gift, Calendar, Tag, ChevronDown, ChevronUp,
} from "lucide-react";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) {
    let msg = "";
    try {
      const parsed = JSON.parse(await r.text());
      msg = parsed.error || parsed.message || "";
    } catch {}
    throw new Error(msg || `Erro na requisição (${r.status})`);
  }
  return r.json();
}

interface Campaign {
  id: number;
  title: string;
  type: string;
  message: string;
  targetSegment: string;
  status: string;
  sentCount: number;
  createdAt: string;
}

const SEGMENT_LABELS: Record<string, string> = {
  all: "Todos os clientes",
  birthday: "Aniversariantes do mês",
  vip: "Clientes VIP (≥ 5 compras)",
  inactive: "Inativos (sem compra há 30 dias)",
};

const TYPE_LABELS: Record<string, string> = {
  promo: "Promoção",
  reminder: "Lembrete",
  birthday: "Aniversário",
  news: "Novidade",
  cashback: "Cashback/Fidelidade",
};

const TYPE_COLORS: Record<string, string> = {
  promo: "text-orange-400 bg-orange-400/10 border-orange-400/20",
  reminder: "text-blue-400 bg-blue-400/10 border-blue-400/20",
  birthday: "text-pink-400 bg-pink-400/10 border-pink-400/20",
  news: "text-violet-400 bg-violet-400/10 border-violet-400/20",
  cashback: "text-emerald-400 bg-emerald-400/10 border-emerald-400/20",
};

const MESSAGE_TEMPLATES: Record<string, string> = {
  promo: "🎉 Promoção especial! Hoje temos desconto de 10% em todos os cafés. Venha nos visitar!",
  reminder: "☕ Olá! Faz um tempo que não te vemos. Que tal um café especial hoje?",
  birthday: "🎂 Feliz aniversário! Para comemorar, ganhe um café grátis na sua próxima visita. Apresente essa mensagem!",
  news: "✨ Novidade! Acabou de chegar nosso novo blend especial. Venha experimentar!",
  cashback: "🏆 Você acumulou pontos de fidelidade! Venha trocar por um produto grátis.",
};

const emptyForm = { title: "", type: "promo", message: "", targetSegment: "all" };

export default function Marketing() {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: clients = [] } = useListClients();

  const { data: campaigns = [] } = useQuery<Campaign[]>({
    queryKey: ["campaigns"],
    queryFn: () => apiFetch("/api/campaigns"),
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/campaigns", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      setForm(emptyForm);
      setOpen(false);
      toast({ title: "Campanha criada!", description: "Campanha salva com sucesso." });
    },
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/campaigns/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["campaigns"] }),
  });

  const sendCampaign = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/campaigns/${id}/send`, { method: "POST" }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      const failNote = data.failedCount > 0 ? ` (${data.failedCount} falha(s))` : "";
      toast({ title: "Campanha enviada!", description: `${data.sentCount} mensagem(ns) aceita(s) via WhatsApp Business${failNote}.` });
    },
    onError: (e: any) => {
      toast({ title: "Erro ao enviar", description: e.message, variant: "destructive" });
    },
  });

  const stats = useMemo(() => ({
    total: campaigns.length,
    sent: campaigns.filter((c: Campaign) => c.status === "sent").length,
    draft: campaigns.filter((c: Campaign) => c.status === "draft").length,
    reach: campaigns.reduce((acc: number, c: Campaign) => acc + (c.sentCount || 0), 0),
  }), [campaigns]);

  const today = new Date();
  const mm = String(today.getMonth() + 1).padStart(2, "0");
  const dd = String(today.getDate()).padStart(2, "0");

  const segmentCounts: Record<string, number> = useMemo(() => ({
    all: clients.length,
    birthday: clients.filter((c: any) => c.birthday?.substring(5, 7) === mm).length,
    vip: clients.filter((c: any) => (c.purchaseCount ?? 0) >= 5).length,
    inactive: clients.filter((c: any) => {
      if (!c.lastPurchase) return true;
      const diff = (today.getTime() - new Date(c.lastPurchase).getTime()) / 86400000;
      return diff >= 30;
    }).length,
  }), [clients, mm]);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <Megaphone className="w-8 h-8 text-orange-400" /> Marketing
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Campanhas e comunicação com clientes via WhatsApp</p>
          </div>
          <Button onClick={() => setOpen(true)} className="bg-orange-500 hover:bg-orange-600 text-white">
            <Plus className="w-4 h-4 mr-2" /> Nova Campanha
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Total Campanhas", value: stats.total, icon: Megaphone, color: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/20" },
            { label: "Enviadas", value: stats.sent, icon: Send, color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/20" },
            { label: "Rascunhos", value: stats.draft, icon: Tag, color: "text-blue-400", bg: "bg-blue-400/10 border-blue-400/20" },
            { label: "Total Alcançados", value: stats.reach, icon: Users, color: "text-violet-400", bg: "bg-violet-400/10 border-violet-400/20" },
          ].map(s => (
            <Card key={s.label} className={`border ${s.bg}`}>
              <CardContent className="p-4 flex items-center gap-3">
                <s.icon className={`w-8 h-8 ${s.color} shrink-0`} />
                <div>
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                  <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Segments info */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Object.entries(SEGMENT_LABELS).map(([key, label]) => (
            <div key={key} className="bg-white/5 border border-white/10 rounded-xl p-3 flex items-center gap-3">
              {key === "birthday" ? <Gift className="w-4 h-4 text-pink-400 shrink-0" />
                : key === "vip" ? <Star className="w-4 h-4 text-yellow-400 shrink-0" />
                : key === "inactive" ? <Calendar className="w-4 h-4 text-blue-400 shrink-0" />
                : <Users className="w-4 h-4 text-violet-400 shrink-0" />}
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground truncate">{label}</p>
                <p className="text-base font-bold text-white">{segmentCounts[key]} clientes</p>
              </div>
            </div>
          ))}
        </div>

        {/* Campaign list */}
        <div className="space-y-3">
          {campaigns.length === 0 ? (
            <div className="flex flex-col items-center py-16 gap-3 border border-dashed border-white/10 rounded-2xl">
              <Megaphone className="w-10 h-10 text-orange-400/40" />
              <p className="text-muted-foreground text-sm">Nenhuma campanha criada ainda.</p>
              <Button variant="outline" className="border-orange-400/30 text-orange-400 hover:bg-orange-400/10" onClick={() => setOpen(true)}>
                <Plus className="w-4 h-4 mr-2" /> Criar primeira campanha
              </Button>
            </div>
          ) : (
            campaigns.map((c: Campaign) => (
              <Card key={c.id} className="bg-black/20 border-white/5">
                <CardContent className="p-4">
                  <div className="flex items-start gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-white font-semibold text-sm truncate">{c.title}</h3>
                        <span className={cn("text-xs px-2 py-0.5 rounded-full border font-medium", TYPE_COLORS[c.type] || "text-muted-foreground bg-white/5 border-white/10")}>
                          {TYPE_LABELS[c.type] || c.type}
                        </span>
                        <span className={cn("text-xs px-2 py-0.5 rounded-full font-medium",
                          c.status === "sent" ? "text-emerald-400 bg-emerald-400/10" : "text-blue-400 bg-blue-400/10")}>
                          {c.status === "sent" ? `Enviada · ${c.sentCount} msgs` : "Rascunho"}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        {SEGMENT_LABELS[c.targetSegment] || c.targetSegment} · {new Date(c.createdAt).toLocaleDateString("pt-BR")}
                      </p>
                      {expanded === c.id && (
                        <div className="mt-3 p-3 bg-white/5 rounded-xl border border-white/10">
                          <p className="text-xs text-muted-foreground mb-1 uppercase tracking-wide">Mensagem</p>
                          <p className="text-sm text-white/80 whitespace-pre-wrap">{c.message}</p>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button onClick={() => setExpanded(expanded === c.id ? null : c.id)}
                        className="p-1.5 text-muted-foreground hover:text-white rounded-lg hover:bg-white/5 transition-colors">
                        {expanded === c.id ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                      {c.status === "draft" && (
                        <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 h-7 px-2 text-xs"
                          disabled title="Depende da conexão oficial e do consentimento dos contatos">
                          <MessageCircle className="w-3 h-3 mr-1" /> Envio indisponível
                        </Button>
                      )}
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-red-400"
                        onClick={() => remove.mutate(c.id)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>

      {/* Create campaign dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-orange-400" /> Nova Campanha
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Título da campanha</label>
              <Input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                placeholder="ex: Promoção de Quinta-feira" className="bg-black/30 border-white/10 text-white" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Tipo</label>
                <select value={form.type}
                  onChange={e => {
                    const t = e.target.value;
                    setForm(f => ({ ...f, type: t, message: f.message || MESSAGE_TEMPLATES[t] || "" }));
                  }}
                  className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  {Object.entries(TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">
                  Segmento ({segmentCounts[form.targetSegment]} clientes)
                </label>
                <select value={form.targetSegment} onChange={e => setForm(f => ({ ...f, targetSegment: e.target.value }))}
                  className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  {Object.entries(SEGMENT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs text-muted-foreground">Mensagem WhatsApp</label>
                <button onClick={() => setForm(f => ({ ...f, message: MESSAGE_TEMPLATES[f.type] || "" }))}
                  className="text-xs text-violet-400 hover:text-violet-300 transition-colors">
                  Usar template
                </button>
              </div>
              <textarea value={form.message} onChange={e => setForm(f => ({ ...f, message: e.target.value }))}
                rows={4} placeholder="Digite a mensagem que será enviada aos clientes..."
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder:text-muted-foreground resize-none focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-xs text-muted-foreground mt-1">{form.message.length} caracteres</p>
            </div>

            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button className="flex-1 bg-orange-500 hover:bg-orange-600"
                disabled={!form.title || !form.message || create.isPending}
                onClick={() => create.mutate(form)}>
                <Plus className="w-4 h-4 mr-2" />
                {create.isPending ? "Salvando..." : "Criar Campanha"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
