import { getAuth } from "@clerk/express";
import type { RequestHandler } from "express";
import { db, usersTable, authIdentitiesTable, type User } from "@workspace/db";
import { eq } from "drizzle-orm";

declare global {
  namespace Express {
    interface Request {
      dbUser: User;
    }
  }
}

// The migrated external ID is the legacy subject, NOT Clerk's native user ID.
// Never replace a canonical account ID or move its business records.
export const requireAuth: RequestHandler = async (req, res, next) => {
  const auth = getAuth(req);
  if (!auth.userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const claims = auth.sessionClaims;
  const userId = typeof claims?.userId === "string" ? claims.userId : auth.userId;
  let [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);

  if (!user) {
    const [mapping] = await db.select().from(authIdentitiesTable)
      .where(eq(authIdentitiesTable.subjectId, userId)).limit(1);
    if (mapping) {
      [user] = await db.select().from(usersTable).where(eq(usersTable.id, mapping.userId)).limit(1);
      if (!user) {
        res.status(403).json({ error: "Não foi possível acessar a conta vinculada." });
        return;
      }
    }
  }

  if (!user) {
    const email = typeof claims?.email === "string" ? claims.email : null;
    if (email) {
      const [existing] = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
      if (existing) {
        // Only a cryptographically verified email claim may reconnect an account.
        if (claims?.email_verified !== true && claims?.emailVerified !== true) {
          res.status(403).json({ error: "Confirme seu e-mail para reconectar esta conta." });
          return;
        }
        user = existing;
      }
    }
    if (!user) {
      const [inserted] = await db.insert(usersTable).values({ id: userId }).onConflictDoNothing().returning();
      user = inserted;
      if (!user) {
        [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
      }
    }
  }
  if (!user) {
    res.status(403).json({ error: "Não foi possível acessar sua conta." });
    return;
  }
  req.dbUser = user;
  next();
};
