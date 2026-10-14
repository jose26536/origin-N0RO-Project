import { NextRequest } from "next/server";
import { handleResendOutreachWebhook } from "@/lib/noro-data/outreach/webhook";
import { getOutreachService } from "@/lib/noro-data/outreach/runtime";
export const runtime="nodejs";
export async function POST(request:NextRequest) {
  const raw=await request.text();if(Buffer.byteLength(raw)>1048576)return Response.json({ok:false,code:"payload_too_large"},{status:413});
  const result=await handleResendOutreachWebhook(getOutreachService(),raw,{id:request.headers.get("svix-id")||"",timestamp:request.headers.get("svix-timestamp")||"",signature:request.headers.get("svix-signature")||""});
  return Response.json(result.body,{status:result.status});
}
