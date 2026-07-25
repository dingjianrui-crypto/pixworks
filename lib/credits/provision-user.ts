import "server-only";

import { eq, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import {
  creditAccounts,
  creditLedger,
  users,
} from "@/lib/db/schema";
import { getConfiguredTrialCredits } from "@/lib/env";

export async function ensureUserProvisioned(userId: string) {
  const trialCredits = BigInt(getConfiguredTrialCredits());

  await db.transaction(async (tx) => {
    await tx.execute(
      sql`select ${users.id} from ${users} where ${users.id} = ${userId} for update`,
    );

    await tx
      .insert(creditAccounts)
      .values({ userId, balance: 0n, version: 0n })
      .onConflictDoNothing();

    const [account] = await tx
      .select({ balance: creditAccounts.balance })
      .from(creditAccounts)
      .where(eq(creditAccounts.userId, userId))
      .for("update");

    if (!account) {
      throw new Error(`Credit account was not created for user ${userId}`);
    }

    const balanceAfter = account.balance + trialCredits;

    const inserted = await tx
      .insert(creditLedger)
      .values({
        userId,
        type: "trial_grant",
        amount: trialCredits,
        balanceAfter,
        idempotencyKey: `trial:${userId}`,
        metadata: { source: "new_user_grant" },
      })
      .onConflictDoNothing({
        target: creditLedger.idempotencyKey,
      })
      .returning({ id: creditLedger.id });

    if (inserted.length > 0) {
      await tx
        .update(creditAccounts)
        .set({
          balance: sql`${creditAccounts.balance} + ${trialCredits}`,
          version: sql`${creditAccounts.version} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(creditAccounts.userId, userId));
    }

    await tx
      .update(users)
      .set({ provisionedAt: new Date(), updatedAt: new Date() })
      .where(eq(users.id, userId));
  });
}
