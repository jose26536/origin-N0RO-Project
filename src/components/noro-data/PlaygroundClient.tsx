"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PlaygroundPanel } from "@/components/noro-data/PlaygroundPanel";
import { NdAlert, NdSkeleton } from "@/components/noro-data/ui";
import type { CapabilitySpec } from "@/lib/noro-data/types";

type Snap = {
  ok?: boolean;
  capabilities?: CapabilitySpec[];
};

export function PlaygroundClient() {
  const [snap, setSnap] = useState<Snap | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetch("/api/noro-data/console")
      .then((res) => res.json())
      .then((json) => setSnap(json as Snap))
      .catch(() => setSnap({ ok: false }));
  }, []);

  const onRun = useCallback(
    async (opts: {
      category: string;
      endpointAction: string;
      input: Record<string, unknown>;
    }) => {
      setBusy(true);
      setError(null);
      try {
        const res = await fetch("/api/noro-data/console", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "playground", ...opts }),
        });
        const json = (await res.json()) as { ok?: boolean; error?: string; result?: Record<string, unknown> };
        if (!res.ok || json.ok === false) {
          setError(json.error ?? "Request failed");
          return { status: res.status, result: json };
        }
        setSnap(json as Snap);
        return { status: 200, result: json.result ?? json };
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  if (snap === null) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <NdSkeleton className="h-40" />
      </main>
    );
  }

  if (snap.ok === false || !snap.capabilities) {
    return (
      <main className="mx-auto max-w-lg px-4 py-20 sm:px-6">
        <h1 className="font-display text-4xl">Playground</h1>
        <p className="mt-3 text-[14px] text-[var(--fg-3)]">
          Sign in to run FX and web requests with your N0RO Data key.
        </p>
        <Link
          href="/data/api"
          className="mt-6 inline-flex rounded-lg bg-violet-600 px-4 py-2 text-[13px] font-semibold text-white"
        >
          Open N0RO API
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <p className="text-[12px] uppercase tracking-[0.18em] text-violet-300">Playground</p>
      <h1 className="mt-2 font-display text-4xl">Run a live request</h1>
      <p className="mt-3 max-w-2xl text-[14px] text-[var(--fg-3)]">
        Uses your signed-in session. The secret key is not sent to the browser after
        the first copy. Responses are production data.
      </p>
      <div className="mt-8">
        {error ? <NdAlert tone="danger">{error}</NdAlert> : null}
        <div className="mt-4">
          <PlaygroundPanel capabilities={snap.capabilities} busy={busy} onRun={onRun} />
        </div>
      </div>
    </main>
  );
}
