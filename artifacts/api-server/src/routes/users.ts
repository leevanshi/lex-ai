import { Router } from "express";
import { ensureAuthenticatedDbUser, requireAuth } from "../lib/auth";

const router = Router();

router.get("/users/me", requireAuth, async (req, res): Promise<void> => {
  const u = await ensureAuthenticatedDbUser(req, res);
  if (!u) return;

  res.json({
    id: u.id,
    clerkId: u.clerkId,
    email: u.email,
    name: u.name,
    plan: u.plan,
    createdAt: u.createdAt.toISOString(),
  });
});

export default router;
