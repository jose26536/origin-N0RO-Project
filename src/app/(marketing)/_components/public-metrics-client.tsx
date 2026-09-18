"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { PublicCorpusMetrics } from "@/lib/noro-data/public-metrics";

type LiveState = {
  metrics: PublicCorpusMetrics | null;
  status: "loading" | "ready" | "hidden";
};

const LiveContext = createContext<LiveState>({ metrics: null, status: "loading" });

export function usePublicMetrics() {
  return useContext(LiveContext);
}

export function PublicMetricsProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<LiveState>({ metrics: null, status: "loading" });

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/noro-data/public-metrics")
      .then(async (res) => {
        const json = (await res.json()) as { ok?: boolean; metrics?: PublicCorpusMetrics };
        if (cancelled) return;
        if (!res.ok || !json.ok || !json.metrics) {
          setState({ metrics: null, status: "hidden" });
          return;
        }
        setState({ metrics: json.metrics, status: "ready" });
      })
      .catch(() => {
        if (!cancelled) setState({ metrics: null, status: "hidden" });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return <LiveContext.Provider value={state}>{children}</LiveContext.Provider>;
}
