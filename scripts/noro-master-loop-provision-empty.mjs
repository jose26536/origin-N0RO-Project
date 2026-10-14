/** Create one fresh local account through the visible supported signup UI. */
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { writeFile, chmod } from 'node:fs/promises';

const base = 'http://127.0.0.1:3252';
const privateRoot = '/private/tmp/noro-master-loop-v4-db';
const statePath = `${privateRoot}/browser-state-empty-tenant.json`;
const accountPath = `${privateRoot}/empty-tenant.json`;
const { chromium } = await import(process.env.NORO_PLAYWRIGHT_CORE_PATH ?? '');
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] });
try {
  const context = await browser.newContext();
  await context.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort('blockedbyclient'));
  const page = await context.newPage();
  await page.goto(`${base}/data/leads`);
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await page.getByPlaceholder('you@company.com').fill(`noro-empty-source-${Date.now()}@journey.invalid`);
  await page.getByPlaceholder('Password (8+ characters)').fill(`LocalOnly-${randomBytes(24).toString('hex')}`);
  const response = page.waitForResponse(res => res.url().endsWith('/api/noro-data/console') && res.request().method() === 'POST' && res.request().postDataJSON()?.action === 'signup');
  await page.getByRole('button', { name: 'Start free', exact: true }).click();
  const body = await (await response).json();
  assert.equal(body.ok, true);
  await page.waitForURL(/\/data\/billing/, { timeout: 20000 });
  const state = await context.storageState();
  await writeFile(statePath, JSON.stringify(state), { mode: 0o600 });
  const receipt = { accountId: body.account.id, statePath };
  await writeFile(accountPath, JSON.stringify(receipt), { mode: 0o600 });
  await chmod(statePath, 0o600);
  await chmod(accountPath, 0o600);
  console.log(JSON.stringify({ result: 'supported_local_signup', stateAndAccountStoredPrivately: true }));
  await context.close();
} finally {
  await browser.close();
}
