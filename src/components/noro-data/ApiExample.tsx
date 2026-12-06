"use client";

import { useState } from "react";
import { NdCode, NdTabs } from "@/components/noro-data/ui";

const SAMPLES = {
  curl: `curl -sS https://n0ro.com/api/v1/noro-data/fx/latest \\
  -H "Authorization: Bearer noro_YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"base":"EUR"}'`,
  JavaScript: `const res = await fetch("https://n0ro.com/api/v1/noro-data/fx/latest", {
  method: "POST",
  headers: {
    Authorization: "Bearer noro_YOUR_KEY",
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ base: "EUR" }),
});
const json = await res.json();`,
  Python: `import requests
r = requests.post(
  "https://n0ro.com/api/v1/noro-data/fx/latest",
  headers={"Authorization": "Bearer noro_YOUR_KEY"},
  json={"base": "EUR"},
)
print(r.json())`,
} as const;

const RESPONSE = `{
  "ok": true,
  "capability": "fx.latest",
  "data": {
    "base": "EUR",
    "rates": { "USD": 1.17 },
    "source": "ECB statistics"
  },
  "meta": {
    "origin": "STORE_HIT",
    "cached": true,
    "creditsCharged": 1,
    "creditBalance": 499
  }
}`;

export function ApiExample() {
  const tabs = ["curl", "JavaScript", "Python"] as const;
  const [tab, setTab] = useState<(typeof tabs)[number]>("curl");
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div>
        <NdTabs tabs={tabs} value={tab} onChange={(t) => setTab(t as typeof tab)} />
        <div className="mt-3">
          <NdCode>{SAMPLES[tab]}</NdCode>
        </div>
      </div>
      <div>
        <p className="text-[12px] uppercase tracking-[0.14em] text-[var(--fg-4)]">
          Normalized response
        </p>
        <div className="mt-3">
          <NdCode>{RESPONSE}</NdCode>
        </div>
      </div>
    </div>
  );
}
