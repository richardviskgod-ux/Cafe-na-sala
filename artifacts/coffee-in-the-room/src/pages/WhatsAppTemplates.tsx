import { useState, useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useListClients } from "@workspace/api-client-react";
import { MessageCircle, Plus, Trash2, Copy, Send, Pencil, Search, User, Phone } from "lucide-react";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string, opts?: RequestInit) {
  const r = await fetch(`${BASE}${path}`, { credentials: "include", ...opts });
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

  // Estado do seletor de destinatário
  const [sendDialog, setSendDialog] = useState<{ open: boolean; msg: string }>({ open: false, msg: "" });
  const [clientSearch, setClientSearch] = useState("");
  const [manualPhone, setManualPhone] = useState("");

  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: clients = [] } = useListClients();

  const filteredClients = useMemo(() => {
    const q = clientSearch.toLowerCase();
    return (clients as any[]).filter(c =>
      c.name?.toLowerCase().includes(q) || c.phone?.includes(q)
    ).slice(0, 12);
  }, [clients, clientSearch]);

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

  const openSendDialog = (msg: string) => {
    setClientSearch("");
    setManualPhone("");
    setSendDialog({ open: true, msg });
  };

  const sendToPhone = (phone: string, clientName?: string) => {
    const digits = phone.replace(/\D/g, "");
    const br = digits.startsWith("55") ? digits : `55${digits}`;
    const name = clientName || previewName;
    const filled = sendDialog.msg.replace(/\{\{nome\}\}/g, name);
    window.open(`https://wa.me/${br}?text=${encodeURIComponent(filled)}`, "_blank");
    setSendDialog({ open: false, msg: "" });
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

        {/* Preview name */}
        <div className="flex items-center gap-3 p-3 bg-green-500/5 border border-green-500/20 rounded-xl">
          <p className="text-sm text-muted-foreground shrink-0">Prévia para o nome:</p>
          <Input value={previewName} onChange={e => setPreviewName(e.target.value)}
            className="bg-black/30 border-white/10 text-white max-w-xs h-8 text-sm" placeholder="Nome do cliente" />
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
                      onClick={() => openSendDialog(t.message)}>
                      <Send className="w-3 h-3 mr-1" /> Enviar
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Dialog: selecionar destinatário */}
      <Dialog open={sendDialog.open} onOpenChange={v => setSendDialog(s => ({ ...s, open: v }))}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-green-400" />
              Para quem enviar?
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-1">
            {/* Busca de clientes cadastrados */}
            {(clients as any[]).length > 0 && (
              <div>
                <label className="text-xs text-muted-foreground mb-1.5 flex items-center gap-1.5">
                  <User className="w-3 h-3" /> Selecionar cliente cadastrado
                </label>
                <div className="relative mb-2">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                  <Input
                    value={clientSearch}
                    onChange={e => setClientSearch(e.target.value)}
                    placeholder="Buscar por nome ou telefone…"
                    className="bg-black/30 border-white/10 text-white pl-8 h-8 text-sm"
                    autoFocus
                  />
                </div>
                <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
                  {filteredClients.length === 0 && (
                    <p className="text-xs text-muted-foreground text-center py-3">Nenhum cliente encontrado</p>
                  )}
                  {filteredClients.map((c: any) => (
                    <button
                      key={c.id}
                      onClick={() => sendToPhone(c.phone, c.name)}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-black/20 border border-white/5 hover:border-green-500/40 hover:bg-green-500/5 transition-all text-left group"
                    >
                      <div>
                        <p className="text-sm text-white font-medium group-hover:text-green-400 transition-colors">{c.name}</p>
                        <p className="text-xs text-muted-foreground font-mono">{c.phone}</p>
                      </div>
                      <Send className="w-3.5 h-3.5 text-green-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Divisor */}
            <div className="flex items-center gap-2">
              <div className="flex-1 h-px bg-white/10" />
              <span className="text-xs text-muted-foreground">ou digite o número</span>
              <div className="flex-1 h-px bg-white/10" />
            </div>

            {/* Número manual */}
            <div>
              <label className="text-xs text-muted-foreground mb-1.5 flex items-center gap-1.5">
                <Phone className="w-3 h-3" /> Número do WhatsApp
              </label>
              <div className="flex gap-2">
                <Input
                  value={manualPhone}
                  onChange={e => setManualPhone(e.target.value)}
                  placeholder="(11) 99999-0000"
                  className="bg-black/30 border-white/10 text-white flex-1"
                />
                <Button
                  className="bg-green-600 hover:bg-green-700 shrink-0"
                  disabled={manualPhone.replace(/\D/g, "").length < 10}
                  onClick={() => sendToPhone(manualPhone)}
                >
                  <Send className="w-4 h-4" />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground mt-1">DDD + número, com ou sem formatação</p>
            </div>
          </div>
        </DialogContent>
      </Dialog>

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
