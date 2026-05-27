import { useEffect, useState, useRef } from "react";
import { Link, useLocation } from "wouter";
import {
  Coffee, Users, ShoppingBag, LogOut, Shield, Wrench, Calendar,
  MessageCircle, TrendingUp, Wallet, ChevronLeft, ChevronRight,
  BarChart3, BookOpen, UserCheck, ClipboardList, Palette,
  Sun, Moon, Contrast, Type, X, Minus, Plus, Brain, Store, MessageSquarePlus,
  LayoutDashboard, Bike, Megaphone, Trophy, Package, Settings2, Star, Percent, RefreshCw, Truck,
  TrendingDown, Tag as TagIcon, Wallet as WalletIcon, StickyNote, ShoppingCart as ShoppingCartIcon, PieChart as PieChartIcon, CheckSquare as CheckSquareIcon, ClipboardList as ClipboardListIcon, Store as StoreIcon, Megaphone as MegaphoneIcon, Gift as GiftIcon, Target, Clock as ClockIcon, FileText, FolderKanban, Archive, MapPin, RotateCcw, ClipboardCheck, FileSignature, Car, FolderOpen, PackageSearch, Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AiChat } from "@/components/AiChat";
import { ProfileModal } from "@/components/ProfileModal";
import { LightningBolts } from "@/components/LightningBolts";
import { CurrencyWidget } from "@/components/CurrencyWidget";
import { FeedbackModal } from "@/components/FeedbackButton";
import { AlertsBell } from "@/components/AlertsBell";
import { useAuth } from "@workspace/replit-auth-web";
import { useListClients, useListCashFlow } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency } from "@/lib/utils";

const navGroups = [
  {
    label: "Visão Geral",
    items: [
      { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      { name: "Painel de KPIs", href: "/kpis", icon: Zap },
    ],
  },
  {
    label: "Comercial",
    items: [
      { name: "Produtos", href: "/products", icon: Coffee },
      { name: "Histórico de Preços", href: "/historico-precos", icon: TagIcon },
      { name: "Clientes", href: "/clients", icon: Users },
      { name: "Agenda de Visitas", href: "/agenda-visitas", icon: MapPin },
      { name: "Mapa de Entregas", href: "/mapa-entregas", icon: Truck },
      { name: "Controle de Frota", href: "/controle-frota", icon: Car },
      { name: "Gestão de Documentos", href: "/documentos", icon: FolderOpen },
      { name: "PDV — Ponto de Venda", href: "/pdv", icon: ShoppingCartIcon },
      { name: "Vendas (PDV)", href: "/sales", icon: ShoppingBag },
      { name: "Loja Interna", href: "/loja", icon: Store },
      { name: "Delivery", href: "/delivery", icon: Bike },
      { name: "Propostas", href: "/propostas", icon: ClipboardList },
    ],
  },
  {
    label: "Financeiro",
    items: [
      { name: "Financeiro", href: "/financeiro", icon: TrendingUp },
      { name: "Despesas", href: "/despesas", icon: TrendingDown },
      { name: "Contas", href: "/contas", icon: BookOpen },
      { name: "Relatórios", href: "/relatorios", icon: BarChart3 },
      { name: "Relatório Financeiro", href: "/relatorio-financeiro", icon: TrendingUp },
      { name: "Gestão de Metas", href: "/metas", icon: Target },
      { name: "Contratos", href: "/contratos", icon: FileSignature },
      { name: "Análise de Desempenho", href: "/analise", icon: BarChart3 },
      { name: "Projeção de Caixa", href: "/fluxo-caixa", icon: WalletIcon },
      { name: "Centros de Custo", href: "/centros-custo", icon: FolderKanban },
    ],
  },
  {
    label: "Operações",
    items: [
      { name: "Turno de Caixa", href: "/caixa", icon: WalletIcon },
      { name: "Orçamento Despesas", href: "/orcamento", icon: PieChartIcon },
      { name: "Estoque", href: "/estoque", icon: Package },
      { name: "Relatório de Estoque", href: "/relatorio-estoque", icon: Archive },
      { name: "Planejamento de Estoque", href: "/planejamento-estoque", icon: PackageSearch },
      { name: "Inventário", href: "/inventario", icon: ClipboardListIcon },
      { name: "Funcionários", href: "/funcionarios", icon: Users },
      { name: "Ponto Eletrônico", href: "/ponto", icon: ClockIcon },
      { name: "Vendedores", href: "/vendedores", icon: UserCheck },
      { name: "Relatório Vendedores", href: "/relatorio-vendedores", icon: UserCheck },
      { name: "Treinamentos", href: "/treinamentos", icon: BookOpen },
      { name: "Avaliações", href: "/avaliacoes", icon: Star },
      { name: "Comissões", href: "/comissoes", icon: Percent },
      { name: "Assinaturas", href: "/assinaturas", icon: RefreshCw },
      { name: "Fornecedores", href: "/fornecedores", icon: Truck },
      { name: "Gestão Fornecedores", href: "/gestao-fornecedores", icon: Truck },
      { name: "Pedidos de Compra", href: "/pedidos-compra", icon: ShoppingCartIcon },
      { name: "Orçamentos & Compras", href: "/orcamento-compras", icon: ShoppingCartIcon },
      { name: "Tarefas", href: "/tarefas", icon: CheckSquareIcon },
      { name: "Calendário", href: "/calendar", icon: Calendar },
      { name: "Notas Internas", href: "/notas", icon: StickyNote },
      { name: "Ordens de Serviço", href: "/orders", icon: Wrench },
      { name: "Notas & Recibos", href: "/notas-fiscais", icon: FileText },
      { name: "Devoluções & Trocas", href: "/devolucoes", icon: RotateCcw },
      { name: "Checklists", href: "/checklists", icon: ClipboardCheck },
      { name: "Auditoria", href: "/auditoria", icon: Shield },
      { name: "Admin", href: "/admin", icon: Shield },
      { name: "Config. da Loja", href: "/configuracoes-loja", icon: Settings2 },
      { name: "Configurações", href: "/configuracoes", icon: Settings2 },
    ],
  },
  {
    label: "Loja & Marketing",
    items: [
      { name: "Vitrine Digital", href: "/vitrine", icon: StoreIcon },
      { name: "Promoções", href: "/promocoes", icon: Megaphone },
      { name: "Aniversariantes", href: "/aniversariantes", icon: GiftIcon },
      { name: "Cupons", href: "/cupons", icon: TagIcon },
      { name: "Campanhas", href: "/marketing", icon: MegaphoneIcon },
      { name: "Gamificação", href: "/gamificacao", icon: Trophy },
      { name: "Fidelidade", href: "/fidelidade", icon: Star },
      { name: "Programa de Fidelidade", href: "/programa-fidelidade", icon: Gift },
      { name: "Segmentação RFM", href: "/segmentacao", icon: Users },
    ],
  },
  {
    label: "WhatsApp & Comunicação",
    items: [
      { name: "Templates WhatsApp", href: "/whatsapp-templates", icon: MessageSquarePlus },
    ],
  },
  {
    label: "Inteligência Artificial",
    items: [
      { name: "IA & Consultores", href: "/ia", icon: Brain },
    ],
  },
];

const STORAGE_KEY = "citr-customize";

interface CustomSettings {
  brightness: number;
  lightMode: boolean;
  highContrast: boolean;
  largeText: boolean;
}

const defaults: CustomSettings = {
  brightness: 100,
  lightMode: false,
  highContrast: false,
  largeText: false,
};

function loadSettings(): CustomSettings {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return { ...defaults, ...JSON.parse(saved) };
  } catch {}
  return defaults;
}

function applySettings(s: CustomSettings) {
  const root = document.documentElement;
  document.body.style.filter = s.brightness !== 100 ? `brightness(${s.brightness / 100})` : "";
  root.classList.toggle("light-theme", s.lightMode);
  root.classList.toggle("high-contrast", s.highContrast);
  root.style.fontSize = s.largeText ? "18px" : "";
}

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [showCustom, setShowCustom] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [settings, setSettings] = useState<CustomSettings>(loadSettings);
  const panelRef = useRef<HTMLDivElement>(null);
  const { user, logout } = useAuth();
  const { data: clients } = useListClients();
  const { data: cashflow = [] } = useListCashFlow();
  const { toast } = useToast();

  const balance = (cashflow as any[]).reduce((acc: number, e: any) =>
    e.type === "income" ? acc + e.amount : acc - e.amount, 0);

  useEffect(() => {
    applySettings(settings);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setShowCustom(false);
      }
    }
    if (showCustom) document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [showCustom]);

  useEffect(() => {
    if (!clients) return;
    const today = new Date();
    const mm = String(today.getMonth() + 1).padStart(2, "0");
    const dd = String(today.getDate()).padStart(2, "0");
    const todayStr = `${mm}-${dd}`;
    const birthdays = clients.filter(
      (c) => c.birthday && c.birthday.substring(5) === todayStr
    );
    if (birthdays.length > 0) {
      toast({
        title: "🎉 Aniversariantes de Hoje!",
        description: birthdays.map((b) => b.name).join(", "),
        duration: 10000,
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clients]);

  const update = (patch: Partial<CustomSettings>) => setSettings(s => ({ ...s, ...patch }));
  const resetSettings = () => setSettings(defaults);

  const displayName = [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.email || "Usuário";

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col md:flex-row">
      <LightningBolts />
      {/* Sidebar */}
      <aside className={cn(
        "shrink-0 border-b md:border-b-0 md:border-r border-white/10 bg-black/20 backdrop-blur-xl flex flex-col z-20 transition-all duration-300",
        navCollapsed ? "md:w-[68px]" : "md:w-64"
      )}>
        {/* Logo + toggle */}
        <div className="flex items-center gap-3 px-3 py-4 border-b border-white/5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-accent flex items-center justify-center shadow-lg shadow-primary/20 shrink-0">
            <Coffee className="w-5 h-5 text-white" />
          </div>
          {!navCollapsed && <span className="font-display font-bold text-lg hidden md:block truncate">Coffee Room</span>}
          <button onClick={() => setNavCollapsed(v => !v)}
            className="hidden md:flex ml-auto shrink-0 text-muted-foreground hover:text-white transition-colors p-1 rounded-lg hover:bg-white/5">
            {navCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {/* User + balance */}
        {!navCollapsed && (
          <div className="hidden md:block px-3 py-3 border-b border-white/5 space-y-2">
            <button onClick={() => setShowProfile(true)} className="w-full text-left hover:bg-white/5 rounded-xl px-2 py-1.5 -mx-2 transition-colors group">
              <p className="text-xs text-muted-foreground group-hover:text-primary/70 transition-colors">Meu perfil</p>
              <p className="text-sm font-semibold text-white truncate group-hover:text-primary transition-colors">{displayName}</p>
            </button>
            <div className={cn(
              "flex items-center gap-2 px-3 py-2 rounded-xl border",
              balance >= 0 ? "bg-emerald-500/10 border-emerald-500/30" : "bg-destructive/10 border-destructive/30"
            )}>
              <Wallet className={cn("w-4 h-4 shrink-0", balance >= 0 ? "text-emerald-400" : "text-destructive")} />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground leading-none">Caixa</p>
                <p className={cn("text-sm font-bold", balance >= 0 ? "text-emerald-400" : "text-destructive")}>
                  {formatCurrency(balance)}
                </p>
              </div>
            </div>
          </div>
        )}

        {navCollapsed && (
          <div className={cn(
            "hidden md:flex items-center justify-center my-2 mx-auto w-9 h-9 rounded-xl border shrink-0",
            balance >= 0 ? "bg-emerald-500/10 border-emerald-500/30" : "bg-destructive/10 border-destructive/30"
          )} title={`Caixa: ${formatCurrency(balance)}`}>
            <Wallet className={cn("w-4 h-4", balance >= 0 ? "text-emerald-400" : "text-destructive")} />
          </div>
        )}

        {/* Nav */}
        <nav className="flex md:flex-col gap-1 flex-1 p-2 overflow-x-auto md:overflow-y-auto md:overflow-x-visible no-scrollbar">
          {/* Mobile: flat list */}
          <div className="flex md:hidden gap-1 overflow-x-auto no-scrollbar w-full">
            {navGroups.flatMap(g => g.items).map(item => {
              const isActive = location.startsWith(item.href);
              return (
                <Link key={item.href} href={item.href}>
                  <div className={cn(
                    "flex flex-col items-center px-3 py-2 rounded-xl transition-all cursor-pointer whitespace-nowrap min-w-[56px]",
                    isActive ? "bg-primary/20 text-primary" : "text-muted-foreground hover:bg-white/5"
                  )}>
                    <item.icon className="w-5 h-5" />
                    <span className="text-[10px] mt-0.5 font-medium">{item.name.split(" ")[0]}</span>
                  </div>
                </Link>
              );
            })}
          </div>

          {/* Desktop: grouped */}
          <div className="hidden md:flex md:flex-col gap-1 w-full">
            {navGroups.map(group => (
              <div key={group.label} className="mb-1">
                {!navCollapsed && (
                  <p className="text-[10px] font-semibold text-muted-foreground/60 uppercase tracking-wider px-3 py-1.5">{group.label}</p>
                )}
                {group.items.map(item => {
                  const isActive = location.startsWith(item.href);
                  return (
                    <Link key={item.href} href={item.href}>
                      <div className={cn(
                        "flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-150 cursor-pointer",
                        navCollapsed ? "justify-center px-2" : "",
                        isActive
                          ? "bg-primary/20 text-primary border border-primary/30"
                          : "hover:bg-white/5 text-muted-foreground hover:text-foreground"
                      )} title={navCollapsed ? item.name : undefined}>
                        <item.icon className={cn("w-5 h-5 shrink-0", isActive ? "text-primary" : "")} />
                        {!navCollapsed && <span className="font-medium text-sm">{item.name}</span>}
                      </div>
                    </Link>
                  );
                })}
                {!navCollapsed && <div className="h-px bg-white/5 mx-2 mt-1" />}
              </div>
            ))}
          </div>
        </nav>

        {/* Bottom actions */}
        <div className="hidden md:flex flex-col gap-1 p-2 border-t border-white/5 relative">

          {/* Customization Panel */}
          {showCustom && (
            <div
              ref={panelRef}
              className="absolute bottom-full left-0 right-0 mb-2 mx-2 bg-[#1a0a2e] border border-white/10 rounded-2xl shadow-2xl shadow-black/50 overflow-hidden z-50"
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-white/5">
                <span className="text-sm font-semibold text-white">Personalização</span>
                <div className="flex items-center gap-2">
                  <button onClick={resetSettings} className="text-xs text-muted-foreground hover:text-white transition-colors px-2 py-0.5 rounded-lg hover:bg-white/5">
                    Resetar
                  </button>
                  <button onClick={() => setShowCustom(false)} className="text-muted-foreground hover:text-white transition-colors">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="p-4 space-y-5">
                {/* Brightness */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm text-white/80">
                      <Sun className="w-4 h-4 text-yellow-400" />
                      <span>Brilho</span>
                    </div>
                    <span className="text-xs text-muted-foreground">{settings.brightness}%</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => update({ brightness: Math.max(40, settings.brightness - 10) })}
                      className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center text-white/70 hover:text-white transition-colors">
                      <Minus className="w-3 h-3" />
                    </button>
                    <input
                      type="range" min={40} max={100} step={5}
                      value={settings.brightness}
                      onChange={e => update({ brightness: parseInt(e.target.value) })}
                      className="flex-1 accent-primary h-1.5 rounded-full cursor-pointer"
                    />
                    <button onClick={() => update({ brightness: Math.min(100, settings.brightness + 10) })}
                      className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center text-white/70 hover:text-white transition-colors">
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Theme toggle */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm text-white/80 mb-2">
                    {settings.lightMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-blue-400" />}
                    <span>Tema</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => update({ lightMode: false })}
                      className={cn(
                        "flex flex-col items-center gap-1.5 py-3 rounded-xl border text-xs font-medium transition-all",
                        !settings.lightMode
                          ? "border-primary/50 bg-primary/10 text-primary"
                          : "border-white/10 bg-white/5 text-muted-foreground hover:bg-white/10"
                      )}
                    >
                      <Moon className="w-4 h-4" />
                      Escuro
                    </button>
                    <button
                      onClick={() => update({ lightMode: true })}
                      className={cn(
                        "flex flex-col items-center gap-1.5 py-3 rounded-xl border text-xs font-medium transition-all",
                        settings.lightMode
                          ? "border-primary/50 bg-primary/10 text-primary"
                          : "border-white/10 bg-white/5 text-muted-foreground hover:bg-white/10"
                      )}
                    >
                      <Sun className="w-4 h-4" />
                      Claro
                    </button>
                  </div>
                </div>

                {/* High contrast */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm text-white/80">
                    <Contrast className="w-4 h-4 text-purple-400" />
                    <span>Alto Contraste</span>
                  </div>
                  <button
                    onClick={() => update({ highContrast: !settings.highContrast })}
                    className={cn(
                      "relative w-11 h-6 rounded-full transition-colors",
                      settings.highContrast ? "bg-primary" : "bg-white/10"
                    )}
                  >
                    <span className={cn(
                      "absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform",
                      settings.highContrast ? "translate-x-5.5 left-0.5" : "left-0.5"
                    )} style={{ transform: settings.highContrast ? "translateX(20px)" : "translateX(0)" }} />
                  </button>
                </div>

                {/* Large text */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm text-white/80">
                    <Type className="w-4 h-4 text-green-400" />
                    <span>Texto Maior</span>
                  </div>
                  <button
                    onClick={() => update({ largeText: !settings.largeText })}
                    className={cn(
                      "relative w-11 h-6 rounded-full transition-colors",
                      settings.largeText ? "bg-primary" : "bg-white/10"
                    )}
                  >
                    <span
                      className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform"
                      style={{ transform: settings.largeText ? "translateX(20px)" : "translateX(0)" }}
                    />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Currency widgets */}
          {!navCollapsed && <CurrencyWidget />}

          {/* Personalizar button */}
          <button
            onClick={() => setShowCustom(v => !v)}
            className={cn(
              "flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors",
              navCollapsed ? "justify-center px-2" : "",
              showCustom
                ? "bg-primary/20 text-primary"
                : "text-muted-foreground hover:text-white hover:bg-white/5"
            )}
            title="Personalizar"
          >
            <Palette className="w-5 h-5 shrink-0" />
            {!navCollapsed && <span className="font-medium text-sm">Personalizar</span>}
          </button>

          {/* Feedback */}
          <button
            onClick={() => setShowFeedback(true)}
            className={cn(
              "flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors text-muted-foreground hover:text-violet-400 hover:bg-violet-500/10",
              navCollapsed ? "justify-center px-2" : ""
            )}
            title="Sua Opinião"
          >
            <MessageSquarePlus className="w-5 h-5 shrink-0" />
            {!navCollapsed && <span className="font-medium text-sm">Sua Opinião</span>}
          </button>

          {/* Support */}
          <a href="https://wa.me/5527995833635" target="_blank" rel="noopener noreferrer"
            className={cn(
              "flex items-center gap-3 px-3 py-2.5 text-muted-foreground hover:text-emerald-400 hover:bg-emerald-500/10 rounded-xl transition-colors",
              navCollapsed ? "justify-center px-2" : ""
            )} title="Suporte WhatsApp">
            <MessageCircle className="w-5 h-5 shrink-0" />
            {!navCollapsed && <span className="font-medium text-sm">Suporte</span>}
          </a>

          {/* Logout */}
          <button onClick={logout}
            className={cn(
              "flex items-center gap-3 px-3 py-2.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-xl transition-colors",
              navCollapsed ? "justify-center px-2" : ""
            )} title="Sair">
            <LogOut className="w-5 h-5 shrink-0" />
            {!navCollapsed && <span className="font-medium text-sm">Sair</span>}
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto relative z-10 min-h-screen">
        {/* Top bar with alerts bell */}
        <div className="sticky top-0 z-30 flex justify-end items-center px-4 md:px-8 py-2 bg-background/80 backdrop-blur-sm border-b border-white/5">
          <AlertsBell />
        </div>
        <div className="p-4 md:p-8">
          <div className="absolute top-[-20%] right-[-10%] w-[500px] h-[500px] bg-primary/20 rounded-full mix-blend-screen filter blur-[120px] pointer-events-none" />
          <div className="relative z-10 max-w-6xl mx-auto">{children}</div>
        </div>
      </main>

      <AiChat />
      <FeedbackModal open={showFeedback} onClose={() => setShowFeedback(false)} />
      <ProfileModal
        open={showProfile}
        onClose={() => setShowProfile(false)}
        userName={displayName}
        userAvatar={user?.profileImageUrl ?? undefined}
      />
    </div>
  );
}
