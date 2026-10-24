import { NextRequest } from "next/server";
import {
  handleMarketplaceProfileGet,
  handleMarketplaceProfilePut,
} from "@/lib/noro-data/marketplace/http";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  return handleMarketplaceProfileGet(request);
}

export async function PUT(request: NextRequest) {
  return handleMarketplaceProfilePut(request);
}
