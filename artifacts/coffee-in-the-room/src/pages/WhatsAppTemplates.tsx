import { customFetch } from "@workspace/api-client-react";
import { useState } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { MessageCircle, Plus, Trash2, Copy, Send, Pencil, Phone } from "lucide-react";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include", ...opts }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Template { id: number; name: string; category: string; message: string; variables: string[]; usageCount: number; createdAt: string; }

const CATEGORIES: Record<string, { label: string; color: string }> = {
  general: { label: "Geral", color: "text-white bg-white/5 border-white/10" },
  birthday: { label: "Aniversário", color: "text-pink-400 bg-pink-400/10 border-pink-400/20" },
  promotion: { label: "Promoção", color: "text-orange-400 bg-orange-400/10 border-orange-400/20" },
  followup: { label: "Pós-venda", color: "text-blue-400 bg-blue-400/10 border-blue-400/20" },
  reminder: { label: "Lembrete", color: "text-yellow-400 bg-yellow-400/10 border-yellow-400/20" },
  welcome: { label: "Boas-vindas", color: "text-emerald-400 bg-emerald-400/10 border-emerald-400/20" },
};

const DEFAULT_TEMPLATES = [
  { name: "Parabéns Aniversário", category: "birthday", message: "🎂 Olá {{nome}}! Hoje é seu dia especial e não poderíamos deixar passar sem te desejar FELIZ ANIVERSÁRIO! 🎉\n\nComo presente, preparamos um desconto especial para você. Venha nos visitar e aproveite!\n\nUm abraço, {{empresa}}" },
  { name: "Confirmação de Pedido", category: "general", message: "✅ Olá {{nome}}! Seu pedido foi confirmado com sucesso!\n\n📦 Pedido: {{numero}}\n💰 Total: {{valor}}\n\nEntraremos em contato assim que estiver pronto. Obrigado pela preferência! {{empresa}}" },
  { name: "Pós-venda", category: "followup", message: "😊 Olá {{nome}}! Tudo bem?\n\nPassei para saber como foi sua experiência com {{produto}}. Sua opinião é muito importante para nós!\n\nSe precisar de qualquer coisa, estamos à disposição. {{empresa}}" },
  { name: "Promoção Especial", category: "promotion", message: "🔥 {{nome}}, temos uma oferta IMPERDÍVEL para você!\n\n{{descricao}}\n\n⏰ Válido até {{validade}}. Não perca!\n\n{{empresa}}" },
  { name: "Boas-vindas", category: "welcome", message: "👋 Olá {{nome}}! Seja muito bem-vindo(a) à {{empresa}}!\n\nEstamos felizes em tê-lo(a) como nosso cliente. Qualquer dúvida ou necessidade, é só chamar!\n\nObrigado pela confiança! 😊" },
  { name: "Lembrete de Retorno", category: "reminder", message: "⏰ Olá {{nome}}! Faz um tempo que não te vemos por aqui.\n\nQue tal uma visitinha? Temos novidades que você vai adorar! 🛍️\n\n{{empresa}}" },
];

const emptyForm = { name: "", category: "general", message: "" };

export default function WhatsAppTemplates() {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Template | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [previewName, setPreviewName] = useState("João");
  const [filterCat, setFilterCat] = useState("all");

  const [destPhone, setDestPhone] = useState("");

  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: templates = [] } = useQuery<Template[]>({
    queryKey: ["whatsapp-templates"],
    queryFn: () => apiFetch("/api/whatsapp-templates"),
  });

  const create = useMutation({
    mutationFn: (data: any) => apiFetch("/api/whatsapp-templates", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["whatsapp-templates"] }); toast({ title: "Template criado!" }); handleClose(); },
  });

  const update = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => apiFetch(`/api/whatsapp-templates/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["whatsapp-templates"] }); toast({ title: "Template atualizado!" }); handleClose(); },
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/whatsapp-templates/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["whatsapp-templates"] }),
  });

  const seedDefaults = useMutation({
    mutationFn: () => Promise.all(DEFAULT_TEMPLATES.map(t => apiFetch("/api/whatsapp-templates", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(t),
    }))),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["whatsapp-templates"] }); toast({ title: "Templates padrão criados!" }); },
  });

  const handleClose = () => { setOpen(false); setEditing(null); setForm(emptyForm); };

  const handleEdit = (t: Template) => {
    setEditing(t);
    setForm({ name: t.name, category: t.category, message: t.message });
    setOpen(true);
  };

  const copyMessage = (msg: string) => {
    const filled = msg.replace(/\{\{nome\}\}/g, previewName);
    navigator.clipboard.writeText(filled);
    toast({ title: "Mensagem copiada!" });
  };

  const sendWA = (msg: string) => {
    const digits = destPhone.replace(/\D/g, "");
    if (digits.length < 10) {
      toast({ title: "Informe o número do destinatário", description: "Digite o número antes de enviar.", variant: "destructive" });
      return;
    }
    const br = digits.startsWith("55") ? digits : `55${digits}`;
    const filled = msg.replace(/\{\{nome\}\}/g, previewName);
    window.open(`https://wa.me/${br}?text=${encodeURIComponent(filled)}`, "_blank");
  };

  const previewMsg = (msg: string) => msg.replace(/\{\{nome\}\}/g, previewName).replace(/\{\{empresa\}\}/g, "Minha Empresa").replace(/\{\{produto\}\}/g, "Produto X").replace(/\{\{valor\}\}/g, "R$ 99,90").replace(/\{\{numero\}\}/g, "#1234").replace(/\{\{descricao\}\}/g, "50% OFF em todos os produtos!").replace(/\{\{validade\}\}/g, "31/12").replace(/\{\{desconto\}\}/g, "20%");

  const filtered = filterCat === "all" ? (templates as Template[]) : (templates as Template[]).filter(t => t.category === filterCat);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <MessageCircle className="w-8 h-8 text-green-400" /> Templates WhatsApp
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Mensagens prontas para enviar via WhatsApp</p>
          </div>
          <div className="flex gap-2">
            {(templates as Template[]).length === 0 && (
              <Button variant="outline" className="border-white/10 text-muted-foreground hover:text-white"
                onClick={() => seedDefaults.mutate()} disabled={seedDefaults.isPending}>
                {seedDefaults.isPending ? "Criando..." : "Criar templates padrão"}
              </Button>
            )}
            <Button onClick={() => setOpen(true)} className="bg-green-600 hover:bg-green-700">
              <Plus className="w-4 h-4 mr-2" /> Novo Template
            </Button>
          </div>
        </div>

        {/* Preview name + número destinatário */}
        <div className="flex flex-wrap items-center gap-3 p-3 bg-green-500/5 border border-green-500/20 rounded-xl">
          <div className="flex items-center gap-2 shrink-0">
            <p className="text-sm text-muted-foreground shrink-0">Prévia para o nome:</p>
            <Input value={previewName} onChange={e => setPreviewName(e.target.value)}
              className="bg-black/30 border-white/10 text-white w-36 h-8 text-sm" placeholder="Nome do cliente" />
          </div>
          <div className="w-px h-5 bg-white/10 hidden sm:block" />
          <div className="flex items-center gap-2 flex-1 min-w-[220px]">
            <Phone className="w-4 h-4 text-green-400 shrink-0" />
            <Input
              value={destPhone}
              onChange={e => setDestPhone(e.target.value)}
              placeholder="Número do destinatário: (11) 99999-0000"
              className={`bg-black/30 border-white/10 text-white h-8 text-sm flex-1 ${destPhone.replace(/\D/g,"").length >= 10 ? "border-green-500/50" : ""}`}
            />
          </div>
          {destPhone.replace(/\D/g,"").length >= 10 && (
            <span className="text-xs text-green-400 font-medium shrink-0">✓ Pronto para enviar</span>
          )}
        </div>

        {/* Filter */}
        <div className="flex gap-2 flex-wrap">
          <Button size="sm" variant={filterCat === "all" ? "default" : "outline"}
            className={filterCat !== "all" ? "border-white/10 text-muted-foreground" : ""}
            onClick={() => setFilterCat("all")}>Todos ({(templates as Template[]).length})</Button>
          {Object.entries(CATEGORIES).map(([k, v]) => {
            const count = (templates as Template[]).filter(t => t.category === k).length;
            if (count === 0) return null;
            return (
              <Button key={k} size="sm" variant={filterCat === k ? "default" : "outline"}
                className={filterCat !== k ? "border-white/10 text-muted-foreground" : ""}
                onClick={() => setFilterCat(k)}>{v.label} ({count})</Button>
            );
          })}
        </div>

        {/* Templates grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.length === 0 && (
            <div className="col-span-2 py-12 text-center text-muted-foreground border border-dashed border-white/10 rounded-2xl">
              <MessageCircle className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p>Nenhum template criado ainda.</p>
              <p className="text-xs mt-1">Crie templates prontos para agilizar seu atendimento via WhatsApp.</p>
            </div>
          )}
          {filtered.map(t => {
            const catInfo = CATEGORIES[t.category] || CATEGORIES.general;
            return (
              <Card key={t.id} className="bg-black/20 border-white/5 hover:border-green-400/20 transition-all">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div>
                      <p className="text-white font-semibold text-sm">{t.name}</p>
                      <span className={cn("text-xs px-1.5 py-0.5 rounded-full border font-medium mt-1 inline-block", catInfo.color)}>
                        {catInfo.label}
                      </span>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-blue-400" onClick={() => handleEdit(t)}>
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-red-400" onClick={() => remove.mutate(t.id)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                  <div className="bg-black/30 border border-white/5 rounded-xl p-3 mb-3">
                    <p className="text-sm text-white/80 whitespace-pre-wrap leading-relaxed line-clamp-5">{previewMsg(t.message)}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" className="flex-1 border-white/10 text-muted-foreground hover:text-white text-xs"
                      onClick={() => copyMessage(t.message)}>
                      <Copy className="w-3 h-3 mr-1" /> Copiar
                    </Button>
                    <Button size="sm" className="flex-1 bg-green-600 hover:bg-green-700 text-xs"
                      onClick={() => sendWA(t.message)}>
                      <Send className="w-3 h-3 mr-1" /> Enviar
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Create/Edit dialog */}
      <Dialog open={open} onOpenChange={v => { if (!v) handleClose(); else setOpen(true); }}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-green-400" />
              {editing ? "Editar Template" : "Novo Template"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Nome do template *</label>
                <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="ex: Parabéns Aniversário" className="bg-black/30 border-white/10 text-white" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Categoria</label>
                <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                  className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                  {Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Mensagem *</label>
              <textarea value={form.message} onChange={e => setForm(f => ({ ...f, message: e.target.value }))}
                placeholder="Use {{nome}} para o nome do cliente, {{empresa}} para sua empresa, {{produto}}, {{valor}}, etc."
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white resize-none h-32" />
              <p className="text-xs text-muted-foreground mt-1">Variáveis: {"{{nome}}"} {"{{empresa}}"} {"{{produto}}"} {"{{valor}}"} {"{{descricao}}"}</p>
            </div>
            {form.message && (
              <div>
                <p className="text-xs text-muted-foreground mb-1">Prévia:</p>
                <div className="bg-black/40 border border-white/5 rounded-xl p-3">
                  <p className="text-xs text-white/70 whitespace-pre-wrap">{previewMsg(form.message)}</p>
                </div>
              </div>
            )}
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1 border-white/10 text-muted-foreground" onClick={handleClose}>Cancelar</Button>
              <Button className="flex-1 bg-green-600 hover:bg-green-700"
                disabled={!form.name || !form.message || create.isPending || update.isPending}
                onClick={() => editing ? update.mutate({ id: editing.id, data: form }) : create.mutate(form)}>
                {editing ? "Salvar" : "Criar Template"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
