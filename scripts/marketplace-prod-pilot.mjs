#!/usr/bin/env node
/**
 * PRODUCTION synthetic seller→buyer pilot (ledger mode).
 * Does not enable live Stripe or payouts.
 * Writes evidence JSON to reports/noro-data/PILOT_E2E_EVIDENCE.json
 *
 * Usage:
 *   PILOT_BASE=https://n0ro.com node scripts/marketplace-prod-pilot.mjs
 *   PILOT_OPERATOR_KEY=…  optional; if unset, admin steps expect PILOT_ADMIN cookie jar after bootstrap
 */

import { createWriteStream, mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";

const BASE = (process.env.PILOT_BASE || "https://n0ro.com").replace(/\/$/, "");
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const suffix = randomBytes(3).toString("hex");
const PASSWORD = process.env.PILOT_PASSWORD || `Pilot-Synth-${suffix}-9x!`;
const OUT_DIR = resolve("reports/noro-data");
const EVIDENCE = resolve(OUT_DIR, "PILOT_E2E_EVIDENCE.json");

const accounts = {
  admin: {
    email: `synth.pilot.admin.${suffix}@noro-pilot.test`,
    role: "admin",
    jar: new Map(),
  },
  sellerA: {
    email: `synth.pilot.sellerA.${suffix}@noro-pilot.test`,
    role: "seller",
    jar: new Map(),
  },
  sellerB: {
    email: `synth.pilot.sellerB.${suffix}@noro-pilot.test`,
    role: "seller",
    jar: new Map(),
  },
  buyer: {
    email: `synth.pilot.buyer.${suffix}@noro-pilot.test`,
    role: "buyer",
    jar: new Map(),
  },
};

const evidence = {
  kind: "PRODUCTION_SYNTHETIC_PILOT",
  base: BASE,
  startedAt: new Date().toISOString(),
  note: "All accounts and datasets are synthetic fixtures. Not real commercial inventory.",
  stages: [],
  accounts: {},
  datasetIds: {},
  purchaseIds: {},
  healthBefore: null,
  healthAfter: null,
  pass: false,
  failures: [],
};

function logStage(id, status, detail) {
  const row = { id, status, at: new Date().toISOString(), detail };
  evidence.stages.push(row);
  console.log(`[${status}] ${id}`, typeof detail === "string" ? detail : JSON.stringify(detail).slice(0, 400));
}

function cookieHeader(jar) {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

function absorbCookies(jar, res) {
  const raw = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  const list = raw.length ? raw : [];
  // Node fetch may expose multiple set-cookie via getSetCookie
  for (const line of list) {
    const m = String(line).match(/^([^=]+)=([^;]*)/);
    if (m) jar.set(m[1], m[2]);
  }
  // fallback: single header
  if (!list.length) {
    const one = res.headers.get("set-cookie");
    if (one) {
      const m = one.match(/^([^=]+)=([^;]*)/);
      if (m) jar.set(m[1], m[2]);
    }
  }
}

async function api(jar, path, init = {}, extraHeaders = {}) {
  const headers = {
    ...(init.body && !(init.body instanceof FormData) ? { "content-type": "application/json" } : {}),
    ...(init.headers || {}),
    ...extraHeaders,
  };
  if (jar?.size) headers.cookie = cookieHeader(jar);
  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  if (jar) absorbCookies(jar, res);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text.slice(0, 300) };
  }
  return { res, json, status: res.status };
}

async function signup(who) {
  const { status, json } = await api(who.jar, "/api/noro-data/console", {
    method: "POST",
    body: JSON.stringify({
      action: "signup",
      email: who.email,
      password: PASSWORD,
      product: "api",
      returnTo: "/data/marketplace",
    }),
  });
  const accountId = json?.account?.id || json?.accountId || null;
  who.accountId = accountId;
  evidence.accounts[who.email] = {
    roleIntent: who.role,
    accountId,
    signupStatus: status,
    ok: Boolean(json?.ok),
    code: json?.code || null,
  };
  if (!json?.ok || !accountId) {
    // try signin if exists
    const signin = await api(who.jar, "/api/noro-data/console", {
      method: "POST",
      body: JSON.stringify({ action: "signin", email: who.email, password: PASSWORD }),
    });
    who.accountId = signin.json?.account?.id || null;
    evidence.accounts[who.email].signinStatus = signin.status;
    evidence.accounts[who.email].accountId = who.accountId;
    evidence.accounts[who.email].ok = Boolean(signin.json?.ok);
  }
  if (!who.accountId) throw new Error(`signup_failed:${who.email}:${status}`);
  logStage(`signup:${who.role}`, "PASS", { email: who.email, accountId: who.accountId });
}

async function putProfile(who, role) {
  const { status, json } = await api(who.jar, "/api/noro-data/marketplace/profile", {
    method: "PUT",
    body: JSON.stringify({
      role,
      displayName: `SYNTH ${role} ${suffix}`,
      organization: "NORO Synthetic Pilot Org — NOT REAL DATA",
      country: "MA",
      businessContact: who.email,
      website: "https://n0ro.com",
      businessType: "synthetic_pilot",
    }),
  });
  if (!json?.ok) throw new Error(`profile_failed:${who.email}:${status}:${json?.code}`);
  who.profile = json.profile;
  logStage(`profile:${role}`, "PASS", {
    accountId: who.accountId,
    verificationStatus: json.profile?.verificationStatus,
  });
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const health0 = await api(null, "/api/noro-data/marketplace/health");
  evidence.healthBefore = health0.json?.marketplace || health0.json;
  if (health0.json?.marketplace?.purchaseMode === "live") {
    throw new Error("ABORT: live purchase mode detected");
  }
  logStage("health_before", "PASS", evidence.healthBefore);

  await signup(accounts.admin);
  await signup(accounts.sellerA);
  await signup(accounts.sellerB);
  await signup(accounts.buyer);

  await putProfile(accounts.sellerA, "seller");
  await putProfile(accounts.sellerB, "seller");
  await putProfile(accounts.buyer, "buyer");

  // Admin profile attempt (may be blocked for self-elevation)
  const adminProf = await api(accounts.admin.jar, "/api/noro-data/marketplace/profile", {
    method: "PUT",
    body: JSON.stringify({
      role: "admin",
      displayName: `SYNTH admin ${suffix}`,
      organization: "NORO Synthetic Pilot Ops",
      country: "MA",
      businessContact: accounts.admin.email,
      businessType: "synthetic_pilot",
    }),
  });
  evidence.adminProfileSelfElev = {
    status: adminProf.status,
    ok: adminProf.json?.ok,
    code: adminProf.json?.code,
  };
  if (!adminProf.json?.ok) {
    // create as seller first; machine bootstrap will promote
    await putProfile(accounts.admin, "seller");
    logStage("admin_self_elevate", "INFO", "blocked as expected; will promote via operator bootstrap");
  } else {
    logStage("admin_self_elevate", "PASS", { accountId: accounts.admin.accountId });
  }

  // Persist bootstrap hints for machine-side promotion script
  writeFileSync(
    "/tmp/pilot-bootstrap.json",
    JSON.stringify(
      {
        adminAccountId: accounts.admin.accountId,
        sellerAAccountId: accounts.sellerA.accountId,
        sellerBAccountId: accounts.sellerB.accountId,
        buyerAccountId: accounts.buyer.accountId,
        suffix,
      },
      null,
      2,
    ),
  );
  writeFileSync(
    resolve(OUT_DIR, "PILOT_BOOTSTRAP_IDS.json"),
    JSON.stringify(
      {
        kind: "PRODUCTION_SYNTHETIC_PILOT_IDS",
        suffix,
        adminAccountId: accounts.admin.accountId,
        sellerAAccountId: accounts.sellerA.accountId,
        sellerBAccountId: accounts.sellerB.accountId,
        buyerAccountId: accounts.buyer.accountId,
        emails: Object.fromEntries(
          Object.entries(accounts).map(([k, v]) => [k, v.email]),
        ),
        passwordHint: "Stored only in agent runtime env PILOT_PASSWORD / script memory — rotate after pilot",
      },
      null,
      2,
    ),
  );

  // Continue if operator key present
  const opKey = process.env.PILOT_OPERATOR_KEY?.trim() || "";
  if (!opKey) {
    logStage("await_operator_bootstrap", "BLOCKED", "Set PILOT_OPERATOR_KEY or run machine bootstrap then re-run with --continue");
    evidence.pass = false;
    writeFileSync(EVIDENCE, JSON.stringify(evidence, null, 2));
    console.log("BOOTSTRAP_IDS_WRITTEN");
    process.exit(2);
  }

  await runWithOperator(opKey);
}

async function verifySeller(opKey, sellerAccountId, status, reason) {
  const { status: http, json } = await api(
    accounts.admin.jar,
    `/api/noro-data/marketplace/admin/sellers/${sellerAccountId}`,
    {
      method: "POST",
      body: JSON.stringify({ status, reason }),
    },
    { "x-noro-operator-key": opKey },
  );
  return { http, json };
}

async function adminReview(opKey, datasetId, action, reason) {
  return api(
    accounts.admin.jar,
    `/api/noro-data/marketplace/admin/datasets/${datasetId}/review`,
    {
      method: "POST",
      body: JSON.stringify({ action, reason }),
    },
    { "x-noro-operator-key": opKey },
  );
}

async function runWithOperator(opKey) {
  // Verify sellers A and B
  for (const who of [accounts.sellerA, accounts.sellerB]) {
    const r = await verifySeller(
      opKey,
      who.accountId,
      "VERIFIED",
      "Synthetic pilot invite — not a real seller",
    );
    if (!r.json?.ok) throw new Error(`verify_failed:${who.email}:${r.http}:${r.json?.code}`);
    logStage(`verify:${who.email}`, "PASS", { verificationStatus: r.json.profile?.verificationStatus });
  }

  // Seller A creates clearly labelled synthetic dataset
  const draft = await api(accounts.sellerA.jar, "/api/noro-data/marketplace/seller/datasets", {
    method: "POST",
    body: JSON.stringify({
      title: `[SYNTHETIC PILOT ${suffix}] Fake Companies Fixture — DO NOT TREAT AS REAL`,
      description:
        "SYNTHETIC TEST DATA ONLY. Generated for N0RO marketplace pilot. Not real companies. Withdraw after test.",
      represents: "Synthetic company rows for QA",
      origin: "Generated in NORO pilot script",
      hasShareSellRights: true,
      licenceName: "Synthetic Pilot Licence",
      proposedPriceCents: 500,
    }),
  });
  if (!draft.json?.ok) throw new Error(`draft_failed:${draft.status}:${draft.json?.code}:${draft.json?.message}`);
  const datasetId = draft.json.dataset.id;
  evidence.datasetIds.sellerA_main = datasetId;
  logStage("create_draft", "PASS", { datasetId });

  const csv = "company,city\nSynthCo Alpha,Casablanca\nSynthCo Beta,Rabat\nSynthCo Gamma,Fes\n";
  const form = new FormData();
  form.append("file", new Blob([csv], { type: "text/csv" }), "SYNTHETIC_pilot_companies.csv");
  const imp = await api(accounts.sellerA.jar, `/api/noro-data/marketplace/datasets/${datasetId}/import`, {
    method: "POST",
    body: form,
  });
  if (!imp.json?.ok) throw new Error(`import_failed:${imp.status}:${imp.json?.code}:${imp.json?.message}`);
  logStage("import", "PASS", {
    datasetId,
    rowCount: imp.json.dataset?.rowCount,
    qualityStatus: imp.json.quality?.status || imp.json.dataset?.qualityStatus,
  });

  const q = await api(accounts.sellerA.jar, `/api/noro-data/marketplace/datasets/${datasetId}/owner-quality`, {
    method: "POST",
    body: JSON.stringify({ decision: "accept" }),
  });
  if (!q.json?.ok) throw new Error(`quality_failed:${q.status}:${q.json?.code}`);
  logStage("quality_accept", "PASS", { datasetId });

  const product = await api(accounts.sellerA.jar, `/api/noro-data/marketplace/datasets/${datasetId}/product`, {
    method: "PUT",
    body: JSON.stringify({
      priceCents: 500,
      pricingModel: "one_time",
      deliveryModes: ["csv_download", "json_download"],
      licenceName: "Synthetic Pilot Licence",
      buyerPermissions: "Synthetic pilot download only",
    }),
  });
  if (!product.json?.ok) throw new Error(`product_failed:${product.status}:${product.json?.code}`);
  logStage("product", "PASS", { priceCents: 500 });

  const rights = await api(accounts.sellerA.jar, `/api/noro-data/marketplace/datasets/${datasetId}/rights`, {
    method: "POST",
    body: JSON.stringify({
      sourceName: "Synthetic generator",
      ownershipAuthority: "NORO Synthetic Pilot Org",
      collectionMethod: "Programmatically generated for QA",
      licenceName: "Synthetic Pilot Licence",
      licenceUrl: null,
      dateCollected: "2026-10-23",
      updateFrequency: "Never — fixture",
      intendedResaleRights: "Pilot test only",
      redistributionPermitted: true,
      commercialUsePermitted: false,
      attributionRequired: true,
      derivativeWorksPermitted: false,
      sublicensingPermitted: false,
      containsPersonalData: false,
      sellerAttestationAccepted: true,
      notes: "SYNTHETIC — not real inventory",
    }),
  });
  if (!rights.json?.ok) throw new Error(`rights_failed:${rights.status}:${rights.json?.code}`);
  logStage("rights", "PASS", { datasetId });

  const evForm = new FormData();
  evForm.append(
    "file",
    new Blob(["SYNTHETIC licence grant for pilot only.\n"], { type: "text/plain" }),
    "SYNTHETIC_licence.txt",
  );
  evForm.append("label", "licence");
  const ev = await api(accounts.sellerA.jar, `/api/noro-data/marketplace/datasets/${datasetId}/evidence`, {
    method: "POST",
    body: evForm,
  });
  if (!ev.json?.ok) throw new Error(`evidence_failed:${ev.status}:${ev.json?.code}`);
  logStage("evidence", "PASS", { datasetId });

  // Seller A cannot self-approve
  const selfApprove = await api(accounts.sellerA.jar, `/api/noro-data/marketplace/admin/datasets/${datasetId}/review`, {
    method: "POST",
    body: JSON.stringify({ action: "approve", reason: "Seller trying self approve" }),
  });
  if (selfApprove.status === 403 || selfApprove.json?.code === "self_review_forbidden" || selfApprove.json?.code === "forbidden") {
    logStage("self_approve_blocked", "PASS", { code: selfApprove.json?.code, status: selfApprove.status });
  } else {
    evidence.failures.push({ id: "self_approve_blocked", selfApprove });
    logStage("self_approve_blocked", "FAIL", selfApprove.json);
  }

  const approve = await adminReview(opKey, datasetId, "approve", "Synthetic pilot legal approve — not real ownership");
  if (!approve.json?.ok) throw new Error(`approve_failed:${approve.status}:${approve.json?.code}`);
  logStage("admin_approve", "PASS", { legalStatus: approve.json.dataset?.legalStatus || approve.json.legalStatus });

  const publish = await adminReview(opKey, datasetId, "publish", "Publish synthetic pilot listing for ledger test");
  if (!publish.json?.ok) throw new Error(`publish_failed:${publish.status}:${publish.json?.code}:${publish.json?.message}`);
  logStage("admin_publish", "PASS", { status: publish.json.dataset?.status });

  // Buyer discovery
  const catalog = await api(accounts.buyer.jar, "/api/noro-data/marketplace/catalog?q=SYNTHETIC");
  const listings = catalog.json?.listings || [];
  const found = listings.find((l) => l.id === datasetId);
  if (!found) {
    evidence.failures.push({ id: "catalog_find", returned: catalog.json?.returned });
    logStage("catalog_find", "FAIL", { returned: catalog.json?.returned });
  } else {
    logStage("catalog_find", "PASS", {
      datasetId,
      checkoutPriceCents: found.checkoutPriceCents ?? found.proposedPriceCents,
      title: found.title,
    });
  }

  const purchase = await api(accounts.buyer.jar, `/api/noro-data/marketplace/datasets/${datasetId}/purchase`, {
    method: "POST",
    body: JSON.stringify({ termsAccepted: true }),
  });
  if (!purchase.json?.ok) throw new Error(`purchase_failed:${purchase.status}:${purchase.json?.code}:${purchase.json?.message}`);
  evidence.purchaseIds.buyer_main = purchase.json.purchase?.id;
  if (purchase.json.purchase?.amountCents !== 500) {
    evidence.failures.push({ id: "price_parity", purchase: purchase.json.purchase });
  }
  logStage("ledger_purchase", "PASS", {
    purchaseId: purchase.json.purchase?.id,
    status: purchase.json.purchase?.status,
    amountCents: purchase.json.purchase?.amountCents,
    mode: purchase.json.purchase?.mode || evidence.healthBefore?.purchaseMode,
  });

  const grant = await api(accounts.buyer.jar, `/api/noro-data/marketplace/datasets/${datasetId}/download/grant`, {
    method: "POST",
    body: JSON.stringify({ format: "csv" }),
  });
  if (!grant.json?.ok) throw new Error(`grant_failed:${grant.status}:${grant.json?.code}`);
  logStage("download_grant", "PASS", { ttlSec: grant.json.grant?.ttlSec, expiresAt: grant.json.grant?.expiresAt });

  const dl = await api(accounts.buyer.jar, `/api/noro-data/marketplace/datasets/${datasetId}/download`, {
    method: "POST",
    body: JSON.stringify({ format: "csv" }),
  });
  if (dl.status !== 200) throw new Error(`download_failed:${dl.status}:${dl.json?.code}`);
  logStage("download", "PASS", { status: dl.status, bytes: String(dl.json?.raw || "").length || "binary_or_csv" });

  // Seller B IDOR: cannot list/import/download A's dataset
  const bList = await api(accounts.sellerB.jar, "/api/noro-data/marketplace/seller/datasets");
  const bHasA = (bList.json?.datasets || []).some((d) => d.id === datasetId);
  const bGet = await api(accounts.sellerB.jar, `/api/noro-data/marketplace/datasets/${datasetId}`);
  const bDl = await api(accounts.sellerB.jar, `/api/noro-data/marketplace/datasets/${datasetId}/download`, {
    method: "POST",
    body: JSON.stringify({ format: "csv" }),
  });
  if (!bHasA && bDl.status >= 400) {
    logStage("idor_sellerB", "PASS", {
      listedForeign: bHasA,
      getStatus: bGet.status,
      downloadStatus: bDl.status,
      downloadCode: bDl.json?.code,
    });
  } else {
    evidence.failures.push({ id: "idor_sellerB", bHasA, bGet, bDl });
    logStage("idor_sellerB", "FAIL", { bHasA, getStatus: bGet.status, dlStatus: bDl.status });
  }

  // Unapproved seller cannot create (use a fresh unverified path via seller B reject)
  const rejectB = await verifySeller(opKey, accounts.sellerB.accountId, "REJECTED", "Synthetic reject for gate test");
  logStage("reject_sellerB", rejectB.json?.ok ? "PASS" : "FAIL", { status: rejectB.json?.profile?.verificationStatus });
  const deniedDraft = await api(accounts.sellerB.jar, "/api/noro-data/marketplace/seller/datasets", {
    method: "POST",
    body: JSON.stringify({
      title: "Should fail",
      description: "x",
      represents: "x",
      origin: "x",
      hasShareSellRights: true,
      licenceName: "x",
    }),
  });
  if (deniedDraft.status === 403 || deniedDraft.json?.code === "seller_not_approved") {
    logStage("unapproved_upload_denied", "PASS", { code: deniedDraft.json?.code });
  } else {
    evidence.failures.push({ id: "unapproved_upload_denied", deniedDraft });
    logStage("unapproved_upload_denied", "FAIL", deniedDraft.json);
  }

  // Withdraw listing — revoke buyer download; remove from public catalog
  const withdraw = await api(accounts.sellerA.jar, `/api/noro-data/marketplace/datasets/${datasetId}/lifecycle`, {
    method: "POST",
    body: JSON.stringify({
      action: "withdraw",
      reason: "End of synthetic pilot — remove from public inventory",
    }),
  });
  if (!withdraw.json?.ok) throw new Error(`withdraw_failed:${withdraw.status}:${withdraw.json?.code}`);
  logStage("withdraw", "PASS", { datasetId });

  const dlAfter = await api(accounts.buyer.jar, `/api/noro-data/marketplace/datasets/${datasetId}/download`, {
    method: "POST",
    body: JSON.stringify({ format: "csv" }),
  });
  const catAfter = await api(accounts.buyer.jar, "/api/noro-data/marketplace/catalog?q=SYNTHETIC");
  const stillListed = (catAfter.json?.listings || []).some((l) => l.id === datasetId);
  if (dlAfter.status >= 400 && !stillListed) {
    logStage("withdraw_revokes_access", "PASS", {
      downloadStatus: dlAfter.status,
      downloadCode: dlAfter.json?.code,
      stillListed,
    });
  } else {
    evidence.failures.push({ id: "withdraw_revokes_access", dlAfter, stillListed });
    logStage("withdraw_revokes_access", "FAIL", { downloadStatus: dlAfter.status, stillListed });
  }

  // Seller sales / ledger — payouts not integrated
  // Re-verify seller A still approved for sales report
  const sales = await api(accounts.sellerA.jar, "/api/noro-data/marketplace/seller/sales");
  logStage("seller_sales", sales.json?.ok ? "PASS" : "FAIL", {
    payoutStatus: sales.json?.payoutStatus,
    payoutNote: sales.json?.payoutNote,
    salesCount: sales.json?.sales?.length,
    ledger: sales.json?.ledger,
  });
  if (sales.json?.payoutStatus && sales.json.payoutStatus !== "not_integrated") {
    evidence.failures.push({ id: "payout_must_be_not_integrated", sales: sales.json });
  }

  const health1 = await api(null, "/api/noro-data/marketplace/health");
  evidence.healthAfter = health1.json?.marketplace || health1.json;
  if (evidence.healthAfter?.purchaseMode === "live") {
    evidence.failures.push({ id: "live_mode_enabled" });
  }
  logStage("health_after", "PASS", evidence.healthAfter);

  // Auth re-signin check (email/password)
  const jar2 = new Map();
  const signin = await api(jar2, "/api/noro-data/console", {
    method: "POST",
    body: JSON.stringify({ action: "signin", email: accounts.buyer.email, password: PASSWORD }),
  });
  logStage(
    "email_password_signin",
    signin.json?.ok ? "PASS" : "FAIL",
    { status: signin.status, accountId: signin.json?.account?.id },
  );

  evidence.endedAt = new Date().toISOString();
  evidence.pass = evidence.failures.length === 0 && evidence.stages.every((s) => s.status !== "FAIL");
  evidence.googleSignIn = {
    status: "NOT_RUN",
    reason: "No Google OAuth test credentials provided in environment",
  };
  writeFileSync(EVIDENCE, JSON.stringify(evidence, null, 2));
  console.log("EVIDENCE_PATH", EVIDENCE);
  console.log("PILOT_PASS", evidence.pass);
  if (!evidence.pass) process.exit(1);
}

const continueMode = process.argv.includes("--continue");
if (continueMode || process.env.PILOT_OPERATOR_KEY) {
  // reload bootstrap if needed
  if (continueMode && existsSync("/tmp/pilot-bootstrap.json")) {
    // re-signin accounts then runWithOperator
    const boot = JSON.parse(readFileSync("/tmp/pilot-bootstrap.json", "utf8"));
    Object.assign(evidence, { bootstrap: boot });
  }
  const opKey = process.env.PILOT_OPERATOR_KEY?.trim();
  if (!opKey) {
    console.error("PILOT_OPERATOR_KEY required for --continue");
    process.exit(2);
  }
  // Full main includes signup; for continue we still call main which needs key mid-way
  await main().catch((e) => {
    console.error(e);
    evidence.failures.push({ id: "exception", message: String(e.message || e) });
    writeFileSync(EVIDENCE, JSON.stringify(evidence, null, 2));
    process.exit(1);
  });
} else {
  await main().catch((e) => {
    console.error(e);
    evidence.failures.push({ id: "exception", message: String(e.message || e) });
    writeFileSync(EVIDENCE, JSON.stringify(evidence, null, 2));
    process.exit(1);
  });
}
