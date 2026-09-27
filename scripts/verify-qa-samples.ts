import { writeFileSync, mkdirSync } from "node:fs";
import { runVerify } from "../src/lib/noro-data/verify/run";

async function main() {
  const cases = [
    "NVIDIA Corporation",
    "Stripe, Inc.",
    "OpenAI OpCo, LLC",
    "SoftBank Group Corp.",
    "Revolut Ltd",
    "Apple Inc.",
    "Microsoft Corporation",
    "Amazon.com, Inc.",
    "Meta Platforms, Inc.",
    "Tesla, Inc.",
    "Sony Group Corporation",
    "JPMorgan Chase & Co.",
  ];

  const out: unknown[] = [];
  for (const q of cases) {
    const t0 = Date.now();
    const r = await runVerify({ query: q });
    const ms = Date.now() - t0;
    console.log(JSON.stringify({ query: q, ok: r.ok, kind: r.ok ? r.kind : r.code, ms }));
    out.push({ query: q, ms, result: r });
  }

  // Repeat cold-looking query to measure without cache (none yet)
  const t1 = Date.now();
  const again = await runVerify({ query: "NVIDIA Corporation" });
  console.log(JSON.stringify({ query: "NVIDIA Corporation (repeat)", ok: again.ok, ms: Date.now() - t1 }));

  mkdirSync("/workspace/reports/noro-data/verify-qa", { recursive: true });
  writeFileSync("/workspace/reports/noro-data/verify-qa/samples.json", JSON.stringify(out, null, 2));

  const nvidia = out.find((row) => (row as { query: string }).query === "NVIDIA Corporation") as {
    result: { ok: boolean; kind?: string; profile?: unknown };
  };
  if (nvidia?.result?.ok && nvidia.result.kind === "profile" && nvidia.result.profile) {
    writeFileSync(
      "/workspace/src/lib/noro-data/verify/example-profile.json",
      JSON.stringify(nvidia.result.profile, null, 2),
    );
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
