import { NextRequest } from "next/server";
import { handleCompanyDataDatasetPurchase } from "@/lib/noro-data/company-data/http";

export const runtime = "nodejs";

/**
 * Commercial purchase intent for a niche dataset.
 * Currently always returns purchase_disabled until redistribution rights are confirmed
 * and live payments are explicitly approved.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleCompanyDataDatasetPurchase(request, id);
}
