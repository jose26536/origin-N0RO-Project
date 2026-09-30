"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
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
  subscriptions?: Record<NoroProductId, { status: string; trialEnds: string | null; nextCharge: string | null; price: number; used: number; limit: number; remaining: number; canManage: boolean; trialUsed: boolean; period: string }>;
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
};

type SessionState = {
  snap: ConsoleSnap | null;
  loading: boolean;
  refresh: () => Promise<ConsoleSnap | null>;
  post: (body: Record<string, unknown>) => Promise<Record<string, unknown>>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionState | null>(null);

export async function noroConsole(body?: Record<string, unknown>): Promise<Record<string, unknown> & { ok: boolean; status: number; error?: string; code?: string }> {
  const res = await fetch("/api/noro-data/console", {
    method: body ? "POST" : "GET",
    credentials: "include",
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

  const refresh = useCallback(async () => {
    const json = await noroConsole();
    const next = json.ok && "account" in json && json.account ? (json as unknown as ConsoleSnap) : null;
    setSnap(next);
    setLoading(false);
    return next;
  }, []);

  const post = useCallback(async (body: Record<string, unknown>) => {
    const json = await noroConsole(body);
    if (json.ok && "account" in json && json.account) setSnap(json as unknown as ConsoleSnap);
    if (body.action === "signout") setSnap(null);
    return json;
  }, []);

  const signOut = useCallback(async () => {
    await noroConsole({ action: "signout" });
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
    <SessionContext.Provider value={{ snap, loading, refresh, post, signOut }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useNoroSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error("useNoroSession requires SessionProvider");
  }
  return ctx;
}

export function useNoroSessionOptional() {
  return useContext(SessionContext);
}
