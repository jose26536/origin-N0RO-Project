import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getStore } from "@/lib/noro-data/store";
import { CAPABILITIES } from "@/lib/noro-data/catalog";
import {
  consoleSnapshot,
  readAccountId,
  SESSION_COOKIE,
} from "@/lib/noro-data/console-session";
import { getRuntime } from "@/lib/noro-data/runtime";

export const runtime = "nodejs";

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 30,
  };
}

export async function GET() {
  const id = await readAccountId();
  if (!id) return NextResponse.json({ ok: false, code: "no_session" }, { status: 401 });
  const snap = await consoleSnapshot(id);
  if (!snap) return NextResponse.json({ ok: false, code: "no_session" }, { status: 401 });
  return NextResponse.json({ ok: true, ...snap });
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action ?? "");
  const store = getStore();

  if (action === "signup") {
    const email = String(body.email ?? "").trim().toLowerCase();
    if (!email.includes("@")) {
      return NextResponse.json({ ok: false, error: "Valid email required" }, { status: 400 });
    }
    const existing = await store.findAccountByEmail(email);
    const account = existing ?? (await store.createAccount(email, { external: true }));
    const keys = await store.listKeys(account.id);
    if (!keys.some((k) => !k.revokedAt)) {
      await store.issueKey(account.id, "default", ["*"]);
    }
    const jar = await cookies();
    jar.set(SESSION_COOKIE, account.id, cookieOptions());
    return NextResponse.json({ ok: true, ...(await consoleSnapshot(account.id)) });
  }

  const accountId = await readAccountId();
  if (!accountId || !(await store.getAccount(accountId))) {
    return NextResponse.json({ ok: false, code: "no_session" }, { status: 401 });
  }

  if (action === "issue_key") {
    const name = String(body.name ?? "key").slice(0, 40);
    const scopes = Array.isArray(body.scopes)
      ? (body.scopes as unknown[]).map(String)
      : ["*"];
    await store.issueKey(accountId, name, scopes);
    return NextResponse.json({ ok: true, ...(await consoleSnapshot(accountId)) });
  }

  if (action === "revoke_key") {
    await store.revokeKey(accountId, String(body.keyId ?? ""));
    return NextResponse.json({ ok: true, ...(await consoleSnapshot(accountId)) });
  }

  if (action === "rotate_key") {
    await store.rotateKey(accountId, String(body.keyId ?? ""));
    return NextResponse.json({ ok: true, ...(await consoleSnapshot(accountId)) });
  }

  if (action === "support") {
    const subject = String(body.subject ?? "").slice(0, 120);
    const text = String(body.body ?? "").slice(0, 4000);
    if (!subject || !text) {
      return NextResponse.json({ ok: false, error: "Subject and message required" }, { status: 400 });
    }
    await store.openTicket(accountId, subject, text);
    return NextResponse.json({ ok: true, ...(await consoleSnapshot(accountId)) });
  }

  if (action === "playground") {
    const category = String(body.category ?? "");
    const endpointAction = String(body.endpointAction ?? "");
    const input = (body.input as Record<string, unknown>) ?? {};
    const key = await store.findActiveKey(accountId);
    if (!key) {
      return NextResponse.json({ ok: false, error: "Issue an API key first" }, { status: 400 });
    }
    const spec = CAPABILITIES.find(
      (c) => c.category === category && c.action === endpointAction,
    );
    if (!spec) {
      return NextResponse.json({ ok: false, error: "Unknown endpoint" }, { status: 400 });
    }
    const result = await getRuntime().gateway.handle({
      sessionAccountId: accountId,
      category,
      action: endpointAction,
      input,
    });
    return NextResponse.json({ ok: true, result, ...(await consoleSnapshot(accountId)) });
  }

  if (action === "signout") {
    const jar = await cookies();
    jar.delete(SESSION_COOKIE);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: false, error: "Unknown action" }, { status: 400 });
}
