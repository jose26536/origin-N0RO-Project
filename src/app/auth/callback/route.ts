import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { publicSiteOrigin } from "@/lib/noro-data/billing";
import { getStore } from "@/lib/noro-data/store";
import { customerReturnPath } from "@/lib/noro-data/oauth-return";
import { googleCustomerAccount } from "@/lib/noro-data/oauth-account";
import { issueDataSession, SESSION_COOKIE, sessionCookieOptions } from "@/lib/noro-data/account-auth";

export async function GET(request: NextRequest) {
  const next = customerReturnPath(request.nextUrl.searchParams.get("next"));
  const code = request.nextUrl.searchParams.get("code");
  try {
    if (!code) throw new Error("missing_code");
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;
    const { data, error: userError } = await supabase.auth.getUser();
    if (userError || !data.user) throw new Error("missing_user");
    const account = await googleCustomerAccount(getStore(), data.user);
    const response = NextResponse.redirect(new URL(next, publicSiteOrigin()));
    response.cookies.set(SESSION_COOKIE, issueDataSession(account.id), sessionCookieOptions());
    return response;
  } catch {
    const failed = new URL("/auth", publicSiteOrigin());
    failed.searchParams.set("error", "google_signin_failed");
    failed.searchParams.set("next", next);
    return NextResponse.redirect(failed);
  }
}
