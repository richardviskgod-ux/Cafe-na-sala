import { useState } from "react";
import { MessageSquarePlus, X, Star, Send, Loader2, CheckCircle } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const CATEGORIES = [
  { id: "elogio", label: "Elogio", emoji: "🌟" },
  { id: "sugestao", label: "Sugestão", emoji: "💡" },
  { id: "problema", label: "Problema", emoji: "🔧" },
  { id: "reclamacao", label: "Reclamação", emoji: "📢" },
];

const OWNER_WHATSAPP = "5527995833635";

export function FeedbackButton() {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [message, setMessage] = useState("");
  const [category, setCategory] = useState("sugestao");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const { toast } = useToast();

  const reset = () => {
    setRating(0);
    setHover(0);
    setMessage("");
    setCategory("sugestao");
    setDone(false);
  };

  const submit = async () => {
    if (!rating || !message.trim()) {
      toast({ title: "Avalie e escreva sua mensagem", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      await fetch(`${BASE}/api/feedback`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, message, category }),
      });
      setDone(true);
      const stars = "⭐".repeat(rating);
      const cat = CATEGORIES.find(c => c.id === category);
      const wppText = `${cat?.emoji} *Novo Feedback — Coffee in the Room*\n\n${stars} (${rating}/5)\n📌 Categoria: ${cat?.label}\n\n💬 "${message}"\n\n_Enviado pelo sistema_`;
      window.open(`https://wa.me/${OWNER_WHATSAPP}?text=${encodeURIComponent(wppText)}`, "_blank");
    } catch {
      toast({ title: "Erro ao enviar feedback", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 12 }}
            transition={{ duration: 0.2 }}
            className="fixed bottom-20 left-4 z-50 w-[320px] rounded-2xl border border-white/10 shadow-2xl overflow-hidden"
            style={{ background: "linear-gradient(135deg, rgba(30,15,50,0.97), rgba(15,10,30,0.98))", backdropFilter: "blur(24px)" }}
          >
            <div className="flex items-center gap-2 px-4 py-3 border-b border-white/10 bg-white/5">
              <MessageSquarePlus size={16} className="text-violet-400" />
              <div className="flex-1">
                <p className="text-sm font-semibold text-white leading-none">Feedback</p>
                <p className="text-xs text-white/40 mt-0.5">Sua opinião é importante</p>
              </div>
              <button onClick={() => { setOpen(false); reset(); }} className="text-white/40 hover:text-white transition-colors p-1 rounded-lg hover:bg-white/10">
                <X size={16} />
              </button>
            </div>

            <div className="p-4 space-y-4">
              {done ? (
                <div className="flex flex-col items-center gap-3 py-4 text-center">
                  <CheckCircle className="w-12 h-12 text-emerald-400" />
                  <p className="font-semibold text-white">Feedback enviado!</p>
                  <p className="text-xs text-muted-foreground">O WhatsApp abriu para notificar o responsável.</p>
                  <Button size="sm" variant="outline" onClick={() => { reset(); setOpen(false); }} className="mt-1">
                    Fechar
                  </Button>
                </div>
              ) : (
                <>
                  {/* Stars */}
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-white/70">Avaliação geral</p>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5].map(s => (
                        <button
                          key={s}
                          onMouseEnter={() => setHover(s)}
                          onMouseLeave={() => setHover(0)}
                          onClick={() => setRating(s)}
                          className="transition-transform hover:scale-110"
                        >
                          <Star
                            className={cn(
                              "w-7 h-7 transition-colors",
                              s <= (hover || rating) ? "text-yellow-400 fill-yellow-400" : "text-white/20"
                            )}
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Category */}
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-white/70">Categoria</p>
                    <div className="grid grid-cols-2 gap-1.5">
                      {CATEGORIES.map(c => (
                        <button
                          key={c.id}
                          onClick={() => setCategory(c.id)}
                          className={cn(
                            "flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-medium transition-all",
                            category === c.id
                              ? "border-primary/50 bg-primary/15 text-primary"
                              : "border-white/10 bg-white/5 text-muted-foreground hover:bg-white/10"
                          )}
                        >
                          <span>{c.emoji}</span> {c.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Message */}
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-white/70">Mensagem</p>
                    <Textarea
                      value={message}
                      onChange={e => setMessage(e.target.value)}
                      placeholder="Descreva sua experiência, sugestão ou problema..."
                      rows={3}
                      className="resize-none text-sm"
                    />
                  </div>

                  <Button onClick={submit} disabled={loading || !rating || !message.trim()} className="w-full gap-2">
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    {loading ? "Enviando..." : "Enviar Feedback"}
                  </Button>
                  <p className="text-[10px] text-white/25 text-center">
                    Ao enviar, o responsável será notificado via WhatsApp
                  </p>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button
        onClick={() => setOpen(v => !v)}
        whileHover={{ scale: 1.07 }}
        whileTap={{ scale: 0.95 }}
        className={cn(
          "fixed bottom-4 left-4 z-50 flex items-center gap-2 px-3 h-10 rounded-full shadow-lg text-white text-xs font-semibold transition-colors",
          open ? "bg-violet-700" : "bg-violet-600/90 hover:bg-violet-600"
        )}
        title="Enviar feedback"
      >
        <MessageSquarePlus size={16} />
        Feedback
      </motion.button>
    </>
  );
}
