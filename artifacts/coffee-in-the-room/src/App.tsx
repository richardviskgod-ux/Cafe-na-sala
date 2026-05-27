import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@workspace/replit-auth-web";

import Login from "./pages/Login";
import ClientPortal from "./pages/ClientPortal";
import Products from "./pages/Products";
import Clients from "./pages/Clients";
import Sales from "./pages/Sales";
import Admin from "./pages/Admin";
import Financeiro from "./pages/Financeiro";
import Relatorios from "./pages/Relatorios";
import Contas from "./pages/Contas";
import Vendedores from "./pages/Vendedores";
import Propostas from "./pages/Propostas";
import Catalogo from "./pages/Catalogo";
import IAConsultores from "./pages/IAConsultores";
import Loja from "./pages/Loja";
import Funcionarios from "./pages/Funcionarios";
import Dashboard from "./pages/Dashboard";
import Auditoria from "./pages/Auditoria";
import Delivery from "./pages/Delivery";
import Marketing from "./pages/Marketing";
import Gamificacao from "./pages/Gamificacao";
import Estoque from "./pages/Estoque";
import Configuracoes from "./pages/Configuracoes";
import Fidelidade from "./pages/Fidelidade";
import Comissoes from "./pages/Comissoes";
import Assinaturas from "./pages/Assinaturas";
import Fornecedores from "./pages/Fornecedores";
import Cupons from "./pages/Cupons";
import Despesas from "./pages/Despesas";
import Caixa from "./pages/Caixa";
import Notas from "./pages/Notas";
import PedidosCompra from "./pages/PedidosCompra";
import Orcamento from "./pages/Orcamento";
import Tarefas from "./pages/Tarefas";
import Vitrine from "./pages/Vitrine";
import Promocoes from "./pages/Promocoes";
import Inventario from "./pages/Inventario";
import OrdensServico from "./pages/OrdensServico";
import Calendario from "./pages/Calendario";
import Aniversariantes from "./pages/Aniversariantes";
import WhatsAppTemplates from "./pages/WhatsAppTemplates";
import Metas from "./pages/Metas";
import SegmentacaoClientes from "./pages/SegmentacaoClientes";
import PontoEletronico from "./pages/PontoEletronico";
import NotaFiscal from "./pages/NotaFiscal";
import ConfiguracoesDaLoja from "./pages/ConfiguracoesDaLoja";
import Analise from "./pages/Analise";
import FluxoCaixa from "./pages/FluxoCaixa";
import RelatorioVendedores from "./pages/RelatorioVendedores";
import CentroCusto from "./pages/CentroCusto";
import PDV from "./pages/PDV";
import RelatorioEstoque from "./pages/RelatorioEstoque";
import HistoricoPrecos from "./pages/HistoricoPrecos";
import AgendaVisitas from "./pages/AgendaVisitas";
import Devolucoes from "./pages/Devolucoes";
import Checklists from "./pages/Checklists";
import Treinamentos from "./pages/Treinamentos";
import Avaliacoes from "./pages/Avaliacoes";
import GestaoMetas from "./pages/GestaoMetas";
import Contratos from "./pages/Contratos";
import MapaEntregas from "./pages/MapaEntregas";
import ControleFrota from "./pages/ControleFrota";
import GestaoDocumentos from "./pages/GestaoDocumentos";
import PlanejamentoEstoque from "./pages/PlanejamentoEstoque";
import OrcamentoCompras from "./pages/OrcamentoCompras";
import KPIPanel from "./pages/KPIPanel";
import ProgramaFidelidade from "./pages/ProgramaFidelidade";
import GestaoFornecedores from "./pages/GestaoFornecedores";
import RelatorioFinanceiro from "./pages/RelatorioFinanceiro";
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
      {/* Comercial */}
      <Route path="/products" component={Products} />
      <Route path="/clients" component={Clients} />
      <Route path="/sales" component={Sales} />
      <Route path="/loja" component={Loja} />
      <Route path="/delivery" component={Delivery} />
      <Route path="/propostas" component={Propostas} />
      {/* Financeiro */}
      <Route path="/financeiro" component={Financeiro} />
      <Route path="/despesas" component={Despesas} />
      <Route path="/contas" component={Contas} />
      <Route path="/relatorios" component={Relatorios} />
      {/* Operações */}
      <Route path="/caixa" component={Caixa} />
      <Route path="/orcamento" component={Orcamento} />
      <Route path="/estoque" component={Estoque} />
      <Route path="/inventario" component={Inventario} />
      <Route path="/funcionarios" component={Funcionarios} />
      <Route path="/vendedores" component={Vendedores} />
      <Route path="/comissoes" component={Comissoes} />
      <Route path="/assinaturas" component={Assinaturas} />
      <Route path="/fornecedores" component={Fornecedores} />
      <Route path="/pedidos-compra" component={PedidosCompra} />
      <Route path="/tarefas" component={Tarefas} />
      <Route path="/calendar" component={Calendario} />
      <Route path="/notas" component={Notas} />
      <Route path="/orders" component={OrdensServico} />
      <Route path="/auditoria" component={Auditoria} />
      <Route path="/admin" component={Admin} />
      <Route path="/configuracoes" component={Configuracoes} />
      {/* Loja & Marketing */}
      <Route path="/vitrine" component={Vitrine} />
      <Route path="/promocoes" component={Promocoes} />
      <Route path="/aniversariantes" component={Aniversariantes} />
      <Route path="/cupons" component={Cupons} />
      <Route path="/marketing" component={Marketing} />
      <Route path="/gamificacao" component={Gamificacao} />
      <Route path="/fidelidade" component={Fidelidade} />
      {/* Metas & Análise */}
      <Route path="/metas" component={Metas} />
      <Route path="/segmentacao" component={SegmentacaoClientes} />
      <Route path="/ponto" component={PontoEletronico} />
      <Route path="/notas-fiscais" component={NotaFiscal} />
      <Route path="/configuracoes-loja" component={ConfiguracoesDaLoja} />
      <Route path="/analise" component={Analise} />
      <Route path="/fluxo-caixa" component={FluxoCaixa} />
      <Route path="/relatorio-vendedores" component={RelatorioVendedores} />
      <Route path="/centros-custo" component={CentroCusto} />
      <Route path="/pdv" component={PDV} />
      <Route path="/relatorio-estoque" component={RelatorioEstoque} />
      <Route path="/historico-precos" component={HistoricoPrecos} />
      <Route path="/agenda-visitas" component={AgendaVisitas} />
      <Route path="/devolucoes" component={Devolucoes} />
      <Route path="/checklists" component={Checklists} />
      <Route path="/treinamentos" component={Treinamentos} />
      <Route path="/avaliacoes" component={Avaliacoes} />
      <Route path="/metas" component={GestaoMetas} />
      <Route path="/contratos" component={Contratos} />
      <Route path="/mapa-entregas" component={MapaEntregas} />
      <Route path="/controle-frota" component={ControleFrota} />
      <Route path="/documentos" component={GestaoDocumentos} />
      <Route path="/planejamento-estoque" component={PlanejamentoEstoque} />
      <Route path="/orcamento-compras" component={OrcamentoCompras} />
      <Route path="/kpis" component={KPIPanel} />
      <Route path="/programa-fidelidade" component={ProgramaFidelidade} />
      <Route path="/gestao-fornecedores" component={GestaoFornecedores} />
      <Route path="/relatorio-financeiro" component={RelatorioFinanceiro} />
      {/* WhatsApp */}
      <Route path="/whatsapp-templates" component={WhatsAppTemplates} />
      {/* IA */}
      <Route path="/ia" component={IAConsultores} />
      <Route path="/">{() => <Redirect to="/dashboard" />}</Route>
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AuthenticatedRoutes />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
