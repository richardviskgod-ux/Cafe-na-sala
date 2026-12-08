import { requireAuth } from "../middlewares/requireAuth";
import { Router } from "express";
import { addPointsToUser } from "./profile";
import {
  db,
  ordersTable,
  orderPartsTable,
  productsTable,
  stockMovementsTable,
  traceVehiclesTable,
  clientsTable,
  cashFlowTable,
  auditLogsTable,
} from "@workspace/db";
import { and, or, eq, desc, inArray } from "drizzle-orm";

const router = Router();

function fmtPart(p: typeof orderPartsTable.$inferSelect) {
  return {
    id: p.id,
    orderId: p.orderId,
    productId: p.productId,
    productName: p.productName,
    quantity: p.quantity,
    unitPrice: parseFloat(p.unitPrice),
    subtotal: Math.round(parseFloat(p.unitPrice) * p.quantity * 100) / 100,
    status: p.status,
    createdAt: p.createdAt.toISOString(),
  };
}

function fmt(o: typeof ordersTable.$inferSelect, parts: Array<typeof orderPartsTable.$inferSelect> = []) {
  const activeParts = parts.filter((p) => p.status !== "released");
  const partsTotal = Math.round(
    activeParts.reduce((s, p) => s + parseFloat(p.unitPrice) * p.quantity, 0) * 100
  ) / 100;
  const servicePrice = parseFloat(o.price);
  return {
    id: o.id,
    clientId: o.clientId,
    clientName: o.clientName,
    vehicleId: o.vehicleId,
    vehicleLabel: o.vehicleLabel,
    device: o.device,
    problem: o.problem,
    service: o.service,
    price: servicePrice,
    partsTotal,
    grandTotal: Math.round((servicePrice + partsTotal) * 100) / 100,
    status: o.status,
    notes: o.notes,
    pdvPaidAt: o.pdvPaidAt ? o.pdvPaidAt.toISOString() : null,
    parts: activeParts.map(fmtPart),
    createdAt: o.createdAt.toISOString(),
    createdAtFormatted: o.createdAt.toLocaleDateString("pt-BR"),
  };
}

// ── Veículos vinculados a clientes (compartilhados com trace_vehicles) ──
router.get("/orders/vehicles", requireAuth, async (req, res) => {
  const [vehicles, clients] = await Promise.all([
    db.select().from(traceVehiclesTable).where(eq(traceVehiclesTable.userId, req.dbUser.id)).orderBy(desc(traceVehiclesTable.createdAt)),
    db.select().from(clientsTable).where(eq(clientsTable.userId, req.dbUser.id)),
  ]);
  const clientMap = new Map(clients.map((c) => [c.id, c.name]));
  res.json(vehicles.map((v) => ({
    id: v.id,
    clientId: v.clientId,
    clientName: clientMap.get(v.clientId) || "",
    plate: v.plate,
    vin: v.vin,
    model: v.model,
    label: `${v.plate} — ${v.model}`,
    createdAt: v.createdAt.toISOString(),
  })));
});

router.post("/orders/vehicles", requireAuth, async (req, res) => {
  const { clientId, plate, vin, model } = req.body as {
    clientId?: number;
    plate?: string;
    vin?: string;
    model?: string;
  };
  const cleanPlate = (plate || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  const cleanModel = (model || "").trim();
  const cleanVin = (vin || "").trim().toUpperCase() || `SEM-CHASSI-${cleanPlate}-${Date.now().toString().slice(-4)}`;

  if (!clientId || !Number.isSafeInteger(clientId) || !cleanPlate || !cleanModel) {
    res.status(400).json({ error: "Cliente, placa e modelo do veículo são obrigatórios." });
    return;
  }

  const [client] = await db
    .select()
    .from(clientsTable)
    .where(and(eq(clientsTable.id, clientId), eq(clientsTable.userId, req.dbUser.id)));
  if (!client) {
    res.status(404).json({ error: "Cliente não encontrado." });
    return;
  }

  try {
    const [created] = await db
      .insert(traceVehiclesTable)
      .values({
        userId: req.dbUser.id,
        clientId: client.id,
        plate: cleanPlate,
        vin: cleanVin,
        model: cleanModel,
      })
      .returning();

    res.status(201).json({
      id: created.id,
      clientId: created.clientId,
      clientName: client.name,
      plate: created.plate,
      vin: created.vin,
      model: created.model,
      label: `${created.plate} — ${created.model}`,
      createdAt: created.createdAt.toISOString(),
    });
  } catch (err: any) {
    if (err?.code === "23505") {
      res.status(409).json({ error: "Já existe um veículo cadastrado com esta placa ou chassi." });
      return;
    }
    res.status(500).json({ error: "Erro ao cadastrar veículo." });
  }
});

// ── Ordens de Serviço ──
router.get("/orders", requireAuth, async (req, res) => {
  const orders = await db
    .select()
    .from(ordersTable)
    .where(or(eq(ordersTable.userId, req.dbUser.id), eq(ordersTable.userId, "__catalog__")))
    .orderBy(desc(ordersTable.createdAt));

  if (orders.length === 0) {
    res.json([]);
    return;
  }

  const orderIds = orders.map((o) => o.id);
  const parts = await db
    .select()
    .from(orderPartsTable)
    .where(and(
      eq(orderPartsTable.userId, req.dbUser.id),
      inArray(orderPartsTable.orderId, orderIds),
    ));

  const partsByOrder = new Map<number, Array<typeof orderPartsTable.$inferSelect>>();
  for (const p of parts) {
    const list = partsByOrder.get(p.orderId) ?? [];
    list.push(p);
    partsByOrder.set(p.orderId, list);
  }

  res.json(orders.map((o) => fmt(o, partsByOrder.get(o.id) ?? [])));
});

router.get("/orders/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const [order] = await db
    .select()
    .from(ordersTable)
    .where(and(eq(ordersTable.id, id), eq(ordersTable.userId, req.dbUser.id)));
  if (!order) {
    res.status(404).json({ error: "Ordem de serviço não encontrada." });
    return;
  }
  const parts = await db
    .select()
    .from(orderPartsTable)
    .where(and(eq(orderPartsTable.userId, req.dbUser.id), eq(orderPartsTable.orderId, id)));
  res.json(fmt(order, parts));
});

router.post("/orders", requireAuth, async (req, res) => {
  const { clientName, clientId, vehicleId, vehicleLabel, device, problem, service, price, notes } = req.body;
  const resolvedDevice = (device || vehicleLabel || "").trim();
  if (!clientName || !resolvedDevice || !problem) {
    res.status(400).json({ error: "Cliente, veículo/aparelho e problema são obrigatórios." });
    return;
  }

  let resolvedVehicleLabel: string | null = vehicleLabel || null;
  let resolvedVehicleId: number | null = null;
  if (vehicleId && Number.isSafeInteger(Number(vehicleId))) {
    const [veh] = await db
      .select()
      .from(traceVehiclesTable)
      .where(and(eq(traceVehiclesTable.id, Number(vehicleId)), eq(traceVehiclesTable.userId, req.dbUser.id)));
    if (veh) {
      resolvedVehicleId = veh.id;
      resolvedVehicleLabel = `${veh.plate} — ${veh.model}`;
    }
  }

  const [order] = await db.insert(ordersTable).values({
    userId: req.dbUser.id,
    clientId: clientId ?? null,
    clientName,
    vehicleId: resolvedVehicleId,
    vehicleLabel: resolvedVehicleLabel,
    device: resolvedDevice,
    problem,
    service: service || "",
    price: String(parseFloat(price ?? "0")),
    notes: notes || null,
  }).returning();

  res.status(201).json(fmt(order, []));
});

// ── Reserva de peças do estoque para a OS ──
router.post("/orders/:id/parts", requireAuth, async (req, res) => {
  const orderId = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const productId = Number(req.body?.productId);
  const quantity = Math.round(Number(req.body?.quantity) || 0);

  if (!Number.isSafeInteger(productId) || productId < 1 || quantity < 1) {
    res.status(400).json({ error: "Selecione um produto e uma quantidade válida." });
    return;
  }

  try {
    const part = await db.transaction(async (tx) => {
      const [order] = await tx
        .select()
        .from(ordersTable)
        .where(and(eq(ordersTable.id, orderId), eq(ordersTable.userId, req.dbUser.id)))
        .for("update");
      if (!order) {
        throw Object.assign(new Error("Ordem de serviço não encontrada."), { status: 404 });
      }
      if (order.pdvPaidAt) {
        throw Object.assign(new Error("Esta OS já foi cobrada no PDV e não aceita novas reservas."), { status: 409 });
      }

      const [product] = await tx
        .select()
        .from(productsTable)
        .where(and(eq(productsTable.id, productId), eq(productsTable.userId, req.dbUser.id)))
        .for("update");
      if (!product) {
        throw Object.assign(new Error("Produto não encontrado no estoque."), { status: 404 });
      }
      if (product.stock < quantity) {
        throw Object.assign(
          new Error(`Estoque insuficiente para "${product.name}". Disponível: ${product.stock}.`),
          { status: 409 }
        );
      }

      const previousStock = product.stock;
      const newStock = previousStock - quantity;

      await tx
        .update(productsTable)
        .set({ stock: newStock })
        .where(eq(productsTable.id, product.id));

      await tx.insert(stockMovementsTable).values({
        userId: req.dbUser.id,
        productId: product.id,
        productName: product.name,
        type: "out",
        quantity,
        previousStock,
        newStock,
        note: `Reserva para OS #${String(order.id).padStart(4, "0")}${order.vehicleLabel ? ` (${order.vehicleLabel})` : ""}`,
      });

      const [inserted] = await tx
        .insert(orderPartsTable)
        .values({
          userId: req.dbUser.id,
          orderId: order.id,
          productId: product.id,
          productName: product.name,
          quantity,
          unitPrice: product.price,
          status: "reserved",
        })
        .returning();

      return inserted;
    });

    res.status(201).json(fmtPart(part));
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || "Erro ao reservar peça." });
  }
});

router.delete("/orders/:id/parts/:partId", requireAuth, async (req, res) => {
  const orderId = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const partId = parseInt(Array.isArray(req.params.partId) ? req.params.partId[0] : req.params.partId);

  try {
    await db.transaction(async (tx) => {
      const [part] = await tx
        .select()
        .from(orderPartsTable)
        .where(and(
          eq(orderPartsTable.id, partId),
          eq(orderPartsTable.orderId, orderId),
          eq(orderPartsTable.userId, req.dbUser.id),
        ))
        .for("update");
      if (!part) {
        throw Object.assign(new Error("Reserva de peça não encontrada."), { status: 404 });
      }
      if (part.status === "billed") {
        throw Object.assign(new Error("Peça já faturada no PDV não pode ser removida."), { status: 409 });
      }

      if (part.status === "reserved") {
        const [product] = await tx
          .select()
          .from(productsTable)
          .where(and(eq(productsTable.id, part.productId), eq(productsTable.userId, req.dbUser.id)))
          .for("update");
        if (product) {
          const previousStock = product.stock;
          const newStock = previousStock + part.quantity;
          await tx.update(productsTable).set({ stock: newStock }).where(eq(productsTable.id, product.id));
          await tx.insert(stockMovementsTable).values({
            userId: req.dbUser.id,
            productId: product.id,
            productName: product.name,
            type: "in",
            quantity: part.quantity,
            previousStock,
            newStock,
            note: `Estorno de reserva da OS #${String(orderId).padStart(4, "0")}`,
          });
        }
      }

      await tx.delete(orderPartsTable).where(eq(orderPartsTable.id, part.id));
    });

    res.json({ success: true });
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || "Erro ao liberar reserva." });
  }
});

// ── Cobrança direta da OS (mão de obra + peças reservadas) via PDV ──
const PDV_METHODS: Record<string, string> = {
  dinheiro: "Dinheiro",
  pix: "PIX",
  credito: "Cartão Crédito",
  debito: "Cartão Débito",
};

router.post("/orders/:id/checkout", requireAuth, async (req, res) => {
  const orderId = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const paymentMethodKey = String(req.body?.paymentMethod || "dinheiro").toLowerCase();
  const discount = Math.max(0, Math.round((Number(req.body?.discount) || 0) * 100) / 100);

  if (!PDV_METHODS[paymentMethodKey]) {
    res.status(400).json({ error: "Forma de pagamento inválida." });
    return;
  }

  try {
    const result = await db.transaction(async (tx) => {
      const [order] = await tx
        .select()
        .from(ordersTable)
        .where(and(eq(ordersTable.id, orderId), eq(ordersTable.userId, req.dbUser.id)))
        .for("update");
      if (!order) {
        throw Object.assign(new Error("Ordem de serviço não encontrada."), { status: 404 });
      }
      if (order.pdvPaidAt) {
        throw Object.assign(new Error("Esta Ordem de Serviço já foi cobrada no PDV."), { status: 409 });
      }

      const parts = await tx
        .select()
        .from(orderPartsTable)
        .where(and(
          eq(orderPartsTable.userId, req.dbUser.id),
          eq(orderPartsTable.orderId, order.id),
          eq(orderPartsTable.status, "reserved"),
        ));

      const serviceCents = Math.round(parseFloat(order.price) * 100);
      const partsCents = parts.reduce((sum, p) => sum + Math.round(parseFloat(p.unitPrice) * 100) * p.quantity, 0);
      const discountCents = Math.round(discount * 100);
      const finalCents = Math.max(0, serviceCents + partsCents - discountCents);

      if (finalCents <= 0) {
        throw Object.assign(new Error("Total da OS deve ser maior que zero para cobrar."), { status: 400 });
      }

      const now = new Date();
      const [updatedOrder] = await tx
        .update(ordersTable)
        .set({ status: "pronto", pdvPaidAt: now })
        .where(eq(ordersTable.id, order.id))
        .returning();

      if (parts.length > 0) {
        await tx
          .update(orderPartsTable)
          .set({ status: "billed" })
          .where(and(
            eq(orderPartsTable.userId, req.dbUser.id),
            eq(orderPartsTable.orderId, order.id),
            eq(orderPartsTable.status, "reserved"),
          ));
      }

      const [cashEntry] = await tx
        .insert(cashFlowTable)
        .values({
          userId: req.dbUser.id,
          type: "income",
          amount: (finalCents / 100).toFixed(2),
          description: `OS #${String(order.id).padStart(4, "0")} (PDV): ${order.vehicleLabel || order.device} — ${order.clientName}${parts.length > 0 ? ` (+${parts.length} peça(s))` : ""}`,
          paymentMethod: PDV_METHODS[paymentMethodKey],
          category: "Oficina / OS",
        })
        .returning();

      await tx.insert(auditLogsTable).values({
        userId: req.dbUser.id,
        action: "CHECKOUT_SERVICE_ORDER",
        entity: "orders",
        entityId: String(order.id),
        description: `Cobrança da OS #${order.id} via PDV (${PDV_METHODS[paymentMethodKey]}): R$ ${(finalCents / 100).toFixed(2)}`,
      });

      return {
        order: fmt(updatedOrder, parts.map((p) => ({ ...p, status: "billed" }))),
        cashEntryId: cashEntry.id,
        totalCharged: finalCents / 100,
      };
    });

    await addPointsToUser(req.dbUser.id, 5);
    res.json(result);
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || "Erro ao finalizar cobrança da OS." });
  }
});

router.patch("/orders/:id/status", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const { status } = req.body;
  const [before] = await db.select().from(ordersTable)
    .where(and(eq(ordersTable.id, id), or(eq(ordersTable.userId, req.dbUser.id), eq(ordersTable.userId, "__catalog__"))));
  if (!before) { res.status(404).json({ error: "Não encontrado" }); return; }

  const [updated] = await db.update(ordersTable).set({ status })
    .where(and(eq(ordersTable.id, id), or(eq(ordersTable.userId, req.dbUser.id), eq(ordersTable.userId, "__catalog__")))).returning();
  if (!updated) { res.status(404).json({ error: "Não encontrado" }); return; }

  // Auto-lançamento no Fluxo de Caixa ao marcar OS como "pronto" apenas se não foi cobrada via PDV ainda
  if (status === "pronto" && before.status !== "pronto" && !before.pdvPaidAt && parseFloat(updated.price) > 0) {
    await db.insert(cashFlowTable).values({
      userId: req.dbUser.id,
      type: "income",
      amount: updated.price,
      description: `OS #${id} pronta: ${updated.vehicleLabel || updated.device} — ${updated.clientName}`,
      paymentMethod: "Dinheiro",
      category: "Serviços",
    });
    await addPointsToUser(req.dbUser.id, 5);
  }

  const parts = await db.select().from(orderPartsTable)
    .where(and(eq(orderPartsTable.userId, req.dbUser.id), eq(orderPartsTable.orderId, id)));
  res.json(fmt(updated, parts));
});

router.delete("/orders/:id", requireAuth, async (req, res) => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  await db.transaction(async (tx) => {
    const reservedParts = await tx
      .select()
      .from(orderPartsTable)
      .where(and(
        eq(orderPartsTable.userId, req.dbUser.id),
        eq(orderPartsTable.orderId, id),
        eq(orderPartsTable.status, "reserved"),
      ));

    for (const part of reservedParts) {
      const [product] = await tx
        .select()
        .from(productsTable)
        .where(and(eq(productsTable.id, part.productId), eq(productsTable.userId, req.dbUser.id)))
        .for("update");
      if (product) {
        const previousStock = product.stock;
        const newStock = previousStock + part.quantity;
        await tx.update(productsTable).set({ stock: newStock }).where(eq(productsTable.id, product.id));
        await tx.insert(stockMovementsTable).values({
          userId: req.dbUser.id,
          productId: product.id,
          productName: product.name,
          type: "in",
          quantity: part.quantity,
          previousStock,
          newStock,
          note: `Estorno automático ao excluir OS #${String(id).padStart(4, "0")}`,
        });
      }
    }

    await tx.delete(orderPartsTable).where(and(eq(orderPartsTable.orderId, id), eq(orderPartsTable.userId, req.dbUser.id)));
    await tx.delete(ordersTable).where(and(eq(ordersTable.id, id), or(eq(ordersTable.userId, req.dbUser.id), eq(ordersTable.userId, "__catalog__"))));
  });

  res.json({ success: true });
});

export default router;
