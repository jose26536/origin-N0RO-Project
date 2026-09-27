import { clearVerifyCache } from "../src/lib/noro-data/verify/cache";
import { runVerify } from "../src/lib/noro-data/verify/run";

async function main() {
  clearVerifyCache();
  const t0 = Date.now();
  const a = await runVerify({ query: "NVIDIA Corporation" });
  const cold = Date.now() - t0;
  const t1 = Date.now();
  const b = await runVerify({ query: "NVIDIA Corporation" });
  const cached = Date.now() - t1;
  console.log(
    JSON.stringify({
      coldMs: cold,
      cachedMs: cached,
      coldOk: a.ok,
      cachedOk: b.ok,
      coldHit: a.ok ? a.cacheHit : null,
      cachedHit: b.ok ? b.cacheHit : null,
    }),
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
