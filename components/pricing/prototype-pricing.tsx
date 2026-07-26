"use client";

import { signIn } from "next-auth/react";
import Link from "next/link";
import { useState } from "react";

import type { CreditPackCode } from "@/lib/stripe/packs";

const packs = [
  {
    id: "starter",
    name: "Starter",
    description:
      "For quick edits, small campaigns, and first Pixworks AI tests.",
    price: "10",
    credits: "10,000 credits",
    cta: "Get Starter",
    featured: false,
    features: [
      "One-time credit purchase",
      "Exact task pricing shown first",
      "Failed generations are refunded",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    description:
      "For higher-volume product, creator, and marketing workflows.",
    price: "50",
    credits: "50,500 credits",
    cta: "Get Pro",
    featured: true,
    features: [
      "50,000 credits plus 500 bonus",
      "One-time purchase with no subscription",
      "Failed generations are refunded",
    ],
  },
] as const;

export function PrototypePricing({ signedIn }: { signedIn: boolean }) {
  const [checkoutStatus, setCheckoutStatus] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<{
    packCode: CreditPackCode;
    message: string;
  } | null>(null);
  const [pendingPack, setPendingPack] = useState<CreditPackCode | null>(null);

  async function choosePack(packCode: CreditPackCode) {
    if (!signedIn) {
      void signIn("google", { callbackUrl: "/pricing" });
      return;
    }

    setPendingPack(packCode);
    setCheckoutError(null);
    setCheckoutStatus("Opening secure Stripe Checkout…");

    try {
      const response = await fetch("/api/checkout/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packCode }),
      });
      const body = (await response.json()) as
        | { url: string }
        | { error?: { message?: string } };
      if (response.status === 401) {
        await signIn("google", { callbackUrl: "/pricing" });
        return;
      }
      if (!response.ok || !("url" in body)) {
        throw new Error(
          "error" in body
            ? body.error?.message
            : "Secure checkout could not be opened.",
        );
      }
      window.location.assign(body.url);
    } catch (error) {
      setCheckoutStatus(null);
      setCheckoutError({
        packCode,
        message:
          error instanceof Error
            ? error.message
            : "Secure checkout could not be opened.",
      });
      setPendingPack(null);
    }
  }

  return (
    <main className="pricing-container" data-od-id="pricing-page">
      <section data-od-id="pricing-guide">
        <div className="guide-header">
          <h1 className="guide-title">Pixworks AI Pricing</h1>
          <p className="guide-subtitle">
            Get faster processing and higher-quality image edits with Pixworks
            credit bundles. Checkout is handled through Stripe.
          </p>
        </div>

        <div className="price-band" data-od-id="pricing-bundles">
          {packs.map((pack) => (
            <article
              className={`price-card ${pack.featured ? "featured" : ""}`}
              data-od-id={`pricing-${pack.id}`}
              key={pack.id}
            >
              {pack.featured && (
                <div className="popular-badge">Most Popular</div>
              )}
              <div className="plan-kicker">{pack.name}</div>
              <h2>{pack.name}</h2>
              <p className="plan-subtitle">{pack.description}</p>
              <div className="price-row">
                <span className="currency">$</span>
                <span className="price-value">{pack.price}</span>
                <span className="price-term">one time</span>
              </div>
              <div className="credit-count">{pack.credits}</div>
              <button
                className="plan-button"
                disabled={pendingPack !== null}
                onClick={() => void choosePack(pack.id)}
                type="button"
              >
                {pendingPack === pack.id ? "Opening checkout…" : pack.cta}
              </button>
              {pendingPack === pack.id && checkoutStatus && (
                <div aria-live="polite" className="checkout-status">
                  {checkoutStatus}
                </div>
              )}
              {pendingPack === null &&
                checkoutError?.packCode === pack.id && (
                  <div
                    aria-live="assertive"
                    className="checkout-status checkout-status-error"
                  >
                    {checkoutError.message}
                  </div>
                )}
              <ul className="plan-features">
                {pack.features.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
            </article>
          ))}

          <article
            className="price-card"
            data-od-id="pricing-enterprise"
          >
            <div className="plan-kicker">Enterprise</div>
            <h2>Enterprise</h2>
            <p className="plan-subtitle">
              For shared teams that need managed credits and billing support.
            </p>
            <div className="price-row">
              <span className="price-value enterprise-price">Custom</span>
            </div>
            <div className="credit-count">Workspace credit plan</div>
            <Link className="plan-button" href="/contact">
              Contact Sales
            </Link>
            <ul className="plan-features">
              <li>Team credit allocation</li>
              <li>Shared creation history</li>
              <li>Stripe invoice support</li>
            </ul>
          </article>
        </div>

        <section
          className="payment-card"
          data-od-id="stripe-payment-card"
          id="stripe-guide"
        >
          <div className="tabs-container" data-od-id="payment-method-tabs">
            <span className="tab-btn">
              <span className="stripe-mark">S</span>
              Stripe Checkout
            </span>
          </div>
          <div className="guide-content">
            <h2 className="content-title">Pay with Stripe</h2>
            <p className="content-intro">
              Select a Pixworks AI credit bundle, confirm your billing details,
              and complete payment with card, Apple Pay, Google Pay, or any
              payment method enabled in Stripe Checkout.
            </p>
            <div className="notice-box">
              <strong>Payment method:</strong> Pixworks AI uses secure Stripe
              Checkout for one-time credit purchases.
            </div>
            <h3 className="step-title">
              Step 1: Choose a credit bundle
            </h3>
            <p className="text-body">
              Start from the bundle cards above, then continue to Stripe
              Checkout. The selected package is shown before payment.
            </p>
            <div className="package-example">
              <span className="package-name">
                Example package: Pro - 50,500 Pixworks credits
              </span>
              <span className="secure-badge">Stripe secure checkout</span>
            </div>
            <h3 className="step-title">Step 2: Enter payment details</h3>
            <ol className="list-decimal-custom">
              <li>
                Confirm the package name, credit amount, and billing email.
              </li>
              <li>
                Enter card details or choose a supported wallet inside Stripe.
              </li>
              <li>
                Review taxes or workspace billing details before submitting.
              </li>
            </ol>
            <h3 className="step-title">Step 3: Return to Pixworks AI</h3>
            <p className="text-body">
              After payment succeeds, Stripe redirects users back to Pixworks
              AI and the new credits appear in the workspace balance.
            </p>
            <ul className="list-disc-custom">
              <li>Successful payments show a confirmation state.</li>
              <li>
                Failed or canceled payments return users to pricing to try
                again.
              </li>
              <li>Receipts are sent by Stripe to the billing email.</li>
            </ul>
          </div>
        </section>
      </section>
    </main>
  );
}
