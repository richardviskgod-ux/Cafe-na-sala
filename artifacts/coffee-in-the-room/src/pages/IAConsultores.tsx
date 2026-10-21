import { customFetch } from "@workspace/api-client-react";
import { useState, useRef, useEffect } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  TrendingUp, Megaphone, Users, Package, Heart, Scale, Rocket,
  ArrowLeft, Send, Loader2, Sparkles, Copy, CheckCheck,
  BarChart2, RefreshCw, ChevronRight, Brain, Share2, Mail,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

type Tab = "especialistas" | "marketing" | "diagnostico";
type Msg = { role: "user" | "assistant"; content: string };

// ─── Specialists ──────────────────────────────────────────────────────────────

const SPECIALISTS = [
  {
    id: "financeiro", icon: TrendingUp, color: "from-emerald-600 to-green-500",
    glow: "hover:shadow-emerald-500/20", ring: "border-emerald-500/40",
    badge: "bg-emerald-500/15 text-emerald-400", name: "Consultor Financeiro",
    desc: "DRE, fluxo de caixa, controle de custos e lucratividade",
    tags: ["DRE", "Custos", "Margem"],
  },
  {
    id: "vendas", icon: BarChart2, color: "from-blue-600 to-cyan-500",
    glow: "hover:shadow-blue-500/20", ring: "border-blue-500/40",
    badge: "bg-blue-500/15 text-blue-400", name: "Estrategista de Vendas",
    desc: "Como vender mais, aumentar ticket médio e converter melhor",
    tags: ["PDV", "Conversão", "Metas"],
  },
  {
    id: "marketing", icon: Megaphone, color: "from-pink-600 to-rose-500",
    glow: "hover:shadow-pink-500/20", ring: "border-pink-500/40",
    badge: "bg-pink-500/15 text-pink-400", name: "Especialista em Marketing",
    desc: "Campanhas, redes sociais, branding e atração de clientes",
    tags: ["Instagram", "Campanhas", "Brand"],
  },
  {
    id: "rh", icon: Users, color: "from-violet-600 to-purple-500",
    glow: "hover:shadow-violet-500/20", ring: "border-violet-500/40",
    badge: "bg-violet-500/15 text-violet-400", name: "Gestor de RH",
    desc: "Gestão de equipe, contratação, comissões e clima organizacional",
    tags: ["Equipe", "CLT", "Comissões"],
  },
  {
    id: "estoque", icon: Package, color: "from-amber-600 to-yellow-500",
    glow: "hover:shadow-amber-500/20", ring: "border-amber-500/40",
    badge: "bg-amber-500/15 text-amber-400", name: "Especialista em Estoque",
    desc: "Curva ABC, giro de estoque, compras e gestão de fornecedores",
    tags: ["ABC", "CMV", "Compras"],
  },
  {
    id: "atendimento", icon: Heart, color: "from-teal-600 to-cyan-500",
    glow: "hover:shadow-teal-500/20", ring: "border-teal-500/40",
    badge: "bg-teal-500/15 text-teal-400", name: "Consultor de Atendimento",
    desc: "Fidelização, NPS, gestão de reclamações e retenção de clientes",
    tags: ["NPS", "Fidelização", "CX"],
  },
  {
    id: "tributario", icon: Scale, color: "from-orange-600 to-amber-500",
    glow: "hover:shadow-orange-500/20", ring: "border-orange-500/40",
    badge: "bg-orange-500/15 text-orange-400", name: "Consultor Tributário",
    desc: "Simples Nacional, reforma tributária, impostos e enquadramento",
    tags: ["Simples", "Reforma", "Fiscal"],
  },
  {
    id: "crescimento", icon: Rocket, color: "from-indigo-600 to-violet-500",
    glow: "hover:shadow-indigo-500/20", ring: "border-indigo-500/40",
    badge: "bg-indigo-500/15 text-indigo-400", name: "Estrategista de Crescimento",
    desc: "Expansão do negócio, novos mercados, escala e parcerias",
    tags: ["Escala", "Expansão", "LTV"],
  },
];

// ─── Marketing types ───────────────────────────────────────────────────────────

const MARKETING_TYPES = [
  { id: "todas", emoji: "🚀", label: "Todas as Redes" },
  { id: "instagram", emoji: "📸", label: "Post Instagram" },
  { id: "facebook", emoji: "👍", label: "Post Facebook" },
  { id: "whatsapp", emoji: "💬", label: "Mensagem WhatsApp" },
  { id: "email", emoji: "📧", label: "E-mail Promocional" },
  { id: "promocao", emoji: "🔥", label: "Texto de Promoção" },
  { id: "produto", emoji: "🛍️", label: "Descrição de Produto" },
  { id: "campanha", emoji: "🎯", label: "Ideia de Campanha" },
  { id: "legenda", emoji: "✍️", label: "Legenda Criativa" },
];

const TONES = ["Profissional", "Descontraído", "Urgente", "Inspirador", "Humorístico", "Luxuoso"];

// ─── Helpers ───────────────────────────────────────────────────────────────────

async function streamSSE(
  url: string,
  body: object,
  onChunk: (text: string) => void,
  onDone: () => void,
  onError: (msg: string) => void
) {
  const res = await customFetch(url, { ...({
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(body),
  }), responseType: "response" });
  if (!res.ok || !res.body) { onError("Erro na conexão com a IA"); return; }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith("data: ")) continue;
      try {
        const data = JSON.parse(line.slice(6));
        if (data.error) { onError(data.error); return; }
        if (data.done) { onDone(); return; }
        if (data.content) onChunk(data.content);
      } catch {}
    }
  }
  onDone();
}

// ─── Specialist Chat ───────────────────────────────────────────────────────────

function SpecialistChat({ specialist, onBack }: { specialist: typeof SPECIALISTS[0]; onBack: () => void }) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;
    const newMessages: Msg[] = [...messages, { role: "user", content: text }];
    setMessages(newMessages);
    setInput("");
    setLoading(true);
    let aiText = "";
    setMessages(prev => [...prev, { role: "assistant", content: "" }]);
    try {
      await streamSSE(
        `${BASE}/api/ai/specialist`,
        { specialistId: specialist.id, messages: newMessages },
        (chunk) => {
          aiText += chunk;
          setMessages(prev => {
            const copy = [...prev];
            copy[copy.length - 1] = { role: "assistant", content: aiText };
            return copy;
          });
        },
        () => setLoading(false),
        (err) => { toast({ title: err, variant: "destructive" }); setLoading(false); }
      );
    } catch {
      toast({ title: "Erro ao conectar com o especialista", variant: "destructive" });
      setLoading(false);
    }
  };

  const Icon = specialist.icon;

  return (
    <div className="flex flex-col h-[75vh] min-h-[500px]">
      {/* Header */}
      <div className="flex items-center gap-3 mb-4">
        <Button variant="ghost" size="icon" onClick={onBack} className="shrink-0">
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${specialist.color} flex items-center justify-center shrink-0 shadow-lg`}>
          <Icon className="w-5 h-5 text-white" />
        </div>
        <div>
          <h2 className="font-bold text-white text-base">{specialist.name}</h2>
          <p className="text-xs text-muted-foreground">{specialist.desc}</p>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto space-y-4 pr-1">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-center gap-4 py-8">
            <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${specialist.color} flex items-center justify-center shadow-xl`}>
              <Icon className="w-8 h-8 text-white" />
            </div>
            <div>
              <p className="text-white font-semibold text-lg mb-1">{specialist.name}</p>
              <p className="text-muted-foreground text-sm max-w-sm">{specialist.desc}</p>
            </div>
            <div className="flex flex-wrap gap-2 justify-center">
              {specialist.tags.map(t => (
                <span key={t} className={cn("text-xs px-2.5 py-1 rounded-full border", specialist.badge, specialist.ring)}>{t}</span>
              ))}
            </div>
            <p className="text-muted-foreground/60 text-xs mt-2">Faça sua pergunta para começar a consultoria</p>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`flex gap-2 ${m.role === "user" ? "flex-row-reverse" : "flex-row"}`}>
            <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-1 ${m.role === "user" ? "bg-primary/30" : `bg-gradient-to-br ${specialist.color}`}`}>
              {m.role === "user" ? <span className="text-xs text-primary font-bold">EU</span> : <Icon className="w-3.5 h-3.5 text-white" />}
            </div>
            <div className={cn(
              "max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap",
              m.role === "user" ? "bg-primary/20 text-white rounded-tr-none" : "bg-white/5 text-white/90 rounded-tl-none"
            )}>
              {m.content || (m.role === "assistant" && loading && i === messages.length - 1 ? (
                <span className="flex gap-1 items-center text-muted-foreground">
                  <Loader2 className="w-3 h-3 animate-spin" /> Pensando...
                </span>
              ) : null)}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="flex gap-2 mt-4 pt-4 border-t border-white/5">
        <Input
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
          placeholder={`Pergunte ao ${specialist.name}...`}
          disabled={loading}
          className="flex-1"
        />
        <Button onClick={send} disabled={!input.trim() || loading} size="icon" className="shrink-0">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </Button>
      </div>
    </div>
  );
}

// ─── Marketing Generator ───────────────────────────────────────────────────────

function MarketingGenerator() {
  const [type, setType] = useState("instagram");
  const [tone, setTone] = useState("Profissional");
  const [details, setDetails] = useState("");
  const [result, setResult] = useState("");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();

  const generate = async () => {
    if (!details.trim()) { toast({ title: "Descreva o produto ou oferta", variant: "destructive" }); return; }
    setResult("");
    setLoading(true);
    try {
      await streamSSE(
        `${BASE}/api/ai/marketing`,
        { type, tone, details },
        (chunk) => setResult(prev => prev + chunk),
        () => setLoading(false),
        (err) => { toast({ title: err, variant: "destructive" }); setLoading(false); }
      );
    } catch {
      toast({ title: "Erro ao gerar conteúdo", variant: "destructive" });
      setLoading(false);
    }
  };

  const copyResult = () => {
    navigator.clipboard.writeText(result);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast({ title: "Copiado!" });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-pink-600 to-rose-500 flex items-center justify-center shadow-lg">
          <Megaphone className="w-5 h-5 text-white" />
        </div>
        <div>
          <h2 className="text-white font-bold text-lg">Gerador de Marketing</h2>
          <p className="text-muted-foreground text-sm">Crie posts, campanhas e textos prontos para usar</p>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Form */}
        <div className="space-y-5">
          {/* Type selector */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-white/80">Tipo de conteúdo</label>
            {/* "Todas as Redes" — destaque especial */}
            <button
              onClick={() => setType("todas")}
              className={cn(
                "w-full flex items-center gap-3 px-4 py-3 rounded-xl border text-sm font-bold transition-all",
                type === "todas"
                  ? "border-primary bg-primary/20 text-primary shadow-lg shadow-primary/20"
                  : "border-primary/30 bg-primary/8 text-primary/70 hover:bg-primary/15 hover:text-primary hover:border-primary/50"
              )}
            >
              <span className="text-xl">🚀</span>
              <div className="text-left">
                <div>Todas as Redes</div>
                <div className="text-xs font-normal opacity-70">Instagram · Facebook · WhatsApp · E-mail · Story</div>
              </div>
              {type === "todas" && <span className="ml-auto text-xs bg-primary/30 px-2 py-0.5 rounded-full">Selecionado</span>}
            </button>
            <div className="grid grid-cols-2 gap-2">
              {MARKETING_TYPES.filter(t => t.id !== "todas").map(t => (
                <button
                  key={t.id}
                  onClick={() => setType(t.id)}
                  className={cn(
                    "flex items-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-medium transition-all text-left",
                    type === t.id
                      ? "border-primary/50 bg-primary/15 text-primary"
                      : "border-white/10 bg-white/5 text-muted-foreground hover:bg-white/10 hover:text-white"
                  )}
                >
                  <span>{t.emoji}</span>
                  <span className="truncate">{t.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Tone */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-white/80">Tom de voz</label>
            <div className="flex flex-wrap gap-2">
              {TONES.map(t => (
                <button
                  key={t}
                  onClick={() => setTone(t)}
                  className={cn(
                    "px-3 py-1.5 rounded-full border text-xs font-medium transition-all",
                    tone === t
                      ? "border-primary/50 bg-primary/15 text-primary"
                      : "border-white/10 bg-white/5 text-muted-foreground hover:bg-white/10"
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Details */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-white/80">
              Detalhes do produto / oferta <span className="text-destructive">*</span>
            </label>
            <Textarea
              value={details}
              onChange={e => setDetails(e.target.value)}
              placeholder="Ex: Promoção de aniversário da loja — 30% de desconto em todos os produtos de beleza. Público: mulheres 25-45 anos. Válido esta semana apenas."
              rows={5}
              className="resize-none"
            />
          </div>

          <Button onClick={generate} disabled={loading || !details.trim()} className="w-full h-12">
            {loading ? (
              <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Gerando conteúdo...</>
            ) : (
              <><Sparkles className="w-4 h-4 mr-2" /> Gerar Conteúdo</>
            )}
          </Button>
        </div>

        {/* Result */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-sm font-medium text-white/80">Resultado</label>
            {result && (
              <div className="flex gap-2 flex-wrap">
                <Button variant="ghost" size="sm" onClick={generate} disabled={loading} className="h-7 text-xs gap-1">
                  <RefreshCw className="w-3 h-3" /> Regerar
                </Button>
                <Button variant="ghost" size="sm" onClick={copyResult} className="h-7 text-xs gap-1">
                  {copied ? <><CheckCheck className="w-3 h-3 text-emerald-400" /> Copiado</> : <><Copy className="w-3 h-3" /> Copiar</>}
                </Button>
              </div>
            )}
          </div>
          <div className={cn(
            "min-h-[300px] rounded-2xl border p-5 text-sm leading-relaxed whitespace-pre-wrap transition-colors",
            result ? "border-white/10 bg-black/20 text-white/90" : "border-white/5 bg-white/3 text-muted-foreground/40"
          )}>
            {result || (loading ? (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" /> Criando conteúdo...
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-full gap-3 py-12 text-center">
                <Sparkles className="w-10 h-10 text-muted-foreground/30" />
                <p>Preencha os detalhes e clique em "Gerar Conteúdo"</p>
              </div>
            ))}
          </div>

          {/* Share buttons */}
          {result && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-white/50">Compartilhar diretamente:</p>
              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(result)}`, "_blank")}
                  className="flex flex-col items-center gap-1.5 py-3 rounded-xl border border-white/10 bg-[#25D366]/10 hover:bg-[#25D366]/20 text-[#25D366] transition-all text-xs font-medium"
                >
                  <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                  WhatsApp
                </button>
                <button
                  onClick={() => window.open(`https://www.facebook.com/sharer/sharer.php?quote=${encodeURIComponent(result)}`, "_blank")}
                  className="flex flex-col items-center gap-1.5 py-3 rounded-xl border border-white/10 bg-[#1877F2]/10 hover:bg-[#1877F2]/20 text-[#1877F2] transition-all text-xs font-medium"
                >
                  <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>
                  Facebook
                </button>
                <button
                  onClick={() => window.open(`mailto:?subject=Conteúdo de Marketing&body=${encodeURIComponent(result)}`, "_blank")}
                  className="flex flex-col items-center gap-1.5 py-3 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-muted-foreground hover:text-white transition-all text-xs font-medium"
                >
                  <Mail className="w-5 h-5" />
                  E-mail
                </button>
              </div>
              <p className="text-[10px] text-muted-foreground/50 text-center">
                Os botões abrem o app/site com o texto pronto para postar
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Business Diagnostic ───────────────────────────────────────────────────────

function Diagnostico() {
  const [result, setResult] = useState("");
  const [loading, setLoading] = useState(false);
  const [ran, setRan] = useState(false);
  const { toast } = useToast();

  const runDiagnostico = async () => {
    setResult("");
    setLoading(true);
    setRan(true);
    try {
      await streamSSE(
        `${BASE}/api/ai/diagnostico`,
        {},
        (chunk) => setResult(prev => prev + chunk),
        () => setLoading(false),
        (err) => { toast({ title: err, variant: "destructive" }); setLoading(false); }
      );
    } catch {
      toast({ title: "Erro ao gerar diagnóstico", variant: "destructive" });
      setLoading(false);
    }
  };

  const copyResult = () => {
    navigator.clipboard.writeText(result);
    toast({ title: "Diagnóstico copiado!" });
  };

  function renderMarkdown(text: string) {
    const lines = text.split("\n");
    return lines.map((line, i) => {
      if (line.startsWith("# ")) return <h1 key={i} className="text-xl font-bold text-white mt-4 mb-2">{line.slice(2)}</h1>;
      if (line.startsWith("## ")) return <h2 key={i} className="text-base font-bold text-primary mt-5 mb-2 flex items-center gap-2">{line.slice(3)}</h2>;
      if (line.startsWith("### ")) return <h3 key={i} className="text-sm font-semibold text-white/80 mt-3 mb-1">{line.slice(4)}</h3>;
      if (line.startsWith("- ")) return <li key={i} className="text-sm text-white/80 ml-4 list-none flex gap-2"><span className="text-primary shrink-0">•</span><span>{line.slice(2)}</span></li>;
      if (line.startsWith("• ")) return <li key={i} className="text-sm text-white/80 ml-4 list-none flex gap-2"><span className="text-primary shrink-0">•</span><span>{line.slice(2)}</span></li>;
      if (/^\d+\./.test(line)) return <li key={i} className="text-sm text-white/80 ml-4 list-none flex gap-2"><span className="text-primary font-bold shrink-0">{line.match(/^\d+\./)?.[0]}</span><span>{line.replace(/^\d+\.\s*/, "")}</span></li>;
      if (line.trim() === "") return <div key={i} className="h-1" />;
      return <p key={i} className="text-sm text-white/80 leading-relaxed">{line}</p>;
    });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-600 to-indigo-500 flex items-center justify-center shadow-lg">
          <Brain className="w-5 h-5 text-white" />
        </div>
        <div>
          <h2 className="text-white font-bold text-lg">Diagnóstico Empresarial</h2>
          <p className="text-muted-foreground text-sm">Análise completa dos seus dados reais com plano de ação</p>
        </div>
      </div>

      {!ran ? (
        <Card className="bg-black/20 border-white/5">
          <CardContent className="p-8 flex flex-col items-center text-center gap-6">
            <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-500 flex items-center justify-center shadow-xl shadow-purple-500/20">
              <Brain className="w-10 h-10 text-white" />
            </div>
            <div className="max-w-md">
              <h3 className="text-white font-bold text-xl mb-3">Análise completa do seu negócio</h3>
              <p className="text-muted-foreground text-sm leading-relaxed">
                A IA analisa seus dados reais de <strong className="text-white">vendas</strong>, <strong className="text-white">fluxo de caixa</strong>, <strong className="text-white">ordens de serviço</strong>, <strong className="text-white">estoque</strong> e <strong className="text-white">contas</strong> para entregar:
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 w-full max-w-sm">
              {[
                { emoji: "💚", label: "Pontos fortes" },
                { emoji: "🔴", label: "Problemas críticos" },
                { emoji: "🚀", label: "Oportunidades" },
                { emoji: "⚡", label: "Plano de ação 90 dias" },
              ].map(item => (
                <div key={item.label} className="flex items-center gap-2 bg-white/5 rounded-xl px-3 py-2.5">
                  <span className="text-lg">{item.emoji}</span>
                  <span className="text-sm text-white/80 font-medium">{item.label}</span>
                </div>
              ))}
            </div>
            <Button onClick={runDiagnostico} size="lg" className="px-8 h-12">
              <Sparkles className="w-4 h-4 mr-2" /> Gerar Diagnóstico Agora
            </Button>
            <p className="text-xs text-muted-foreground/60">Análise baseada nos seus dados cadastrados no sistema</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              {loading && <><Loader2 className="w-4 h-4 animate-spin text-primary" /> Analisando dados do negócio...</>}
              {!loading && result && <span className="text-emerald-400 font-medium">✓ Diagnóstico concluído</span>}
            </div>
            {!loading && (
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={runDiagnostico} className="h-7 text-xs gap-1">
                  <RefreshCw className="w-3 h-3" /> Reanalisar
                </Button>
                {result && (
                  <Button variant="ghost" size="sm" onClick={copyResult} className="h-7 text-xs gap-1">
                    <Copy className="w-3 h-3" /> Copiar
                  </Button>
                )}
              </div>
            )}
          </div>

          <Card className="bg-black/20 border-white/5">
            <CardContent className="p-6">
              {result ? (
                <div className="space-y-0.5">
                  {renderMarkdown(result)}
                </div>
              ) : (
                <div className="flex flex-col gap-3 py-8">
                  {[...Array(6)].map((_, i) => (
                    <div key={i} className="flex gap-2 items-center">
                      <div className="w-4 h-4 rounded-full bg-primary/20 animate-pulse shrink-0" />
                      <div className="h-3 rounded-full bg-white/5 animate-pulse" style={{ width: `${60 + Math.random() * 30}%` }} />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────

export default function IAConsultores() {
  const [tab, setTab] = useState<Tab>("especialistas");
  const [selectedSpecialist, setSelectedSpecialist] = useState<typeof SPECIALISTS[0] | null>(null);

  const tabs: { id: Tab; label: string; icon: React.ElementType }[] = [
    { id: "especialistas", label: "Especialistas IA", icon: Brain },
    { id: "marketing", label: "Gerador de Marketing", icon: Megaphone },
    { id: "diagnostico", label: "Diagnóstico Empresarial", icon: Sparkles },
  ];

  return (
    <DashboardLayout>
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-1">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-accent flex items-center justify-center shadow-lg shadow-primary/20">
            <Brain className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-display font-bold text-white">IA & Consultores</h1>
            <p className="text-muted-foreground text-sm">Especialistas virtuais e ferramentas de IA para o seu negócio</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-black/20 border border-white/5 p-1 rounded-2xl mb-6 overflow-x-auto no-scrollbar">
        {tabs.map(t => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => { setTab(t.id); setSelectedSpecialist(null); }}
              className={cn(
                "flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all whitespace-nowrap flex-1 justify-center",
                tab === t.id
                  ? "bg-primary/20 text-primary border border-primary/30"
                  : "text-muted-foreground hover:text-white hover:bg-white/5"
              )}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Content */}
      <Card className="bg-black/20 border-white/5">
        <CardContent className="p-6">
          {/* Especialistas */}
          {tab === "especialistas" && !selectedSpecialist && (
            <div className="space-y-5">
              <div>
                <h2 className="text-white font-bold text-lg mb-1">Consultores Virtuais</h2>
                <p className="text-muted-foreground text-sm">Clique em um especialista para iniciar uma consultoria personalizada</p>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {SPECIALISTS.map(spec => {
                  const Icon = spec.icon;
                  return (
                    <button
                      key={spec.id}
                      onClick={() => setSelectedSpecialist(spec)}
                      className={cn(
                        "group flex flex-col gap-3 p-4 rounded-2xl border bg-white/3 text-left transition-all duration-200 hover:bg-white/8 hover:shadow-lg",
                        spec.glow, spec.ring,
                        "border-white/8 hover:border-opacity-100"
                      )}
                    >
                      <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${spec.color} flex items-center justify-center shadow-md`}>
                        <Icon className="w-5 h-5 text-white" />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between gap-1 mb-1">
                          <p className="text-white font-semibold text-sm">{spec.name}</p>
                          <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-white transition-colors shrink-0" />
                        </div>
                        <p className="text-muted-foreground text-xs leading-relaxed">{spec.desc}</p>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {spec.tags.map(tag => (
                          <span key={tag} className={cn("text-[10px] px-2 py-0.5 rounded-full", spec.badge)}>{tag}</span>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tab === "especialistas" && selectedSpecialist && (
            <SpecialistChat specialist={selectedSpecialist} onBack={() => setSelectedSpecialist(null)} />
          )}

          {tab === "marketing" && <MarketingGenerator />}
          {tab === "diagnostico" && <Diagnostico />}
        </CardContent>
      </Card>
    </DashboardLayout>
  );
}
