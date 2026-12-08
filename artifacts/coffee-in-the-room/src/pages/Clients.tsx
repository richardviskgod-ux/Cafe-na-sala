import { customFetch } from "@workspace/api-client-react";
import { useState, useMemo, useEffect } from "react";
import { useSearch } from "wouter";
import { Plus, User, Trash2, Pencil, ArrowUpCircle, ArrowDownCircle, Search, MessageCircle, Send, CheckCircle2, ChevronRight, X, QrCode } from "lucide-react";
import { cn } from "@/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include" }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}
import { DashboardLayout } from "./DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useConfigGuard } from "@/hooks/useConfigGuard";
import { formatCurrency, maskCPF, maskPhone } from "@/lib/utils";
import {
  useListClients,
  useCreateClient,
  useDeleteClient,
  useRegisterPurchase,
  useRegisterPayment,
  getListClientsQueryKey,
  getListCashFlowQueryKey,
} from "@workspace/api-client-react";

export default function Clients() {
  const urlSearch = new URLSearchParams(useSearch()).get("search") ?? "";
  const [personType, setPersonType] = useState<"cpf" | "cnpj">("cpf");
  const maskDocument = (value: string) => value.replace(/[^0-9A-Z]/gi, "").length > 11
    ? value.replace(/[^0-9A-Z]/gi, "").replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, "$1.$2.$3/$4-$5") : maskCPF(value);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [search, setSearch] = useState(urlSearch);
  useEffect(() => {
    if (urlSearch) setSearch(urlSearch);
  }, [urlSearch]);
  const [formData, setFormData] = useState({
    name: "",
    cpf: "",
    phone: "",
    birthday: "",
    initialPurchase: "",
  });

  // Transaction Modal State
  const [transactionType, setTransactionType] = useState<"purchase" | "payment" | null>(null);
  const [selectedClient, setSelectedClient] = useState<number | null>(null);
  const [amount, setAmount] = useState("");

  // Broadcast Modal State
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [broadcastMsg, setBroadcastMsg] = useState("");
  const [broadcastIdx, setBroadcastIdx] = useState<number | null>(null);

  const { toast } = useToast();
  const { guard } = useConfigGuard();
  const queryClient = useQueryClient();

  const { data: clients, isLoading } = useListClients();
  const { data: settings } = useQuery<any>({ queryKey: ["settings"], queryFn: () => apiFetch("/api/settings"), retry: false });

  const createClient = useCreateClient({
    mutation: {
      onSuccess: (data) => {
        queryClient.invalidateQueries({ queryKey: getListClientsQueryKey() });
        setIsAddOpen(false);
        setFormData({ name: "", cpf: "", phone: "", birthday: "", initialPurchase: "" });
        // 200 = existing client updated, 201 = new client
        const msg =
          (data as { id: number }).id
            ? "Cliente salvo com sucesso!"
            : "Cliente cadastrado!";
        toast({ title: msg });
      },
    },
  });

  const deleteClient = useDeleteClient({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListClientsQueryKey() });
        toast({ title: "Cliente removido!" });
      },
    },
  });

  const registerPurchase = useRegisterPurchase({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListClientsQueryKey() });
        closeTransactionModal();
        toast({ title: "Compra registrada!" });
      },
    },
  });

  const registerPayment = useRegisterPayment({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListClientsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListCashFlowQueryKey() });
        closeTransactionModal();
        toast({ title: "Pagamento registrado no caixa!" });
      },
    },
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.cpf.length !== (personType === "cpf" ? 11 : 14)) {
      toast({ title: `${personType.toUpperCase()} incompleto`, variant: "destructive" }); return;
    }
    createClient.mutate({
      data: {
        name: formData.name,
        cpf: formData.cpf,
        phone: formData.phone,
        birthday: formData.birthday || null,
        initialPurchase: formData.initialPurchase ? parseFloat(formData.initialPurchase) : null,
      },
    });
  };

  const handleTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient || !amount) return;

    const val = parseFloat(amount);
    if (transactionType === "purchase") {
      registerPurchase.mutate({ id: selectedClient, data: { amount: val } });
    } else {
      registerPayment.mutate({ id: selectedClient, data: { amount: val } });
    }
  };

  const closeTransactionModal = () => {
    setTransactionType(null);
    setSelectedClient(null);
    setAmount("");
  };

  const filteredClients = clients?.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) || c.cpf.includes(search)
  );

  const clientsWithPhone = useMemo(
    () => (clients as any[] ?? []).filter((c: any) => c.phone && c.phone.trim() !== ""),
    [clients]
  );

  function buildWhatsAppUrl(phone: string, message: string) {
    const clean = phone.replace(/\D/g, "");
    const number = clean.length <= 11 ? `55${clean}` : clean;
    return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
  }

  function openWhatsApp(phone: string, clientName: string) {
    window.open(buildWhatsAppUrl(phone, `Olá ${clientName}! Tudo bem? 😊`), "_blank");
  }

  function sendPixCharge(phone: string, clientName: string, balance: number) {
    const pixKey = settings?.pixKey;
    const storeName = settings?.storeName || settings?.companyName || "nossa loja";
    if (!guard(!!pixKey, {
      title: "Chave PIX não cadastrada",
      description: "Cadastre sua chave PIX para enviar cobranças via WhatsApp.",
      navigateTo: "/configuracoes-bancarias",
      actionLabel: "Ir para Bancário →",
    })) return;
    const valor = formatCurrency(balance);
    const msg =
      `Olá ${clientName}! 😊\n\n` +
      `Passando para lembrar que você tem *${valor}* em aberto com ${storeName}.\n\n` +
      `Para quitar via *PIX*:\n` +
      `🔑 Chave: *${pixKey}*\n` +
      `💰 Valor: *${valor}*\n\n` +
      `Obrigado! 🙏`;
    window.open(buildWhatsAppUrl(phone, msg), "_blank");
  }

  function startBroadcast() {
    setBroadcastOpen(true);
    setBroadcastIdx(null);
    setBroadcastMsg("");
  }

  function sendToClient(idx: number) {
    const client = clientsWithPhone[idx];
    if (!client) return;
    const msg = broadcastMsg.replace(/\{nome\}/gi, client.name);
    window.open(buildWhatsAppUrl(client.phone, msg), "_blank");
    setBroadcastIdx(idx + 1 < clientsWithPhone.length ? idx + 1 : null);
  }

  return (
    <DashboardLayout>
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
        <div>
          <h1 className="text-4xl font-display font-bold text-white mb-2">Clientes</h1>
          <p className="text-muted-foreground">Fidelidade e controle de contas</p>
        </div>
        <div className="flex gap-4 w-full md:w-auto">
          {/* Disparo em massa */}
          <Button
            variant="outline"
            className="border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 hidden md:flex shrink-0"
            onClick={startBroadcast}
          >
            <MessageCircle className="w-4 h-4 mr-2" />
            Mensagem em Massa
          </Button>
          <div className="relative flex-1 md:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por nome ou CPF..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Button onClick={() => setIsAddOpen(true)}>
            <Plus className="w-5 h-5 mr-2" />
            <span className="hidden sm:inline">Adicionar / Atualizar</span>
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="animate-pulse h-64 bg-white/5" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filteredClients?.map((client) => (
            <Card
              key={client.id}
              className="group hover:border-primary/30 transition-all duration-300"
            >
              <CardHeader className="pb-4 border-b border-white/5">
                <div className="flex justify-between items-start">
                  <div>
                    <CardTitle className="text-xl mb-1">{client.name}</CardTitle>
                    <p className="text-sm text-muted-foreground font-mono">{maskDocument(client.cpf)}</p>
                    {client.phone && (
                      <p className="text-xs text-muted-foreground mt-0.5">{maskPhone(client.phone)}</p>
                    )}
                  </div>
                  <div className="bg-primary/20 text-primary px-3 py-1 rounded-lg text-sm font-bold border border-primary/20">
                    Cód: {client.code}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                <div className="grid grid-cols-2 gap-4 mb-6">
                  <div className="bg-black/20 rounded-xl p-3 border border-white/5">
                    <p className="text-xs text-muted-foreground mb-1">Total Comprado</p>
                    <p className="font-bold text-white">{formatCurrency(client.totalPurchases)}</p>
                  </div>
                  <div
                    className={
                      client.balance > 0
                        ? "bg-destructive/10 rounded-xl p-3 border border-destructive/20"
                        : "bg-emerald-500/10 rounded-xl p-3 border border-emerald-500/20"
                    }
                  >
                    <p className="text-xs text-muted-foreground mb-1">Saldo Devedor</p>
                    <p
                      className={`font-bold ${
                        client.balance > 0 ? "text-destructive" : "text-emerald-400"
                      }`}
                    >
                      {formatCurrency(client.balance)}
                    </p>
                  </div>
                </div>

                <div className="flex gap-2 flex-wrap">
                  {client.phone && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 flex-1"
                      onClick={() => openWhatsApp(client.phone!, client.name)}
                      title="Enviar mensagem no WhatsApp"
                    >
                      <MessageCircle className="w-3.5 h-3.5 mr-1.5" />
                      WhatsApp
                    </Button>
                  )}
                  {client.phone && client.balance > 0 && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-amber-500/30 text-amber-400 hover:bg-amber-500/10 flex-1"
                      onClick={() => sendPixCharge(client.phone!, client.name, client.balance)}
                      title="Enviar cobrança PIX via WhatsApp"
                    >
                      <QrCode className="w-3.5 h-3.5 mr-1.5" />
                      Cobrar PIX
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    className="flex-1 hover:bg-destructive/20 hover:text-destructive hover:border-destructive/50"
                    onClick={() => {
                      setSelectedClient(client.id);
                      setTransactionType("purchase");
                    }}
                  >
                    <ArrowDownCircle className="w-4 h-4 mr-2" />
                    Devendo
                  </Button>
                  <Button
                    variant="outline"
                    className="flex-1 hover:bg-emerald-500/20 hover:text-emerald-400 hover:border-emerald-500/50"
                    onClick={() => {
                      setSelectedClient(client.id);
                      setTransactionType("payment");
                    }}
                  >
                    <ArrowUpCircle className="w-4 h-4 mr-2" />
                    Pagar
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-muted-foreground hover:text-primary hover:bg-primary/10"
                    title="Editar cliente"
                    onClick={() => {
                      setPersonType(client.cpf.replace(/[^0-9A-Z]/gi, "").length === 14 ? "cnpj" : "cpf");
                      setFormData({
                        name: client.name,
                        cpf: client.cpf,
                        phone: client.phone ?? "",
                        birthday: client.birthday ?? "",
                        initialPurchase: "",
                      });
                      setIsAddOpen(true);
                    }}
                  >
                    <Pencil className="w-4 h-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                    title="Excluir cliente"
                    onClick={() => {
                      if (confirm(`Excluir cliente ${client.name}? O histórico será perdido.`)) {
                        deleteClient.mutate({ id: client.id });
                      }
                    }}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
          {filteredClients?.length === 0 && (
            <div className="col-span-full py-12 text-center text-muted-foreground">
              Nenhum cliente encontrado.
            </div>
          )}
        </div>
      )}

      {/* Add / Update Client Modal */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent onClose={() => setIsAddOpen(false)}>
          <DialogHeader>
            <DialogTitle>
              <User className="w-5 h-5 inline mr-2 text-primary" />
              Adicionar / Atualizar Cliente
            </DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground -mt-2">
            Se o CPF ou CNPJ já existir, o cadastro será atualizado. Confira o tipo de pessoa antes de salvar.
          </p>
          <form onSubmit={handleCreate} className="space-y-4 mt-2">
            <label className="block text-sm">Tipo de cliente<select className="mt-2 w-full bg-zinc-900 rounded border border-white/10 p-2" value={personType} onChange={e => { setPersonType(e.target.value as "cpf" | "cnpj"); setFormData(f => ({ ...f, cpf: "", birthday: "" })); }}>
              <option value="cpf">Pessoa física — CPF</option><option value="cnpj">Pessoa jurídica — CNPJ</option>
            </select></label>
            <div className="space-y-2">
              <label className="text-sm font-medium text-white/80">{personType === "cpf" ? "Nome Completo" : "Razão social"}</label>
              <Input
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-white/80">{personType.toUpperCase()}</label>
              <Input
                required
                value={personType === "cpf" ? maskCPF(formData.cpf) : formData.cpf.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, "$1.$2.$3/$4-$5")}
                onChange={(e) => setFormData({ ...formData, cpf: e.target.value.toUpperCase().replace(personType === "cpf" ? /\D/g : /[^0-9A-Z]/g, "") })}
                maxLength={personType === "cpf" ? 14 : 18}
                placeholder={personType === "cpf" ? "000.000.000-00" : "00.000.000/0000-00"}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-white/80">Telefone</label>
              <Input
                required
                value={maskPhone(formData.phone)}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value.replace(/\D/g, "") })}
                maxLength={15}
                placeholder="(00) 00000-0000"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-white/80">
                Data de Aniversário <span className="text-muted-foreground">(opcional)</span>
              </label>
              <Input
                type="date"
                value={formData.birthday}
                onChange={(e) => setFormData({ ...formData, birthday: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-white/80">
                Valor da Compra <span className="text-muted-foreground">(opcional)</span>
              </label>
              <Input
                type="number"
                step="0.01"
                min="0"
                placeholder="R$ 0,00"
                value={formData.initialPurchase}
                onChange={(e) => setFormData({ ...formData, initialPurchase: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                Será adicionado ao saldo devedor do cliente.
              </p>
            </div>
            <Button type="submit" className="w-full mt-6" disabled={createClient.isPending}>
              {createClient.isPending ? "Salvando..." : "Salvar Cliente"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Transaction Modal */}
      <Dialog
        open={transactionType !== null}
        onOpenChange={(open) => !open && closeTransactionModal()}
      >
        <DialogContent onClose={closeTransactionModal}>
          <DialogHeader>
            <DialogTitle
              className={
                transactionType === "purchase" ? "text-destructive" : "text-emerald-400"
              }
            >
              {transactionType === "purchase"
                ? "Registrar Dívida (Devendo)"
                : "Registrar Pagamento"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleTransaction} className="space-y-4 mt-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-white/80">Valor (R$)</label>
              <Input
                required
                type="number"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="text-2xl h-14"
                autoFocus
              />
            </div>
            <Button
              type="submit"
              className={`w-full mt-6 h-14 text-lg ${
                transactionType === "purchase"
                  ? "bg-destructive hover:bg-destructive/90"
                  : "bg-emerald-500 hover:bg-emerald-600 text-white"
              }`}
              disabled={registerPurchase.isPending || registerPayment.isPending}
            >
              Confirmar
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* ====== MODAL DE DISPARO EM MASSA ====== */}
      <Dialog open={broadcastOpen} onOpenChange={(v) => { if (!v) { setBroadcastOpen(false); setBroadcastIdx(null); } }}>
        <DialogContent className="bg-zinc-900 border-white/10 max-w-lg max-h-[90vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="px-5 pt-5 pb-3 border-b border-white/5 shrink-0">
            <DialogTitle className="text-white flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-emerald-400" />
              Mensagem em Massa — WhatsApp
            </DialogTitle>
            <p className="text-xs text-muted-foreground mt-1">
              {clientsWithPhone.length} cliente{clientsWithPhone.length !== 1 ? "s" : ""} com telefone cadastrado
            </p>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 min-h-0">
            {/* Compose */}
            {broadcastIdx === null && (
              <>
                <div className="space-y-2">
                  <label className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Mensagem</label>
                  <textarea
                    rows={5}
                    value={broadcastMsg}
                    onChange={e => setBroadcastMsg(e.target.value)}
                    placeholder={"Ex: Olá {nome}! 🎉 Temos uma promoção especial para você hoje..."}
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/30 resize-none focus:outline-none focus:border-emerald-500/40"
                  />
                  <p className="text-xs text-white/30">
                    Use <span className="text-emerald-400 font-mono">{"{nome}"}</span> para personalizar com o nome de cada cliente.
                  </p>
                </div>

                {/* Preview list */}
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-2">Destinatários</p>
                  {clientsWithPhone.length === 0 ? (
                    <div className="py-8 text-center text-muted-foreground/50 text-sm border border-dashed border-white/10 rounded-xl">
                      Nenhum cliente com telefone cadastrado.
                    </div>
                  ) : (
                    <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
                      {clientsWithPhone.map((c: any) => (
                        <div key={c.id} className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-black/20 border border-white/5">
                          <div className="w-6 h-6 rounded-full bg-emerald-500/20 flex items-center justify-center shrink-0">
                            <MessageCircle className="w-3 h-3 text-emerald-400" />
                          </div>
                          <span className="text-sm text-white/80 flex-1 truncate">{c.name}</span>
                          <span className="text-xs text-muted-foreground font-mono">{maskPhone(c.phone)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl px-4 py-3 text-xs text-amber-300/80 leading-relaxed">
                  O WhatsApp vai abrir para cada cliente separadamente. Basta clicar em <strong>Enviar</strong> dentro do app para cada um.
                </div>
              </>
            )}

            {/* Sending flow */}
            {broadcastIdx !== null && (
              <div className="space-y-4">
                {/* Progress */}
                <div className="space-y-2">
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Progresso</span>
                    <span>{broadcastIdx} de {clientsWithPhone.length} enviados</span>
                  </div>
                  <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                      style={{ width: `${(broadcastIdx / clientsWithPhone.length) * 100}%` }}
                    />
                  </div>
                </div>

                {/* Sent list */}
                <div className="space-y-1 max-h-52 overflow-y-auto pr-1">
                  {clientsWithPhone.map((c: any, i: number) => (
                    <div key={c.id} className={cn(
                      "flex items-center gap-2.5 px-3 py-2 rounded-lg border transition-all",
                      i < broadcastIdx
                        ? "bg-emerald-500/10 border-emerald-500/20"
                        : i === broadcastIdx
                        ? "bg-primary/10 border-primary/30"
                        : "bg-black/20 border-white/5 opacity-40"
                    )}>
                      <div className={cn(
                        "w-6 h-6 rounded-full flex items-center justify-center shrink-0",
                        i < broadcastIdx ? "bg-emerald-500/30" : i === broadcastIdx ? "bg-primary/30" : "bg-white/5"
                      )}>
                        {i < broadcastIdx
                          ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          : i === broadcastIdx
                          ? <ChevronRight className="w-3.5 h-3.5 text-primary" />
                          : <MessageCircle className="w-3 h-3 text-muted-foreground" />}
                      </div>
                      <span className={cn("text-sm flex-1 truncate", i <= broadcastIdx ? "text-white/90" : "text-white/40")}>
                        {c.name}
                      </span>
                      <span className="text-xs text-muted-foreground font-mono">{maskPhone(c.phone)}</span>
                    </div>
                  ))}
                </div>

                {broadcastIdx >= clientsWithPhone.length && (
                  <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-4 py-3">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="text-sm text-emerald-300 font-medium">
                      Todos os {clientsWithPhone.length} clientes foram contactados!
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer actions */}
          <div className="px-5 pb-5 pt-3 border-t border-white/5 shrink-0 space-y-2">
            {broadcastIdx === null ? (
              <Button
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white h-12"
                disabled={!broadcastMsg.trim() || clientsWithPhone.length === 0}
                onClick={() => sendToClient(0)}
              >
                <Send className="w-4 h-4 mr-2" />
                Iniciar Envio ({clientsWithPhone.length} clientes)
              </Button>
            ) : broadcastIdx < clientsWithPhone.length ? (
              <Button
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white h-12"
                onClick={() => sendToClient(broadcastIdx)}
              >
                <ChevronRight className="w-4 h-4 mr-2" />
                Próximo: {clientsWithPhone[broadcastIdx]?.name}
              </Button>
            ) : (
              <Button
                className="w-full h-12"
                onClick={() => { setBroadcastOpen(false); setBroadcastIdx(null); }}
              >
                <CheckCircle2 className="w-4 h-4 mr-2" />
                Concluído
              </Button>
            )}
            <Button
              variant="ghost"
              className="w-full text-muted-foreground hover:text-white h-9 text-sm"
              onClick={() => { setBroadcastOpen(false); setBroadcastIdx(null); }}
            >
              <X className="w-3.5 h-3.5 mr-1.5" />
              {broadcastIdx !== null && broadcastIdx > 0 ? "Parar envio" : "Cancelar"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
