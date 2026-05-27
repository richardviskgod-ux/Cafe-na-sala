import { db, auditLogsTable } from "@workspace/db";

export async function logAudit(opts: {
  userId: string;
  action: string;
  entity: string;
  entityId?: string | number;
  description: string;
  details?: Record<string, any>;
}) {
  try {
    await db.insert(auditLogsTable).values({
      userId: opts.userId,
      action: opts.action,
      entity: opts.entity,
      entityId: opts.entityId !== undefined ? String(opts.entityId) : null,
      description: opts.description,
      details: opts.details ?? null,
    });
  } catch {
    // Non-blocking: audit failures should never break the main flow
  }
}
