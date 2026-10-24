import { getOutreachService } from "@/lib/noro-data/outreach/runtime";
import { serveSmartleadWebhook } from "@/lib/noro-data/outreach/smartlead-webhook";
export const runtime = "nodejs";
export async function POST(request: Request) {
  return serveSmartleadWebhook(request, getOutreachService());
}
