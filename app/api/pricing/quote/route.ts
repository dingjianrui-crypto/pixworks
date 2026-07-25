import { randomUUID } from "node:crypto";

import { NextResponse } from "next/server";

import { pricingQuoteRequestSchema } from "@/lib/pricing/contracts";
import {
  getPricingQuote,
  PricingConfigurationError,
} from "@/lib/pricing/quote";

export const dynamic = "force-dynamic";

function errorResponse(
  status: number,
  code: string,
  message: string,
  requestId: string,
) {
  return NextResponse.json(
    { error: { code, message, requestId } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const requestId = randomUUID();
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return errorResponse(
      400,
      "INVALID_JSON",
      "The request body must be valid JSON.",
      requestId,
    );
  }

  const parsed = pricingQuoteRequestSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      400,
      "INVALID_PRICING_REQUEST",
      parsed.error.issues[0]?.message ?? "The pricing request is invalid.",
      requestId,
    );
  }

  try {
    const quote = await getPricingQuote(parsed.data);
    return NextResponse.json(quote, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof PricingConfigurationError) {
      console.error("Pricing configuration error", { requestId, error });
      return errorResponse(
        503,
        "PRICING_UNAVAILABLE",
        "Pricing is temporarily unavailable. Please try again.",
        requestId,
      );
    }

    console.error("Pricing quote failed", { requestId, error });
    return errorResponse(
      500,
      "PRICING_QUOTE_FAILED",
      "The price could not be calculated. Please try again.",
      requestId,
    );
  }
}
