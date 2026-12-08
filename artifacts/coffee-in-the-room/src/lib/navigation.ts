import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Zap,
  ShoppingCart,
  Users,
  RotateCcw,
  Package,
  ScanLine,
  Truck,
  Archive,
  ClipboardCheck,
  Receipt,
  Wallet,
  HandCoins,
  Calendar,
  BarChart3,
  Target,
  BrainCircuit,
  Megaphone,
  Tag,
  Gift,
  Coins,
  Wrench,
  FileSignature,
  FileText,
  SlidersHorizontal,
  Settings2,
  Landmark,
  Shield,
  Star,
  Boxes,
  TrendingUp,
  TrendingDown,
  FolderKanban,
  PieChart,
  MessageSquare,
  BadgePercent,
  Trophy,
  PartyPopper,
  Clock,
  BookOpen,
  FolderOpen,
  RefreshCw,
  StickyNote,
  PackageSearch,
} from "lucide-react";

export type BusinessProfile = "geral" | "varejo" | "oficina";

export interface BusinessProfileOption {
  id: BusinessProfile;
  label: string;
  shortLabel: string;
  description: string;
}

export const BUSINESS_PROFILES: BusinessProfileOption[] = [
  {
    id: "geral",
    label: "Geral",
    shortLabel: "Geral",
    description: "Exibe todos os módulos essenciais para operação completa.",
  },
  {
    id: "varejo",
    label: "Varejo / Mercado",
    shortLabel: "Varejo",
    description: "Foco em PDV, produtos, clientes, financeiro e marketing. Oculta módulos de oficina.",
  },
  {
    id: "oficina",
    label: "Oficina / Peças",
    shortLabel: "Oficina",
    description: "Foco em ordens de serviço, rastreabilidade de peças, estoque e financeiro. Oculta fidelidade de varejo.",
  },
];

export interface NavItem {
  name: string;
  href: string;
  icon: LucideIcon;
  profiles?: BusinessProfile[];
  keywords?: string[];
}

export interface NavGroup {
  label: string;
  color: string;
  icon: LucideIcon;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Início",
    color: "text-violet-300",
    icon: LayoutDashboard,
    items: [
      { name: "Visão Geral", href: "/dashboard", icon: LayoutDashboard, keywords: ["dashboard", "resumo", "home"] },
      { name: "KPIs & Metas", href: "/kpis", icon: Zap, keywords: ["indicadores", "desempenho", "metas"] },
    ],
  },
  {
    label: "Vendas",
    color: "text-emerald-400",
    icon: ShoppingCart,
    items: [
      { name: "PDV — Caixa", href: "/pdv", icon: ShoppingCart, keywords: ["vender", "frente de caixa", "venda", "carrinho"] },
      { name: "Clientes", href: "/clients", icon: Users, keywords: ["cadastro", "cpf", "cnpj", "fiado"] },
      { name: "Devoluções & Trocas", href: "/devolucoes", icon: RotateCcw, keywords: ["estorno", "troca", "devolver"] },
    ],
  },
  {
    label: "Estoque",
    color: "text-amber-400",
    icon: Boxes,
    items: [
      { name: "Produtos", href: "/products", icon: Package, keywords: ["itens", "catalogo", "preco", "movimentacao", "estoque"] },
      { name: "Rastreabilidade de Peças", href: "/rastreabilidade", icon: ScanLine, profiles: ["geral", "oficina"], keywords: ["pecas", "serie", "automotivo", "garantia"] },
      { name: "Fornecedores", href: "/fornecedores", icon: Truck, keywords: ["compras", "cnpj", "distribuidor"] },
      { name: "Relatório de Estoque", href: "/relatorio-estoque", icon: Archive, keywords: ["saldo", "valor em estoque", "baixo estoque"] },
      { name: "Inventário", href: "/inventario", icon: ClipboardCheck, keywords: ["contagem", "balanco"] },
    ],
  },
  {
    label: "Financeiro",
    color: "text-cyan-400",
    icon: Wallet,
    items: [
      { name: "Turno de Caixa", href: "/caixa", icon: Receipt, keywords: ["abrir caixa", "fechar caixa", "sangria"] },
      { name: "Fluxo de Caixa", href: "/fluxo-caixa", icon: Wallet, keywords: ["entradas", "saidas", "saldo"] },
      { name: "Contas a Pagar/Receber", href: "/contas", icon: HandCoins, keywords: ["boletos", "vencimentos", "cobranca"] },
      { name: "Calendário Financeiro", href: "/calendar", icon: Calendar, keywords: ["agenda", "vencimentos", "mes"] },
      { name: "Relatório Financeiro", href: "/relatorio-financeiro", icon: BarChart3, keywords: ["dre", "lucro", "receita"] },
      { name: "Metas & Orçamento", href: "/metas", icon: Target, keywords: ["planejamento", "orcamento"] },
    ],
  },
  {
    label: "Marketing e IA",
    color: "text-fuchsia-400",
    icon: BrainCircuit,
    items: [
      { name: "Central Inteligente", href: "/marketing-ia", icon: BrainCircuit, keywords: ["assistente", "whatsapp", "sugestoes", "campanhas"] },
      { name: "Modelos de WhatsApp", href: "/whatsapp-templates", icon: MessageSquare, keywords: ["mensagens", "templates", "whatsapp"] },
      { name: "IA & Consultores", href: "/ia", icon: BrainCircuit, keywords: ["aurora", "chat", "consultor"] },
      { name: "Campanhas", href: "/marketing", icon: Megaphone, keywords: ["divulgacao", "mensagens", "whatsapp"] },
      { name: "Promoções", href: "/promocoes", icon: Tag, profiles: ["geral", "varejo"], keywords: ["desconto", "oferta"] },
      { name: "Yuki Coin", href: "/yuki-coin", icon: Coins, keywords: ["moeda", "cashback", "carteira", "resgate", "loja", "recompensa"] },
      { name: "Fidelidade", href: "/fidelidade", icon: Gift, profiles: ["geral", "varejo"], keywords: ["pontos", "clube", "recompensa"] },
    ],
  },
  {
    label: "Operações & Equipe",
    color: "text-sky-400",
    icon: Wrench,
    items: [
      { name: "Ordens de Serviço", href: "/orders", icon: Wrench, profiles: ["geral", "oficina"], keywords: ["os", "manutencao", "reparo", "oficina"] },
      { name: "Checklists", href: "/checklists", icon: ClipboardCheck, keywords: ["rotina", "inspecao"] },
      { name: "Funcionários", href: "/funcionarios", icon: Users, keywords: ["equipe", "colaboradores", "ponto"] },
      { name: "Contratos & Docs", href: "/contratos", icon: FileSignature, keywords: ["documentos", "assinatura"] },
      { name: "Notas Fiscais", href: "/notas-fiscais", icon: FileText, keywords: ["nfe", "nfce", "fiscal"] },
    ],
  },
];

export const CONFIG_NAV: NavItem[] = [
  { name: "Assinatura", href: "/assinar", icon: Star, keywords: ["plano", "pagamento"] },
  { name: "Configurações", href: "/configuracoes", icon: SlidersHorizontal, keywords: ["preferencias", "perfil"] },
  { name: "Config. da Loja", href: "/configuracoes-loja", icon: Settings2, keywords: ["empresa", "cnpj", "horario"] },
  { name: "Config. Bancárias", href: "/configuracoes-bancarias", icon: Landmark, keywords: ["pix", "maquininha", "banco"] },
  { name: "Administração", href: "/admin", icon: Shield, keywords: ["usuarios", "permissoes"] },
  { name: "Auditoria", href: "/auditoria", icon: Shield, keywords: ["logs", "historico"] },
];

// Secondary routes accessible directly or via Ctrl+K even when kept out of the main sidebar
export const EXTRA_SEARCHABLE_ROUTES: NavItem[] = [
  { name: "Controle de Estoque", href: "/estoque", icon: Boxes, keywords: ["movimentacoes", "entrada", "saida"] },
  { name: "Histórico de Preços", href: "/historico-precos", icon: Tag, keywords: ["reajuste", "custo", "venda"] },
  { name: "Planejamento de Reposição", href: "/planejamento-estoque", icon: PackageSearch, keywords: ["compra", "reposicao"] },
  { name: "Receitas", href: "/financeiro", icon: TrendingUp, keywords: ["entradas", "faturamento"] },
  { name: "Despesas", href: "/despesas", icon: TrendingDown, keywords: ["gastos", "custos"] },
  { name: "Centros de Custo", href: "/centros-custo", icon: FolderKanban, keywords: ["departamentos", "custos"] },
  { name: "Orçamento", href: "/orcamento", icon: PieChart, keywords: ["budget", "planejamento"] },
  { name: "Análise de Desempenho", href: "/analise", icon: BarChart3, keywords: ["metricas", "relatorio"] },
  { name: "Modelos de WhatsApp", href: "/whatsapp-templates", icon: MessageSquare, keywords: ["mensagens", "templates"] },
  { name: "Cupons de Desconto", href: "/cupons", icon: BadgePercent, profiles: ["geral", "varejo"], keywords: ["voucher", "codigo"] },
  { name: "Gamificação", href: "/gamificacao", icon: Trophy, profiles: ["geral", "varejo"], keywords: ["ranking", "desafios"] },
  { name: "Aniversariantes", href: "/aniversariantes", icon: PartyPopper, profiles: ["geral", "varejo"], keywords: ["aniversario", "clientes"] },
  { name: "Segmentação de Clientes", href: "/segmentacao", icon: Users, keywords: ["grupos", "publico"] },
  { name: "Ponto Eletrônico", href: "/ponto", icon: Clock, keywords: ["jornada", "horario"] },
  { name: "Treinamentos", href: "/treinamentos", icon: BookOpen, keywords: ["capacitacao", "equipe"] },
  { name: "Avaliações", href: "/avaliacoes", icon: Star, keywords: ["desempenho", "equipe"] },
  { name: "Documentos", href: "/documentos", icon: FolderOpen, keywords: ["arquivos", "pastas"] },
  { name: "Assinaturas Recorrentes", href: "/assinaturas", icon: RefreshCw, keywords: ["mensalidade", "recorrencia"] },
  { name: "Notas Internas", href: "/notas", icon: StickyNote, keywords: ["anotacoes", "recados"] },
];

export function isItemAllowedForProfile(item: NavItem, profile: BusinessProfile): boolean {
  if (!item.profiles || item.profiles.length === 0) return true;
  return item.profiles.includes(profile);
}

export function getAllSearchableRoutes(): NavItem[] {
  const seen = new Set<string>();
  const all: NavItem[] = [];
  for (const list of [
    ...NAV_GROUPS.map((g) => g.items),
    CONFIG_NAV,
    EXTRA_SEARCHABLE_ROUTES,
  ]) {
    for (const item of list) {
      if (!seen.has(item.href)) {
        seen.add(item.href);
        all.push(item);
      }
    }
  }
  return all;
}
