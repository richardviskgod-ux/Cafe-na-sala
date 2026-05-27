import { useState, useRef, useEffect } from "react";
import { cn } from "@/lib/utils";
import { X, Send, Sparkles, Loader2, RotateCcw } from "lucide-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

type Msg = { role: "user" | "assistant"; content: string };

const GREETINGS = [
  "Oi! Sou a Aurora ✨ Como posso ajudar seu negócio hoje?",
  "Olá! Precisa de ajuda com finanças, vendas ou estoque? 😊",
  "Oi! Tem alguma dúvida sobre o sistema ou seu negócio?",
];

async function streamSSE(
  body: object,
  onChunk: (t: string) => void,
  onDone: () => void,
  onError: (m: string) => void
) {
  try {
    const res = await fetch(`${BASE}/api/ai/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(body),
    });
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
    onError("Erro de conexão");
  }
}

/* ── Animated coffee-robot SVG face ── */
function AuroraFace({ talking, size = 48 }: { talking: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* Glow ring */}
      <circle cx="24" cy="24" r="22" fill="url(#grad)" opacity="0.15" />
      {/* Head */}
      <circle cx="24" cy="24" r="20" fill="url(#grad)" />
      {/* Eyes */}
      <ellipse cx="17" cy="20" rx="3" ry="3.5" fill="white" opacity="0.95" />
      <ellipse cx="31" cy="20" rx="3" ry="3.5" fill="white" opacity="0.95" />
      {/* Pupils */}
      <circle cx="17.5" cy="20.5" r="1.5" fill="#1a0a2e" />
      <circle cx="31.5" cy="20.5" r="1.5" fill="#1a0a2e" />
      {/* Eye shine */}
      <circle cx="18.2" cy="19.2" r="0.6" fill="white" />
      <circle cx="32.2" cy="19.2" r="0.6" fill="white" />
      {/* Mouth */}
      {talking ? (
        <ellipse cx="24" cy="30" rx="5" ry="3" fill="white" opacity="0.9" />
      ) : (
        <path d="M19 29 Q24 33 29 29" stroke="white" strokeWidth="2" strokeLinecap="round" fill="none" opacity="0.9" />
      )}
      {/* Antenna */}
      <line x1="24" y1="4" x2="24" y2="0" stroke="white" strokeWidth="1.5" opacity="0.6" />
      <circle cx="24" cy="2" r="1.5" fill="white" opacity="0.8" />
      <defs>
        <radialGradient id="grad" cx="40%" cy="35%" r="65%" gradientUnits="objectBoundingBox">
          <stop offset="0%" stopColor="#a855f7" />
          <stop offset="100%" stopColor="#7c3aed" />
        </radialGradient>
      </defs>
    </svg>
  );
}

export function AIAvatar() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [talking, setTalking] = useState(false);
  const [greeting] = useState(() => GREETINGS[Math.floor(Math.random() * GREETINGS.length)]);
  const [showBubble, setShowBubble] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 100);
      setShowBubble(false);
    }
  }, [open]);

  // Show greeting bubble after 3s
  useEffect(() => {
    const t = setTimeout(() => setShowBubble(true), 3000);
    return () => clearTimeout(t);
  }, []);

  // Hide bubble after 8s
  useEffect(() => {
    if (!showBubble) return;
    const t = setTimeout(() => setShowBubble(false), 8000);
    return () => clearTimeout(t);
  }, [showBubble]);

  async function send() {
    const text = input.trim();
    if (!text || loading) return;
    const userMsg: Msg = { role: "user", content: text };
    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    setInput("");
    setLoading(true);
    setTalking(true);
    let aiText = "";
    setMessages(prev => [...prev, { role: "assistant", content: "" }]);
    await streamSSE(
      { messages: newMessages },
      (chunk) => {
        aiText += chunk;
        setMessages(prev => {
          const copy = [...prev];
          copy[copy.length - 1] = { role: "assistant", content: aiText };
          return copy;
        });
      },
      () => { setLoading(false); setTalking(false); },
      () => { setLoading(false); setTalking(false); }
    );
  }

  function handleKey(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
  }

  function reset() {
    setMessages([]);
    setInput("");
  }

  return (
    <>
      {/* Floating button */}
      <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end gap-2">

        {/* Greeting bubble */}
        {showBubble && !open && (
          <div className="animate-in slide-in-from-bottom-2 fade-in duration-300 max-w-[220px] bg-zinc-900 border border-purple-500/30 rounded-2xl rounded-br-sm px-4 py-2.5 shadow-xl shadow-black/40 text-sm text-white/90 cursor-pointer"
            onClick={() => setOpen(true)}>
            <Sparkles className="w-3.5 h-3.5 text-purple-400 inline mr-1.5 mb-0.5" />
            {greeting}
          </div>
        )}

        {/* Avatar button */}
        <button
          onClick={() => setOpen(v => !v)}
          className={cn(
            "relative w-14 h-14 rounded-full shadow-2xl transition-all duration-300 focus:outline-none",
            "shadow-purple-500/30 hover:shadow-purple-500/50 hover:scale-110",
            open && "scale-95 shadow-purple-500/20"
          )}
          style={{ animation: "avatarFloat 3s ease-in-out infinite" }}
          title="Aurora — IA da Coffee in the Room"
        >
          <AuroraFace talking={talking} size={56} />
          {/* Online dot */}
          <span className="absolute bottom-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-zinc-900 shadow"
            style={{ animation: "pulse 2s ease-in-out infinite" }} />
        </button>
      </div>

      {/* Chat panel */}
      {open && (
        <div className="fixed bottom-24 right-6 z-50 w-[340px] max-h-[520px] flex flex-col bg-zinc-900 border border-purple-500/20 rounded-2xl shadow-2xl shadow-black/60 overflow-hidden animate-in slide-in-from-bottom-4 fade-in duration-200">
          {/* Header */}
          <div className="flex items-center gap-3 px-4 py-3 border-b border-white/5 bg-gradient-to-r from-purple-900/40 to-violet-900/30">
            <div className="shrink-0" style={{ animation: "avatarFloat 3s ease-in-out infinite" }}>
              <AuroraFace talking={talking} size={36} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-white font-semibold text-sm flex items-center gap-1.5">
                Aurora <Sparkles className="w-3.5 h-3.5 text-purple-400" />
              </p>
              <p className="text-xs text-emerald-400">
                {loading ? "Digitando..." : "Online agora"}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button onClick={reset} className="p-1.5 rounded-lg text-muted-foreground hover:text-white hover:bg-white/5 transition-colors" title="Nova conversa">
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => setOpen(false)} className="p-1.5 rounded-lg text-muted-foreground hover:text-white hover:bg-white/5 transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-0 max-h-[350px] no-scrollbar">
            {messages.length === 0 && (
              <div className="text-center py-6">
                <div className="mx-auto mb-3 w-14 h-14 rounded-2xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center">
                  <AuroraFace talking={false} size={40} />
                </div>
                <p className="text-white/80 text-sm font-medium mb-1">Olá! Sou a Aurora</p>
                <p className="text-muted-foreground text-xs">Sua consultora de IA. Pergunte sobre finanças, vendas, estoque ou qualquer coisa do seu negócio!</p>
                <div className="mt-3 flex flex-wrap gap-1.5 justify-center">
                  {["Dica de vendas", "Analisar despesas", "Aumentar lucro"].map(s => (
                    <button key={s} onClick={() => { setInput(s); setTimeout(() => inputRef.current?.focus(), 50); }}
                      className="text-[11px] px-2.5 py-1 rounded-full bg-purple-500/10 border border-purple-500/20 text-purple-300 hover:bg-purple-500/20 transition-colors">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg, i) => (
              <div key={i} className={cn("flex gap-2", msg.role === "user" ? "justify-end" : "justify-start")}>
                {msg.role === "assistant" && (
                  <div className="shrink-0 w-7 h-7 mt-0.5">
                    <AuroraFace talking={i === messages.length - 1 && loading} size={28} />
                  </div>
                )}
                <div className={cn(
                  "max-w-[80%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
                  msg.role === "user"
                    ? "bg-purple-600/80 text-white rounded-tr-sm"
                    : "bg-white/5 border border-white/10 text-white/90 rounded-tl-sm"
                )}>
                  {msg.content || (
                    <span className="flex gap-1 items-center text-muted-foreground">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Pensando...
                    </span>
                  )}
                </div>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <div className="px-3 py-3 border-t border-white/5 bg-black/20">
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={handleKey}
                placeholder="Pergunte algo para a Aurora..."
                rows={1}
                className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder:text-muted-foreground resize-none focus:outline-none focus:border-purple-500/50 transition-colors min-h-[38px] max-h-[96px]"
                style={{ height: "auto" }}
                onInput={e => {
                  const el = e.currentTarget;
                  el.style.height = "auto";
                  el.style.height = Math.min(el.scrollHeight, 96) + "px";
                }}
              />
              <button
                onClick={send}
                disabled={!input.trim() || loading}
                className="shrink-0 w-9 h-9 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-all"
              >
                {loading ? <Loader2 className="w-4 h-4 text-white animate-spin" /> : <Send className="w-4 h-4 text-white" />}
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        @keyframes avatarFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-6px); }
        }
        @keyframes pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.7; transform: scale(0.9); }
        }
      `}</style>
    </>
  );
}
