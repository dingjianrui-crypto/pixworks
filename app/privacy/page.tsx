import { pageMetadata } from "@/lib/search";

export const metadata = pageMetadata("/privacy");

export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <p className="text-xs font-black tracking-[0.16em] text-blue-700 uppercase">
        Legal
      </p>
      <h1 className="mt-3 text-4xl font-black tracking-tight text-slate-950">
        Privacy Policy
      </h1>
      <div className="mt-8 space-y-7 text-sm leading-7 text-slate-600">
        <p>
          This launch policy explains how Pixworks handles account information,
          prompts, uploaded images, generated outputs, and payment events. Final
          legal copy will be reviewed before production release.
        </p>
        <section>
          <h2 className="text-lg font-black text-slate-950">Images</h2>
          <p className="mt-2">
            Canonical source images and generated outputs are stored privately.
            When a model requires a public URL, Pixworks creates a temporary
            high-entropy copy and removes it after processing.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-black text-slate-950">Account data</h2>
          <p className="mt-2">
            Google verifies your identity. Pixworks stores its own user,
            linked-account, and revocable session records and does not retain
            Google access or refresh tokens for login-only access.
          </p>
        </section>
      </div>
    </article>
  );
}
