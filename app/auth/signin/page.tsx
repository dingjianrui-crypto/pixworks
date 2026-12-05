import { ArrowLeft, ShieldCheck, Sparkles } from "lucide-react";
import Link from "next/link";

import { SignInButton } from "@/components/auth/sign-in-button";
import { Card } from "@/components/ui/card";

export const metadata = { robots: { index: false } };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; error?: string }>;
}) {
  const params = await searchParams;
  const callbackUrl =
    params.callbackUrl?.startsWith("/") ? params.callbackUrl : "/";

  return (
    <section className="grid min-h-[calc(100vh-17rem)] place-items-center bg-slate-50 px-4 py-16">
      <Card className="w-full max-w-md p-7 sm:p-9">
        <Link
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-blue-700"
          href="/"
        >
          <ArrowLeft className="size-4" />
          Back to Pixworks
        </Link>
        <span className="mt-8 grid size-12 place-items-center rounded-2xl bg-blue-600 text-white shadow-lg shadow-blue-600/20">
          <Sparkles className="size-6" />
        </span>
        <h1 className="mt-5 text-3xl font-black tracking-tight text-slate-950">
          Continue creating
        </h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          Sign in to generate images, use the editor, keep your creation
          history, and manage credits.
        </p>
        {params.error && (
          <p className="mt-4 rounded-xl bg-rose-50 p-3 text-sm font-medium text-rose-700">
            Google sign-in could not be completed. Please try again.
          </p>
        )}
        <SignInButton
          callbackUrl={callbackUrl}
          className="mt-7 h-12 w-full"
          label="Continue with Google"
        />
        <div className="mt-6 flex items-start gap-2 text-xs leading-5 text-slate-500">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-blue-600" />
          Pixworks uses Google only to verify your identity. We do not retain
          Google access or refresh tokens.
        </div>
      </Card>
    </section>
  );
}
