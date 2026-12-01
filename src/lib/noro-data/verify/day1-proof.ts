import { mkdirSync, writeFileSync } from "node:fs";
import { runVerify } from "./run";

async function main() {
  const queries = [
    "NVIDIA Corporation",
    "Microsoft Corporation",
    "Apple Inc.",
    "Amazon.com, Inc.",
    "Alphabet Inc.",
    "Meta Platforms, Inc.",
    "Tesla, Inc.",
    "Stripe, Inc.",
    "OpenAI OpCo, LLC",
    "Revolut Ltd",
    "Sony Group Corporation",
    "SoftBank Group Corp.",
  ];
  const out: unknown[] = [];
  for (const q of queries) {
    const r = await runVerify({ query: q, includeSec: true });
    if (!r.ok) {
      console.log("FAIL", q, r.code, r.message);
      out.push({ query: q, ok: false, code: r.code, message: r.message });
    } else if (r.kind === "ambiguous") {
      console.log(
        "AMBIG",
        q,
        r.candidates.slice(0, 3).map((c) => `${c.legalName}/${c.lei}/${c.score}`),
      );
      out.push({ query: q, kind: "ambiguous", candidates: r.candidates.slice(0, 5) });
    } else if (r.kind === "saved") {
      console.log("SAVED", q, r.savedCompany.legalName, r.savedCompany.companyNumber);
      out.push({ query: q, kind: "saved", savedCompany: r.savedCompany });
    } else {
      // The remaining successful result variant is a verified registry profile.
      const f = r.profile.fields;
      console.log(
        "PROFILE",
        q,
        "=>",
        f.legalName.value,
        f.lei.value,
        f.entityStatus.value,
        f.parentLei.status,
        "sec",
        f.secTicker.value,
      );
      out.push({
        query: q,
        kind: "profile",
        legalName: f.legalName.value,
        lei: f.lei.value,
        status: f.entityStatus.value,
        jurisdiction: f.jurisdiction.value,
        registeredAddress: f.registeredAddress.value,
        parentStatus: f.parentLei.status,
        parentLei: f.parentLei.value,
        secTicker: f.secTicker.value,
        verificationStatus: r.profile.verificationStatus,
        sources: r.profile.sourcesUsed,
        retrievedAt: r.profile.retrievedAt,
      });
    }
    await new Promise((resolve) => setTimeout(resolve, 1100));
  }
  mkdirSync("/opt/cursor/artifacts/noro-verify-proofs", { recursive: true });
  writeFileSync(
    "/opt/cursor/artifacts/noro-verify-proofs/day1-verify-run.json",
    JSON.stringify({ results: out }, null, 2),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
