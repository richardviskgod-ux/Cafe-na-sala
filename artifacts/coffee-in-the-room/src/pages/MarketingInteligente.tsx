import { useEffect, useState } from "react";
import { Link } from "wouter";
import { customFetch } from "@workspace/api-client-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Megaphone, BrainCircuit, BarChart3, MessageSquare, Tag, BadgePercent, Gift, Trophy,
  PartyPopper, Users, Sparkles, Loader2, Save, PlugZap, AlertTriangle, RefreshCw, ChevronRight,
  CheckCircle2, Send, Search, Phone,
} from "lucide-react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const KEY = ["marketing-assistant"];

interface Config {
  tone: string;
  faq: string;
  hours: string;
  commercialQuestions: string;
  handoff: string;
  allowProducts: boolean;
  allowStock: boolean;
  allowServices: boolean;
  whatsappPhoneNumberId: string;
  whatsappWabaId: string;
  whatsappDefaultTemplate: string;
  whatsappDefaultLanguage: string;
}

interface WhatsAppStatus {
  connected: boolean;
  connectorLinked: boolean;
  operational: boolean;
  status: "connected" | "needs_phone_id" | "token_invalid" | "phone_invalid" | "not_connected" | "error";
  message: string;
  accountName?: string;
  phoneNumberId?: string;
  displayPhoneNumber?: string;
  verifiedName?: string;
  qualityRating?: string;
}

interface WhatsAppNumberInfo {
  id: string;
  displayPhoneNumber: string;
  verifiedName: string;
  qualityRating?: string;
}

interface Assistant {
  config: Config;
  whatsapp: WhatsAppStatus;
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
  { name: "Campanhas", href: "/marketing", icon: Megaphone, desc: "Criar e disparar campanhas via WhatsApp." },
  { name: "IA e Consultores", href: "/ia", icon: BrainCircuit, desc: "Especialistas, gerador de textos e diagnóstico." },
  { name: "Análise de Desempenho", href: "/analise", icon: BarChart3, desc: "Leitura dos resultados do negócio." },
  { name: "Modelos de WhatsApp", href: "/whatsapp-templates", icon: MessageSquare, desc: "Templates prontos para envio." },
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
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);

  // WhatsApp discovery + test state
  const [discoveredNumbers, setDiscoveredNumbers] = useState<WhatsAppNumberInfo[]>([]);
  const [testTo, setTestTo] = useState("");
  const [testMode, setTestMode] = useState<"template" | "text">("template");
  const [testTemplate, setTestTemplate] = useState("hello_world");
  const [testLanguage, setTestLanguage] = useState("en_US");
  const [testMessage, setTestMessage] = useState("Olá! Este é um teste da integração oficial do WhatsApp Business do Café na Sala.");

  const q = useQuery<Assistant>({ queryKey: KEY, queryFn: () => api<Assistant>("/api/marketing-assistant"), retry: false });

  useEffect(() => {
    if (q.data && !form) {
      setForm(q.data.config);
      if (q.data.config.whatsappDefaultTemplate) {
        setTestTemplate(q.data.config.whatsappDefaultTemplate);
      }
      if (q.data.config.whatsappDefaultLanguage) {
        setTestLanguage(q.data.config.whatsappDefaultLanguage);
      }
    }
  }, [q.data, form]);

  const save = useMutation({
    mutationFn: (c: Config) => api<Config & { whatsapp?: WhatsAppStatus }>("/api/marketing-assistant", json("PUT", c)),
    onSuccess: (c) => {
      const { whatsapp: _w, ...onlyCfg } = c;
      setForm(onlyCfg);
      qc.invalidateQueries({ queryKey: KEY });
      qc.invalidateQueries({ queryKey: ["settings"] });
      toast({ title: "Configuração salva", description: "Dados do assistente e do WhatsApp Business atualizados." });
    },
    onError: (e: Error) => toast({ title: "Não foi possível salvar", description: e.message, variant: "destructive" }),
  });

  const discoverNumbers = useMutation({
    mutationFn: (wabaId: string) =>
      api<{ numbers: WhatsAppNumberInfo[] }>("/api/marketing-assistant/whatsapp/discover-numbers", json("POST", { wabaId })),
    onSuccess: (data) => {
      setDiscoveredNumbers(data.numbers || []);
      if (data.numbers?.length === 1) {
        setForm(f => (f ? { ...f, whatsappPhoneNumberId: data.numbers[0].id } : f));
        toast({ title: "Número encontrado!", description: `${data.numbers[0].displayPhoneNumber} preenchido automaticamente.` });
      } else if (data.numbers?.length > 1) {
        toast({ title: `${data.numbers.length} números encontrados`, description: "Selecione abaixo qual deseja usar." });
      } else {
        toast({ title: "Nenhum número encontrado neste WABA ID", variant: "destructive" });
      }
    },
    onError: (e: Error) => toast({ title: "Erro ao buscar números", description: e.message, variant: "destructive" }),
  });

  const sendTest = useMutation({
    mutationFn: () =>
      api<{ ok: boolean; messageId?: string; to: string }>("/api/marketing-assistant/whatsapp/test", json("POST", {
        to: testTo,
        type: testMode,
        message: testMode === "text" ? testMessage : undefined,
        templateName: testMode === "template" ? testTemplate : undefined,
        languageCode: testMode === "template" ? testLanguage : undefined,
        phoneNumberId: form?.whatsappPhoneNumberId,
      })),
    onSuccess: (data) => {
      toast({
        title: "Mensagem enviada pela Meta API!",
        description: `Aceita para ${data.to}${data.messageId ? ` (ID: ${data.messageId.slice(0, 18)}...)` : ""}.`,
      });
    },
    onError: (e: Error) => toast({ title: "Falha no envio de teste", description: e.message, variant: "destructive" }),
  });

  const gen = useMutation({
    mutationFn: (m: string) => api<Preview>("/api/marketing-assistant/preview", json("POST", { message: m })),
    onSuccess: setPreview,
    onError: (e: Error) => toast({ title: "Não foi possível gerar a prévia", description: e.message, variant: "destructive" }),
  });

  const set = <K extends keyof Config>(k: K, v: Config[K]) => setForm(f => (f ? { ...f, [k]: v } : f));
  const wa = q.data?.whatsapp;

  const statusColor = wa?.operational
    ? "bg-emerald-400"
    : wa?.connected || wa?.connectorLinked
      ? "bg-amber-400"
      : "bg-red-400";

  const statusLabel = wa?.operational
    ? "Conectado e operacional"
    : wa?.status === "needs_phone_id"
      ? "Conectado — informe o Phone Number ID"
      : wa?.status === "phone_invalid"
        ? "Conectado — Phone Number ID inválido"
        : wa?.status === "token_invalid"
          ? "Conexão vinculada — atualizar token Meta"
          : "Desconectado";

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
            <Sparkles className="w-8 h-8 text-primary" /> Marketing Inteligente
          </h1>
          <p className="text-muted-foreground text-sm mt-1">Ferramentas de marketing, IA e integração oficial com o WhatsApp Business.</p>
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
        </section>

        <section aria-labelledby="h-wa" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 id="h-wa" className="text-sm font-semibold uppercase tracking-wider text-primary">Integração Oficial WhatsApp Business</h2>
            <Button
              variant="outline"
              size="sm"
              onClick={() => q.refetch()}
              disabled={q.isFetching}
              className="border-white/10 text-xs"
            >
              <RefreshCw className={cn("w-3.5 h-3.5 mr-1.5", q.isFetching && "animate-spin")} />
              Verificar status
            </Button>
          </div>

          <Card className="bg-black/20 border-white/10">
            <CardContent className="p-4 space-y-5">
              {/* Status banner */}
              {q.isLoading ? (
                <Skeleton className="h-14 w-full" />
              ) : (
                <div className={cn(
                  "flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border",
                  wa?.operational
                    ? "bg-emerald-500/10 border-emerald-500/30"
                    : "bg-amber-500/10 border-amber-500/30",
                )}>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-white flex items-center gap-2" data-testid="status-whatsapp">
                      <span className={cn("w-2.5 h-2.5 rounded-full", statusColor)} aria-hidden />
                      {statusLabel}
                      {wa?.verifiedName && (
                        <span className="text-xs font-normal text-emerald-300 bg-emerald-500/15 px-2 py-0.5 rounded-full">
                          {wa.verifiedName}
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">{wa?.message}</p>
                    {wa?.displayPhoneNumber && (
                      <p className="text-xs text-emerald-300 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Número ativo: {wa.displayPhoneNumber}
                        {wa.qualityRating ? ` · Qualidade: ${wa.qualityRating}` : ""}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Link href="/marketing">
                      <Button variant="outline" size="sm" className="border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10">
                        <Megaphone className="w-3.5 h-3.5 mr-1.5" /> Ir para Campanhas
                      </Button>
                    </Link>
                  </div>
                </div>
              )}

              {wa?.status === "token_invalid" && (
                <div className="flex gap-3 p-3 rounded-xl border border-amber-400/30 bg-amber-400/10" role="note">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-200 leading-relaxed">
                    A integração já está liberada no sistema. Para a Meta autenticar os envios, atualize o Access Token da conexão WhatsApp Business com um token válido gerado no Meta App Dashboard (WhatsApp → API Setup).
                  </p>
                </div>
              )}

              {/* Meta Cloud API IDs */}
              {form && (
                <div className="space-y-4 border-t border-white/10 pt-4">
                  <div className="grid md:grid-cols-2 gap-4">
                    <Field id="wa-phone-id" label="Phone Number ID (Meta API Setup)">
                      <Input
                        id="wa-phone-id"
                        value={form.whatsappPhoneNumberId}
                        onChange={e => set("whatsappPhoneNumberId", e.target.value)}
                        placeholder="Ex: 109876543210987"
                        className="bg-black/30 border-white/10 text-white"
                      />
                    </Field>
                    <Field id="wa-waba-id" label="WABA ID (opcional — para buscar números)">
                      <div className="flex gap-2">
                        <Input
                          id="wa-waba-id"
                          value={form.whatsappWabaId}
                          onChange={e => set("whatsappWabaId", e.target.value)}
                          placeholder="Ex: 102345678901234"
                          className="bg-black/30 border-white/10 text-white"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => discoverNumbers.mutate(form.whatsappWabaId)}
                          disabled={!form.whatsappWabaId.trim() || discoverNumbers.isPending}
                          className="border-white/10 shrink-0"
                        >
                          {discoverNumbers.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                        </Button>
                      </div>
                    </Field>
                  </div>

                  {discoveredNumbers.length > 0 && (
                    <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 space-y-2">
                      <p className="text-xs font-semibold text-emerald-300">Números encontrados na conta Meta:</p>
                      <div className="grid sm:grid-cols-2 gap-2">
                        {discoveredNumbers.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => set("whatsappPhoneNumberId", n.id)}
                            className={cn(
                              "flex items-center justify-between p-2.5 rounded-lg border text-left transition-colors",
                              form.whatsappPhoneNumberId === n.id
                                ? "bg-emerald-500/20 border-emerald-400/50 text-white"
                                : "bg-black/30 border-white/10 text-white/80 hover:border-white/25",
                            )}
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold truncate">{n.displayPhoneNumber}</p>
                              <p className="text-[11px] text-muted-foreground truncate">{n.verifiedName || `ID: ${n.id}`}</p>
                            </div>
                            <Phone className="w-3.5 h-3.5 text-emerald-400 shrink-0 ml-2" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid md:grid-cols-2 gap-4">
                    <Field id="wa-template" label="Template padrão aprovado (opcional)">
                      <Input
                        id="wa-template"
                        value={form.whatsappDefaultTemplate}
                        onChange={e => set("whatsappDefaultTemplate", e.target.value)}
                        placeholder="Ex: hello_world"
                        className="bg-black/30 border-white/10 text-white"
                      />
                    </Field>
                    <Field id="wa-lang" label="Idioma padrão do template">
                      <Input
                        id="wa-lang"
                        value={form.whatsappDefaultLanguage}
                        onChange={e => set("whatsappDefaultLanguage", e.target.value)}
                        placeholder="pt_BR ou en_US"
                        className="bg-black/30 border-white/10 text-white"
                      />
                    </Field>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button onClick={() => save.mutate(form)} disabled={save.isPending}>
                      {save.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                      Salvar dados do WhatsApp
                    </Button>
                  </div>
                </div>
              )}

              {/* Disparo de teste real */}
              <div className="border-t border-white/10 pt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-white flex items-center gap-2">
                    <PlugZap className="w-4 h-4 text-emerald-400" />
                    Testar envio via WhatsApp Business
                  </p>
                  <div className="flex rounded-lg border border-white/10 bg-black/30 p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setTestMode("template")}
                      className={cn(
                        "px-2.5 py-1 rounded-md transition-colors",
                        testMode === "template" ? "bg-primary/30 text-white font-medium" : "text-muted-foreground hover:text-white",
                      )}
                    >
                      Template aprovado
                    </button>
                    <button
                      type="button"
                      onClick={() => setTestMode("text")}
                      className={cn(
                        "px-2.5 py-1 rounded-md transition-colors",
                        testMode === "text" ? "bg-primary/30 text-white font-medium" : "text-muted-foreground hover:text-white",
                      )}
                    >
                      Texto livre (janela 24h)
                    </button>
                  </div>
                </div>

                <div className="grid md:grid-cols-3 gap-3">
                  <Field id="test-phone" label="Telefone de destino (com DDD)">
                    <Input
                      id="test-phone"
                      value={testTo}
                      onChange={e => setTestTo(e.target.value)}
                      placeholder="Ex: 27999999999"
                      className="bg-black/30 border-white/10 text-white"
                    />
                  </Field>
                  {testMode === "template" ? (
                    <>
                      <Field id="test-tpl" label="Nome do template">
                        <Input
                          id="test-tpl"
                          value={testTemplate}
                          onChange={e => setTestTemplate(e.target.value)}
                          placeholder="hello_world"
                          className="bg-black/30 border-white/10 text-white"
                        />
                      </Field>
                      <Field id="test-lang" label="Idioma">
                        <Input
                          id="test-lang"
                          value={testLanguage}
                          onChange={e => setTestLanguage(e.target.value)}
                          placeholder="en_US ou pt_BR"
                          className="bg-black/30 border-white/10 text-white"
                        />
                      </Field>
                    </>
                  ) : (
                    <div className="md:col-span-2">
                      <Field id="test-msg" label="Mensagem de teste">
                        <Input
                          id="test-msg"
                          value={testMessage}
                          onChange={e => setTestMessage(e.target.value)}
                          className="bg-black/30 border-white/10 text-white"
                        />
                      </Field>
                    </div>
                  )}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => sendTest.mutate()}
                  disabled={!testTo.trim() || sendTest.isPending}
                  className="border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/15"
                >
                  {sendTest.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                  {sendTest.isPending ? "Enviando..." : "Enviar teste agora"}
                </Button>
              </div>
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
    </DashboardLayout>
  );
}
