import "server-only";

import { notFound, redirect } from "next/navigation";

import { auth } from "@/lib/auth/config";
import { isAdminEmail } from "@/lib/auth/admin-email";
import { ensureUserProvisioned } from "@/lib/credits/provision-user";

export async function getCurrentAdmin() {
  const session = await auth();
  const userId = session?.user?.id;
  const email = session?.user?.email;

  if (!userId || !email || !isAdminEmail(email)) return null;

  await ensureUserProvisioned(userId);
  return {
    id: userId,
    name: session.user?.name ?? null,
    email,
  };
}

export async function requireCurrentAdmin(returnTo = "/admin") {
  const session = await auth();
  if (!session?.user?.id) {
    redirect(`/auth/signin?callbackUrl=${encodeURIComponent(returnTo)}`);
  }
  if (!session.user.email || !isAdminEmail(session.user.email)) {
    notFound();
  }

  await ensureUserProvisioned(session.user.id);
  return {
    id: session.user.id,
    name: session.user.name ?? null,
    email: session.user.email,
  };
}
