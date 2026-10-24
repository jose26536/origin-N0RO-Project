import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  getMemoryMarketplaceRepository,
  resetMemoryMarketplaceRepository,
} from "./memory-repository";
import {
  getSellerConnectStatus,
  marketplaceConnectReadiness,
  startSellerConnectOnboarding,
} from "./connect";
import { setSellerVerification, upsertMarketplaceProfile } from "./service";

const ORIGINAL = { ...process.env };

beforeEach(() => {
  resetMemoryMarketplaceRepository();
  delete process.env.FLY_APP_NAME;
});

afterEach(() => {
  for (const key of Object.keys(process.env)) {
    if (!(key in ORIGINAL)) delete process.env[key];
  }
  Object.assign(process.env, ORIGINAL);
});

describe("marketplaceConnectReadiness", () => {
  it("keeps payouts disabled and lists prerequisites", () => {
    delete process.env.NORO_MARKETPLACE_STRIPE_SECRET_KEY;
    process.env.STRIPE_SECRET_KEY = "sk_live_x";
    const r = marketplaceConnectReadiness(process.env);
    assert.equal(r.payoutsEnabled, false);
    assert.equal(r.testModeOnly, true);
    assert.equal(r.stripeKeyConfigured, false);
    assert.ok(r.requirements.some((x) => /Connect/i.test(x)));
    assert.ok(r.expectedFeesNote.includes("15%"));
  });
});

describe("seller Connect onboarding (mocked Stripe)", () => {
  it("blocks when no marketplace test key is configured", async () => {
    const r = { repo: getMemoryMarketplaceRepository() };
    await upsertMarketplaceProfile(
      "seller_c",
      {
        role: "seller",
        displayName: "Seller C",
        organization: "Org C",
        country: "US",
        businessContact: "seller@example.com",
        businessType: "company",
      },
      r,
    );
    await setSellerVerification("admin", "seller_c", "VERIFIED", "Approved for connect suite", r);
    delete process.env.NORO_MARKETPLACE_STRIPE_SECRET_KEY;
    process.env.STRIPE_SECRET_KEY = "sk_live_blocked";
    await assert.rejects(
      () => startSellerConnectOnboarding("seller_c", r),
      (e: { code?: string }) => e.code === "platform_live_key_refused_for_marketplace",
    );
    const status = await getSellerConnectStatus("seller_c", r);
    assert.equal(status.payoutsEnabled, false);
    assert.equal(status.connectOnboardingStatus, "not_started");
  });
});
