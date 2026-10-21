import { db, traceMembershipsTable, type User } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { z } from "zod/v4";

export type TraceTx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type TraceRole = "owner" | "manager" | "technician" | "viewer";
export type TraceContext = { ownerId: string; actorId: string; actorName: string; role: TraceRole };
export class TraceError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export const permissions = (role: TraceRole) => ({
  manage: role === "owner" || role === "manager",
  operate: role !== "viewer",
  release: role === "owner" || role === "manager",
  access: role === "owner",
});
export function permit(ctx: TraceContext, permission: keyof ReturnType<typeof permissions>) {
  if (!permissions(ctx.role)[permission]) throw new TraceError(403, "Seu perfil não autoriza esta operação.");
}
export async function traceContext(user: User, ownerId: string): Promise<TraceContext> {
  let role: TraceRole = "owner";
  if (ownerId !== user.id) {
    const [membership] = await db.select().from(traceMembershipsTable).where(and(
      eq(traceMembershipsTable.userId, ownerId), eq(traceMembershipsTable.memberId, user.id),
    ));
    if (!membership || !["manager", "technician", "viewer"].includes(membership.role)) {
      throw new TraceError(403, "Você não tem acesso à rastreabilidade desta empresa.");
    }
    role = membership.role as TraceRole;
  }
  return { ownerId, role, actorId: user.id, actorName: [user.firstName, user.lastName].filter(Boolean).join(" ") || user.email || "Usuário autenticado" };
}
export const idValue = z.number().int().positive();
export const optionalText = z.string().trim().max(500).nullish().transform(v => v || null);
export const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe uma data válida.")
  .refine(v => !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v, "Data inválida.");
export const optionalDay = day.nullish().transform(v => v || null);
export const amount = z.number().finite().min(0).max(99_999_999.99);
export const reasonValue = z.string().trim().min(3, "Informe o motivo, com pelo menos 3 caracteres.").max(1000);
export function validGtin(value: string) {
  if (!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(value)) return false;
  const digits = [...value].map(Number);
  const check = digits.pop()!;
  return (10 - digits.reverse().reduce((sum, n, i) => sum + n * (i % 2 === 0 ? 3 : 1), 0) % 10) % 10 === check;
}
export const partBody = z.object({
  name: z.string().trim().min(2).max(200),
  productId: idValue.optional(),
  internalCode: z.string().trim().toUpperCase().min(1).max(64).regex(/^[A-Z0-9._/-]+$/, "Código interno inválido."),
  description: z.string().trim().max(4000).default(""),
  manufacturer: z.string().trim().max(200).default(""),
  brand: z.string().trim().max(150).default(""),
  model: z.string().trim().max(150).default(""),
  gtin: optionalText.refine(v => !v || validGtin(v), "GTIN/EAN inválido: confira o tamanho e o dígito verificador."),
  trackingMode: z.enum(["unit", "lot", "serial"]),
  price: amount, costPrice: amount,
  requiresInmetro: z.boolean().default(false),
  certificationNumber: optionalText, certificationSeal: optionalText, certificationExpiresAt: optionalDay,
});
export async function traceEvent(tx: TraceTx, ctx: TraceContext, data: {
  type: string; reason: string; unitId?: number; partId?: number; lotId?: number;
  happenedAt?: Date; details?: Record<string, unknown>;
}) {
  const { traceEventsTable, auditLogsTable } = await import("@workspace/db");
  await tx.insert(traceEventsTable).values({
    userId: ctx.ownerId, actorId: ctx.actorId, actorName: ctx.actorName, ...data,
  });
  // Audit is part of the SAME transaction, never best-effort for traceability.
  await tx.insert(auditLogsTable).values({
    userId: ctx.ownerId, action: data.type, entity: "traceability",
    entityId: String(data.unitId ?? data.partId ?? data.lotId ?? ""),
    description: data.reason,
    details: { ...data.details, actorId: ctx.actorId, actorName: ctx.actorName, role: ctx.role },
  });
}
