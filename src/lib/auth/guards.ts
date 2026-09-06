import { createHmac, timingSafeEqual } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import type { BlueprintMode } from "@/lib/brain/customer-mode-gate";
import { isBlueprintModeAllowedForCustomer } from "@/lib/brain/customer-mode-gate";

export const AUTH_DENIED = "DENIED";

export class AuthDeniedError extends Error {
  readonly code = "DENIED" as const;
  constructor(message = AUTH_DENIED) {
    super(message);
    this.name = "AuthDeniedError";
  }
}

export const USER_SESSION_COOKIE = "noro_uid";
export const DRAFT_GRANT_COOKIE = "noro_draft";
export const OPERATOR_COOKIE = "noro_op";
export const OPERATOR_HEADER = "x-noro-operator-key";

export type ProjectAccessRow = { id: string; userId: string | null };
export type InvoiceAccessRow = { id: string; projectId: string };

export type AuthRuntime = {
  userId: string | null;
  draftProjectId: string | null;
  operatorKey: string | null;
  loadProject: (
    id: string,
  ) => Promise<ProjectAccessRow | null>;
  loadInvoice: (
    id: string,
  ) => Promise<InvoiceAccessRow | null>;
};

const runtimeAls = new AsyncLocalStorage<Partial<AuthRuntime>>();

export function runWithAuthRuntime<T>(
  runtime: Partial<AuthRuntime>,
  fn: () => T,
): T {
  return runtimeAls.run(runtime, fn);
}

export function getAuthSecret(): string {
  const explicit =
    process.env.NORO_AUTH_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (explicit) return explicit;
  if (process.env.NODE_ENV === "test") return "noro-test-auth-secret";
  throw new AuthDeniedError(AUTH_DENIED);
}

function hmac(payload: string): string {
  return createHmac("sha256", getAuthSecret())
    .update(payload)
    .digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function signToken(payload: string): string {
  return `${payload}.${hmac(payload)}`;
}

function verifyToken(token: string | null | undefined): string | null {
  if (!token) return null;
  const cut = token.lastIndexOf(".");
  if (cut <= 0) return null;
  const payload = token.slice(0, cut);
  const sig = token.slice(cut + 1);
  try {
    if (!safeEqual(hmac(payload), sig)) return null;
  } catch {
    return null;
  }
  return payload;
}

export function issueUserSessionToken(userId: string): string {
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 30;
  return signToken(Buffer.from(JSON.stringify({ v: 1, sub: userId, exp })).toString("base64url"));
}

export function issueDraftGrantToken(projectId: string): string {
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 7;
  return signToken(
    Buffer.from(JSON.stringify({ v: 1, draft: projectId, exp })).toString(
      "base64url",
    ),
  );
}

export function parseUserSessionToken(token: string | null | undefined): string | null {
  const payload = verifyToken(token);
  if (!payload) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      sub?: string;
      exp?: number;
    };
    if (!data.sub || typeof data.exp !== "number" || data.exp < Date.now()) {
      return null;
    }
    return data.sub;
  } catch {
    return null;
  }
}

export function parseDraftGrantToken(token: string | null | undefined): string | null {
  const payload = verifyToken(token);
  if (!payload) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      draft?: string;
      exp?: number;
    };
    if (!data.draft || typeof data.exp !== "number" || data.exp < Date.now()) {
      return null;
    }
    return data.draft;
  } catch {
    return null;
  }
}

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 30,
  };
}

async function readCookies(): Promise<{
  userId: string | null;
  draftProjectId: string | null;
  operatorKey: string | null;
}> {
  try {
    const { cookies, headers } = await import("next/headers");
    const jar = await cookies();
    const hdrs = await headers();
    const fromHeader = hdrs.get(OPERATOR_HEADER)?.trim() || null;
    return {
      userId: parseUserSessionToken(jar.get(USER_SESSION_COOKIE)?.value),
      draftProjectId: parseDraftGrantToken(jar.get(DRAFT_GRANT_COOKIE)?.value),
      operatorKey: fromHeader || jar.get(OPERATOR_COOKIE)?.value?.trim() || null,
    };
  } catch {
    return { userId: null, draftProjectId: null, operatorKey: null };
  }
}

async function defaultLoadProject(id: string): Promise<ProjectAccessRow | null> {
  const { prisma } = await import("@/lib/db");
  return prisma.project.findUnique({
    where: { id },
    select: { id: true, userId: true },
  });
}

async function defaultLoadInvoice(id: string): Promise<InvoiceAccessRow | null> {
  const { prisma } = await import("@/lib/db");
  return prisma.invoice.findUnique({
    where: { id },
    select: { id: true, projectId: true },
  });
}

async function resolveRuntime(): Promise<AuthRuntime> {
  const overlay = runtimeAls.getStore() ?? {};
  const fromCookie =
    overlay.userId !== undefined || overlay.draftProjectId !== undefined
      ? {
          userId: overlay.userId ?? null,
          draftProjectId: overlay.draftProjectId ?? null,
          operatorKey: overlay.operatorKey ?? null,
        }
      : await readCookies();
  return {
    userId: overlay.userId !== undefined ? overlay.userId : fromCookie.userId,
    draftProjectId:
      overlay.draftProjectId !== undefined
        ? overlay.draftProjectId
        : fromCookie.draftProjectId,
    operatorKey:
      overlay.operatorKey !== undefined
        ? overlay.operatorKey
        : fromCookie.operatorKey,
    loadProject: overlay.loadProject ?? defaultLoadProject,
    loadInvoice: overlay.loadInvoice ?? defaultLoadInvoice,
  };
}

export async function attachUserSession(userId: string): Promise<void> {
  const { cookies } = await import("next/headers");
  const jar = await cookies();
  jar.set(USER_SESSION_COOKIE, issueUserSessionToken(userId), cookieOptions());
}

export async function attachDraftGrant(projectId: string): Promise<void> {
  const { cookies } = await import("next/headers");
  const jar = await cookies();
  jar.set(DRAFT_GRANT_COOKIE, issueDraftGrantToken(projectId), cookieOptions());
}

export async function requireAuthenticatedUser(): Promise<{ userId: string }> {
  const runtime = await resolveRuntime();
  if (!runtime.userId) throw new AuthDeniedError(AUTH_DENIED);
  return { userId: runtime.userId };
}

export async function requireProjectAccess(
  projectId: string,
): Promise<ProjectAccessRow> {
  if (!projectId) throw new AuthDeniedError(AUTH_DENIED);
  const runtime = await resolveRuntime();
  const project = await runtime.loadProject(projectId);
  if (!project) throw new AuthDeniedError(AUTH_DENIED);
  if (project.userId) {
    if (!runtime.userId || runtime.userId !== project.userId) {
      throw new AuthDeniedError(AUTH_DENIED);
    }
    return project;
  }
  if (runtime.draftProjectId && runtime.draftProjectId === project.id) {
    return project;
  }
  throw new AuthDeniedError(AUTH_DENIED);
}

export async function requireOwnedProject(
  projectId: string,
): Promise<ProjectAccessRow> {
  const { userId } = await requireAuthenticatedUser();
  const runtime = await resolveRuntime();
  const project = await runtime.loadProject(projectId);
  if (!project || !project.userId || project.userId !== userId) {
    throw new AuthDeniedError(AUTH_DENIED);
  }
  return project;
}

export async function requireOwnedInvoice(
  invoiceId: string,
): Promise<InvoiceAccessRow> {
  if (!invoiceId) throw new AuthDeniedError(AUTH_DENIED);
  const runtime = await resolveRuntime();
  const invoice = await runtime.loadInvoice(invoiceId);
  if (!invoice) throw new AuthDeniedError(AUTH_DENIED);
  await requireOwnedProject(invoice.projectId);
  return invoice;
}

export async function requireInternalOperator(): Promise<void> {
  const expected = process.env.NORO_INTERNAL_OPERATOR_KEY?.trim();
  if (!expected) throw new AuthDeniedError(AUTH_DENIED);
  const runtime = await resolveRuntime();
  if (!runtime.operatorKey || !safeEqual(runtime.operatorKey, expected)) {
    throw new AuthDeniedError(AUTH_DENIED);
  }
}

export async function requireCustomerBrainMode(
  mode: BlueprintMode,
  projectId: string,
): Promise<ProjectAccessRow> {
  const project = await requireProjectAccess(projectId);
  if (!isBlueprintModeAllowedForCustomer(mode)) {
    throw new AuthDeniedError(AUTH_DENIED);
  }
  return project;
}
