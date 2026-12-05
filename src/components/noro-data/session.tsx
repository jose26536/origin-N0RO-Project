"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { loadSessionSnapshot } from "@/lib/noro-data/session-bootstrap";
import type { IntelligencePlanId, NoroProductId } from "@/lib/noro-data/types";

export type ConsoleSnap = {
  account: {
    id: string;
    email: string;
    plan: string;
    planLabel?: string;
    creditBalance: number;
    paidCentsLifetime: number;
    preferredProduct?: NoroProductId | null;
    intelligencePlan?: IntelligencePlanId;
  };
  subscriptions?: Record<NoroProductId | "verify", { status: string; trialEnds: string | null; nextCharge: string | null; price: number; used: number; limit: number; remaining: number; canManage: boolean; trialUsed: boolean; period: string }>;
  launchUsage?: Record<NoroProductId, { used: number; limit: number; remaining: number; period: string; unit: string }>;
  keys: Array<{
    id: string;
    name: string;
    prefix: string;
    revokedAt: string | null;
    createdAt: string;
    lastUsedAt: string | null;
    plaintextOnce: string | null;
  }>;
  usage: Array<{
    id: string;
    endpoint: string;
    status: string;
    credits: number;
    cacheHit: boolean;
    origin?: string;
    errorCode?: string;
    createdAt: string;
    latencyMs?: number;
  }>;
  lists?: Array<{
    id: string;
    name: string;
    product: string;
    createdAt: string;
    items: Array<{
      id: string;
      kind: string;
      entityId: string;
      payload: Record<string, unknown>;
      createdAt: string;
    }>;
  }>;
  capabilities?: Array<{ id: string; category: string; action: string; credits?: number }>;
  packs?: ReadonlyArray<{ id: string; credits: number; priceUsd: number }>;
  billing?: { mode: string; configured: boolean; notice: string; blocked: string | null };
  intelligence?: { planId: IntelligencePlanId };
  aiNative?: {
    analysisEnabled: boolean;
    provider: string | null;
    model: string | null;
    pricedModels: string[];
    modes: { activation: "product_readiness"; orchestration: "mission_control"; evidence: "grounded_analysis" };
  };
};

type SessionState = {
  snap: ConsoleSnap | null;
  loading: boolean;
  sessionUnavailable: boolean;
  refresh: () => Promise<ConsoleSnap | null>;
  post: (body: Record<string, unknown>) => Promise<Record<string, unknown>>;
  signOut: () => Promise<void>;
  /** What the server rendered: it never knows the browser session. */
  serverView: Pick<SessionState, "snap" | "loading" | "sessionUnavailable">;
};

const SessionContext = createContext<SessionState | null>(null);

export async function noroConsole(body?: Record<string, unknown>, signal?: AbortSignal): Promise<Record<string, unknown> & { ok: boolean; status: number; error?: string; code?: string }> {
  const res = await fetch("/api/noro-data/console", {
    method: body ? "POST" : "GET",
    credentials: "include",
    signal,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = (await res.json().catch(() => ({ ok: false }))) as Record<string, unknown> & {
    ok?: boolean;
    error?: string;
    code?: string;
  };
  if (!res.ok || json.ok === false) {
    return { ...json, ok: false as const, status: res.status };
  }
  return { ...json, ok: true as const, status: res.status };
}

export function SessionProvider({
  initial,
  children,
}: {
  initial?: ConsoleSnap | null;
  children: ReactNode;
}) {
  const [snap, setSnap] = useState<ConsoleSnap | null>(initial ?? null);
  const [loading, setLoading] = useState(!initial);
  const [sessionUnavailable, setSessionUnavailable] = useState(false);
  const refreshVersion = useRef(0);
  const [serverView] = useState(() => ({ snap: initial ?? null, loading: !initial, sessionUnavailable: false }));

  const refresh = useCallback(async () => {
    const version = ++refreshVersion.current;
    const result = await loadSessionSnapshot<ConsoleSnap>(signal => noroConsole(undefined, signal));
    if (version !== refreshVersion.current) return null;
    setSessionUnavailable(result.kind === "unavailable");
    if (result.kind !== "unavailable") setSnap(result.kind === "authenticated" ? result.snapshot : null);
    setLoading(false);
    return result.kind === "authenticated" ? result.snapshot : null;
  }, []);

  const post = useCallback(async (body: Record<string, unknown>) => {
    const json = await noroConsole(body);
    if (json.ok && "account" in json && json.account) {
      ++refreshVersion.current; setSessionUnavailable(false); setLoading(false); setSnap(json as unknown as ConsoleSnap);
    }
    if (body.action === "signout") { ++refreshVersion.current; setSessionUnavailable(false); setLoading(false); setSnap(null); }
    return json;
  }, []);

  const signOut = useCallback(async () => {
    await noroConsole({ action: "signout" });
    ++refreshVersion.current; setSessionUnavailable(false); setLoading(false);
    setSnap(null);
  }, []);

  useEffect(() => {
    if (initial) return;
    const t = window.setTimeout(() => {
      void refresh();
    }, 0);
    return () => window.clearTimeout(t);
  }, [initial, refresh]);

  return (
    <SessionContext.Provider value={{ snap, loading, sessionUnavailable, refresh, post, signOut, serverView }}>
      {children}
    </SessionContext.Provider>
  );
}

const subscribeNoop = () => () => {};

/**
 * Session consumers can hydrate after the root provider has already loaded the
 * session (e.g. a page whose workspace sits in a later-hydrating Suspense
 * boundary). During hydration they must render exactly what the server rendered,
 * so they see the server view until they have hydrated, then the live session.
 * Client-side navigations get the live session immediately.
 */
function useHydrationSafe(ctx: SessionState | null): SessionState | null {
  const hydrated = useSyncExternalStore(subscribeNoop, () => true, () => false);
  if (!ctx || hydrated) return ctx;
  return { ...ctx, ...ctx.serverView };
}

export function useNoroSession() {
  const ctx = useHydrationSafe(useContext(SessionContext));
  if (!ctx) {
    throw new Error("useNoroSession requires SessionProvider");
  }
  return ctx;
}

export function useNoroSessionOptional() {
  return useHydrationSafe(useContext(SessionContext));
}
