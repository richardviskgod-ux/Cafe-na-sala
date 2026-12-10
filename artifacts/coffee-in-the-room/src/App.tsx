import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { ClerkProvider, SignIn, SignUp, useAuth, useClerk } from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { shadcn } from "@clerk/themes";
import { ptBR } from "@clerk/localizations";
import { customFetch, ApiError } from "@workspace/api-client-react";
import { useLocation } from "wouter";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { YukiBrandLogo } from "@/components/YukiBrandLogo";

import Login from "./pages/Login";
import ClientPortal from "./pages/ClientPortal";
import Catalogo from "./pages/Catalogo";

// Visão Geral
import Dashboard from "./pages/Dashboard";
import KPIPanel from "./pages/KPIPanel";

// Vendas & Clientes
import PDV from "./pages/PDV";
import Sales from "./pages/Sales";
import Clients from "./pages/Clients";
import Propostas from "./pages/Propostas";
import Vitrine from "./pages/Vitrine";
import Loja from "./pages/Loja";
import Delivery from "./pages/Delivery";

// Estoque & Produtos
import Products from "./pages/Products";
import HistoricoPrecos from "./pages/HistoricoPrecos";
import Estoque from "./pages/Estoque";
import PlanejamentoEstoque from "./pages/PlanejamentoEstoque";
import Inventario from "./pages/Inventario";
import RelatorioEstoque from "./pages/RelatorioEstoque";
import Devolucoes from "./pages/Devolucoes";

// Financeiro
import Financeiro from "./pages/Financeiro";
import Despesas from "./pages/Despesas";
import Contas from "./pages/Contas";
import RelatorioFinanceiro from "./pages/RelatorioFinanceiro";
import FluxoCaixa from "./pages/FluxoCaixa";
import CentroCusto from "./pages/CentroCusto";
import GestaoMetas from "./pages/GestaoMetas";
import Orcamento from "./pages/Orcamento";
import Caixa from "./pages/Caixa";

// Logística
import AgendaVisitas from "./pages/AgendaVisitas";
import MapaEntregas from "./pages/MapaEntregas";
import ControleFrota from "./pages/ControleFrota";
import GestaoFornecedores from "./pages/GestaoFornecedores";
import PedidosCompra from "./pages/PedidosCompra";

// Equipe
import Funcionarios from "./pages/Funcionarios";
import PontoEletronico from "./pages/PontoEletronico";
import Vendedores from "./pages/Vendedores";
import RelatorioVendedores from "./pages/RelatorioVendedores";
import Comissoes from "./pages/Comissoes";
import Treinamentos from "./pages/Treinamentos";
import Avaliacoes from "./pages/Avaliacoes";

// Marketing & Fidelidade
import Marketing from "./pages/Marketing";
import MarketingInteligente from "./pages/MarketingInteligente";
import Promocoes from "./pages/Promocoes";
import Cupons from "./pages/Cupons";
import ProgramaFidelidade from "./pages/ProgramaFidelidade";
import YukiCoin from "./pages/YukiCoin";
import Gamificacao from "./pages/Gamificacao";
import Aniversariantes from "./pages/Aniversariantes";
import SegmentacaoClientes from "./pages/SegmentacaoClientes";
import WhatsAppTemplates from "./pages/WhatsAppTemplates";

// Gestão
import Tarefas from "./pages/Tarefas";
import Calendario from "./pages/Calendario";
import Contratos from "./pages/Contratos";
import GestaoDocumentos from "./pages/GestaoDocumentos";
import Assinaturas from "./pages/Assinaturas";
import OrdensServico from "./pages/OrdensServico";
import Rastreabilidade from "./pages/Rastreabilidade";
import Checklists from "./pages/Checklists";
import Notas from "./pages/Notas";
import NotaFiscal from "./pages/NotaFiscal";

import AssinarPlano from "./pages/AssinarPlano";

// IA & Admin
import IAConsultores from "./pages/IAConsultores";
import Analise from "./pages/Analise";
import Auditoria from "./pages/Auditoria";
import Admin from "./pages/Admin";
import Configuracoes from "./pages/Configuracoes";
import ConfiguracoesDaLoja from "./pages/ConfiguracoesDaLoja";
import ConfiguracoesBancarias from "./pages/ConfiguracoesBancarias";

import NotFound from "./pages/not-found";

const queryClient = new QueryClient();
const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");
const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);
// Replit-managed Clerk supplies VITE_CLERK_PROXY_URL at production build time.
// It is intentionally empty in development. Per the managed Clerk setup
// contract, pass it unconditionally: do not hardcode /api/__clerk here or add
// a PROD/NODE_ENV fallback. The API mounts that proxy before body parsers.
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

if (!clerkPubKey) throw new Error("Missing VITE_CLERK_PUBLISHABLE_KEY");

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/app-icon-192.png?v=2`,
  },
  variables: {
    colorPrimary: "#9947eb", colorForeground: "#f4effa",
    colorMutedForeground: "#c5b6d6", colorDanger: "#fc718e",
    colorBackground: "#1b102a", colorInput: "#10091c",
    colorInputForeground: "#f4effa", colorNeutral: "#c5b6d6",
    fontFamily: "Inter, sans-serif", borderRadius: "0.75rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-[#1b102a] rounded-2xl w-[440px] max-w-full overflow-hidden",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "text-[#f4effa]", headerSubtitle: "text-[#c5b6d6]",
    socialButtonsBlockButtonText: "text-[#f4effa]", formFieldLabel: "text-[#f4effa]",
    footerActionLink: "text-[#ca9bff]", footerActionText: "text-[#c5b6d6]",
    dividerText: "text-[#c5b6d6]", identityPreviewEditButton: "text-[#ca9bff]",
    formFieldSuccessText: "text-emerald-300", alertText: "text-[#f4effa]",
    logoBox: "h-16", logoImage: "h-16",
    socialButtonsBlockButton: "border-white/20 bg-white/5",
    formButtonPrimary: "bg-[#9947eb] text-white",
    formFieldInput: "bg-[#10091c] text-[#f4effa] border-white/20",
    footerAction: "bg-transparent", dividerLine: "bg-white/20",
    alert: "bg-white/5 border-white/20", otpCodeFieldInput: "text-[#f4effa]",
    formFieldRow: "mb-4", main: "gap-5",
  },
};

function SignInPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-6 bg-[#07020f] p-4">
      <YukiBrandLogo size="md" subtitle="Acesso ao sistema" />
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
    </div>
  );
}
function SignUpPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-6 bg-[#07020f] p-4">
      <YukiBrandLogo size="md" subtitle="Criar conta" />
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
    </div>
  );
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const queryClient = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (prevUserIdRef.current !== undefined && prevUserIdRef.current !== userId) queryClient.clear();
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, queryClient]);
  return null;
}

function AuthenticatedRoutes() {
  const { isSignedIn, isLoaded, userId } = useAuth();
  const { signOut } = useClerk();
  const [location] = useLocation();
  const isPublic = location === "/" || location === "/login" || location === "/portal" ||
    location === "/catalogo" || location.startsWith("/sign-in") || location.startsWith("/sign-up");
  // This is local application access, not an identity fetch. Wait for Clerk
  // before provisioning and show a terminal error rather than a sign-in loop.
  const account = useQuery({
    queryKey: ["account", userId],
    queryFn: () => customFetch<{ id: string }>(`${basePath}/api/account`),
    enabled: isLoaded && !!isSignedIn && !isPublic,
    retry: false,
  });

  if (!isLoaded || (isSignedIn && !isPublic && account.isPending)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (isSignedIn && !isPublic && account.isError) {
    const denied = account.error instanceof ApiError && [401, 403].includes(account.error.status);
    return <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-8 text-foreground">
      <h1 className="text-2xl">{denied ? "Acesso não autorizado" : "Não foi possível carregar sua conta"}</h1>
      <p>{denied ? "Sua sessão está ativa, mas não foi possível acessar os dados desta conta." : "Tente novamente para acessar seus dados."}</p>
      <button onClick={() => account.refetch()}>Tentar novamente</button>
      <button onClick={() => signOut({ redirectUrl: basePath || "/" })}>Sair</button>
    </div>;
  }

  if (!isSignedIn) {
    return (
      <Switch>
        <Route path="/" component={Login} />
        <Route path="/login" component={Login} />
        <Route path="/sign-in/*?" component={SignInPage} />
        <Route path="/sign-up/*?" component={SignUpPage} />
        <Route path="/portal" component={ClientPortal} />
        <Route path="/catalogo" component={Catalogo} />
        <Route>{() => <Redirect to="/sign-in" />}</Route>
      </Switch>
    );
  }

  return (
    <Switch>
      <Route path="/login">{() => <Redirect to="/dashboard" />}</Route>
      <Route path="/sign-in/*?" component={SignInPage} />
      <Route path="/sign-up/*?" component={SignUpPage} />
      <Route path="/portal" component={ClientPortal} />
      <Route path="/catalogo" component={Catalogo} />

      {/* Visão Geral */}
      <Route path="/dashboard" component={Dashboard} />
      <Route path="/kpis" component={KPIPanel} />

      {/* Vendas & Clientes */}
      <Route path="/pdv" component={PDV} />
      <Route path="/sales"><Redirect to="/pdv" /></Route>
      <Route path="/clients" component={Clients} />
      <Route path="/propostas"><Redirect to="/pdv" /></Route>
      <Route path="/vitrine" component={Vitrine} />
      <Route path="/loja" component={Loja} />
      <Route path="/delivery"><Redirect to="/dashboard" /></Route>

      {/* Estoque & Produtos */}
      <Route path="/products" component={Products} />
      <Route path="/historico-precos" component={HistoricoPrecos} />
      <Route path="/estoque" component={Estoque} />
      <Route path="/rastreabilidade" component={Rastreabilidade} />
      <Route path="/planejamento-estoque" component={PlanejamentoEstoque} />
      <Route path="/inventario" component={Inventario} />
      <Route path="/relatorio-estoque" component={RelatorioEstoque} />
      <Route path="/devolucoes" component={Devolucoes} />

      {/* Financeiro */}
      <Route path="/financeiro" component={Financeiro} />
      <Route path="/despesas" component={Despesas} />
      <Route path="/contas" component={Contas} />
      <Route path="/relatorio-financeiro" component={RelatorioFinanceiro} />
      <Route path="/fluxo-caixa" component={FluxoCaixa} />
      <Route path="/centros-custo" component={CentroCusto} />
      <Route path="/metas" component={GestaoMetas} />
      <Route path="/orcamento" component={Orcamento} />
      <Route path="/caixa" component={Caixa} />

      {/* Logística */}
      <Route path="/agenda-visitas" component={AgendaVisitas} />
      <Route path="/mapa-entregas" component={MapaEntregas} />
      <Route path="/controle-frota" component={ControleFrota} />
      <Route path="/fornecedores" component={GestaoFornecedores} />
      <Route path="/pedidos-compra"><Redirect to="/estoque" /></Route>

      {/* Equipe */}
      <Route path="/funcionarios" component={Funcionarios} />
      <Route path="/ponto" component={PontoEletronico} />
      <Route path="/vendedores"><Redirect to="/pdv" /></Route>
      <Route path="/relatorio-vendedores"><Redirect to="/relatorios" /></Route>
      <Route path="/comissoes"><Redirect to="/pdv" /></Route>
      <Route path="/treinamentos" component={Treinamentos} />
      <Route path="/avaliacoes" component={Avaliacoes} />

      {/* Marketing & Fidelidade */}
      <Route path="/marketing" component={Marketing} />
      <Route path="/marketing-ia" component={MarketingInteligente} />
      <Route path="/promocoes" component={Promocoes} />
      <Route path="/cupons" component={Cupons} />
      <Route path="/fidelidade" component={ProgramaFidelidade} />
      <Route path="/yuki-coin" component={YukiCoin} />
      <Route path="/gamificacao" component={Gamificacao} />
      <Route path="/aniversariantes" component={Aniversariantes} />
      <Route path="/segmentacao" component={SegmentacaoClientes} />
      <Route path="/whatsapp-templates" component={WhatsAppTemplates} />

      {/* Gestão */}
      <Route path="/tarefas"><Redirect to="/checklists" /></Route>
      <Route path="/calendar" component={Calendario} />
      <Route path="/contratos" component={Contratos} />
      <Route path="/documentos" component={GestaoDocumentos} />
      <Route path="/assinaturas" component={Assinaturas} />
      <Route path="/orders" component={OrdensServico} />
      <Route path="/checklists" component={Checklists} />
      <Route path="/notas" component={Notas} />
      <Route path="/notas-fiscais" component={NotaFiscal} />

      {/* IA & Admin */}
      <Route path="/ia" component={IAConsultores} />
      <Route path="/analise" component={Analise} />
      <Route path="/auditoria" component={Auditoria} />
      <Route path="/admin" component={Admin} />
      <Route path="/configuracoes" component={Configuracoes} />
      <Route path="/configuracoes-loja" component={ConfiguracoesDaLoja} />
      <Route path="/configuracoes-bancarias" component={ConfiguracoesBancarias} />
      <Route path="/assinar" component={AssinarPlano} />

      {/* Aliases removidos / redirecionamentos de compatibilidade */}
      <Route path="/programa-fidelidade">{() => <Redirect to="/fidelidade" />}</Route>
      <Route path="/gestao-fornecedores">{() => <Redirect to="/fornecedores" />}</Route>
      <Route path="/orcamento-compras">{() => <Redirect to="/pedidos-compra" />}</Route>
      <Route path="/relatorios">{() => <Redirect to="/relatorio-financeiro" />}</Route>
      <Route path="/mapa-entregas">{() => <Redirect to="/mapa-entregas" />}</Route>

      <Route path="/">{() => <Redirect to="/dashboard" />}</Route>
      <Route component={NotFound} />
    </Switch>
  );
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();
  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      signInFallbackRedirectUrl={`${basePath}/dashboard`}
      signUpFallbackRedirectUrl={`${basePath}/dashboard`}
      localization={ptBR}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
    <QueryClientProvider client={queryClient}>
      <ClerkQueryClientCacheInvalidator />
      <TooltipProvider>
          <AuthenticatedRoutes />
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
    </ClerkProvider>
  );
}

function App() {
  return <WouterRouter base={basePath}><ClerkProviderWithRoutes /></WouterRouter>;
}

export default App;
