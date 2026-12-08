import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import {
  db,
  clientsTable,
  productsTable,
  stockMovementsTable,
  cashFlowTable,
  auditLogsTable,
  traceMembershipsTable,
  yukiCoinSettingsTable,
  yukiCoinWalletsTable,
  yukiCoinTransactionsTable,
  yukiCoinStoreItemsTable,
  DEFAULT_YUKI_COIN_PACKAGES,
  type YukiCoinPackage,
} from "@workspace/db";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";

const router: IRouter = Router();

// Apenas o administrador/dono da conta pode gerenciar a Loja Exclusiva e as regras do Yuki Coin.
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
    res.status(403).json({ error: "Apenas o administrador (dono) pode gerenciar itens e regras da Loja Yuki Coin." });
    return;
  }
  next();
}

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
  const [settings, clients, wallets, transactions, storeItems, products] = await Promise.all([
    getOrCreateSettings(userId),
    db.select().from(clientsTable).where(eq(clientsTable.userId, userId)),
    db.select().from(yukiCoinWalletsTable).where(eq(yukiCoinWalletsTable.userId, userId)),
    db.select().from(yukiCoinTransactionsTable)
      .where(eq(yukiCoinTransactionsTable.userId, userId))
      .orderBy(desc(yukiCoinTransactionsTable.createdAt))
      .limit(100),
    db.select().from(yukiCoinStoreItemsTable)
      .where(eq(yukiCoinStoreItemsTable.userId, userId))
      .orderBy(desc(yukiCoinStoreItemsTable.createdAt)),
    db.select().from(productsTable).where(eq(productsTable.userId, userId)),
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
    isAdmin: true,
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

// ── Loja Exclusiva do Dono (CRUD exclusivo do administrador) ──
router.post("/yuki-coin/store", requireAuth, requireStoreAdmin, async (req, res) => {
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

router.patch("/yuki-coin/store/:id", requireAuth, requireStoreAdmin, async (req, res) => {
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
    .where(and(eq(yukiCoinStoreItemsTable.id, id), eq(yukiCoinStoreItemsTable.userId, req.dbUser.id)))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Item não encontrado na Loja Yuki Coin." });
    return;
  }
  res.json(updated);
});

router.delete("/yuki-coin/store/:id", requireAuth, requireStoreAdmin, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  await db
    .delete(yukiCoinStoreItemsTable)
    .where(and(eq(yukiCoinStoreItemsTable.id, id), eq(yukiCoinStoreItemsTable.userId, req.dbUser.id)));
  res.json({ success: true });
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
