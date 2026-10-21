import { createHash } from "node:crypto";
import { db, traceRequestsTable, traceMembershipsTable } from "@workspace/db";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod/v4";
import { type TraceContext, type TraceRole, TraceError } from "./trace-context";
import { catalogAction } from "./trace-catalog";
import { receiveUnits } from "./trace-stock";
import { lotAction, unitAction } from "./trace-transitions";

const bodySchema = z.object({
  requestId: z.uuid(),
  action: z.enum(["create_part", "update_part", "create_supplier", "create_invoice", "create_vehicle", "receive", "unit_event", "block_lot", "release_lot", "grant_access", "revoke_access"]),
  payload: z.record(z.string(), z.unknown()),
});
export async function performTraceAction(context: TraceContext, input: unknown) {
  const body = bodySchema.parse(input);
  const fingerprint = createHash("sha256").update(JSON.stringify({ action: body.action, payload: body.payload, actorId: context.actorId })).digest("hex");
  return db.transaction(async tx => {
    // Shared ordering with financial operations protects cross-module stock.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${context.ownerId}, 14821))`);
    let ctx = context;
    if (context.actorId !== context.ownerId) {
      const [member] = await tx.select().from(traceMembershipsTable).where(and(eq(traceMembershipsTable.userId, context.ownerId), eq(traceMembershipsTable.memberId, context.actorId)));
      if (!member || !["manager", "technician", "viewer"].includes(member.role)) throw new TraceError(403, "Acesso revogado.");
      ctx = { ...context, role: member.role as TraceRole };
    }
    const [previous] = await tx.select().from(traceRequestsTable).where(and(eq(traceRequestsTable.userId, ctx.ownerId), eq(traceRequestsTable.requestId, body.requestId)));
    if (previous) {
      if (previous.fingerprint !== fingerprint) throw new TraceError(409, "Esta identificação já foi usada em outra operação.");
      return previous.response;
    }
    const id = body.action === "receive" ? await receiveUnits(tx, ctx, body.payload) :
      body.action === "unit_event" ? await unitAction(tx, ctx, body.payload) :
      body.action === "block_lot" || body.action === "release_lot" ? await lotAction(tx, ctx, body.action, body.payload) :
      await catalogAction(tx, ctx, body.action, body.payload);
    const response = { success: true, id, message: "Operação registrada com histórico e auditoria." };
    await tx.insert(traceRequestsTable).values({ userId: ctx.ownerId, requestId: body.requestId, fingerprint, response });
    return response;
  });
}
