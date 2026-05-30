import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@workspace/replit-auth-web";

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
import Promocoes from "./pages/Promocoes";
import Cupons from "./pages/Cupons";
import ProgramaFidelidade from "./pages/ProgramaFidelidade";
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

function AuthenticatedRoutes() {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <Switch>
        <Route path="/login" component={Login} />
        <Route path="/portal" component={ClientPortal} />
        <Route path="/catalogo" component={Catalogo} />
        <Route>{() => <Redirect to="/login" />}</Route>
      </Switch>
    );
  }

  return (
    <Switch>
      <Route path="/login">{() => <Redirect to="/dashboard" />}</Route>
      <Route path="/portal" component={ClientPortal} />
      <Route path="/catalogo" component={Catalogo} />

      {/* Visão Geral */}
      <Route path="/dashboard" component={Dashboard} />
      <Route path="/kpis" component={KPIPanel} />

      {/* Vendas & Clientes */}
      <Route path="/pdv" component={PDV} />
      <Route path="/sales" component={Sales} />
      <Route path="/clients" component={Clients} />
      <Route path="/propostas" component={Propostas} />
      <Route path="/vitrine" component={Vitrine} />
      <Route path="/loja" component={Loja} />
      <Route path="/delivery" component={Delivery} />

      {/* Estoque & Produtos */}
      <Route path="/products" component={Products} />
      <Route path="/historico-precos" component={HistoricoPrecos} />
      <Route path="/estoque" component={Estoque} />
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
      <Route path="/pedidos-compra" component={PedidosCompra} />

      {/* Equipe */}
      <Route path="/funcionarios" component={Funcionarios} />
      <Route path="/ponto" component={PontoEletronico} />
      <Route path="/vendedores" component={Vendedores} />
      <Route path="/relatorio-vendedores" component={RelatorioVendedores} />
      <Route path="/comissoes" component={Comissoes} />
      <Route path="/treinamentos" component={Treinamentos} />
      <Route path="/avaliacoes" component={Avaliacoes} />

      {/* Marketing & Fidelidade */}
      <Route path="/marketing" component={Marketing} />
      <Route path="/promocoes" component={Promocoes} />
      <Route path="/cupons" component={Cupons} />
      <Route path="/fidelidade" component={ProgramaFidelidade} />
      <Route path="/gamificacao" component={Gamificacao} />
      <Route path="/aniversariantes" component={Aniversariantes} />
      <Route path="/segmentacao" component={SegmentacaoClientes} />
      <Route path="/whatsapp-templates" component={WhatsAppTemplates} />

      {/* Gestão */}
      <Route path="/tarefas" component={Tarefas} />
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

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter>
          <AuthenticatedRoutes />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
