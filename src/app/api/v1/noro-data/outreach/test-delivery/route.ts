import { NextRequest } from "next/server";
import { serveTestDelivery } from "@/lib/noro-data/outreach/test-delivery-http";
export const runtime="nodejs";
export async function GET(request:NextRequest){return serveTestDelivery(request,"GET");}
export async function POST(request:NextRequest){return serveTestDelivery(request,"POST");}
