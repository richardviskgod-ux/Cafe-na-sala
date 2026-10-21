import { requireAuth } from "../middlewares/requireAuth";
import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { profileTable } from "@workspace/db/schema";
import { eq, sql } from "drizzle-orm";

const router: IRouter = Router();

async function getOrCreateProfile(userId: string) {
  const existing = await db.select().from(profileTable).where(eq(profileTable.userId, userId)).limit(1);
  if (existing.length > 0) return existing[0];
  const [created] = await db.insert(profileTable).values({ userId, points: 0 }).returning();
  return created;
}

export async function addPointsToUser(userId: string, points: number) {
  try {
    await db.insert(profileTable)
      .values({ userId, points })
      .onConflictDoUpdate({
        target: profileTable.userId,
        set: { points: sql`${profileTable.points} + ${points}`, updatedAt: sql`now()` },
      });
  } catch {}
}

router.get("/profile", requireAuth, async (req, res) => {
  const profile = await getOrCreateProfile(req.dbUser.id);
  res.json(profile);
});

router.patch("/profile", requireAuth, async (req, res) => {
  const { displayName, avatarUrl } = req.body;
  await db.insert(profileTable)
    .values({ userId: req.dbUser.id, displayName: displayName || null, avatarUrl: avatarUrl || null, points: 0 })
    .onConflictDoUpdate({
      target: profileTable.userId,
      set: {
        displayName: displayName || null,
        avatarUrl: avatarUrl || null,
        updatedAt: sql`now()`,
      },
    });
  const profile = await getOrCreateProfile(req.dbUser.id);
  res.json(profile);
});

router.get("/profile/ranking", requireAuth, async (req, res) => {
  const profiles = await db.select().from(profileTable).orderBy(sql`${profileTable.points} desc`).limit(10);
  res.json(profiles);
});

export default router;
