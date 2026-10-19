import { NextRequest } from "next/server";
import { handleCompanyDataDatasetGet } from "@/lib/noro-data/company-data/http";

export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleCompanyDataDatasetGet(request, id);
}
