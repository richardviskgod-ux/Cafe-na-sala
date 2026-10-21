import {
  tracePartsTable, productsTable, traceUnitsTable, traceInvoicesTable, suppliersTable,
  documentsTable, traceVehiclesTable, clientsTable, traceMembershipsTable, usersTable, priceHistoryTable,
} from "@workspace/db";
import { and, eq, or, sql } from "drizzle-orm";
import { z } from "zod/v4";
import { type TraceContext, type TraceTx, TraceError, permit, partBody, idValue, optionalText, amount, day, traceEvent } from "./trace-context";

export async function catalogAction(tx: TraceTx, ctx: TraceContext, action: string, payload: unknown) {
  if (action === "grant_access" || action === "revoke_access") {
    permit(ctx, "access");
    if (action === "grant_access") {
      const b = z.object({ identity: z.string().trim().min(3).max(255), role: z.enum(["manager", "technician", "viewer"]) }).parse(payload);
      const [member] = await tx.select().from(usersTable).where(or(
        eq(usersTable.id, b.identity), sql`lower(${usersTable.email}) = lower(${b.identity})`,
      ));
      if (!member) throw new TraceError(404, "Conta não encontrada. A pessoa precisa entrar no sistema antes de receber acesso.");
      if (member.id === ctx.ownerId) throw new TraceError(400, "O proprietário já possui acesso completo.");
      const [row] = await tx.insert(traceMembershipsTable).values({ userId: ctx.ownerId, memberId: member.id, role: b.role })
        .onConflictDoUpdate({ target: [traceMembershipsTable.userId, traceMembershipsTable.memberId], set: { role: b.role } }).returning();
      await traceEvent(tx, ctx, { type: action, reason: "Perfil de acesso atualizado", details: { memberId: member.id, role: b.role } });
      return row.id;
    }
    const { id } = z.object({ id: idValue }).parse(payload);
    const [row] = await tx.delete(traceMembershipsTable).where(and(eq(traceMembershipsTable.id, id), eq(traceMembershipsTable.userId, ctx.ownerId))).returning();
    if (!row) throw new TraceError(404, "Acesso não encontrado.");
    await traceEvent(tx, ctx, { type: action, reason: "Acesso revogado", details: { memberId: row.memberId, previousRole: row.role } });
    return id;
  }
  permit(ctx, "manage");
  if (action === "create_part" || action === "update_part") {
    const b = (action === "update_part" ? partBody.extend({ id: idValue }) : partBody).parse(payload);
    const { name, price, costPrice, productId, ...metadataWithId } = b;
    const { id: ignored, ...metadata } = metadataWithId as typeof metadataWithId & { id?: number };
    let id: number;
    let before: unknown = null;
    if (action === "update_part") {
      id = idValue.parse((payload as { id?: unknown }).id);
      const [part] = await tx.select().from(tracePartsTable).where(and(eq(tracePartsTable.id, id), eq(tracePartsTable.userId, ctx.ownerId)));
      if (!part) throw new TraceError(404, "Peça não encontrada.");
      if (productId && productId !== part.productId) throw new TraceError(400, "O produto vinculado não pode ser trocado.");
      const [unit] = await tx.select({ id: traceUnitsTable.id }).from(traceUnitsTable).where(eq(traceUnitsTable.partId, id)).limit(1);
      if (unit && part.trackingMode !== metadata.trackingMode) throw new TraceError(409, "Não altere o modo de controle após cadastrar unidades.");
      const [product] = await tx.select().from(productsTable).where(eq(productsTable.id, part.productId));
      before = { ...part, product };
      if (product && Number(product.price) !== price) {
        await tx.insert(priceHistoryTable).values({
          userId: ctx.ownerId, productId: part.productId, productName: name,
          oldPrice: product.price, newPrice: price.toFixed(2), reason: "Alteração auditada pela rastreabilidade",
        });
      }
      await tx.update(tracePartsTable).set({ ...metadata, updatedAt: new Date() }).where(eq(tracePartsTable.id, id));
      await tx.update(productsTable).set({ name, price: price.toFixed(2), costPrice: costPrice.toFixed(2), sku: metadata.internalCode }).where(eq(productsTable.id, part.productId));
    } else {
      let linkedProductId = productId;
      if (linkedProductId) {
        const [product] = await tx.select().from(productsTable).where(and(eq(productsTable.id, linkedProductId), eq(productsTable.userId, ctx.ownerId))).for("update");
        if (!product) throw new TraceError(404, "Produto não encontrado nesta empresa.");
        await tx.update(productsTable).set({ name, price: price.toFixed(2), costPrice: costPrice.toFixed(2), sku: metadata.internalCode }).where(eq(productsTable.id, linkedProductId));
      } else {
        const [p] = await tx.insert(productsTable).values({ userId: ctx.ownerId, name, price: price.toFixed(2), costPrice: costPrice.toFixed(2), stock: 0, sku: metadata.internalCode }).returning();
        linkedProductId = p.id;
      }
      const [part] = await tx.insert(tracePartsTable).values({ ...metadata, userId: ctx.ownerId, productId: linkedProductId }).returning();
      id = part.id;
    }
    await traceEvent(tx, ctx, { type: action, partId: id, reason: action === "create_part" ? "Cadastro de peça rastreável" : "Cadastro de peça atualizado", details: { before, after: b } });
    return id;
  }
  if (action === "create_supplier") {
    const b = z.object({ name: z.string().trim().min(2).max(200), cnpj: optionalText, email: optionalText, phone: optionalText }).parse(payload);
    if (b.cnpj && !/^\d{14}$/.test(b.cnpj.replace(/\D/g, ""))) throw new TraceError(400, "CNPJ deve ter 14 dígitos.");
    if (b.email && !z.email().safeParse(b.email).success) throw new TraceError(400, "E-mail do fornecedor inválido.");
    const [supplier] = await tx.insert(suppliersTable).values({ ...b, userId: ctx.ownerId }).returning();
    await traceEvent(tx, ctx, { type: action, reason: "Fornecedor cadastrado", details: { supplierId: supplier.id, ...b } });
    return supplier.id;
  }
  if (action === "create_invoice") {
    const b = z.object({
      supplierId: idValue, number: z.string().trim().min(1).max(30),
      series: z.string().trim().min(1).max(10).default("1"),
      accessKey: optionalText.refine(v => !v || /^\d{44}$/.test(v), "A chave da NF-e deve conter 44 dígitos."),
      issuedAt: day, total: amount, notes: z.string().trim().max(2000).default(""),
    }).parse(payload);
    const [supplier] = await tx.select().from(suppliersTable).where(and(eq(suppliersTable.id, b.supplierId), eq(suppliersTable.userId, ctx.ownerId)));
    if (!supplier) throw new TraceError(404, "Fornecedor não encontrado nesta empresa.");
    const [document] = await tx.insert(documentsTable).values({
      userId: ctx.ownerId, title: `Entrada ${b.number}/${b.series} — ${supplier.name}`,
      category: "Nota fiscal de entrada", description: JSON.stringify(b),
    }).returning();
    const [invoice] = await tx.insert(traceInvoicesTable).values({ ...b, total: b.total.toFixed(2), userId: ctx.ownerId, documentId: document.id }).returning();
    await traceEvent(tx, ctx, { type: action, reason: "Documento fiscal de entrada registrado (informação declarada)", details: { invoiceId: invoice.id, ...b } });
    return invoice.id;
  }
  if (action === "create_vehicle") {
    const b = z.object({
      clientId: idValue, model: z.string().trim().min(2).max(200),
      plate: z.string().trim().toUpperCase().transform(v => v.replace(/[\s-]/g, "")).pipe(z.string().regex(/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/, "Placa brasileira inválida.")),
      vin: z.string().trim().toUpperCase().regex(/^[A-HJ-NPR-Z0-9]{17}$/, "VIN deve ter 17 caracteres válidos, sem I, O ou Q."),
    }).parse(payload);
    const [client] = await tx.select().from(clientsTable).where(and(eq(clientsTable.id, b.clientId), eq(clientsTable.userId, ctx.ownerId)));
    if (!client) throw new TraceError(404, "Cliente não encontrado nesta empresa.");
    const [vehicle] = await tx.insert(traceVehiclesTable).values({ ...b, userId: ctx.ownerId }).returning();
    await traceEvent(tx, ctx, { type: action, reason: "Veículo vinculado ao cliente", details: { vehicleId: vehicle.id, ...b } });
    return vehicle.id;
  }
  throw new TraceError(400, "Operação de cadastro desconhecida.");
}
