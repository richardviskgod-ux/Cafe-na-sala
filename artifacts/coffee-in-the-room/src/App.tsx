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
import ServiceOrders from "./pages/ServiceOrders";
import CalendarPage from "./pages/Calendar";
import Financeiro from "./pages/Financeiro";
import Relatorios from "./pages/Relatorios";
import Contas from "./pages/Contas";
import Vendedores from "./pages/Vendedores";
import Propostas from "./pages/Propostas";
import Catalogo from "./pages/Catalogo";
import IAConsultores from "./pages/IAConsultores";
import Loja from "./pages/Loja";
import Funcionarios from "./pages/Funcionarios";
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
      <Route path="/login">{() => <Redirect to="/products" />}</Route>
      <Route path="/portal" component={ClientPortal} />
      <Route path="/catalogo" component={Catalogo} />
      <Route path="/products" component={Products} />
      <Route path="/clients" component={Clients} />
      <Route path="/sales" component={Sales} />
      <Route path="/financeiro" component={Financeiro} />
      <Route path="/relatorios" component={Relatorios} />
      <Route path="/contas" component={Contas} />
      <Route path="/vendedores" component={Vendedores} />
      <Route path="/propostas" component={Propostas} />
      <Route path="/admin" component={Admin} />
      <Route path="/orders" component={ServiceOrders} />
      <Route path="/calendar" component={CalendarPage} />
      <Route path="/ia" component={IAConsultores} />
      <Route path="/loja" component={Loja} />
      <Route path="/funcionarios" component={Funcionarios} />
      <Route path="/">{() => <Redirect to="/products" />}</Route>
      <Route path="/dashboard">{() => <Redirect to="/products" />}</Route>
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
