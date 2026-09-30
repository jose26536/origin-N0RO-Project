import { observeBehavior } from "@/lib/noro-data/behavior-request";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { publicSiteOrigin } from "@/lib/noro-data/billing";
import { customerReturnPath } from "@/lib/noro-data/oauth-return";

export async function GET(request: NextRequest) {
  await observeBehavior(request, "google_sign_in_attempt", undefined, "google");
  await observeBehavior(request, "sign_in_attempt", undefined, "google");
  const next = customerReturnPath(request.nextUrl.searchParams.get("next"));
  const callback = new URL("/auth/callback", publicSiteOrigin());
  callback.searchParams.set("next", next);
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: callback.toString(), skipBrowserRedirect: true } });
    if (!error && data.url) return NextResponse.redirect(data.url);
  } catch { /* Return a safe customer-facing error without credentials. */ }
  const failed = new URL("/auth", publicSiteOrigin());
  failed.searchParams.set("error", "google_unavailable");
  failed.searchParams.set("next", next);
  return NextResponse.redirect(failed);
}
