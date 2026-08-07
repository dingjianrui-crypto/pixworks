import { PrototypeDecomposer } from "@/components/decomposer/prototype-decomposer";
import { getCurrentSession } from "@/lib/auth/session";

export default async function DecomposerPage() {
  const session = await getCurrentSession();

  return (
    <PrototypeDecomposer
      signedIn={Boolean(session?.user)}
      userId={session?.user?.id ?? null}
    />
  );
}
