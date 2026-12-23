import { type Request, type Response, type NextFunction } from "express";
import { getAuth } from "@clerk/express";
import { eq } from "drizzle-orm";
import { db, usersTable, subscriptionsTable } from "@workspace/db";

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const auth = getAuth(req);
  const userId = auth?.userId;
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  (req as any).clerkUserId = userId;
  next();
}

/**
 * Looks up the authenticated Clerk user in PostgreSQL and auto-provisions
 * the user + default free subscription row idempotently on first access.
 */
export async function ensureAuthenticatedDbUser(
  req: Request,
  res: Response,
): Promise<typeof usersTable.$inferSelect | null> {
  const clerkUserId = (req as any).clerkUserId as string | undefined;
  if (!clerkUserId) {
    res.status(401).json({ error: "Unauthorized" });
    return null;
  }

  const existing = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.clerkId, clerkUserId))
    .limit(1);

  if (existing.length > 0) {
    return existing[0];
  }

  const auth = getAuth(req);
  const claimEmail = (auth as any)?.sessionClaims?.email;
  const email = typeof claimEmail === "string" ? claimEmail : "";

  const inserted = await db
    .insert(usersTable)
    .values({
      clerkId: clerkUserId,
      email,
      plan: "free",
    })
    .onConflictDoNothing({ target: usersTable.clerkId })
    .returning();

  const user =
    inserted[0] ??
    (
      await db
        .select()
        .from(usersTable)
        .where(eq(usersTable.clerkId, clerkUserId))
        .limit(1)
    )[0];

  if (!user) {
    res.status(500).json({ error: "Failed to provision user record" });
    return null;
  }

  const existingSub = await db
    .select({ id: subscriptionsTable.id })
    .from(subscriptionsTable)
    .where(eq(subscriptionsTable.userId, user.id))
    .limit(1);

  if (!existingSub.length) {
    await db.insert(subscriptionsTable).values({
      userId: user.id,
      plan: user.plan || "free",
      status: "active",
    });
  }

  return user;
}
