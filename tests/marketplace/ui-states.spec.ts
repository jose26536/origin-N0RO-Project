/**
 * LOCAL Playwright UI states for /data/marketplace.
 * Uses route mocks + synthetic fixtures — no real auth provider, no network Stripe.
 */
import { test, expect, type Page } from "@playwright/test";
import path from "node:path";
import { mkdirSync } from "node:fs";

const SCREEN_DIR = path.resolve("reports/noro-data/screens");

const fakeSnap = {
  ok: true,
  account: {
    id: "acc_local_ui",
    email: "pilot.local@example.com",
    plan: "trial",
    creditBalance: 0,
    paidCentsLifetime: 0,
  },
  keys: [],
  usage: [],
};

async function mockSession(page: Page) {
  await page.route("**/api/noro-data/console**", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(fakeSnap),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, ...fakeSnap }),
    });
  });
}

test.beforeAll(() => {
  mkdirSync(SCREEN_DIR, { recursive: true });
});

test("access-denied / signed-out gate (loading → sign-in)", async ({ page }) => {
  // Do not mock session — expect AuthGate
  await page.goto("/data/marketplace");
  await expect(page.getByText(/Checking session|Sign|Create account|NORO/i).first()).toBeVisible({
    timeout: 20_000,
  });
  await page.screenshot({
    path: path.join(SCREEN_DIR, "01-access-gate.png"),
    fullPage: true,
  });
});

test("loading then empty account + empty catalog", async ({ page }) => {
  await mockSession(page);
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

  await page.goto("/data/marketplace");
  await expect(page.getByText("Loading marketplace workspace…").or(page.getByText("Marketplace account"))).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByText("Marketplace account")).toBeVisible({ timeout: 20_000 });
  await page.screenshot({
    path: path.join(SCREEN_DIR, "02-empty-account.png"),
    fullPage: true,
  });

  // Force access-denied style error via tab without profile
  await page.getByRole("button", { name: "Buy" }).click();
  await expect(page.locator("p[role='alert']")).toContainText(/Create your marketplace account/i);
  await page.screenshot({
    path: path.join(SCREEN_DIR, "03-access-denied-no-profile.png"),
    fullPage: true,
  });
});

test("error state on catalog failure", async ({ page }) => {
  await mockSession(page);
  await page.route("**/api/noro-data/marketplace/profile", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        profile: {
          role: "buyer",
          displayName: "Local Buyer",
          organization: "Local",
          country: "MA",
          businessContact: "buyer@example.com",
          verificationStatus: "UNVERIFIED",
        },
      }),
    });
  });
  await page.route("**/api/noro-data/marketplace/catalog**", async (route) => {
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ ok: false, code: "error", message: "Synthetic catalog failure" }),
    });
  });

  await page.goto("/data/marketplace");
  await expect(page.getByText("Marketplace account")).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Buy" }).click();
  await expect(page.locator("p[role='alert']")).toContainText(/Synthetic catalog failure|Could not load catalog/i);
  await page.screenshot({
    path: path.join(SCREEN_DIR, "04-catalog-error.png"),
    fullPage: true,
  });
});

test("success catalog + processing inventory states", async ({ page }) => {
  await mockSession(page);
  await page.route("**/api/noro-data/marketplace/profile", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        profile: {
          role: "seller",
          displayName: "Local Seller",
          organization: "Pilot Org",
          country: "MA",
          businessContact: "seller@example.com",
          verificationStatus: "VERIFIED",
        },
      }),
    });
  });
  await page.route("**/api/noro-data/marketplace/catalog**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        returned: 1,
        listings: [
          {
            id: "ds_pub_1",
            title: "Synthetic Companies",
            description: "Tiny fixture listing",
            coverageSummary: "3 rows",
            checkoutPriceCents: 1500,
            proposedPriceCents: 1500,
          },
        ],
      }),
    });
  });
  await page.route("**/api/noro-data/marketplace/seller/datasets**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        sellerApproval: { approved: true },
        datasets: [
          {
            id: "ds_scan_1",
            title: "Processing fixture",
            status: "SCANNING",
            qualityStatus: "PENDING",
            legalStatus: "PENDING",
            coverageSummary: "Import running",
          },
        ],
      }),
    });
  });

  await page.goto("/data/marketplace");
  await expect(page.getByText("Marketplace account")).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Buy" }).click();
  await expect(page.getByText("Synthetic Companies")).toBeVisible();
  await page.screenshot({
    path: path.join(SCREEN_DIR, "05-catalog-success.png"),
    fullPage: true,
  });

  await page.getByRole("button", { name: "Sell" }).click();
  await expect(page.getByText("Processing in progress…")).toBeVisible();
  await page.screenshot({
    path: path.join(SCREEN_DIR, "06-processing-in-progress.png"),
    fullPage: true,
  });
});

test("seller uploads locked (access denied style)", async ({ page }) => {
  await mockSession(page);
  await page.route("**/api/noro-data/marketplace/profile", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        profile: {
          role: "seller",
          displayName: "Unverified",
          organization: "X",
          country: "MA",
          businessContact: "u@example.com",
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
  await page.route("**/api/noro-data/marketplace/seller/datasets**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        datasets: [],
        sellerApproval: {
          approved: false,
          code: "seller_not_approved",
          message: "Your seller account is awaiting N0RO approval.",
        },
      }),
    });
  });

  await page.goto("/data/marketplace");
  await page.getByRole("button", { name: "Sell" }).click();
  await expect(page.getByRole("status")).toContainText(/awaiting N0RO approval|uploads locked/i);
  await page.screenshot({
    path: path.join(SCREEN_DIR, "07-seller-not-approved.png"),
    fullPage: true,
  });
});
