"use client";
import { useEffect, useState } from "react";
import type { LaunchProduct } from "@/lib/noro-data/launch-catalog";
import type { NoroProductId } from "@/lib/noro-data/types";
import { useNoroSession } from "./session";
import { checkoutAvailable, isTestBilling } from "@/lib/noro-data/billing-mode";

export function BillingConfirmation() {
  const { refresh } = useNoroSession();
  const [message, setMessage] = useState("");
  const [retry, setRetry] = useState(0);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get("session_id");
    if (!sessionId && params.get("billing") !== "managed") return;
    let alive = true;
    setPending(false);
    void fetch("/api/noro-data/billing/confirm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sessionId ? { sessionId } : { sync: true }) })
      .then(async response => {
        const data = await response.json();
        if (!response.ok || !data.ok) throw new Error("pending");
        await refresh();
        if (alive) setMessage(data.sync?.checked === 0 ? "No subscriptions were available to reconcile. Your current billing state is shown below." : "Subscription confirmed. Your billing dates and allowance are shown below.");
      }).catch(() => { if (alive) { setPending(true); setMessage("Subscription confirmation is pending. Retry confirmation; do not start another checkout."); } });
    return () => { alive = false; };
  }, [refresh, retry]);
  return message ? <div className="mt-3 text-sm"><p role="status">{message}</p>{pending && <button className="noro-btn noro-btn-secondary mt-2" onClick={() => setRetry(n => n + 1)}>Retry confirmation</button>}</div> : null;
}

export function BillingControls({ product }: { product: LaunchProduct }) {
  const { snap } = useNoroSession();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const state = snap?.subscriptions?.[product as NoroProductId];
  const enabled = checkoutAvailable(snap?.billing);
  async function start() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/noro-data/billing/${state?.canManage ? "portal" : "checkout"}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ product }) });
      const result = await response.json();
      if (response.ok && result.url) window.location.assign(result.url);
      else setMessage(result.code === "trial_already_used" ? "This product trial has already been used. Manage your subscription." : result.code === "billing_subscription_exists" ? "A checkout already exists for this product. Complete it before starting another." : "Billing is temporarily unavailable. Please try again shortly.");
    } catch { setMessage("Billing is temporarily unavailable. Please try again shortly."); }
    finally { setBusy(false); }
  }
  return <div className="mt-4">
    {state ? <p className="text-xs text-[#A8AABC]">{state.status} · {state.remaining}/{state.limit} remaining{state.trialEnds ? ` · Trial ends ${new Date(state.trialEnds).toLocaleString()}` : ""}{state.nextCharge ? ` · Next charge ${new Date(state.nextCharge).toLocaleString()}` : ""}</p> : null}
    <button data-noro-product={product} data-noro-trial={!state?.canManage ? "true" : undefined} disabled={!enabled || busy || Boolean(!state?.canManage && state?.trialUsed)} onClick={() => void start()} className="noro-btn noro-btn-primary mt-3 w-full">{busy ? "Opening billing…" : state?.canManage ? "Cancel / Manage billing" : "Start Free Trial"}</button>
    {isTestBilling(snap?.billing) && !state?.canManage ? <p className="mt-2 text-xs text-amber-200">Test mode · use card 4242 4242 4242 4242 · no real charge</p> : null}
    {message ? <p className="mt-2 text-xs" role="status">{message}</p> : null}
  </div>;
}
