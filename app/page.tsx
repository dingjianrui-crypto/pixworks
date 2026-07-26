import { PrototypeHome } from "@/components/generator/prototype-home";
import { getCurrentSession } from "@/lib/auth/session";
import { getConfiguredTrialCredits } from "@/lib/env";

export default async function HomePage() {
  const session = await getCurrentSession();

  return (
    <PrototypeHome
      signupCredits={getConfiguredTrialCredits()}
      userId={session?.user?.id ?? null}
    />
  );
}
