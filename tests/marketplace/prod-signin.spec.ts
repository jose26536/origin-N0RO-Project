import { test, expect } from "@playwright/test";
import path from "node:path";
import { mkdirSync } from "node:fs";

/**
 * Optional PRODUCTION browser sign-in using the synthetic pilot buyer.
 * Skipped unless PILOT_BROWSER_EMAIL + PILOT_BROWSER_PASSWORD are set.
 */
test("production email/password sign-in to marketplace", async ({ page }) => {
  const email = process.env.PILOT_BROWSER_EMAIL;
  const password = process.env.PILOT_BROWSER_PASSWORD;
  test.skip(!email || !password, "PILOT_BROWSER_EMAIL/PASSWORD not set");

  mkdirSync("reports/noro-data/screens", { recursive: true });
  await page.goto("/data/marketplace");
  await expect(page.getByText(/Sign|Create account|Checking session|NORO/i).first()).toBeVisible({
    timeout: 30_000,
  });
  await page.getByRole("button", { name: /^Sign in$/i }).click();
  await page.locator('input[type="email"]').fill(email!);
  await page.locator('input[type="password"]').fill(password!);
  await page.getByRole("button", { name: /Enter workspace/i }).click();
  await expect(
    page.getByText(/Marketplace account|Sell clean data|N0RO Data Marketplace|Signed in as/i).first(),
  ).toBeVisible({ timeout: 30_000 });
  await page.screenshot({
    path: path.join("reports/noro-data/screens", "08-prod-buyer-signin.png"),
    fullPage: true,
  });
});
