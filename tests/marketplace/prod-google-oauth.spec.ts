import { test, expect } from "@playwright/test";
import path from "node:path";
import { mkdirSync } from "node:fs";

/**
 * Production Google OAuth initiation smoke.
 * Proves /auth/google reaches Google accounts (or Supabase authorize→Google).
 * Does NOT complete a real Google login (requires interactive human account).
 */
test("production Google OAuth reaches provider", async ({ page }) => {
  mkdirSync("reports/noro-data/screens", { recursive: true });
  await page.goto("/auth/google?next=%2Fdata%2Fmarketplace", { waitUntil: "domcontentloaded" });
  await page.waitForURL(/accounts\.google\.com|supabase\.co\/auth|google\.com\/o\/oauth|n0ro\.com\/auth/, {
    timeout: 45_000,
  });
  const url = page.url();
  const reachedGoogle =
    /accounts\.google\.com/i.test(url) ||
    (/supabase\.co\/auth\/v1\/authorize/i.test(url) && /provider=google/i.test(url));
  expect(reachedGoogle, `expected Google or Supabase Google authorize, got ${url}`).toBeTruthy();
  await page.screenshot({
    path: path.join("reports/noro-data/screens", "09-prod-google-oauth-provider.png"),
    fullPage: true,
  });
});
