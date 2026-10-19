import { NextRequest } from "next/server";
import {
  handleMarketplaceDatasetCreate,
  handleMarketplaceSellerDatasetsGet,
} from "@/lib/noro-data/marketplace/http";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  return handleMarketplaceSellerDatasetsGet(request);
}

export async function POST(request: NextRequest) {
  return handleMarketplaceDatasetCreate(request);
}
