import { PrototypeHome } from "@/components/generator/prototype-home";
import { getCurrentSession } from "@/lib/auth/session";
import { getConfiguredTrialCredits } from "@/lib/env";

import { pageMetadata, siteOrigin } from "@/lib/search";

export const metadata = pageMetadata("/");

export default async function HomePage() {
  const session = await getCurrentSession();

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: "Pixworks AI",
            url: new URL("/", siteOrigin).href,
          }).replace(/</g, "\\u003c"),
        }}
      />
      <PrototypeHome
        signupCredits={getConfiguredTrialCredits()}
        userId={session?.user?.id ?? null}
      />
    </>
  );
}
