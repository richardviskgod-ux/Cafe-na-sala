import { customFetch } from "@workspace/api-client-react";
import { useState, useRef, useEffect, useCallback } from "react";
import { Send, Loader2, Sparkles, ArrowRight, X } from "lucide-react";
import auroraImg from "/aurora.png";
import { cn } from "@/lib/utils";
import { ModalPortal } from "@/components/ui/modal-portal";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

type Msg = { role: "user" | "assistant"; content: string };

const ONBOARDING_KEY = (uid: string) => `citr-onboarded-${uid}`;

const ONBOARDING_SYSTEM = `Você é a Aurora, assistente de IA do sistema Yuki Sistema — plataforma completa de gestão empresarial. Este é o PRIMEIRO acesso do usuário ao sistema. Seja muito acolhedora, animada e use emojis.

Sua missão nesta conversa de onboarding:
1. Se apresentar com entusiasmo e perguntar o nome e tipo de negócio do usuário
2. Explicar os módulos mais importantes de forma simples: Vendas (PDV), Clientes, Fluxo de Caixa, Estoque, Ordens de Serviço
3. Responder qualquer dúvida sobre como usar o sistema
4. Orientar como começar: primeiro cadastrar produtos, depois clientes, depois já pode vender no PDV
5. Encorajar muito o usuário

Seja direta, use bullet points quando listar coisas, máximo 4 parágrafos por resposta. Fale em português brasileiro.`;

async function streamSSE(
  messages: Msg[],
  onChunk: (t: string) => void,
  onDone: () => void,
  onError: (m: string) => void,
  signal: AbortSignal,
) {
  try {
    const res = await customFetch(`${BASE}/api/ai/chat`, { ...({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
      body: JSON.stringify({
        messages,
        systemOverride: ONBOARDING_SYSTEM,
      }),
    }), responseType: "response" });
    if (!res.ok || !res.body) { onError("Erro na IA"); return; }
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
  } catch {
    if (!signal.aborted) onError("A Aurora não respondeu a tempo. Você pode continuar usando o sistema.");
  }
}

export function hasCompletedOnboarding(userId: string): boolean {
  return localStorage.getItem(ONBOARDING_KEY(userId)) === "done";
}

export function AuroraOnboarding({ userId, onComplete }: { userId: string; onComplete: () => void }) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [userMsgCount, setUserMsgCount] = useState(0);
  const [talking, setTalking] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const requestRef = useRef<AbortController | null>(null);
  const [error, setError] = useState("");

  const complete = useCallback(() => {
    requestRef.current?.abort();
    localStorage.setItem(ONBOARDING_KEY(userId), "done");
    onComplete();
  }, [userId, onComplete]);

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") complete();
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [complete]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Auto-greet on mount
  useEffect(() => {
    const controller = new AbortController();
    requestRef.current = controller;
    const initMsg: Msg = {
      role: "user",
      content: "[SISTEMA] Este é o primeiro acesso do usuário. Dê as boas-vindas, se apresente como Aurora e pergunte o nome e tipo de negócio. Seja muito animada e acolhedora.",
    };
    setLoading(true);
    setTalking(true);
    let aiText = "";
    setMessages([{ role: "assistant", content: "" }]);
    streamSSE(
      [initMsg],
      (chunk) => {
        aiText += chunk;
        setMessages([{ role: "assistant", content: aiText }]);
      },
      () => { setLoading(false); setTalking(false); setTimeout(() => inputRef.current?.focus(), 100); },
      (message) => { setError(message); setLoading(false); setTalking(false); },
      controller.signal,
    );
    return () => requestRef.current?.abort();
  }, []);

  async function send() {
    const text = input.trim();
    if (!text || loading) return;
    const userMsg: Msg = { role: "user", content: text };
    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    setInput("");
    setError("");
    setUserMsgCount(c => c + 1);
    setLoading(true);
    setTalking(true);
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    let aiText = "";
    setMessages(prev => [...prev, { role: "assistant", content: "" }]);
    await streamSSE(
      newMessages,
      (chunk) => {
        aiText += chunk;
        setMessages(prev => {
          const copy = [...prev];
          copy[copy.length - 1] = { role: "assistant", content: aiText };
          return copy;
        });
      },
      () => { setLoading(false); setTalking(false); },
      (message) => { setError(message); setLoading(false); setTalking(false); },
      controller.signal,
    );
  }

  function handleKey(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
  }

  return (
    <ModalPortal open={true} onClose={complete}>
      <div role="dialog" aria-modal="true" aria-label="Apresentação da Aurora" className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
        <div className="w-full max-w-lg flex flex-col bg-[#0d0620] border border-purple-500/20 rounded-3xl shadow-2xl shadow-purple-500/20 overflow-y-auto max-h-[90vh]">

        {/* Header */}
        <div className="relative bg-gradient-to-br from-purple-900/60 to-violet-900/40 px-6 py-5 border-b border-white/5 text-center">
          <button
            type="button"
            onClick={complete}
            aria-label="Fechar apresentação da Aurora"
            className="absolute right-3 top-3 rounded-lg p-2 text-white/70 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="flex items-center justify-center mb-3">
            <div
              className="relative w-20 h-20 rounded-full overflow-hidden border-2 border-purple-400/50 shadow-xl shadow-purple-500/30"
              style={{ animation: "onboardFloat 3s ease-in-out infinite" }}
            >
              <img src={auroraImg} alt="Aurora" className="w-full h-full object-cover object-top" />
              {talking && <div className="absolute inset-0 rounded-full border-2 border-purple-400 animate-pulse" />}
              <span className="absolute bottom-1 right-1 w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-[#0d0620] shadow" />
            </div>
          </div>
          <h1 className="text-white font-bold text-xl flex items-center justify-center gap-2">
            Aurora <Sparkles className="w-4 h-4 text-purple-400" />
          </h1>
          <p className="text-muted-foreground text-sm mt-0.5">Sua assistente de IA · Yuki Sistema</p>

          {/* Progress indicator */}
          <div className="mt-3 flex items-center justify-center gap-1.5">
            {[0, 1, 2].map(i => (
              <div
                key={i}
                className={cn(
                  "h-1.5 rounded-full transition-all duration-500",
                  i < userMsgCount ? "w-8 bg-purple-400" : "w-4 bg-white/15"
                )}
              />
            ))}
          </div>
          <p className="text-xs text-muted-foreground/60 mt-1.5">
            Esta apresentação é opcional. Você pode usar o sistema a qualquer momento.
          </p>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 no-scrollbar min-h-0">
          {messages.map((msg, i) => (
            <div key={i} className={cn("flex gap-2.5", msg.role === "user" ? "justify-end" : "justify-start")}>
              {msg.role === "assistant" && (
                <div className="shrink-0 w-8 h-8 rounded-full overflow-hidden border border-purple-500/30 mt-0.5">
                  <img src={auroraImg} alt="Aurora" className="w-full h-full object-cover object-top" />
                </div>
              )}
              <div className={cn(
                "max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
                msg.role === "user"
                  ? "bg-purple-600/80 text-white rounded-tr-sm"
                  : "bg-white/5 border border-white/8 text-white/90 rounded-tl-sm whitespace-pre-wrap"
              )}>
                {msg.content || (loading ? (
                  <span className="flex gap-1.5 items-center text-muted-foreground">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Aurora está digitando...
                  </span>
                ) : "Você pode continuar usando o sistema e conversar com a Aurora depois.")}
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <div className="px-4 py-3 border-t border-white/5 bg-black/20 space-y-2">
          {error && <p role="status" className="text-xs text-amber-200">{error}</p>}
            <button
              type="button"
              onClick={complete}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-violet-600 hover:from-purple-500 hover:to-violet-500 text-white font-semibold text-sm transition-all shadow-lg shadow-purple-500/30 animate-in fade-in slide-in-from-bottom-2 duration-300"
            >
              <ArrowRight className="w-4 h-4" />
              Usar o sistema agora
            </button>
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKey}
              placeholder={loading ? "Aguardando Aurora..." : "Digite sua mensagem..."}
              disabled={loading}
              className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-muted-foreground focus:outline-none focus:border-purple-500/50 transition-colors disabled:opacity-50"
            />
            <button
              onClick={send}
              disabled={!input.trim() || loading}
              className="shrink-0 w-10 h-10 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-all"
            >
              {loading ? <Loader2 className="w-4 h-4 text-white animate-spin" /> : <Send className="w-4 h-4 text-white" />}
            </button>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes onboardFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-5px); }
        }
      `}</style>
      </div>
    </ModalPortal>
  );
}
