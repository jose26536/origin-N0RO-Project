import { requireAccount } from "@/lib/noro-data/console-session";
import { isRealLaunchAccount } from "@/lib/noro-data/launch-traffic";
import { createHash, randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
export async function POST(request: NextRequest) {
 if (request.headers.get("origin") !== request.nextUrl.origin || /bot|crawler|spider|headless/i.test(request.headers.get("user-agent") || "") || request.headers.get("x-noro-proof") === "1") return new NextResponse(null, { status: 204 });
 const account = await requireAccount();
 if ((account && !isRealLaunchAccount(account)) || request.cookies.has("noro_op") || request.headers.has("x-noro-operator-key") || request.cookies.get("noro_internal")?.value === "1") return new NextResponse(null, { status: 204 });
 const existing = request.cookies.get("noro_visit")?.value;
 const visitor = existing && /^[0-9a-f-]{36}$/.test(existing) ? existing : randomUUID();
 const hash = createHash("sha256").update(visitor).digest("hex");
 const bucket = `launch:VISITORS:${hash}`;
 const window = Math.floor(Date.now() / 1000);
 try { await prisma.noroDataRateWindow.upsert({ where: { bucket_window: { bucket, window } }, create: { id: `visit:${hash}:${window}`, bucket, window, count: 1 }, update: {} }); } catch { return new NextResponse(null, { status: 503 }); }
 const res = new NextResponse(null, { status: 204 });
 res.cookies.set("noro_visit", visitor, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 2592000 });
 return res;
}
