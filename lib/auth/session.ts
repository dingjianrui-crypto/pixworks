import "server-only";

import { redirect } from "next/navigation";

import { auth } from "@/lib/auth/config";
import { ensureUserProvisioned } from "@/lib/credits/provision-user";

export async function getCurrentSession() {
  return auth();
}

export async function requireCurrentUser(returnTo = "/") {
  const session = await getCurrentSession();
  const userId = session?.user?.id;

  if (!userId) {
    redirect(`/auth/signin?callbackUrl=${encodeURIComponent(returnTo)}`);
  }

  await ensureUserProvisioned(userId);

  return {
    id: userId,
    name: session.user?.name ?? null,
    email: session.user?.email ?? null,
    image: session.user?.image ?? null,
  };
}
