import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Coins, Wallet, Store, ShoppingBag, Settings2, Plus, Pencil, Trash2,
  ArrowUpRight, ArrowDownRight, Search, Package, ShieldCheck, Gift, Sparkles, Check,
} from "lucide-react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency, cn } from "@/lib/utils";
import { useListProducts, getListProductsQueryKey } from "@workspace/api-client-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

interface YukiCoinPackage {
  id: string;
  name: string;
  coins: number;
  price: number;
  bonusCoins?: number;
}

interface WalletRow {
  clientId: number;
  clientName: string;
  phone: string | null;
  balance: number;
  totalEarned: number;
  totalSpent: number;
  updatedAt: string | null;
}

interface CoinTx {
  id: number;
  clientId: number;
  clientName?: string;
  type: string;
  amount: number;
  balanceAfter: number;
  description: string;
  saleId: number | null;
  storeItemId: number | null;
  createdAt: string;
}

interface StoreItem {
  id: number;
  name: string;
  description: string | null;
  coinCost: number;
  productId: number | null;
  productName: string | null;
  productStock: number | null;
  imageUrl: string | null;
  stockLimit: number | null;
  redeemedCount: number;
  remainingStock: number | null;
  active: boolean;
}

interface OverviewData {
  isAdmin: boolean;
  isPlatformOwner?: boolean;
  userWallet?: {
    balance: number;
    totalEarned: number;
    totalSpent: number;
  };
  userTransactions?: Array<{
    id: number;
    type: string;
    amount: number;
    balanceAfter: number;
    description: string;
    storeItemId: number | null;
    missionKey: string | null;
    createdAt: string;
  }>;
  settings: {
    enabled: boolean;
    coinsPerReal: number;
    minSaleValue: number;
    packages: YukiCoinPackage[];
  };
  summary: {
    totalCirculating: number;
    totalEarned: number;
    totalSpent: number;
    activeWallets: number;
    storeItemsCount: number;
  };
  wallets: WalletRow[];
  transactions: CoinTx[];
  storeItems: StoreItem[];
}

const TX_TYPE_LABELS: Record<string, string> = {
  cashback: "Cashback de Venda",
  purchase: "Compra de Pacote",
  redeem: "Resgate na Loja",
  bonus: "Bonificação",
  adjustment: "Ajuste Manual",
  reversal: "Estorno",
};

const emptyStoreForm = {
  name: "",
  description: "",
  coinCost: "100",
  productId: "",
  stockLimit: "",
  active: true,
};

export default function YukiCoin() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: products = [] } = useListProducts();

  const [tab, setTab] = useState<"loja" | "carteiras" | "pacotes" | "regras">("loja");
  const [search, setSearch] = useState("");
  const [selectedClientId, setSelectedClientId] = useState<number | null>(null);

  // Store item admin dialog
  const [storeDialogOpen, setStoreDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<StoreItem | null>(null);
  const [storeForm, setStoreForm] = useState(emptyStoreForm);

  // Redeem dialog
  const [redeemItem, setRedeemItem] = useState<StoreItem | null>(null);
  const [redeemSource, setRedeemSource] = useState<"user" | "client">("user");
  const [redeemClientId, setRedeemClientId] = useState("");
  const [redeemQty, setRedeemQty] = useState("1");

  // Adjust/bonus dialog
  const [adjustClient, setAdjustClient] = useState<WalletRow | null>(null);
  const [adjustAmount, setAdjustAmount] = useState("");
  const [adjustDesc, setAdjustDesc] = useState("");

  // Buy package state
  const [buyClientId, setBuyClientId] = useState("");
  const [buyPayMethod, setBuyPayMethod] = useState("pix");

  // Settings form state
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [enabledDraft, setEnabledDraft] = useState(true);
  const [coinsPerRealDraft, setCoinsPerRealDraft] = useState("1");
  const [minSaleDraft, setMinSaleDraft] = useState("10");
  const [packagesDraft, setPackagesDraft] = useState<YukiCoinPackage[]>([]);

  const [busy, setBusy] = useState(false);

  const { data, isLoading } = useQuery<OverviewData>({
    queryKey: ["yuki-coin-overview"],
    queryFn: async () => {
      const r = await fetch(`${BASE}/api/yuki-coin/overview`, { credentials: "include" });
      if (!r.ok) throw new Error("Erro ao carregar Yuki Coin");
      const json: OverviewData = await r.json();
      if (!settingsDirty) {
        setEnabledDraft(json.settings.enabled);
        setCoinsPerRealDraft(String(json.settings.coinsPerReal));
        setMinSaleDraft(String(json.settings.minSaleValue));
        setPackagesDraft(json.settings.packages);
      }
      return json;
    },
  });

  const { data: walletDetail } = useQuery<{
    clientId: number;
    clientName: string;
    balance: number;
    totalEarned: number;
    totalSpent: number;
    transactions: CoinTx[];
  }>({
    queryKey: ["yuki-coin-wallet", selectedClientId],
    queryFn: async () => {
      const r = await fetch(`${BASE}/api/yuki-coin/wallets/${selectedClientId}`, { credentials: "include" });
      if (!r.ok) throw new Error("Erro ao carregar extrato");
      return r.json();
    },
    enabled: Boolean(selectedClientId),
  });

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["yuki-coin-overview"] }),
      queryClient.invalidateQueries({ queryKey: ["yuki-coin-me"] }),
      queryClient.invalidateQueries({ queryKey: ["yuki-coin-wallet"] }),
      queryClient.refetchQueries({ queryKey: getListProductsQueryKey() }),
    ]);
  };

  const isOwner = Boolean(data?.isPlatformOwner ?? data?.isAdmin);

  const filteredWallets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.wallets ?? []).filter((w) =>
      !q || w.clientName.toLowerCase().includes(q) || (w.phone || "").includes(q)
    );
  }, [data?.wallets, search]);

  async function handleSaveStoreItem(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const url = editingItem ? `${BASE}/api/yuki-coin/store/${editingItem.id}` : `${BASE}/api/yuki-coin/store`;
      const method = editingItem ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: storeForm.name,
          description: storeForm.description || null,
          coinCost: Number(storeForm.coinCost),
          productId: storeForm.productId ? Number(storeForm.productId) : null,
          stockLimit: storeForm.stockLimit ? Number(storeForm.stockLimit) : null,
          active: storeForm.active,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: json.error || "Erro ao salvar item", variant: "destructive" });
        return;
      }
      await refreshAll();
      setStoreDialogOpen(false);
      setEditingItem(null);
      setStoreForm(emptyStoreForm);
      toast({ title: editingItem ? "Item atualizado na Loja Yuki Coin!" : "Item cadastrado na Loja Exclusiva!" });
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteStoreItem(id: number) {
    const res = await fetch(`${BASE}/api/yuki-coin/store/${id}`, {
      method: "DELETE",
      credentials: "include",
    });
    if (res.ok) {
      await refreshAll();
      toast({ title: "Item removido da Loja Yuki Coin." });
    }
  }

  async function handleRedeem(e: React.FormEvent) {
    e.preventDefault();
    if (!redeemItem) return;
    if (redeemSource === "client" && !redeemClientId) return;
    setBusy(true);
    try {
      const endpoint = redeemSource === "user"
        ? `${BASE}/api/yuki-coin/store/${redeemItem.id}/redeem-user`
        : `${BASE}/api/yuki-coin/store/${redeemItem.id}/redeem`;
      const payload = redeemSource === "user"
        ? { quantity: Math.max(1, parseInt(redeemQty || "1", 10)) }
        : {
            clientId: Number(redeemClientId),
            quantity: Math.max(1, parseInt(redeemQty || "1", 10)),
          };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: json.error || "Erro ao resgatar item", variant: "destructive" });
        return;
      }
      await refreshAll();
      setRedeemItem(null);
      setRedeemClientId("");
      setRedeemQty("1");
      toast({
        title: `Resgate concluído! Comprovante ${json.voucherCode}`,
        description: `${json.totalCost} YC debitados${json.stockDeducted ? " e estoque atualizado automaticamente" : ""}.`,
      });
    } finally {
      setBusy(false);
    }
  }

  async function handlePurchasePackage(pkg: YukiCoinPackage) {
    if (!buyClientId) {
      toast({ title: "Selecione o cliente que está comprando o pacote.", variant: "destructive" });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`${BASE}/api/yuki-coin/purchase`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          clientId: Number(buyClientId),
          packageId: pkg.id,
          paymentMethod: buyPayMethod,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: json.error || "Erro ao comprar pacote", variant: "destructive" });
        return;
      }
      await refreshAll();
      toast({
        title: `${json.coinsCredited} Yuki Coins creditadas!`,
        description: `Venda de ${pkg.name} (${formatCurrency(pkg.price)}) registrada no Fluxo de Caixa.`,
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleAdjustBalance(e: React.FormEvent) {
    e.preventDefault();
    if (!adjustClient) return;
    setBusy(true);
    try {
      const res = await fetch(`${BASE}/api/yuki-coin/adjust`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          clientId: adjustClient.clientId,
          amount: Number(adjustAmount),
          description: adjustDesc,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: json.error || "Erro ao ajustar saldo", variant: "destructive" });
        return;
      }
      await refreshAll();
      setAdjustClient(null);
      setAdjustAmount("");
      setAdjustDesc("");
      toast({ title: "Saldo de Yuki Coin atualizado!" });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch(`${BASE}/api/yuki-coin/settings`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          enabled: enabledDraft,
          coinsPerReal: Number(coinsPerRealDraft),
          minSaleValue: Number(minSaleDraft),
          packages: packagesDraft,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: json.error || "Erro ao salvar regras", variant: "destructive" });
        return;
      }
      setSettingsDirty(false);
      await refreshAll();
      toast({ title: "Regras do ecossistema Yuki Coin salvas!" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <DashboardLayout>
      <div className="space-y-6 pb-20">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
              <Coins className="w-8 h-8 text-amber-400" />
              Ecossistema Yuki Coin
            </h1>
            <p className="text-muted-foreground mt-1 text-sm">
              Carteiras de clientes, cashback automático em vendas, compra de pacotes e Loja Exclusiva do Dono.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-1.5 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-300">
              <Coins className="w-3.5 h-3.5 text-amber-400" />
              Seu Saldo: {(data?.userWallet?.balance ?? 0).toLocaleString("pt-BR")} YC
            </span>
            {isOwner ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-violet-500/15 border border-violet-500/30 text-violet-200">
                <ShieldCheck className="w-3.5 h-3.5 text-violet-400" />
                Dono / Administrador
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-muted-foreground">
                <Store className="w-3.5 h-3.5 text-amber-300" />
                Vitrine Oficial (Resgate)
              </span>
            )}
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card className="bg-amber-500/10 border-amber-500/20">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Moedas em circulação</p>
              <p className="text-2xl font-display font-bold text-amber-400 mt-1">
                {(data?.summary.totalCirculating ?? 0).toLocaleString("pt-BR")} YC
              </p>
            </CardContent>
          </Card>
          <Card className="bg-emerald-500/10 border-emerald-500/20">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Total gerado / comprado</p>
              <p className="text-2xl font-display font-bold text-emerald-400 mt-1">
                {(data?.summary.totalEarned ?? 0).toLocaleString("pt-BR")} YC
              </p>
            </CardContent>
          </Card>
          <Card className="bg-violet-500/10 border-violet-500/20">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Total resgatado</p>
              <p className="text-2xl font-display font-bold text-violet-300 mt-1">
                {(data?.summary.totalSpent ?? 0).toLocaleString("pt-BR")} YC
              </p>
            </CardContent>
          </Card>
          <Card className="bg-white/5 border-white/10">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Itens na Loja do Dono</p>
              <p className="text-2xl font-display font-bold text-white mt-1">
                {data?.summary.storeItemsCount ?? 0}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2">
          {([
            { id: "loja", label: "Loja Yuki Coin", icon: Store },
            { id: "carteiras", label: "Carteiras & Extrato", icon: Wallet },
            { id: "pacotes", label: "Comprar Pacotes", icon: ShoppingBag },
            { id: "regras", label: "Regras de Cashback", icon: Settings2 },
          ] as const).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                "flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border transition-all",
                tab === t.id
                  ? "bg-violet-600/25 border-violet-500/50 text-white"
                  : "bg-black/25 border-white/10 text-muted-foreground hover:text-white"
              )}
            >
              <t.icon className="w-4 h-4" />
              {t.label}
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="py-12 text-center text-muted-foreground">Carregando ecossistema Yuki Coin...</div>
        ) : null}

        {/* TAB 1: CARTEIRAS & EXTRATO */}
        {!isLoading && tab === "carteiras" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar cliente por nome ou telefone..."
                  className="pl-9 bg-black/30 border-white/10"
                />
              </div>

              <div className="space-y-2">
                {filteredWallets.map((w) => (
                  <Card
                    key={w.clientId}
                    onClick={() => setSelectedClientId(w.clientId)}
                    className={cn(
                      "cursor-pointer transition-all bg-card/60 border-white/5 hover:border-violet-500/30",
                      selectedClientId === w.clientId && "border-violet-500/60 bg-violet-500/10"
                    )}
                  >
                    <CardContent className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">{w.clientName}</p>
                        <p className="text-xs text-muted-foreground">
                          Ganhos: {w.totalEarned} YC · Resgates: {w.totalSpent} YC
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <p className="text-lg font-display font-bold text-amber-400">{w.balance.toLocaleString("pt-BR")} YC</p>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs border-white/15"
                          onClick={(e) => {
                            e.stopPropagation();
                            setAdjustClient(w);
                            setAdjustAmount("");
                            setAdjustDesc("");
                          }}
                        >
                          Bônus / Ajuste
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
                {filteredWallets.length === 0 && (
                  <div className="py-10 text-center text-muted-foreground text-sm">
                    Nenhum cliente cadastrado. Cadastre clientes para acompanhar carteiras de Yuki Coin.
                  </div>
                )}
              </div>
            </div>

            {/* Extrato lateral */}
            <Card className="bg-black/30 border-white/10 h-fit">
              <CardContent className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">
                    {walletDetail ? `Extrato: ${walletDetail.clientName}` : "Últimas movimentações"}
                  </h3>
                  {selectedClientId && (
                    <button onClick={() => setSelectedClientId(null)} className="text-xs text-violet-300 hover:underline">
                      Ver geral
                    </button>
                  )}
                </div>

                <div className="space-y-2 max-h-[480px] overflow-y-auto pr-1">
                  {(walletDetail ? walletDetail.transactions : data?.transactions ?? []).map((tx) => {
                    const isCredit = tx.amount >= 0;
                    return (
                      <div key={tx.id} className="p-2.5 rounded-xl bg-white/5 border border-white/5 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white flex items-center gap-1">
                            {isCredit ? <ArrowUpRight className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> : <ArrowDownRight className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                            <span className="truncate">{TX_TYPE_LABELS[tx.type] || tx.type}</span>
                          </p>
                          {!walletDetail && tx.clientName && (
                            <p className="text-[11px] text-violet-300 truncate">{tx.clientName}</p>
                          )}
                          <p className="text-[11px] text-muted-foreground mt-0.5">{tx.description}</p>
                          <p className="text-[10px] text-muted-foreground/70 mt-0.5">
                            {new Date(tx.createdAt).toLocaleString("pt-BR")} · Saldo: {tx.balanceAfter} YC
                          </p>
                        </div>
                        <span className={cn("text-xs font-bold shrink-0", isCredit ? "text-emerald-400" : "text-rose-400")}>
                          {isCredit ? `+${tx.amount}` : tx.amount} YC
                        </span>
                      </div>
                    );
                  })}
                  {(walletDetail ? walletDetail.transactions : data?.transactions ?? []).length === 0 && (
                    <p className="text-xs text-muted-foreground py-6 text-center">Nenhuma movimentação registrada ainda.</p>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* TAB 2: LOJA EXCLUSIVA DO DONO */}
        {!isLoading && tab === "loja" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Store className="w-5 h-5 text-violet-400" /> Loja Yuki Coin
                </h2>
                <p className="text-xs text-muted-foreground">
                  {isOwner
                    ? "Você é o Dono/Administrador: apenas você pode cadastrar, editar, ativar ou remover produtos da Loja Yuki Coin."
                    : "Produtos exclusivos liberados pelo Dono do sistema. Use seu saldo de Yuki Coins para resgatar."}
                </p>
              </div>
              {isOwner && (
                <Button
                  className="bg-violet-600 hover:bg-violet-500"
                  onClick={() => {
                    setEditingItem(null);
                    setStoreForm(emptyStoreForm);
                    setStoreDialogOpen(true);
                  }}
                >
                  <Plus className="w-4 h-4 mr-1.5" /> Novo Item na Loja
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {(data?.storeItems ?? []).map((item) => (
                <Card key={item.id} className={cn("bg-card/60 border-white/10", !item.active && "opacity-60")}>
                  <CardContent className="p-5 flex flex-col justify-between h-full gap-4">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-base font-bold text-white">{item.name}</h3>
                        <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 shrink-0">
                          {item.coinCost} YC
                        </span>
                      </div>
                      {item.description && (
                        <p className="text-xs text-muted-foreground leading-relaxed">{item.description}</p>
                      )}
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {item.productId ? (
                          <span className="text-[11px] px-2 py-0.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 flex items-center gap-1">
                            <Package className="w-3 h-3" />
                            Estoque vinculado: {item.productStock ?? 0} un.
                          </span>
                        ) : (
                          <span className="text-[11px] px-2 py-0.5 rounded-lg bg-white/5 border border-white/10 text-muted-foreground flex items-center gap-1">
                            <Gift className="w-3 h-3" />
                            Brinde / Benefício {item.remainingStock !== null ? `(restam ${item.remainingStock})` : "(ilimitado)"}
                          </span>
                        )}
                        <span className="text-[11px] px-2 py-0.5 rounded-lg bg-white/5 text-muted-foreground">
                          {item.redeemedCount} resgate(s)
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-white/5">
                      <Button
                        size="sm"
                        className="flex-1 bg-amber-500 hover:bg-amber-600 text-black font-bold text-xs"
                        disabled={!item.active || (item.remainingStock !== null && item.remainingStock <= 0)}
                        onClick={() => {
                          setRedeemItem(item);
                          setRedeemSource("user");
                          setRedeemClientId("");
                          setRedeemQty("1");
                        }}
                      >
                        <Sparkles className="w-3.5 h-3.5 mr-1" /> Resgatar
                      </Button>
                      {isOwner && (
                        <>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-muted-foreground hover:text-white"
                            onClick={() => {
                              setEditingItem(item);
                              setStoreForm({
                                name: item.name,
                                description: item.description || "",
                                coinCost: String(item.coinCost),
                                productId: item.productId ? String(item.productId) : "",
                                stockLimit: item.stockLimit ? String(item.stockLimit) : "",
                                active: item.active,
                              });
                              setStoreDialogOpen(true);
                            }}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-muted-foreground hover:text-red-400"
                            onClick={() => handleDeleteStoreItem(item.id)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
              {(data?.storeItems ?? []).length === 0 && (
                <div className="col-span-full py-12 text-center text-muted-foreground">
                  <Store className="w-10 h-10 mx-auto mb-2 opacity-20" />
                  <p className="text-sm">Nenhum item cadastrado na Loja Exclusiva do Dono ainda.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: COMPRAR PACOTES */}
        {!isLoading && tab === "pacotes" && (
          <div className="space-y-4">
            <Card className="bg-black/30 border-white/10">
              <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Cliente comprador *</label>
                  <select
                    value={buyClientId}
                    onChange={(e) => setBuyClientId(e.target.value)}
                    className="w-full bg-black/40 border border-white/15 rounded-lg px-3 py-2 text-sm text-white"
                  >
                    <option value="">Selecione o cliente...</option>
                    {(data?.wallets ?? []).map((w) => (
                      <option key={w.clientId} value={w.clientId}>
                        {w.clientName} (Saldo atual: {w.balance} YC)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Forma de pagamento (entra no caixa)</label>
                  <select
                    value={buyPayMethod}
                    onChange={(e) => setBuyPayMethod(e.target.value)}
                    className="w-full bg-black/40 border border-white/15 rounded-lg px-3 py-2 text-sm text-white"
                  >
                    <option value="pix">PIX</option>
                    <option value="dinheiro">Dinheiro</option>
                    <option value="credito">Cartão de Crédito</option>
                    <option value="debito">Cartão de Débito</option>
                  </select>
                </div>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(data?.settings.packages ?? []).map((pkg) => (
                <Card key={pkg.id} className="bg-card/60 border-amber-500/25">
                  <CardContent className="p-5 flex flex-col justify-between h-full gap-4">
                    <div>
                      <p className="text-xs font-semibold text-amber-300 uppercase tracking-wider">{pkg.name}</p>
                      <p className="text-3xl font-display font-bold text-white mt-2">
                        {pkg.coins.toLocaleString("pt-BR")} YC
                      </p>
                      {pkg.bonusCoins ? (
                        <p className="text-xs font-semibold text-emerald-400 mt-1">
                          + {pkg.bonusCoins} YC de bônus inclusos
                        </p>
                      ) : null}
                      <p className="text-xl font-bold text-amber-400 mt-3">{formatCurrency(pkg.price)}</p>
                    </div>
                    <Button
                      className="w-full bg-amber-500 hover:bg-amber-600 text-black font-bold"
                      disabled={busy || !buyClientId}
                      onClick={() => handlePurchasePackage(pkg)}
                    >
                      <ShoppingBag className="w-4 h-4 mr-1.5" /> Vender Pacote
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: REGRAS DE CASHBACK */}
        {!isLoading && tab === "regras" && (
          <Card className="bg-card/60 border-white/10 max-w-2xl">
            <CardContent className="p-6">
              <form onSubmit={handleSaveSettings} className="space-y-5">
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
                  <div>
                    <h3 className="text-base font-bold text-white">Cashback Automático nas Vendas</h3>
                    <p className="text-xs text-muted-foreground">
                      Toda venda com cliente identificado gera Yuki Coins automaticamente no fechamento do PDV.
                    </p>
                  </div>
                  <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enabledDraft}
                      onChange={(e) => { setEnabledDraft(e.target.checked); setSettingsDirty(true); }}
                    />
                    {enabledDraft ? "Ativo" : "Pausado"}
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-muted-foreground block mb-1">Yuki Coins por R$ 1,00 gasto</label>
                    <Input
                      type="number"
                      step="0.1"
                      min="0"
                      value={coinsPerRealDraft}
                      onChange={(e) => { setCoinsPerRealDraft(e.target.value); setSettingsDirty(true); }}
                      className="bg-black/30 border-white/10"
                    />
                    <p className="text-[11px] text-muted-foreground mt-1">Ex: 1.0 = compra de R$ 50 gera 50 YC.</p>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground block mb-1">Valor mínimo da venda (R$)</label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={minSaleDraft}
                      onChange={(e) => { setMinSaleDraft(e.target.value); setSettingsDirty(true); }}
                      className="bg-black/30 border-white/10"
                    />
                  </div>
                </div>

                <Button type="submit" className="bg-violet-600 hover:bg-violet-500 font-bold" disabled={busy}>
                  <Check className="w-4 h-4 mr-1.5" /> Salvar Regras
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Modal: Cadastrar/Editar Item da Loja Exclusiva */}
      <Dialog open={storeDialogOpen} onOpenChange={setStoreDialogOpen}>
        <DialogContent className="bg-card border-white/10 text-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingItem ? "Editar Item da Loja Yuki Coin" : "Novo Item na Loja Exclusiva do Dono"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveStoreItem} className="space-y-3 mt-2">
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Nome do item *</label>
              <Input
                required
                value={storeForm.name}
                onChange={(e) => setStoreForm({ ...storeForm, name: e.target.value })}
                placeholder="Ex: Camiseta Exclusiva ou Troca de Óleo"
                className="bg-black/30 border-white/10"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Descrição</label>
              <Input
                value={storeForm.description}
                onChange={(e) => setStoreForm({ ...storeForm, description: e.target.value })}
                placeholder="Detalhes da recompensa ou produto"
                className="bg-black/30 border-white/10"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground block mb-1">Custo em Yuki Coins *</label>
                <Input
                  type="number"
                  min="1"
                  required
                  value={storeForm.coinCost}
                  onChange={(e) => setStoreForm({ ...storeForm, coinCost: e.target.value })}
                  className="bg-black/30 border-white/10"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground block mb-1">Limite de resgates (opc.)</label>
                <Input
                  type="number"
                  min="1"
                  value={storeForm.stockLimit}
                  onChange={(e) => setStoreForm({ ...storeForm, stockLimit: e.target.value })}
                  placeholder="Ilimitado"
                  className="bg-black/30 border-white/10"
                />
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Vincular a produto do estoque (opcional)</label>
              <select
                value={storeForm.productId}
                onChange={(e) => {
                  const pid = e.target.value;
                  const found = (products as any[]).find((p) => String(p.id) === pid);
                  setStoreForm({
                    ...storeForm,
                    productId: pid,
                    name: !storeForm.name && found ? found.name : storeForm.name,
                  });
                }}
                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
              >
                <option value="">Sem vínculo (brinde/cupom)</option>
                {(products as any[]).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (Est: {p.stock})
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-muted-foreground mt-1">
                Quando vinculado, cada resgate dá baixa automática no estoque real do produto.
              </p>
            </div>
            <Button type="submit" className="w-full bg-violet-600 hover:bg-violet-500 font-bold" disabled={busy}>
              {busy ? "Salvando..." : editingItem ? "Salvar Alterações" : "Publicar na Loja"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Resgatar item */}
      <Dialog open={!!redeemItem} onOpenChange={(v) => { if (!v) setRedeemItem(null); }}>
        <DialogContent className="bg-card border-white/10 text-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Resgatar: {redeemItem?.name}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleRedeem} className="space-y-4 mt-2">
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200 flex items-center justify-between gap-2">
              <span>
                Custo unitário: <strong>{redeemItem?.coinCost} YC</strong>
              </span>
              <span className="font-bold text-amber-300">
                Seu saldo: {(data?.userWallet?.balance ?? 0).toLocaleString("pt-BR")} YC
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 bg-black/35 p-1 rounded-xl border border-white/10">
              <button
                type="button"
                onClick={() => setRedeemSource("user")}
                className={cn(
                  "py-2 rounded-lg text-xs font-semibold transition-all",
                  redeemSource === "user"
                    ? "bg-amber-500/20 text-amber-200 border border-amber-500/40"
                    : "text-muted-foreground hover:text-white",
                )}
              >
                Meu Saldo ({data?.userWallet?.balance ?? 0} YC)
              </button>
              <button
                type="button"
                onClick={() => setRedeemSource("client")}
                className={cn(
                  "py-2 rounded-lg text-xs font-semibold transition-all",
                  redeemSource === "client"
                    ? "bg-violet-500/20 text-violet-200 border border-violet-500/40"
                    : "text-muted-foreground hover:text-white",
                )}
              >
                Carteira de Cliente
              </button>
            </div>

            {redeemSource === "client" && (
              <div>
                <label className="text-xs text-muted-foreground block mb-1">Cliente *</label>
                <select
                  required
                  value={redeemClientId}
                  onChange={(e) => setRedeemClientId(e.target.value)}
                  className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
                >
                  <option value="">Selecione o cliente...</option>
                  {(data?.wallets ?? []).map((w) => (
                    <option key={w.clientId} value={w.clientId}>
                      {w.clientName} — Saldo: {w.balance} YC
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="text-xs text-muted-foreground block mb-1">Quantidade</label>
              <Input
                type="number"
                min="1"
                value={redeemQty}
                onChange={(e) => setRedeemQty(e.target.value)}
                className="bg-black/30 border-white/10"
              />
            </div>
            <Button
              type="submit"
              className="w-full bg-amber-500 hover:bg-amber-600 text-black font-bold"
              disabled={busy || (redeemSource === "client" && !redeemClientId)}
            >
              {busy ? "Processando..." : `Confirmar Resgate (${(redeemItem?.coinCost || 0) * Math.max(1, parseInt(redeemQty || "1", 10))} YC)`}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Bônus / Ajuste manual */}
      <Dialog open={!!adjustClient} onOpenChange={(v) => { if (!v) setAdjustClient(null); }}>
        <DialogContent className="bg-card border-white/10 text-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Ajustar Saldo — {adjustClient?.clientName}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAdjustBalance} className="space-y-3 mt-2">
            <p className="text-xs text-muted-foreground">
              Saldo atual: <strong className="text-amber-400">{adjustClient?.balance ?? 0} YC</strong>. Use valor positivo para bonificar ou negativo para debitar.
            </p>
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Quantidade de Yuki Coins *</label>
              <Input
                type="number"
                required
                placeholder="Ex: 50 ou -20"
                value={adjustAmount}
                onChange={(e) => setAdjustAmount(e.target.value)}
                className="bg-black/30 border-white/10"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Motivo / Descrição</label>
              <Input
                placeholder="Ex: Bônus de aniversário ou campanha"
                value={adjustDesc}
                onChange={(e) => setAdjustDesc(e.target.value)}
                className="bg-black/30 border-white/10"
              />
            </div>
            <Button type="submit" className="w-full bg-violet-600 hover:bg-violet-500 font-bold" disabled={busy || !adjustAmount}>
              {busy ? "Salvando..." : "Confirmar Lançamento"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
