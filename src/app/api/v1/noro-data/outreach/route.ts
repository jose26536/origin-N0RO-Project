import { NextRequest } from "next/server";
import { serveOutreach } from "@/lib/noro-data/outreach/http";
export const runtime="nodejs";
export async function GET(request:NextRequest){return serveOutreach(request,"GET");}
export async function POST(request:NextRequest){return serveOutreach(request,"POST");}
