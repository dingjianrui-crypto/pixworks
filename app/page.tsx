import { PrototypeHome } from "@/components/generator/prototype-home";
import { getCurrentSession } from "@/lib/auth/session";

export default async function HomePage() {
  const session = await getCurrentSession();

  return <PrototypeHome userId={session?.user?.id ?? null} />;
}
