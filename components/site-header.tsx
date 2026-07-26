import { eq } from "drizzle-orm";

import { SiteHeaderClient } from "@/components/site-header-client";
import { isAdminEmail } from "@/lib/auth/admin-email";
import { getCurrentSession } from "@/lib/auth/session";
import { ensureUserProvisioned } from "@/lib/credits/provision-user";
import { db } from "@/lib/db";
import { creditAccounts } from "@/lib/db/schema";

export async function SiteHeader() {
  const session = await getCurrentSession();
  const userId = session?.user?.id;

  if (!userId) {
    return <SiteHeaderClient account={null} />;
  }

  await ensureUserProvisioned(userId);
  const [creditAccount] = await db
    .select({ balance: creditAccounts.balance })
    .from(creditAccounts)
    .where(eq(creditAccounts.userId, userId))
    .limit(1);

  return (
    <SiteHeaderClient
      account={{
        name: session.user?.name ?? null,
        email: session.user?.email ?? null,
        balance: (creditAccount?.balance ?? 0n).toString(),
        isAdmin: isAdminEmail(session.user?.email),
      }}
    />
  );
}
