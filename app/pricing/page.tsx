import { PrototypePricing } from "@/components/pricing/prototype-pricing";
import { getCurrentSession } from "@/lib/auth/session";

import { pageMetadata } from "@/lib/search";

export const metadata = pageMetadata("/pricing");

export default async function PricingPage() {
  const session = await getCurrentSession();

  return <PrototypePricing signedIn={Boolean(session?.user)} />;
}
