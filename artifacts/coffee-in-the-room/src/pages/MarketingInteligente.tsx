import { useEffect, useState } from "react";
import { Link } from "wouter";
import { customFetch } from "@workspace/api-client-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Megaphone, BrainCircuit, BarChart3, MessageSquare, Tag, BadgePercent, Gift, Trophy,
  PartyPopper, Users, Sparkles, Loader2, Save, PlugZap, AlertTriangle, RefreshCw, ChevronRight,
} from "lucide-react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const KEY = ["marketing-assistant"];

interface Config {
  tone: string; faq: string; hours: string; commercialQuestions: string; handoff: string;
  allowProducts: boolean; allowStock: boolean; allowServices: boolean;
}
interface Assistant {
  config: Config;
  whatsapp: { connected: boolean; status: string; message: string };
}
interface Preview { reply: string; generatedAt: string }

async function api<T>(path: string, opts?: RequestInit): Promise<T> {
  const r = await customFetch(`${BASE}${path}`, {
    credentials: "include",
    ...opts,
    responseType: "response",
  } as any) as unknown as Response;
  if (!r.ok) {
    let msg = "";
    try { const j = JSON.parse(await r.text()); msg = j.error || j.message || ""; } catch {}
    throw new Error(msg || `Falha na requisição (${r.status})`);
  }
  return r.json();
}
const json = (method: string, body: unknown): RequestInit => ({
  method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});

const TOOLS = [
  { name: "Campanhas", href: "/marketing", icon: Megaphone, desc: "Criar e organizar rascunhos de campanha." },
  { name: "IA e Consultores", href: "/ia", icon: BrainCircuit, desc: "Especialistas, gerador de textos e diagnóstico." },
  { name: "Análise de Desempenho", href: "/analise", icon: BarChart3, desc: "Leitura dos resultados do negócio." },
  { name: "Modelos de WhatsApp", href: "/whatsapp-templates", icon: MessageSquare, desc: "Textos para envio manual." },
  { name: "Promoções", href: "/promocoes", icon: Tag, desc: "Ofertas ativas da loja." },
  { name: "Cupons", href: "/cupons", icon: BadgePercent, desc: "Cupons de desconto." },
  { name: "Programa de Pontos", href: "/fidelidade", icon: Gift, desc: "Fidelidade e recompensas." },
  { name: "Gamificação", href: "/gamificacao", icon: Trophy, desc: "Desafios e conquistas." },
  { name: "Aniversariantes", href: "/aniversariantes", icon: PartyPopper, desc: "Clientes em data de aniversário." },
  { name: "Segmentação", href: "/segmentacao", icon: Users, desc: "Grupos de clientes." },
];

function Toggle({ id, label, hint, checked, onChange }: { id: string; label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label htmlFor={id} className="flex items-start gap-3 p-3 rounded-xl border border-white/10 bg-white/5 cursor-pointer">
      <input id={id} type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)}
        className="mt-1 h-4 w-4 accent-[hsl(270,80%,60%)]" data-testid={`check-${id}`} />
      <span>
        <span className="block text-sm font-medium text-white">{label}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
    </label>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium text-white/80">{label}</label>
      {children}
    </div>
  );
}

export default function MarketingInteligente() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [form, setForm] = useState<Config | null>(null);
  const [dialog, setDialog] = useState(false);
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);

  const q = useQuery<Assistant>({ queryKey: KEY, queryFn: () => api<Assistant>("/api/marketing-assistant"), retry: false });

  useEffect(() => {
    if (q.data && !form) setForm(q.data.config);
  }, [q.data, form]);

  const save = useMutation({
    mutationFn: (c: Config) => api<Config>("/api/marketing-assistant", json("PUT", c)),
    onSuccess: (c) => {
      setForm(c);
      qc.invalidateQueries({ queryKey: KEY });
      qc.invalidateQueries({ queryKey: ["settings"] });
      toast({ title: "Configuração salva" });
    },
    onError: (e: Error) => toast({ title: "Não foi possível salvar", description: e.message, variant: "destructive" }),
  });

  const gen = useMutation({
    mutationFn: (m: string) => api<Preview>("/api/marketing-assistant/preview", json("POST", { message: m })),
    onSuccess: setPreview,
    onError: (e: Error) => toast({ title: "Não foi possível gerar a prévia", description: e.message, variant: "destructive" }),
  });

  const set = <K extends keyof Config>(k: K, v: Config[K]) => setForm(f => (f ? { ...f, [k]: v } : f));
  const wa = q.data?.whatsapp;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
            <Sparkles className="w-8 h-8 text-primary" /> Marketing Inteligente
          </h1>
          <p className="text-muted-foreground text-sm mt-1">Ferramentas de marketing e IA reunidas, com o assistente de atendimento em preparação.</p>
        </div>

        <section aria-labelledby="h-tools" className="space-y-3">
          <h2 id="h-tools" className="text-sm font-semibold uppercase tracking-wider text-primary">Ferramentas disponíveis</h2>
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {TOOLS.map(t => (
              <Link key={t.href} href={t.href} data-testid={`link-tool-${t.href.slice(1)}`}
                className="group flex items-center gap-3 p-4 rounded-xl border border-white/10 bg-black/20 hover:border-primary/40 hover:bg-primary/5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0"><t.icon className="w-5 h-5" /></div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white">{t.name}</p>
                  <p className="text-xs text-muted-foreground">{t.desc}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-primary shrink-0" />
              </Link>
            ))}
          </div>
          <div className="flex gap-3 p-3 rounded-xl border border-amber-400/30 bg-amber-400/10" role="note" data-testid="note-unavailable">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <p className="text-xs text-amber-200">
              Indisponível por enquanto: envio de campanhas e WhatsApp automático. Dependem de uma integração oficial com o WhatsApp Business. Os modelos de WhatsApp servem apenas para envio manual.
            </p>
          </div>
        </section>

        <section aria-labelledby="h-wa" className="space-y-3">
          <h2 id="h-wa" className="text-sm font-semibold uppercase tracking-wider text-primary">WhatsApp do assistente</h2>
          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
              {q.isLoading ? <Skeleton className="h-10 w-full sm:w-2/3" /> : (
                <div>
                  <p className="text-sm font-semibold text-white flex items-center gap-2" data-testid="status-whatsapp">
                    <span className="w-2 h-2 rounded-full bg-red-400" aria-hidden />
                    {wa?.connected ? "Conectado" : "Desconectado"} — não operacional
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">{wa?.message || "Nenhuma conta do WhatsApp Business foi configurada."}</p>
                </div>
              )}
              <Button variant="outline" onClick={() => setDialog(true)} className="border-primary/40 text-primary shrink-0" data-testid="button-connect-whatsapp">
                <PlugZap className="w-4 h-4 mr-2" /> Conectar WhatsApp
              </Button>
            </CardContent>
          </Card>
        </section>

        <section aria-labelledby="h-cfg" className="space-y-3">
          <h2 id="h-cfg" className="text-sm font-semibold uppercase tracking-wider text-primary">Configuração do assistente</h2>
          {q.isError ? (
            <div className="flex flex-col items-center gap-3 py-10 border border-dashed border-white/10 rounded-2xl text-center" role="alert">
              <p className="text-sm text-muted-foreground">{(q.error as Error).message}</p>
              <Button variant="outline" onClick={() => q.refetch()} data-testid="button-retry"><RefreshCw className="w-4 h-4 mr-2" /> Tentar novamente</Button>
            </div>
          ) : q.isLoading || !form ? (
            <div className="space-y-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-20 w-full" />)}</div>
          ) : (
            <Card className="bg-black/20 border-white/5">
              <CardContent className="p-4 space-y-4">
                <div className="grid md:grid-cols-2 gap-4">
                  <Field id="tone" label="Tom de voz"><Input id="tone" value={form.tone} onChange={e => set("tone", e.target.value)} data-testid="input-tone" /></Field>
                  <Field id="hours" label="Horário de funcionamento"><Input id="hours" value={form.hours} onChange={e => set("hours", e.target.value)} data-testid="input-hours" /></Field>
                </div>
                <Field id="faq" label="Perguntas frequentes"><Textarea id="faq" rows={4} value={form.faq} onChange={e => set("faq", e.target.value)} data-testid="input-faq" /></Field>
                <Field id="cq" label="Perguntas comerciais"><Textarea id="cq" rows={3} value={form.commercialQuestions} onChange={e => set("commercialQuestions", e.target.value)} data-testid="input-commercial" /></Field>
                <Field id="handoff" label="Quando passar para um atendente humano"><Textarea id="handoff" rows={3} value={form.handoff} onChange={e => set("handoff", e.target.value)} data-testid="input-handoff" /></Field>
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium text-white/80 mb-1">Informações que o assistente pode usar</legend>
                  <div className="grid md:grid-cols-3 gap-2">
                    <Toggle id="products" label="Produtos" hint="Nomes e preços." checked={form.allowProducts} onChange={v => set("allowProducts", v)} />
                    <Toggle id="stock" label="Estoque" hint="Disponibilidade." checked={form.allowStock} onChange={v => set("allowStock", v)} />
                    <Toggle id="services" label="Serviços" hint="Serviços oferecidos." checked={form.allowServices} onChange={v => set("allowServices", v)} />
                  </div>
                  <p className="text-xs text-muted-foreground">Dados privados de clientes nunca são oferecidos ao assistente.</p>
                </fieldset>
                <Button onClick={() => save.mutate(form)} disabled={save.isPending} data-testid="button-save-config">
                  {save.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                  {save.isPending ? "Salvando..." : "Salvar configuração"}
                </Button>
              </CardContent>
            </Card>
          )}
        </section>

        <section aria-labelledby="h-prev" className="space-y-3">
          <h2 id="h-prev" className="text-sm font-semibold uppercase tracking-wider text-primary">Prévia para revisão do operador</h2>
          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-4 space-y-3">
              <p className="text-xs text-muted-foreground">Simule uma mensagem de cliente. A resposta é só para sua revisão: nada é enviado a clientes e não há operações financeiras. A prévia usa a configuração já salva.</p>
              <Field id="msg" label="Mensagem do cliente"><Textarea id="msg" rows={3} value={message} onChange={e => setMessage(e.target.value)} data-testid="input-preview-message" /></Field>
              <Button onClick={() => gen.mutate(message.trim())} disabled={!message.trim() || gen.isPending} data-testid="button-generate-preview">
                {gen.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Sparkles className="w-4 h-4 mr-2" />}
                {gen.isPending ? "Gerando..." : "Gerar prévia"}
              </Button>
              {gen.isPending && <Skeleton className="h-24 w-full" />}
              {preview && !gen.isPending && (
                <div className={cn("rounded-xl border border-white/10 bg-white/5 p-4")} aria-live="polite" data-testid="text-preview-reply">
                  <p className="text-sm text-white/90 whitespace-pre-wrap">{preview.reply}</p>
                  <p className="text-xs text-muted-foreground mt-2">Gerada em {new Date(preview.generatedAt).toLocaleString("pt-BR")} · não enviada</p>
                </div>
              )}
            </CardContent>
          </Card>
        </section>
      </div>

      <Dialog open={dialog} onOpenChange={setDialog}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-white">Conectar WhatsApp</DialogTitle>
            <p className="text-sm text-muted-foreground">
              É necessária uma integração autorizada com o WhatsApp Business, configurada pelo fluxo de conexões do Replit. Não há página de login para conectar por aqui, e nenhuma conexão foi criada.
            </p>
          </DialogHeader>
          <Button variant="outline" onClick={() => setDialog(false)} data-testid="button-close-dialog">Entendi</Button>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
