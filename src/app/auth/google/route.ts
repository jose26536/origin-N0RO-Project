import { authProduct, oauthInitiationRedirect } from "@/lib/noro-data/observability-flow";
import { observeBehavior } from "@/lib/noro-data/behavior-request";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { publicSiteOrigin } from "@/lib/noro-data/billing";
import { customerReturnPath } from "@/lib/noro-data/oauth-return";

export async function GET(request: NextRequest) {
  const next = customerReturnPath(request.nextUrl.searchParams.get("next"));
  const origin = publicSiteOrigin();
  const canonical = oauthInitiationRedirect(request.headers.get("host"), origin, next);
  if (canonical) return NextResponse.redirect(canonical);
  const product = authProduct(next);
  await observeBehavior(request, "google_sign_in_attempt", product, "google");
  await observeBehavior(request, "sign_in_attempt", product, "google");
  await observeBehavior(request, "GOOGLE_OAUTH_STARTED", product, "google");
  await observeBehavior(request, "LOGIN_STARTED", product, "google");
  const callback = new URL("/auth/callback", origin);
  callback.searchParams.set("next", next);
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: callback.toString(), skipBrowserRedirect: true } });
    if (!error && data.url) return NextResponse.redirect(data.url);
  } catch { /* Return a safe customer-facing error without credentials. */ }
  await observeBehavior(request, "LOGIN_FAILED", product, "google", undefined, { reason: "OAUTH_PROVIDER_ERROR" });
  const failed = new URL("/auth", origin);
  failed.searchParams.set("error", "google_unavailable");
  failed.searchParams.set("next", next);
  return NextResponse.redirect(failed);
}
