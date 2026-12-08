import { customFetch } from "@workspace/api-client-react";
import { useState } from "react";
import { X, Star, Send, Loader2, CheckCircle } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { ModalPortal } from "@/components/ui/modal-portal";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const CATEGORIES = [
  { id: "elogio", label: "Elogio", emoji: "🌟" },
  { id: "sugestao", label: "Sugestão", emoji: "💡" },
  { id: "problema", label: "Problema", emoji: "🔧" },
  { id: "reclamacao", label: "Reclamação", emoji: "📢" },
];

const OWNER_WHATSAPP = "5527995833635";

interface FeedbackModalProps {
  open: boolean;
  onClose: () => void;
}

export function FeedbackModal({ open, onClose }: FeedbackModalProps) {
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

  const handleClose = () => { reset(); onClose(); };

  const submit = async () => {
    if (!rating || !message.trim()) {
      toast({ title: "Avalie e escreva sua mensagem", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      await customFetch(`${BASE}/api/feedback`, { ...({
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, message, category }),
      }), responseType: "response" });
      setDone(true);
      const stars = "⭐".repeat(rating);
      const cat = CATEGORIES.find(c => c.id === category);
      const wppText = `${cat?.emoji} *Novo Feedback — Yuki Sistema*\n\n${stars} (${rating}/5)\n📌 Categoria: ${cat?.label}\n\n💬 "${message}"\n\n_Enviado pelo sistema_`;
      window.open(`https://wa.me/${OWNER_WHATSAPP}?text=${encodeURIComponent(wppText)}`, "_blank");
    } catch {
      toast({ title: "Erro ao enviar feedback", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalPortal open={open} onClose={handleClose}>
      <AnimatePresence>
        {open && (
          <div role="dialog" aria-modal="true" className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
              onClick={handleClose}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={{ duration: 0.2 }}
              className="relative z-10 w-full max-w-sm"
            >
              <div
                className="w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-2xl border border-white/10 shadow-2xl pointer-events-auto"
              style={{ background: "linear-gradient(135deg, rgba(30,15,50,0.98), rgba(15,10,30,0.99))", backdropFilter: "blur(24px)" }}
            >
              {/* Header */}
              <div className="flex items-center gap-3 px-5 py-4 border-b border-white/10 bg-white/5">
                <div className="w-8 h-8 rounded-xl bg-violet-500/20 flex items-center justify-center text-base">💬</div>
                <div className="flex-1">
                  <p className="text-sm font-bold text-white leading-none">Sua Opinião</p>
                  <p className="text-xs text-white/40 mt-0.5">Ajude a melhorar o sistema</p>
                </div>
                <button onClick={handleClose} className="text-white/40 hover:text-white transition-colors p-1 rounded-lg hover:bg-white/10">
                  <X size={16} />
                </button>
              </div>

              <div className="p-5 space-y-4">
                {done ? (
                  <div className="flex flex-col items-center gap-3 py-6 text-center">
                    <div className="w-14 h-14 rounded-full bg-emerald-500/15 flex items-center justify-center">
                      <CheckCircle className="w-8 h-8 text-emerald-400" />
                    </div>
                    <div>
                      <p className="font-bold text-white">Obrigado pelo feedback!</p>
                      <p className="text-xs text-muted-foreground mt-1">O responsável será notificado agora via WhatsApp.</p>
                    </div>
                    <Button size="sm" variant="outline" onClick={handleClose} className="mt-2">
                      Fechar
                    </Button>
                  </div>
                ) : (
                  <>
                    {/* Stars */}
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-white/60">Avaliação geral</p>
                      <div className="flex gap-2 justify-center">
                        {[1, 2, 3, 4, 5].map(s => (
                          <button
                            key={s}
                            onMouseEnter={() => setHover(s)}
                            onMouseLeave={() => setHover(0)}
                            onClick={() => setRating(s)}
                            className="transition-all hover:scale-110 active:scale-95"
                          >
                            <Star
                              className={cn(
                                "w-8 h-8 transition-all",
                                s <= (hover || rating)
                                  ? "text-yellow-400 fill-yellow-400 drop-shadow-[0_0_6px_rgba(250,204,21,0.6)]"
                                  : "text-white/15"
                              )}
                            />
                          </button>
                        ))}
                      </div>
                      {rating > 0 && (
                        <p className="text-center text-xs text-white/40">
                          {["", "Muito ruim", "Ruim", "Regular", "Bom", "Excelente!"][rating]}
                        </p>
                      )}
                    </div>

                    {/* Category */}
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-white/60">Categoria</p>
                      <div className="grid grid-cols-2 gap-2">
                        {CATEGORIES.map(c => (
                          <button
                            key={c.id}
                            onClick={() => setCategory(c.id)}
                            className={cn(
                              "flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium transition-all",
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
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-white/60">Mensagem</p>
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
                    <p className="text-[10px] text-white/20 text-center">
                      Ao enviar, o responsável será notificado via WhatsApp
                    </p>
                  </>
                )}
              </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
}
