/**
 * Master design visual captures for PR #75 quality correction.
 * Uses authenticated console session mocks + empty/fixture marketplace APIs only.
 * Does not invent purchases, earnings, or live seller inventory beyond empty states.
 */
import { test, expect, type Page } from "@playwright/test";
import path from "node:path";
import { mkdirSync } from "node:fs";

const OUT = path.resolve("reports/design/screenshots");
const BASE = process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3010";

const fakeSnap = {
  ok: true,
  account: {
    id: "acc_design_capture",
    email: "design.capture@noro.test",
    plan: "trial",
    creditBalance: 0,
    paidCentsLifetime: 0,
  },
  keys: [],
  usage: [],
};

async function mockAuthSession(page: Page) {
  await page.route("**/api/noro-data/console**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(fakeSnap),
    });
  });
}

async function mockSellerWorkspace(page: Page) {
  await page.route("**/api/noro-data/marketplace/profile", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        profile: {
          role: "seller",
          displayName: "Design Capture",
          organization: "NORO QA",
          country: "MA",
          businessContact: "design.capture@noro.test",
          verificationStatus: "VERIFIED",
        },
      }),
    });
  });
  await page.route("**/api/noro-data/marketplace/catalog**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, listings: [], returned: 0 }),
    });
  });
  await page.route("**/api/noro-data/marketplace/seller/datasets**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        sellerApproval: { approved: true },
        datasets: [],
      }),
    });
  });
  await page.route("**/api/noro-data/marketplace/seller/sales**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        sales: [],
        ledger: { grossCents: 0, netCents: 0, platformFeeCents: 0 },
        payoutNote: "Payouts use Stripe Connect when enabled in your environment.",
      }),
    });
  });
  await page.route("**/api/noro-data/marketplace/admin/queue**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, queue: [] }),
    });
  });
}

async function mockBuyerWorkspace(page: Page) {
  await page.route("**/api/noro-data/marketplace/profile", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        profile: {
          role: "buyer",
          displayName: "Design Buyer",
          organization: "NORO QA",
          country: "MA",
          businessContact: "design.capture@noro.test",
          verificationStatus: "UNVERIFIED",
        },
      }),
    });
  });
  await page.route("**/api/noro-data/marketplace/catalog**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, listings: [], returned: 0 }),
    });
  });
}

test.beforeAll(() => {
  mkdirSync(OUT, { recursive: true });
});

test("01 landing full + AI ask focus", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1200 });
  await page.goto(`${BASE}/`);
  await expect(page.getByText(/AI Native command|Verified Intelligence/i).first()).toBeVisible({ timeout: 20_000 });
  await page.screenshot({ path: path.join(OUT, "01-landing-full.png"), fullPage: true });
  await page.locator(".noro-ask-bar__frame").screenshot({
    path: path.join(OUT, "02-landing-ai-ask-section.png"),
  });
});

test("02 marketplace signup + signin", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${BASE}/data/marketplace`);
  await expect(page.getByText(/Join NORO Marketplace|Create account|Sign in/i).first()).toBeVisible({
    timeout: 20_000,
  });
  await page.screenshot({ path: path.join(OUT, "10-marketplace-signup.png"), fullPage: true });
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.screenshot({ path: path.join(OUT, "11-marketplace-signin.png"), fullPage: true });
});

test("03 seller + buyer authenticated workspaces", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await mockAuthSession(page);
  await mockSellerWorkspace(page);
  await page.goto(`${BASE}/data/marketplace`);
  await expect(page.getByRole("heading", { name: "Marketplace" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Seller dashboard" }).click();
  await expect(page.getByRole("heading", { name: "Seller dashboard" })).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: path.join(OUT, "04-seller-overview.png"), fullPage: true });
  await page.locator(".mp-ref__page-head").getByRole("button", { name: "Upload dataset" }).click();
  await expect(page.getByRole("heading", { name: "Upload dataset" })).toBeVisible({ timeout: 10_000 });
  await page.screenshot({ path: path.join(OUT, "05-seller-create-dataset-step1.png"), fullPage: true });
  await page.screenshot({ path: path.join(OUT, "06-seller-upload-step2.png"), fullPage: true });

  await mockBuyerWorkspace(page);
  await page.reload();
  await page.getByRole("button", { name: "Browse" }).click();
  await page.screenshot({ path: path.join(OUT, "03-marketplace-catalogue-empty.png"), fullPage: true });
  await page.screenshot({ path: path.join(OUT, "12-buyer-overview.png"), fullPage: true });
});

test("05 buyer dataset detail and purchase panel", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockAuthSession(page);
  await mockBuyerWorkspace(page);
  await page.route("**/api/noro-data/marketplace/catalog**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        purchaseEnabled: true,
        returned: 1,
        listings: [
          {
            id: "ds_design_capture",
            title: "Design Capture Sample Dataset",
            description: "Fixture listing for visual capture only.",
            category: "business",
            checkoutPriceCents: 29900,
            proposedPriceCents: 29900,
          },
        ],
      }),
    });
  });
  await page.route("**/api/noro-data/marketplace/datasets/ds_design_capture**", async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        dataset: {
          id: "ds_design_capture",
          title: "Design Capture Sample Dataset",
          description: "Fixture listing for visual capture only.",
        },
        product: { priceCents: 29900 },
        seller: { displayName: "Design Capture", organization: "NORO QA" },
      }),
    });
  });
  await page.goto(`${BASE}/data/marketplace`);
  await expect(page.getByRole("heading", { name: "Marketplace" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "View" }).click();
  await expect(page.getByRole("heading", { name: "Design Capture Sample Dataset" })).toBeVisible({
    timeout: 10_000,
  });
  await page.screenshot({ path: path.join(OUT, "15-marketplace-dataset-purchase.png"), fullPage: true });
});

test("04 onboarding profile (buyer/seller selection)", async ({ page }) => {
  await mockAuthSession(page);
  await page.route("**/api/noro-data/marketplace/profile", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, profile: null }),
    });
  });
  await page.route("**/api/noro-data/marketplace/catalog**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, listings: [], returned: 0 }),
    });
  });
  await page.goto(`${BASE}/data/marketplace`);
  await expect(page.getByText("Complete your marketplace profile")).toBeVisible({ timeout: 20_000 });
  await page.screenshot({ path: path.join(OUT, "14-buyer-seller-onboarding.png"), fullPage: true });
});
