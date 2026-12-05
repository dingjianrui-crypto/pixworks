import { pageMetadata } from "@/lib/search";

export const metadata = pageMetadata("/terms");

export default function TermsPage() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <p className="text-xs font-black tracking-[0.16em] text-blue-700 uppercase">
        Legal
      </p>
      <h1 className="mt-3 text-4xl font-black tracking-tight text-slate-950">
        Terms and Conditions
      </h1>
      <div className="mt-8 space-y-7 text-sm leading-7 text-slate-600">
        <p>
          These launch terms describe the permitted use of Pixworks AI,
          one-time credits, generated content, and account responsibilities.
          Final legal copy will be reviewed before production release.
        </p>
        <section>
          <h2 className="text-lg font-black text-slate-950">Acceptable use</h2>
          <p className="mt-2">
            Do not use Pixworks to create unlawful, harmful, deceptive, or
            rights-infringing content. Model requests are subject to provider
            content-policy enforcement.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-black text-slate-950">Credits</h2>
          <p className="mt-2">
            Credits are purchased once, pre-charged before generation, and
            returned in full when a Pixworks generation task fails.
          </p>
        </section>
      </div>
    </article>
  );
}
