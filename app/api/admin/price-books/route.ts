import { NextResponse } from "next/server";

import { getCurrentAdmin } from "@/lib/auth/admin";
import {
  priceBookAdminActionSchema,
  type PriceBookAdminResponse,
} from "@/lib/pricing/admin-contracts";
import {
  activateDraftPriceBook,
  cloneActivePriceBook,
  listAdminPriceBooks,
  PriceBookAdminError,
  updateDraftPriceBook,
} from "@/lib/pricing/admin-service";

export const dynamic = "force-dynamic";

function response(body: PriceBookAdminResponse, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function errorResponse(status: number, code: string, message: string) {
  return NextResponse.json(
    { error: { code, message } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function GET() {
  if (!(await getCurrentAdmin())) {
    return errorResponse(403, "FORBIDDEN", "Administrator access is required.");
  }
  return response({ books: await listAdminPriceBooks() });
}

export async function POST(request: Request) {
  if (!(await getCurrentAdmin())) {
    return errorResponse(403, "FORBIDDEN", "Administrator access is required.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, "INVALID_JSON", "The request body is invalid.");
  }
  const parsed = priceBookAdminActionSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      400,
      "INVALID_PRICE_BOOK_ACTION",
      parsed.error.issues[0]?.message ?? "The price-book action is invalid.",
    );
  }

  try {
    let selectedId: string | undefined;
    if (parsed.data.action === "clone") {
      selectedId = await cloneActivePriceBook(parsed.data.version);
    } else if (parsed.data.action === "update") {
      selectedId = parsed.data.priceBookId;
      await updateDraftPriceBook(parsed.data);
    } else {
      selectedId = parsed.data.priceBookId;
      await activateDraftPriceBook(parsed.data);
    }

    return response(
      { books: await listAdminPriceBooks(), selectedId },
      parsed.data.action === "clone" ? 201 : 200,
    );
  } catch (error) {
    if (error instanceof PriceBookAdminError) {
      return errorResponse(error.status, error.code, error.message);
    }
    console.error("Price-book administration failed", { error });
    return errorResponse(
      500,
      "PRICE_BOOK_ADMIN_FAILED",
      "The price-book action could not be completed.",
    );
  }
}
