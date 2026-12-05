import { ArrowLeft, CreditCard } from "lucide-react";
import Link from "next/link";

export const metadata = { robots: { index: false } };

export default function CheckoutCancelPage() {
  return (
    <section className="grid min-h-[calc(100vh-17rem)] place-items-center bg-slate-50 px-4 py-16">
      <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xl shadow-slate-950/5">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-slate-100 text-slate-700">
          <CreditCard className="size-7" />
        </span>
        <h1 className="mt-6 text-3xl font-black tracking-tight text-slate-950">
          Checkout canceled
        </h1>
        <p className="mt-3 leading-7 text-slate-600">
          You were not charged. Return to pricing whenever you are ready to
          choose a credit pack.
        </p>
        <Link
          className="mt-8 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/20"
          href="/pricing"
        >
          <ArrowLeft className="size-4" />
          Return to pricing
        </Link>
      </div>
    </section>
  );
}
