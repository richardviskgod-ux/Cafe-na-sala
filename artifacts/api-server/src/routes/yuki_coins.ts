import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import {
  db,
  usersTable,
  profileTable,
  clientsTable,
  productsTable,
  salesTable,
  shiftsTable,
  serviceOrdersTable,
  nfeImportsTable,
  stockMovementsTable,
  cashFlowTable,
  auditLogsTable,
  traceMembershipsTable,
  yukiCoinSettingsTable,
  yukiCoinWalletsTable,
  yukiCoinTransactionsTable,
  yukiCoinStoreItemsTable,
  yukiCoinUserWalletsTable,
  yukiCoinUserMissionsTable,
  yukiCoinUserTransactionsTable,
  DEFAULT_YUKI_COIN_PACKAGES,
  type YukiCoinPackage,
} from "@workspace/db";
import { and, asc, desc, eq, gte, sql } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";

const router: IRouter = Router();

// ── Identificação do Dono/Administrador da Plataforma (Loja Exclusiva do Dono) ──
let cachedFounderUserId: string | null = null;
async function getPlatformOwnerUserId(): Promise<string | null> {
  if (process.env.YUKI_OWNER_USER_ID?.trim()) {
    return process.env.YUKI_OWNER_USER_ID.trim();
  }
  if (cachedFounderUserId) return cachedFounderUserId;
  const [founder] = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .orderBy(asc(usersTable.createdAt))
    .limit(1);
  if (founder?.id) {
    cachedFounderUserId = founder.id;
  }
  return cachedFounderUserId;
}

async function isPlatformOwnerUser(user: { id: string; email?: string | null }): Promise<boolean> {
  const envEmail = process.env.YUKI_OWNER_EMAIL?.trim().toLowerCase();
  if (envEmail && user.email && user.email.toLowerCase() === envEmail) {
    return true;
  }
  const ownerId = await getPlatformOwnerUserId();
  return Boolean(ownerId && user.id === ownerId);
}

async function requirePlatformOwner(req: Request, res: Response, next: NextFunction) {
  const isOwner = await isPlatformOwnerUser(req.dbUser);
  if (!isOwner) {
    res.status(403).json({
      error: "Acesso restrito: apenas o Dono/Administrador do sistema pode cadastrar, editar ou liberar produtos na Loja Yuki Coin.",
    });
    return;
  }
  next();
}

// Apenas o administrador/dono da conta pode gerenciar regras locais do Yuki Coin.
async function requireStoreAdmin(req: Request, res: Response, next: NextFunction) {
  const [membership] = await db
    .select()
    .from(traceMembershipsTable)
    .where(and(
      eq(traceMembershipsTable.userId, req.dbUser.id),
      eq(traceMembershipsTable.memberId, req.dbUser.id),
    ))
    .limit(1);

  if (membership && membership.role !== "owner" && membership.role !== "admin") {
    res.status(403).json({ error: "Apenas o administrador (dono) pode gerenciar regras do Yuki Coin." });
    return;
  }
  next();
}

// ── Definição de Missões Reais do Usuário (recompensam em Yuki Coins pessoais) ──
interface MissionDef {
  key: string;
  title: string;
  description: string;
  icon: string;
  rewardCoins: number;
  target: number;
}

const USER_MISSIONS: MissionDef[] = [
  {
    key: "complete_profile",
    title: "Personalizar seu Perfil",
    description: "Defina seu nome de exibição no perfil para começar com tudo.",
    icon: "user",
    rewardCoins: 30,
    target: 1,
  },
  {
    key: "first_products",
    title: "Montar o Estoque Inicial",
    description: "Cadastre pelo menos 3 produtos no seu catálogo.",
    icon: "package",
    rewardCoins: 40,
    target: 3,
  },
  {
    key: "first_clients",
    title: "Construir sua Base de Clientes",
    description: "Cadastre pelo menos 3 clientes no sistema.",
    icon: "users",
    rewardCoins: 40,
    target: 3,
  },
  {
    key: "first_sale",
    title: "Primeira Venda no Caixa",
    description: "Finalize sua primeira venda registrada no PDV ou Vendas.",
    icon: "shopping",
    rewardCoins: 50,
    target: 1,
  },
  {
    key: "five_sales",
    title: "Ritmo de Vendas",
    description: "Alcance 5 vendas registradas no sistema.",
    icon: "trophy",
    rewardCoins: 100,
    target: 5,
  },
  {
    key: "close_shift",
    title: "Caixa Fechado Certinho",
    description: "Conclua o fechamento de pelo menos 1 turno de caixa.",
    icon: "receipt",
    rewardCoins: 60,
    target: 1,
  },
  {
    key: "use_os_or_nfe",
    title: "Operação Profissional (OS ou NF-e)",
    description: "Abra uma Ordem de Serviço ou importe um XML de NF-e.",
    icon: "wrench",
    rewardCoins: 80,
    target: 1,
  },
];

async function computeUserMissions(userId: string) {
  const [
    [profile],
    [productsCount],
    [clientsCount],
    [salesCount],
    [closedShiftsCount],
    [osCount],
    [nfeCount],
    claimedRows,
  ] = await Promise.all([
    db.select().from(profileTable).where(eq(profileTable.userId, userId)).limit(1),
    db.select({ count: sql<number>`count(*)::int` }).from(productsTable).where(eq(productsTable.userId, userId)),
    db.select({ count: sql<number>`count(*)::int` }).from(clientsTable).where(eq(clientsTable.userId, userId)),
    db.select({ count: sql<number>`count(*)::int` }).from(salesTable).where(eq(salesTable.userId, userId)),
    db.select({ count: sql<number>`count(*)::int` })
      .from(shiftsTable)
      .where(and(eq(shiftsTable.userId, userId), eq(shiftsTable.status, "closed"))),
    db.select({ count: sql<number>`count(*)::int` }).from(serviceOrdersTable).where(eq(serviceOrdersTable.userId, userId)),
    db.select({ count: sql<number>`count(*)::int` }).from(nfeImportsTable).where(eq(nfeImportsTable.userId, userId)),
    db.select().from(yukiCoinUserMissionsTable).where(eq(yukiCoinUserMissionsTable.userId, userId)),
  ]);

  const claimedMap = new Map(claimedRows.map((r) => [r.missionKey, r]));
  const progressByKey: Record<string, number> = {
    complete_profile: profile?.displayName && profile.displayName.trim().length > 0 ? 1 : 0,
    first_products: Number(productsCount?.count ?? 0),
    first_clients: Number(clientsCount?.count ?? 0),
    first_sale: Number(salesCount?.count ?? 0),
    five_sales: Number(salesCount?.count ?? 0),
    close_shift: Number(closedShiftsCount?.count ?? 0),
    use_os_or_nfe: Number(osCount?.count ?? 0) + Number(nfeCount?.count ?? 0),
  };

  return USER_MISSIONS.map((m) => {
    const rawCurrent = progressByKey[m.key] ?? 0;
    const current = Math.min(m.target, rawCurrent);
    const completed = rawCurrent >= m.target;
    const claimedRow = claimedMap.get(m.key);
    return {
      ...m,
      current,
      completed,
      claimed: Boolean(claimedRow),
      claimedAt: claimedRow?.claimedAt?.toISOString() ?? null,
    };
  });
}

async function getOrCreateUserWallet(userId: string) {
  const [existing] = await db
    .select()
    .from(yukiCoinUserWalletsTable)
    .where(eq(yukiCoinUserWalletsTable.userId, userId))
    .limit(1);
  if (existing) return existing;

  const [created] = await db
    .insert(yukiCoinUserWalletsTable)
    .values({ userId, balance: 0, totalEarned: 0, totalSpent: 0 })
    .onConflictDoNothing()
    .returning();
  if (created) return created;

  const [reloaded] = await db
    .select()
    .from(yukiCoinUserWalletsTable)
    .where(eq(yukiCoinUserWalletsTable.userId, userId))
    .limit(1);
  return reloaded;
}

// ── Saldo pessoal + Missões do usuário logado (usado na barra superior e no Perfil) ──
router.get("/yuki-coin/me", requireAuth, async (req, res) => {
  const userId = req.dbUser.id;
  const [wallet, isOwner, missions, recentTransactions] = await Promise.all([
    getOrCreateUserWallet(userId),
    isPlatformOwnerUser(req.dbUser),
    computeUserMissions(userId),
    db.select()
      .from(yukiCoinUserTransactionsTable)
      .where(eq(yukiCoinUserTransactionsTable.userId, userId))
      .orderBy(desc(yukiCoinUserTransactionsTable.createdAt))
      .limit(30),
  ]);

  const unclaimedCount = missions.filter((m) => m.completed && !m.claimed).length;

  res.json({
    balance: wallet?.balance ?? 0,
    totalEarned: wallet?.totalEarned ?? 0,
    totalSpent: wallet?.totalSpent ?? 0,
    isPlatformOwner: isOwner,
    unclaimedCount,
    missions,
    recentTransactions: recentTransactions.map((t) => ({
      id: t.id,
      type: t.type,
      amount: t.amount,
      balanceAfter: t.balanceAfter,
      description: t.description,
      storeItemId: t.storeItemId,
      missionKey: t.missionKey,
      createdAt: t.createdAt.toISOString(),
    })),
  });
});

// ── Resgatar recompensa de missão concluída (idempotente) ──
router.post("/yuki-coin/missions/:key/claim", requireAuth, async (req, res) => {
  const userId = req.dbUser.id;
  const missionKey = String(Array.isArray(req.params.key) ? req.params.key[0] : req.params.key || "").trim();
  const missions = await computeUserMissions(userId);
  const mission = missions.find((m) => m.key === missionKey);

  if (!mission) {
    res.status(404).json({ error: "Missão não encontrada." });
    return;
  }
  if (!mission.completed) {
    res.status(409).json({ error: `Missão ainda em progresso (${mission.current}/${mission.target}).` });
    return;
  }
  if (mission.claimed) {
    res.status(409).json({ error: "Recompensa desta missão já foi resgatada." });
    return;
  }

  try {
    const result = await db.transaction(async (tx) => {
      const [insertedClaim] = await tx
        .insert(yukiCoinUserMissionsTable)
        .values({
          userId,
          missionKey: mission.key,
          rewardCoins: mission.rewardCoins,
        })
        .onConflictDoNothing()
        .returning();

      if (!insertedClaim) {
        throw Object.assign(new Error("Recompensa desta missão já foi resgatada."), { status: 409 });
      }

      const [wallet] = await tx
        .insert(yukiCoinUserWalletsTable)
        .values({
          userId,
          balance: mission.rewardCoins,
          totalEarned: mission.rewardCoins,
          totalSpent: 0,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [yukiCoinUserWalletsTable.userId],
          set: {
            balance: sql`${yukiCoinUserWalletsTable.balance} + ${mission.rewardCoins}`,
            totalEarned: sql`${yukiCoinUserWalletsTable.totalEarned} + ${mission.rewardCoins}`,
            updatedAt: new Date(),
          },
        })
        .returning();

      await tx.insert(yukiCoinUserTransactionsTable).values({
        userId,
        type: "mission",
        amount: mission.rewardCoins,
        balanceAfter: wallet.balance,
        description: `Missão concluída: ${mission.title}`,
        missionKey: mission.key,
      });

      return {
        missionKey: mission.key,
        rewardCoins: mission.rewardCoins,
        balance: wallet.balance,
      };
    });

    res.status(201).json(result);
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || "Erro ao resgatar recompensa da missão." });
  }
});

async function getOrCreateSettings(userId: string) {
  const [existing] = await db
    .select()
    .from(yukiCoinSettingsTable)
    .where(eq(yukiCoinSettingsTable.userId, userId))
    .limit(1);
  if (existing) return existing;

  const [created] = await db
    .insert(yukiCoinSettingsTable)
    .values({
      userId,
      enabled: true,
      coinsPerReal: "1.00",
      minSaleValue: "10.00",
      packages: DEFAULT_YUKI_COIN_PACKAGES,
    })
    .onConflictDoNothing()
    .returning();

  if (created) return created;
  const [reloaded] = await db
    .select()
    .from(yukiCoinSettingsTable)
    .where(eq(yukiCoinSettingsTable.userId, userId))
    .limit(1);
  return reloaded;
}

router.get("/yuki-coin/overview", requireAuth, async (req, res) => {
  const userId = req.dbUser.id;
  const isOwner = await isPlatformOwnerUser(req.dbUser);
  const ownerId = await getPlatformOwnerUserId();

  const storeItemsQuery = isOwner
    ? db.select().from(yukiCoinStoreItemsTable).orderBy(desc(yukiCoinStoreItemsTable.createdAt))
    : db.select().from(yukiCoinStoreItemsTable)
        .where(eq(yukiCoinStoreItemsTable.active, true))
        .orderBy(desc(yukiCoinStoreItemsTable.createdAt));

  const [settings, clients, wallets, transactions, storeItems, products, userWallet, userTransactions] = await Promise.all([
    getOrCreateSettings(userId),
    db.select().from(clientsTable).where(eq(clientsTable.userId, userId)),
    db.select().from(yukiCoinWalletsTable).where(eq(yukiCoinWalletsTable.userId, userId)),
    db.select().from(yukiCoinTransactionsTable)
      .where(eq(yukiCoinTransactionsTable.userId, userId))
      .orderBy(desc(yukiCoinTransactionsTable.createdAt))
      .limit(100),
    storeItemsQuery,
    db.select().from(productsTable).where(eq(productsTable.userId, ownerId ?? userId)),
    getOrCreateUserWallet(userId),
    db.select().from(yukiCoinUserTransactionsTable)
      .where(eq(yukiCoinUserTransactionsTable.userId, userId))
      .orderBy(desc(yukiCoinUserTransactionsTable.createdAt))
      .limit(50),
  ]);

  const walletMap = new Map(wallets.map((w) => [w.clientId, w]));
  const clientMap = new Map(clients.map((c) => [c.id, c]));
  const productMap = new Map(products.map((p) => [p.id, p]));

  const clientWallets = clients.map((c) => {
    const w = walletMap.get(c.id);
    return {
      clientId: c.id,
      clientName: c.name,
      phone: c.phone,
      balance: w?.balance ?? 0,
      totalEarned: w?.totalEarned ?? 0,
      totalSpent: w?.totalSpent ?? 0,
      updatedAt: w?.updatedAt?.toISOString() ?? null,
    };
  }).sort((a, b) => b.balance - a.balance || a.clientName.localeCompare(b.clientName));

  const totalCirculating = wallets.reduce((s, w) => s + w.balance, 0);
  const totalEarned = wallets.reduce((s, w) => s + w.totalEarned, 0);
  const totalSpent = wallets.reduce((s, w) => s + w.totalSpent, 0);

  const formattedStore = storeItems.map((item) => {
    const prod = item.productId ? productMap.get(item.productId) : null;
    const remainingStock = prod
      ? prod.stock
      : item.stockLimit !== null
        ? Math.max(0, item.stockLimit - item.redeemedCount)
        : null;
    return {
      id: item.id,
      name: item.name,
      description: item.description,
      coinCost: item.coinCost,
      productId: item.productId,
      productName: prod?.name ?? null,
      productStock: prod?.stock ?? null,
      imageUrl: item.imageUrl ?? (prod as any)?.imageUrl ?? null,
      stockLimit: item.stockLimit,
      redeemedCount: item.redeemedCount,
      remainingStock,
      active: item.active,
      createdAt: item.createdAt.toISOString(),
    };
  });

  const formattedTxs = transactions.map((t) => ({
    id: t.id,
    clientId: t.clientId,
    clientName: clientMap.get(t.clientId)?.name ?? `Cliente #${t.clientId}`,
    type: t.type,
    amount: t.amount,
    balanceAfter: t.balanceAfter,
    description: t.description,
    saleId: t.saleId,
    storeItemId: t.storeItemId,
    createdAt: t.createdAt.toISOString(),
  }));

  res.json({
    isAdmin: isOwner,
    isPlatformOwner: isOwner,
    userWallet: {
      balance: userWallet?.balance ?? 0,
      totalEarned: userWallet?.totalEarned ?? 0,
      totalSpent: userWallet?.totalSpent ?? 0,
    },
    userTransactions: userTransactions.map((t) => ({
      id: t.id,
      type: t.type,
      amount: t.amount,
      balanceAfter: t.balanceAfter,
      description: t.description,
      storeItemId: t.storeItemId,
      missionKey: t.missionKey,
      createdAt: t.createdAt.toISOString(),
    })),
    settings: {
      enabled: settings.enabled,
      coinsPerReal: parseFloat(settings.coinsPerReal),
      minSaleValue: parseFloat(settings.minSaleValue),
      packages: Array.isArray(settings.packages) && settings.packages.length > 0
        ? settings.packages
        : DEFAULT_YUKI_COIN_PACKAGES,
    },
    summary: {
      totalCirculating,
      totalEarned,
      totalSpent,
      activeWallets: wallets.filter((w) => w.balance > 0).length,
      storeItemsCount: storeItems.filter((i) => i.active).length,
    },
    wallets: clientWallets,
    transactions: formattedTxs,
    storeItems: formattedStore,
  });
});

router.get("/yuki-coin/wallets/:clientId", requireAuth, async (req, res) => {
  const clientId = parseInt(Array.isArray(req.params.clientId) ? req.params.clientId[0] : req.params.clientId);
  const [client] = await db
    .select()
    .from(clientsTable)
    .where(and(eq(clientsTable.id, clientId), eq(clientsTable.userId, req.dbUser.id)));
  if (!client) {
    res.status(404).json({ error: "Cliente não encontrado." });
    return;
  }

  const [[wallet], txs] = await Promise.all([
    db.select().from(yukiCoinWalletsTable).where(and(
      eq(yukiCoinWalletsTable.userId, req.dbUser.id),
      eq(yukiCoinWalletsTable.clientId, clientId),
    )),
    db.select().from(yukiCoinTransactionsTable).where(and(
      eq(yukiCoinTransactionsTable.userId, req.dbUser.id),
      eq(yukiCoinTransactionsTable.clientId, clientId),
    )).orderBy(desc(yukiCoinTransactionsTable.createdAt)).limit(100),
  ]);

  res.json({
    clientId: client.id,
    clientName: client.name,
    balance: wallet?.balance ?? 0,
    totalEarned: wallet?.totalEarned ?? 0,
    totalSpent: wallet?.totalSpent ?? 0,
    transactions: txs.map((t) => ({
      id: t.id,
      type: t.type,
      amount: t.amount,
      balanceAfter: t.balanceAfter,
      description: t.description,
      saleId: t.saleId,
      storeItemId: t.storeItemId,
      createdAt: t.createdAt.toISOString(),
    })),
  });
});

router.put("/yuki-coin/settings", requireAuth, requireStoreAdmin, async (req, res) => {
  const { enabled, coinsPerReal, minSaleValue, packages } = req.body as {
    enabled?: boolean;
    coinsPerReal?: number;
    minSaleValue?: number;
    packages?: YukiCoinPackage[];
  };

  const safeCoinsPerReal = Math.max(0, Math.min(1000, Number(coinsPerReal ?? 1)));
  const safeMinSale = Math.max(0, Number(minSaleValue ?? 0));
  const safePackages: YukiCoinPackage[] = Array.isArray(packages) && packages.length > 0
    ? packages
        .filter((p) => p && typeof p.name === "string" && Number(p.coins) > 0 && Number(p.price) > 0)
        .map((p, i) => ({
          id: String(p.id || `pkg-${i + 1}`),
          name: p.name.trim(),
          coins: Math.round(Number(p.coins)),
          price: Math.round(Number(p.price) * 100) / 100,
          bonusCoins: Math.max(0, Math.round(Number(p.bonusCoins || 0))),
        }))
    : DEFAULT_YUKI_COIN_PACKAGES;

  await getOrCreateSettings(req.dbUser.id);
  const [updated] = await db
    .update(yukiCoinSettingsTable)
    .set({
      enabled: enabled !== undefined ? Boolean(enabled) : true,
      coinsPerReal: safeCoinsPerReal.toFixed(2),
      minSaleValue: safeMinSale.toFixed(2),
      packages: safePackages,
      updatedAt: new Date(),
    })
    .where(eq(yukiCoinSettingsTable.userId, req.dbUser.id))
    .returning();

  res.json({
    enabled: updated.enabled,
    coinsPerReal: parseFloat(updated.coinsPerReal),
    minSaleValue: parseFloat(updated.minSaleValue),
    packages: updated.packages,
  });
});

// ── Compra de pacote de Yuki Coin (gera entrada no caixa + credita moedas) ──
const PAYMENT_LABELS: Record<string, string> = {
  dinheiro: "Dinheiro",
  pix: "PIX",
  credito: "Cartão Crédito",
  debito: "Cartão Débito",
};

router.post("/yuki-coin/purchase", requireAuth, async (req, res) => {
  const { clientId, packageId, paymentMethod } = req.body as {
    clientId?: number;
    packageId?: string;
    paymentMethod?: string;
  };
  const methodKey = String(paymentMethod || "pix").toLowerCase();
  if (!clientId || !Number.isSafeInteger(Number(clientId)) || !packageId || !PAYMENT_LABELS[methodKey]) {
    res.status(400).json({ error: "Selecione o cliente, o pacote de moedas e a forma de pagamento." });
    return;
  }

  const settings = await getOrCreateSettings(req.dbUser.id);
  const pkgs = Array.isArray(settings.packages) && settings.packages.length > 0
    ? settings.packages
    : DEFAULT_YUKI_COIN_PACKAGES;
  const pkg = pkgs.find((p) => p.id === packageId);
  if (!pkg) {
    res.status(404).json({ error: "Pacote de Yuki Coin não encontrado." });
    return;
  }

  const totalCoins = Math.round(pkg.coins + (pkg.bonusCoins || 0));

  try {
    const result = await db.transaction(async (tx) => {
      const [client] = await tx
        .select()
        .from(clientsTable)
        .where(and(eq(clientsTable.id, Number(clientId)), eq(clientsTable.userId, req.dbUser.id)));
      if (!client) {
        throw Object.assign(new Error("Cliente não encontrado."), { status: 404 });
      }

      const [wallet] = await tx
        .insert(yukiCoinWalletsTable)
        .values({
          userId: req.dbUser.id,
          clientId: client.id,
          balance: totalCoins,
          totalEarned: totalCoins,
          totalSpent: 0,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [yukiCoinWalletsTable.userId, yukiCoinWalletsTable.clientId],
          set: {
            balance: sql`${yukiCoinWalletsTable.balance} + ${totalCoins}`,
            totalEarned: sql`${yukiCoinWalletsTable.totalEarned} + ${totalCoins}`,
            updatedAt: new Date(),
          },
        })
        .returning();

      await tx.insert(yukiCoinTransactionsTable).values({
        userId: req.dbUser.id,
        clientId: client.id,
        type: "purchase",
        amount: totalCoins,
        balanceAfter: wallet.balance,
        description: `Compra de ${pkg.name} (${pkg.coins}${pkg.bonusCoins ? ` + ${pkg.bonusCoins} bônus` : ""} YC)`,
      });

      const [cash] = await tx
        .insert(cashFlowTable)
        .values({
          userId: req.dbUser.id,
          type: "income",
          amount: pkg.price.toFixed(2),
          description: `Pacote Yuki Coin (${pkg.name}) — ${client.name}`,
          paymentMethod: PAYMENT_LABELS[methodKey],
          category: "Yuki Coin",
        })
        .returning();

      await tx.insert(auditLogsTable).values({
        userId: req.dbUser.id,
        action: "PURCHASE_YUKI_COIN",
        entity: "yuki_coin",
        entityId: String(client.id),
        description: `${client.name} comprou ${pkg.name} (${totalCoins} YC) por R$ ${pkg.price.toFixed(2)}`,
      });

      return { wallet, cashEntryId: cash.id, coinsCredited: totalCoins };
    });

    res.status(201).json(result);
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || "Erro ao registrar compra de moedas." });
  }
});

// ── Bônus ou ajuste manual (somente dono/admin) ──
router.post("/yuki-coin/adjust", requireAuth, requireStoreAdmin, async (req, res) => {
  const clientId = Number(req.body?.clientId);
  const amount = Math.round(Number(req.body?.amount) || 0);
  const description = String(req.body?.description || "").trim() || (amount > 0 ? "Bonificação manual" : "Ajuste manual");

  if (!Number.isSafeInteger(clientId) || clientId < 1 || amount === 0) {
    res.status(400).json({ error: "Informe o cliente e uma quantidade de moedas diferente de zero." });
    return;
  }

  try {
    const result = await db.transaction(async (tx) => {
      const [client] = await tx
        .select()
        .from(clientsTable)
        .where(and(eq(clientsTable.id, clientId), eq(clientsTable.userId, req.dbUser.id)));
      if (!client) throw Object.assign(new Error("Cliente não encontrado."), { status: 404 });

      const [existingWallet] = await tx
        .select()
        .from(yukiCoinWalletsTable)
        .where(and(eq(yukiCoinWalletsTable.userId, req.dbUser.id), eq(yukiCoinWalletsTable.clientId, clientId)))
        .for("update");

      const currentBalance = existingWallet?.balance ?? 0;
      const nextBalance = currentBalance + amount;
      if (nextBalance < 0) {
        throw Object.assign(new Error(`Saldo insuficiente. Saldo atual: ${currentBalance} YC.`), { status: 409 });
      }

      const [wallet] = existingWallet
        ? await tx
            .update(yukiCoinWalletsTable)
            .set({
              balance: nextBalance,
              totalEarned: amount > 0 ? existingWallet.totalEarned + amount : existingWallet.totalEarned,
              totalSpent: amount < 0 ? existingWallet.totalSpent + Math.abs(amount) : existingWallet.totalSpent,
              updatedAt: new Date(),
            })
            .where(eq(yukiCoinWalletsTable.id, existingWallet.id))
            .returning()
        : await tx
            .insert(yukiCoinWalletsTable)
            .values({
              userId: req.dbUser.id,
              clientId,
              balance: nextBalance,
              totalEarned: Math.max(0, amount),
              totalSpent: 0,
              updatedAt: new Date(),
            })
            .returning();

      await tx.insert(yukiCoinTransactionsTable).values({
        userId: req.dbUser.id,
        clientId,
        type: amount > 0 ? "bonus" : "adjustment",
        amount,
        balanceAfter: wallet.balance,
        description,
      });

      return wallet;
    });

    res.json(result);
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || "Erro ao ajustar saldo." });
  }
});

// ── Loja Exclusiva do Dono (CRUD estritamente exclusivo do Dono/Administrador do sistema) ──
router.post("/yuki-coin/store", requireAuth, requirePlatformOwner, async (req, res) => {
  const { name, description, coinCost, productId, imageUrl, stockLimit, active } = req.body;
  const cost = Math.round(Number(coinCost) || 0);
  if (!name?.trim() || cost < 1) {
    res.status(400).json({ error: "Nome do item e custo em Yuki Coins (mínimo 1) são obrigatórios." });
    return;
  }

  let linkedProductId: number | null = null;
  if (productId) {
    const [prod] = await db
      .select()
      .from(productsTable)
      .where(and(eq(productsTable.id, Number(productId)), eq(productsTable.userId, req.dbUser.id)));
    if (!prod) {
      res.status(404).json({ error: "Produto vinculado não encontrado no estoque." });
      return;
    }
    linkedProductId = prod.id;
  }

  const [created] = await db
    .insert(yukiCoinStoreItemsTable)
    .values({
      userId: req.dbUser.id,
      name: name.trim(),
      description: description?.trim() || null,
      coinCost: cost,
      productId: linkedProductId,
      imageUrl: imageUrl?.trim() || null,
      stockLimit: stockLimit !== undefined && stockLimit !== "" && stockLimit !== null ? Math.max(1, Math.round(Number(stockLimit))) : null,
      active: active !== undefined ? Boolean(active) : true,
    })
    .returning();

  res.status(201).json(created);
});

router.patch("/yuki-coin/store/:id", requireAuth, requirePlatformOwner, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const { name, description, coinCost, productId, imageUrl, stockLimit, active } = req.body;
  const updates: Record<string, any> = { updatedAt: new Date() };
  if (name !== undefined) updates.name = String(name).trim();
  if (description !== undefined) updates.description = description ? String(description).trim() : null;
  if (coinCost !== undefined) updates.coinCost = Math.max(1, Math.round(Number(coinCost)));
  if (productId !== undefined) updates.productId = productId ? Number(productId) : null;
  if (imageUrl !== undefined) updates.imageUrl = imageUrl || null;
  if (stockLimit !== undefined) updates.stockLimit = stockLimit === "" || stockLimit === null ? null : Math.max(1, Math.round(Number(stockLimit)));
  if (active !== undefined) updates.active = Boolean(active);

  const [updated] = await db
    .update(yukiCoinStoreItemsTable)
    .set(updates)
    .where(eq(yukiCoinStoreItemsTable.id, id))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Item não encontrado na Loja Yuki Coin." });
    return;
  }
  res.json(updated);
});

router.delete("/yuki-coin/store/:id", requireAuth, requirePlatformOwner, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  await db
    .delete(yukiCoinStoreItemsTable)
    .where(eq(yukiCoinStoreItemsTable.id, id));
  res.json({ success: true });
});

// ── Resgate pessoal de item da Loja Yuki Coin usando o saldo de Yuki Coins do usuário logado ──
router.post("/yuki-coin/store/:id/redeem-user", requireAuth, async (req, res) => {
  const itemId = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const quantity = Math.max(1, Math.round(Number(req.body?.quantity) || 1));
  const userId = req.dbUser.id;

  try {
    const result = await db.transaction(async (tx) => {
      const [item] = await tx
        .select()
        .from(yukiCoinStoreItemsTable)
        .where(eq(yukiCoinStoreItemsTable.id, itemId))
        .for("update");
      if (!item || !item.active) {
        throw Object.assign(new Error("Item indisponível ou não liberado na Loja Yuki Coin."), { status: 404 });
      }
      if (item.stockLimit !== null && item.redeemedCount + quantity > item.stockLimit) {
        throw Object.assign(new Error("Limite de resgates atingido para este item."), { status: 409 });
      }

      const totalCost = item.coinCost * quantity;
      const [wallet] = await tx
        .select()
        .from(yukiCoinUserWalletsTable)
        .where(eq(yukiCoinUserWalletsTable.userId, userId))
        .for("update");

      if (!wallet || wallet.balance < totalCost) {
        throw Object.assign(
          new Error(`Saldo insuficiente. Necessário: ${totalCost} YC · Seu saldo atual: ${wallet?.balance ?? 0} YC.`),
          { status: 409 },
        );
      }

      if (item.productId) {
        const [prod] = await tx
          .select()
          .from(productsTable)
          .where(and(eq(productsTable.id, item.productId), eq(productsTable.userId, item.userId)))
          .for("update");
        if (prod) {
          const [updatedProd] = await tx
            .update(productsTable)
            .set({ stock: sql`${productsTable.stock} - ${quantity}` })
            .where(and(eq(productsTable.id, prod.id), gte(productsTable.stock, quantity)))
            .returning();
          if (!updatedProd) {
            throw Object.assign(new Error(`Estoque insuficiente para "${prod.name}".`), { status: 409 });
          }
          await tx.insert(stockMovementsTable).values({
            userId: item.userId,
            productId: prod.id,
            productName: prod.name,
            type: "out",
            quantity,
            previousStock: prod.stock,
            newStock: updatedProd.stock,
            note: `Resgate Loja Yuki Coin por usuário (${totalCost} YC)`,
          });
        }
      }

      const [updatedWallet] = await tx
        .update(yukiCoinUserWalletsTable)
        .set({
          balance: wallet.balance - totalCost,
          totalSpent: wallet.totalSpent + totalCost,
          updatedAt: new Date(),
        })
        .where(eq(yukiCoinUserWalletsTable.id, wallet.id))
        .returning();

      await tx
        .update(yukiCoinStoreItemsTable)
        .set({ redeemedCount: item.redeemedCount + quantity, updatedAt: new Date() })
        .where(eq(yukiCoinStoreItemsTable.id, item.id));

      const voucherCode = `YC-${Date.now().toString(36).toUpperCase().slice(-6)}`;

      await tx.insert(yukiCoinUserTransactionsTable).values({
        userId,
        type: "redeem",
        amount: -totalCost,
        balanceAfter: updatedWallet.balance,
        description: `Resgate na Loja: ${quantity}x ${item.name} (${voucherCode})`,
        storeItemId: item.id,
      });

      await tx.insert(auditLogsTable).values({
        userId,
        action: "REDEEM_YUKI_COIN_USER",
        entity: "yuki_coin_store",
        entityId: String(item.id),
        description: `Usuário resgatou ${quantity}x "${item.name}" por ${totalCost} YC (${voucherCode})`,
      });

      return {
        voucherCode,
        totalCost,
        balanceAfter: updatedWallet.balance,
        itemName: item.name,
        stockDeducted: Boolean(item.productId),
      };
    });

    res.status(201).json(result);
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || "Erro ao resgatar item na Loja Yuki Coin." });
  }
});

// ── Resgate de item na Loja Yuki Coin (debita moedas + baixa estoque do produto vinculado) ──
router.post("/yuki-coin/store/:id/redeem", requireAuth, async (req, res) => {
  const itemId = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const clientId = Number(req.body?.clientId);
  const quantity = Math.max(1, Math.round(Number(req.body?.quantity) || 1));

  if (!Number.isSafeInteger(clientId) || clientId < 1) {
    res.status(400).json({ error: "Selecione o cliente para realizar o resgate." });
    return;
  }

  try {
    const result = await db.transaction(async (tx) => {
      const [item] = await tx
        .select()
        .from(yukiCoinStoreItemsTable)
        .where(and(eq(yukiCoinStoreItemsTable.id, itemId), eq(yukiCoinStoreItemsTable.userId, req.dbUser.id)))
        .for("update");
      if (!item || !item.active) {
        throw Object.assign(new Error("Item indisponível na Loja Yuki Coin."), { status: 404 });
      }

      if (item.stockLimit !== null && item.redeemedCount + quantity > item.stockLimit) {
        throw Object.assign(new Error("Limite de resgates atingido para este item."), { status: 409 });
      }

      const [client] = await tx
        .select()
        .from(clientsTable)
        .where(and(eq(clientsTable.id, clientId), eq(clientsTable.userId, req.dbUser.id)));
      if (!client) {
        throw Object.assign(new Error("Cliente não encontrado."), { status: 404 });
      }

      const totalCost = item.coinCost * quantity;
      const [wallet] = await tx
        .select()
        .from(yukiCoinWalletsTable)
        .where(and(eq(yukiCoinWalletsTable.userId, req.dbUser.id), eq(yukiCoinWalletsTable.clientId, client.id)))
        .for("update");

      if (!wallet || wallet.balance < totalCost) {
        throw Object.assign(
          new Error(`Saldo de Yuki Coin insuficiente. Necessário: ${totalCost} YC · Saldo atual: ${wallet?.balance ?? 0} YC.`),
          { status: 409 }
        );
      }

      // Baixa integrada no estoque se o item estiver vinculado a um produto real
      if (item.productId) {
        const [prod] = await tx
          .select()
          .from(productsTable)
          .where(and(eq(productsTable.id, item.productId), eq(productsTable.userId, req.dbUser.id)))
          .for("update");
        if (!prod) {
          throw Object.assign(new Error("Produto vinculado não encontrado no estoque."), { status: 404 });
        }
        const [updatedProd] = await tx
          .update(productsTable)
          .set({ stock: sql`${productsTable.stock} - ${quantity}` })
          .where(and(
            eq(productsTable.id, prod.id),
            eq(productsTable.userId, req.dbUser.id),
            gte(productsTable.stock, quantity),
          ))
          .returning();
        if (!updatedProd) {
          throw Object.assign(new Error(`Estoque insuficiente para "${prod.name}". Disponível: ${prod.stock}.`), { status: 409 });
        }

        await tx.insert(stockMovementsTable).values({
          userId: req.dbUser.id,
          productId: prod.id,
          productName: prod.name,
          type: "out",
          quantity,
          previousStock: prod.stock,
          newStock: updatedProd.stock,
          note: `Resgate Loja Yuki Coin — ${client.name} (${totalCost} YC)`,
        });
      }

      const [updatedWallet] = await tx
        .update(yukiCoinWalletsTable)
        .set({
          balance: wallet.balance - totalCost,
          totalSpent: wallet.totalSpent + totalCost,
          updatedAt: new Date(),
        })
        .where(eq(yukiCoinWalletsTable.id, wallet.id))
        .returning();

      await tx
        .update(yukiCoinStoreItemsTable)
        .set({
          redeemedCount: item.redeemedCount + quantity,
          updatedAt: new Date(),
        })
        .where(eq(yukiCoinStoreItemsTable.id, item.id));

      const voucherCode = `YC-${Date.now().toString(36).toUpperCase().slice(-6)}`;

      await tx.insert(yukiCoinTransactionsTable).values({
        userId: req.dbUser.id,
        clientId: client.id,
        type: "redeem",
        amount: -totalCost,
        balanceAfter: updatedWallet.balance,
        description: `Resgate: ${quantity}x ${item.name} (Comprovante ${voucherCode})`,
        storeItemId: item.id,
      });

      await tx.insert(auditLogsTable).values({
        userId: req.dbUser.id,
        action: "REDEEM_YUKI_COIN",
        entity: "yuki_coin_store",
        entityId: String(item.id),
        description: `${client.name} resgatou ${quantity}x "${item.name}" por ${totalCost} YC (${voucherCode})`,
      });

      return {
        voucherCode,
        totalCost,
        balanceAfter: updatedWallet.balance,
        itemName: item.name,
        stockDeducted: Boolean(item.productId),
      };
    });

    res.status(201).json(result);
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || "Erro ao resgatar item." });
  }
});

export default router;
