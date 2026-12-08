import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { useLocation } from "wouter";

export default function Login() {
  const [, navigate] = useLocation();

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden bg-[#0c0518]">
      {/* Background glows */}
      <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-primary/25 rounded-full mix-blend-screen filter blur-[120px] opacity-60 animate-pulse pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-[500px] h-[500px] bg-accent/20 rounded-full mix-blend-screen filter blur-[120px] opacity-50 animate-pulse delay-1000 pointer-events-none" />

      <div className="relative z-10 w-full max-w-4xl flex flex-col md:flex-row items-center gap-8 md:gap-12">

        {/* Hero Image */}
        <motion.div
          initial={{ opacity: 0, x: -40 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.9, ease: "easeOut" }}
          className="w-full md:w-1/2 relative"
        >
          <div className="relative rounded-3xl overflow-hidden shadow-2xl shadow-primary/20 border border-white/10">
            <img
              src={`${import.meta.env.BASE_URL}images/login-hero.png`}
              alt="Empreendedor com café e notebook"
              className="w-full object-cover"
              style={{ aspectRatio: "3/4" }}
              onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
            />
            {/* Overlay gradient at bottom */}
            <div className="absolute inset-0 bg-gradient-to-t from-[#0c0518]/80 via-transparent to-transparent pointer-events-none" />
            <div className="absolute bottom-6 left-6 right-6">
              <div className="flex items-center gap-3 bg-black/50 backdrop-blur-sm rounded-2xl px-4 py-3 border border-violet-500/30">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-accent flex items-center justify-center text-white font-display font-bold text-base shrink-0">
                  Y
                </div>
                <div>
                  <p className="text-white font-semibold text-sm">Yuki Sistema</p>
                  <p className="text-white/60 text-xs">Gestão completa para o seu negócio</p>
                </div>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Login Card */}
        <motion.div
          initial={{ opacity: 0, x: 40 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.9, ease: "easeOut", delay: 0.1 }}
          className="w-full md:w-1/2"
        >
          <div className="bg-black/30 backdrop-blur-2xl border border-white/10 rounded-3xl p-8 md:p-10 shadow-2xl">

            <div className="mb-8">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary to-accent flex items-center justify-center shadow-lg shadow-primary/30 mb-6">
                <span className="text-2xl font-display font-bold text-white">Y</span>
              </div>
              <h1 className="text-3xl font-display font-bold text-white mb-2 leading-tight">
                Bem-vindo ao<br />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-accent">
                  Yuki Sistema
                </span>
              </h1>
              <p className="text-white/50 text-sm">Seu sistema completo de gestão empresarial</p>
            </div>

            {/* Features list */}
            <div className="space-y-2 mb-8">
              {[
                { emoji: "📦", text: "Produtos, Vendas e Clientes" },
                { emoji: "💰", text: "Financeiro e Fluxo de Caixa" },
                { emoji: "🧠", text: "IA, Consultores e Marketing" },
                { emoji: "🔧", text: "Ordens de Serviço e Agenda" },
              ].map(item => (
                <div key={item.text} className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-base shrink-0">
                    {item.emoji}
                  </div>
                  <span className="text-white/60 text-sm">{item.text}</span>
                </div>
              ))}
            </div>

            <Button onClick={() => navigate("/sign-in")} className="w-full h-14 text-lg rounded-xl font-semibold">
              Entrar no Sistema
            </Button>

            <p className="text-center text-white/30 text-xs mt-4">
              Seus dados ficam seguros e isolados na sua conta
            </p>
          </div>
        </motion.div>

      </div>
    </div>
  );
}
