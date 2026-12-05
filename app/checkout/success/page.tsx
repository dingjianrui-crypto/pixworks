import { createHash } from "node:crypto";

import { and, eq } from "drizzle-orm";
import { CheckCircle2, Clock3 } from "lucide-react";
import Link from "next/link";

import { requireCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { payments } from "@/lib/db/schema";
import { getServerEnv } from "@/lib/env";
import { createStripeClient } from "@/lib/stripe/client";
import { processStripeCheckoutEvent } from "@/lib/stripe/fulfillment";

export const metadata = { robots: { index: false } };

export const dynamic = "force-dynamic";

async function findPayment(userId: string, checkoutSessionId: string) {
  const [payment] = await db
    .select({
      status: payments.status,
      credits: payments.credits,
      packCode: payments.packCode,
    })
    .from(payments)
    .where(
      and(
        eq(payments.userId, userId),
        eq(payments.stripeCheckoutSessionId, checkoutSessionId),
      ),
    )
    .limit(1);

  return payment;
}

export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  const user = await requireCurrentUser("/pricing");
  const { session_id: checkoutSessionId } = await searchParams;
  let payment = checkoutSessionId
    ? await findPayment(user.id, checkoutSessionId)
    : undefined;

  if (checkoutSessionId && payment?.status === "created") {
    try {
      const env = getServerEnv();
      if (env.STRIPE_SECRET_KEY) {
        await processStripeCheckoutEvent({
          stripe: createStripeClient(env.STRIPE_SECRET_KEY),
          eventId: `reconcile:${checkoutSessionId}`,
          eventType: "checkout.session.completed",
          checkoutSessionId,
          payloadSha256: createHash("sha256")
            .update(`checkout-success:${checkoutSessionId}`)
            .digest("hex"),
        });
        payment = await findPayment(user.id, checkoutSessionId);
      }
    } catch {
      // The verified webhook remains authoritative and will retry fulfillment.
    }
  }

  const paid = payment?.status === "paid";

  return (
    <section className="grid min-h-[calc(100vh-17rem)] place-items-center bg-slate-50 px-4 py-16">
      <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xl shadow-slate-950/5">
        <span
          className={`mx-auto grid size-14 place-items-center rounded-2xl ${
            paid
              ? "bg-emerald-100 text-emerald-700"
              : "bg-blue-100 text-blue-700"
          }`}
        >
          {paid ? (
            <CheckCircle2 className="size-7" />
          ) : (
            <Clock3 className="size-7" />
          )}
        </span>
        <h1 className="mt-6 text-3xl font-black tracking-tight text-slate-950">
          {paid ? "Credits added" : "Payment received"}
        </h1>
        <p className="mt-3 leading-7 text-slate-600">
          {paid && payment
            ? `${payment.credits.toString()} credits were added to your Pixworks account.`
            : "Stripe is confirming the payment. Your credits will appear automatically when confirmation completes."}
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link
            className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/20"
            href="/"
          >
            Start creating
          </Link>
          <Link
            className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-bold text-slate-700"
            href="/pricing"
          >
            Back to pricing
          </Link>
        </div>
      </div>
    </section>
  );
}
