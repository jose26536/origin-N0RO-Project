/** Create disposable local acceptance accounts through the supported UI. */
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { writeFile, chmod } from 'node:fs/promises';

const base = 'http://127.0.0.1:3252';
const privateRoot = '/private/tmp/noro-master-loop-v4-db';
const { chromium } = await import(process.env.NORO_PLAYWRIGHT_CORE_PATH ?? '');
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] });
async function signup(label) {
  const context = await browser.newContext();
  await context.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort('blockedbyclient'));
  const page = await context.newPage();
  await page.goto(`${base}/data/leads`);
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await page.getByPlaceholder('you@company.com').fill(`noro-final-${label}-${Date.now()}@journey.invalid`);
  await page.getByPlaceholder('Password (8+ characters)').fill(`LocalOnly-${randomBytes(24).toString('hex')}`);
  const response = page.waitForResponse(res => res.url().endsWith('/api/noro-data/console') && res.request().method() === 'POST' && res.request().postDataJSON()?.action === 'signup');
  await page.getByRole('button', { name: 'Start free', exact: true }).click();
  const body = await (await response).json();
  assert.equal(body.ok, true);
  assert.ok(body.account?.id);
  await page.waitForURL(/\/data\/billing/, { timeout: 20000 });
  const statePath = `${privateRoot}/browser-state-${label}.json`;
  await writeFile(statePath, JSON.stringify(await context.storageState()), { mode: 0o600 });
  await chmod(statePath, 0o600);
  await context.close();
  return body.account.id;
}

try {
  const accountContext = await browser.newContext({ storageState: `${privateRoot}/browser-state.json` });
  const accountPage = await accountContext.newPage();
  await accountPage.goto(`${base}/data/billing`);
  const a = await (await accountContext.request.get(`${base}/api/noro-data/console`)).json();
  assert.equal(a.ok, true);
  const tenantA = a.account.id;
  await accountContext.close();
  const tenantB = await signup('tenant-b');
  const nonEntitled = await signup('non-entitled');
  const result = { tenantA, tenantB, nonEntitled, states: { tenantA: `${privateRoot}/browser-state.json`, tenantB: `${privateRoot}/browser-state-tenant-b.json`, nonEntitled: `${privateRoot}/browser-state-non-entitled.json` } };
  await writeFile(`${privateRoot}/acceptance-accounts.json`, JSON.stringify(result), { mode: 0o600 });
  await chmod(`${privateRoot}/acceptance-accounts.json`, 0o600);
  console.log(JSON.stringify({ provisioned: 2, existingTenantA: true, createdTenantB: true, createdNonEntitledAccount: true, credentialsWrittenToPrivateMode600State: true }));
} finally {
  await browser.close();
}
