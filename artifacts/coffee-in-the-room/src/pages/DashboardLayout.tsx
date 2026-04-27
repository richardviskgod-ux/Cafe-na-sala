import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  Coffee, Users, ShoppingBag, LogOut, Shield, Wrench, Calendar,
  MessageCircle, TrendingUp, Wallet, ChevronLeft, ChevronRight,
  BarChart3, BookOpen, UserCheck, ClipboardList,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@workspace/replit-auth-web";
import { useListClients, useListCashFlow } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency } from "@/lib/utils";

const navGroups = [
  {
    label: "Comercial",
    items: [
      { name: "Produtos", href: "/products", icon: Coffee },
      { name: "Clientes", href: "/clients", icon: Users },
      { name: "Vendas (PDV)", href: "/sales", icon: ShoppingBag },
      { name: "Propostas", href: "/propostas", icon: ClipboardList },
    ],
  },
  {
    label: "Financeiro",
    items: [
      { name: "Financeiro", href: "/financeiro", icon: TrendingUp },
      { name: "Contas", href: "/contas", icon: BookOpen },
      { name: "Relatórios", href: "/relatorios", icon: BarChart3 },
    ],
  },
  {
    label: "Operações",
    items: [
      { name: "Vendedores", href: "/vendedores", icon: UserCheck },
      { name: "Ordens de Serviço", href: "/orders", icon: Wrench },
      { name: "Calendário", href: "/calendar", icon: Calendar },
      { name: "Admin", href: "/admin", icon: Shield },
    ],
  },
];

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const [navCollapsed, setNavCollapsed] = useState(false);
  const { user, logout } = useAuth();
  const { data: clients } = useListClients();
  const { data: cashflow = [] } = useListCashFlow();
  const { toast } = useToast();

  const balance = (cashflow as any[]).reduce((acc: number, e: any) =>
    e.type === "income" ? acc + e.amount : acc - e.amount, 0);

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

  const displayName = [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.email || "Usuário";

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col md:flex-row">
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
            <div>
              <p className="text-xs text-muted-foreground">Olá,</p>
              <p className="text-sm font-semibold text-white truncate">{displayName}</p>
            </div>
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
        <div className="hidden md:flex flex-col gap-1 p-2 border-t border-white/5">
          <a href="https://wa.me/5527995833635" target="_blank" rel="noopener noreferrer"
            className={cn(
              "flex items-center gap-3 px-3 py-2.5 text-muted-foreground hover:text-emerald-400 hover:bg-emerald-500/10 rounded-xl transition-colors",
              navCollapsed ? "justify-center px-2" : ""
            )} title="Suporte WhatsApp">
            <MessageCircle className="w-5 h-5 shrink-0" />
            {!navCollapsed && <span className="font-medium text-sm">Suporte</span>}
          </a>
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
      <main className="flex-1 p-4 md:p-8 overflow-y-auto relative z-10 min-h-screen">
        <div className="absolute top-[-20%] right-[-10%] w-[500px] h-[500px] bg-primary/20 rounded-full mix-blend-screen filter blur-[120px] pointer-events-none" />
        <div className="relative z-10 max-w-6xl mx-auto">{children}</div>
      </main>
    </div>
  );
}
