import { clerkClient } from "@clerk/express";
import { db, usersTable, authIdentitiesTable } from "@workspace/db";
import { eq, isNotNull, notExists, and } from "drizzle-orm";
import { logger } from "./logger";

/**
 * One-time legacy-account linking, OUTSIDE the request path. Clerk's session
 * template does not guarantee an email-verification claim, so never assume
 * sessionClaims.email alone is proof for reconnecting an existing account.
 * On startup, verify legacy email links against Clerk and persist only the
 * subject -> canonical account mapping, not a copy of identity/profile fields.
 */
export async function linkLegacyClerkAccounts(): Promise<void> {
  const pending = await db.select({ id: usersTable.id, email: usersTable.email })
    .from(usersTable)
    .where(and(
      isNotNull(usersTable.email),
      notExists(db.select().from(authIdentitiesTable).where(eq(authIdentitiesTable.userId, usersTable.id))),
    ));
  if (!pending.length) return;

  const localById = new Map(pending.map((u) => [u.id, u]));
  const localByEmail = new Map(pending.map((u) => [u.email, u]));
  let linked = 0;
  for (let offset = 0; ; offset += 100) {
    const page = await clerkClient.users.getUserList({ limit: 100, offset });
    for (const identity of page.data) {
      const subjectId = identity.externalId ?? identity.id;
      const primaryEmail = identity.emailAddresses.find((e) => e.id === identity.primaryEmailAddressId);
      const byId = localById.get(subjectId);
      const byVerifiedEmail = primaryEmail?.verification?.status === "verified"
        ? localByEmail.get(primaryEmail.emailAddress)
        : undefined;
      const local = byId ?? byVerifiedEmail;
      if (!local) continue;
      // Never overwrite an established link, including under concurrent boots.
      await db.insert(authIdentitiesTable).values({ subjectId, userId: local.id }).onConflictDoNothing();
      const [mapping] = await db.select().from(authIdentitiesTable)
        .where(eq(authIdentitiesTable.subjectId, subjectId)).limit(1);
      if (mapping?.userId !== local.id) throw new Error("Conflicting legacy account identity mapping");
      linked++;
    }
    if (offset + page.data.length >= page.totalCount || !page.data.length) break;
  }
  logger.info({ linked }, "Legacy account continuity verified");
}
