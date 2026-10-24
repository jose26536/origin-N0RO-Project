import { NextRequest } from "next/server";
import { handleMarketplaceImportCancel } from "@/lib/noro-data/marketplace/http";

export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string; importId: string }> },
) {
  const { id, importId } = await context.params;
  return handleMarketplaceImportCancel(request, id, importId);
}
