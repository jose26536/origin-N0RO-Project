import { observeBehavior } from "@/lib/noro-data/behavior-request";
import { observedOAuth, authProduct, authOrigin, OAuthExchangeError, oauthExchangeReason } from "@/lib/noro-data/observability-flow";
import { logRequest } from "@/lib/obs/log";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { publicSiteOrigin } from "@/lib/noro-data/billing";
import { getStore } from "@/lib/noro-data/store";
import {
  OAUTH_NEXT_COOKIE,
  oauthReturnCookieOptions,
  resolveOAuthReturnPath,
} from "@/lib/noro-data/oauth-return";
import { googleCustomerAccountResult } from "@/lib/noro-data/oauth-account";
import { issueDataSession, SESSION_COOKIE, sessionCookieOptions } from "@/lib/noro-data/account-auth";
import { postAuthenticationPath } from "@/lib/noro-data/trial-onboarding";
import { activeLaunchContract } from "@/lib/noro-data/billing-repository";

export async function GET(request: NextRequest) {
  const requestId = crypto.randomUUID();
  const started = Date.now();
  const next = resolveOAuthReturnPath(
    request.nextUrl.searchParams.get("next"),
    request.cookies.get(OAUTH_NEXT_COOKIE)?.value,
  );
  const code = request.nextUrl.searchParams.get("code");
  const origin = authOrigin(request.url, publicSiteOrigin());
  let success: NextResponse | undefined;
  const accountId = await observedOAuth({
    code, providerError: request.nextUrl.searchParams.has("error"),
    exchange: async value => {
      const supabase = await createClient();
      const flowId = request.nextUrl.searchParams.get("sb_flow_id");
      const { error } = await supabase.auth.exchangeCodeForSession(value, flowId ? { flowId } : undefined);
      if (error) throw new OAuthExchangeError(oauthExchangeReason(error.code));
    },
    account: async onCreate => {
      const supabase = await createClient();
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) throw new Error("identity_unverified");
      const result = await googleCustomerAccountResult(getStore(), data.user, onCreate);
      return { accountId: result.account.id, created: result.created };
    },
    session: async id => {
      success = NextResponse.redirect(new URL(next, origin));
      success.cookies.set(SESSION_COOKIE, issueDataSession(id), sessionCookieOptions());
      success.cookies.set(OAUTH_NEXT_COOKIE, "", { ...oauthReturnCookieOptions(), maxAge: 0 });
    },
    emit: async (event, id, metadata) => {
      if (event === "GOOGLE_OAUTH_CALLBACK_SUCCEEDED" || event === "GOOGLE_OAUTH_CALLBACK_FAILED") {
        logRequest({ requestId, method: "GET", path: "/auth/callback", action: `${event}${metadata?.reason ? `:${metadata.reason}` : ""}`, durationMs: Date.now() - started });
      }
      await observeBehavior(request, event, authProduct(next), "google", id, metadata);
    },
  });
  if (accountId && success) {
    // Billing lookup failure must not undo completed authentication or loop through OAuth.
    let target = "/data/billing";
    try { target = await postAuthenticationPath(accountId, next, activeLaunchContract); } catch { /* Retry from authenticated billing. */ }
    success.headers.set("location", new URL(target, origin).toString());
    return success;
  }
  const failed = new URL("/auth", origin);
  failed.searchParams.set("error", "google_signin_failed");
  failed.searchParams.set("next", next);
  const response = NextResponse.redirect(failed);
  response.cookies.set(OAUTH_NEXT_COOKIE, "", { ...oauthReturnCookieOptions(), maxAge: 0 });
  return response;
}
