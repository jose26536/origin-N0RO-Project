import { NextRequest } from "next/server";
import { handleCompanyDataDatasets } from "@/lib/noro-data/company-data/http";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  return handleCompanyDataDatasets(request);
}
