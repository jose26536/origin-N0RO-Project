/** Verify local empty-source behavior with real browser, app, auth and DB. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:3252';
const root = '/private/tmp/noro-master-loop-v4-db';
const evidence = 'reports/noro-master-loop/evidence';
const { chromium } = await import(process.env.NORO_PLAYWRIGHT_CORE_PATH ?? '');
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] });
let page;
try {
  const account = JSON.parse(await readFile(`${root}/empty-tenant.json`, 'utf8'));
  const context = await browser.newContext({ storageState: account.statePath });
  await context.route('**/*', route => {
    const url = route.request().url();
    return url.startsWith(base) || url.startsWith('data:') || url.startsWith('blob:') ? route.continue() : route.abort('blockedbyclient');
  });
  page = await context.newPage();
  await page.goto(`${base}/data/leads?tab=discover`);
  await page.getByRole('heading', { name: 'Build an ideal customer profile' }).waitFor();
  await page.getByLabel('Profile name').fill(`Empty-source ICP ${Date.now()}`);
  await page.getByLabel('Industry').fill('Software');
  const save = page.waitForResponse(response => response.url().endsWith('/api/noro-data/console') && response.request().postDataJSON()?.resource === 'leads/icps' && response.request().postDataJSON()?.method !== 'GET');
  await page.getByRole('button', { name: 'Save ICP', exact: true }).click();
  const saved = await (await save).json();
  assert.equal(saved.result?.ok, true);
  const icpId = saved.result.data.icp.id;

  const post = async body => {
    const response = await context.request.post(`${base}/api/ai-native`, { headers: { Origin: base }, data: body });
    return { status: response.status(), body: await response.json() };
  };
  const snapshotResponse = await context.request.get(`${base}/api/ai-native`);
  assert.equal(snapshotResponse.status(), 200);
  const snapshot = await snapshotResponse.json();
  const twin = snapshot.twin;
  const twinInput = twin ? { company: twin.company, offer: twin.offer, targetMarket: 'EVIDENCED_STOREFRONTS', objectives: twin.objectives, constraints: twin.constraints, capabilities: twin.capabilities, facts: twin.facts } : { company: 'Empty-source acceptance account', offer: 'Local test only', targetMarket: 'EVIDENCED_STOREFRONTS', objectives: ['Inspect evidence availability'], constraints: ['No external providers'], capabilities: ['shopify.read'], facts: [] };
  const savedTwin = await post({ command: 'twin', revision: twin?.revision ?? 0, input: twinInput });
  assert.equal(savedTwin.status, 200);
  const objective = `Inspect missing local source evidence ${Date.now()}`;
  const created = await post({ command: 'create', input: { objective, icpId, successCriteria: ['Expose missing source state'], deliverables: ['A clear source blocker'], horizonDays: 30, budgetCents: 0, maxActions: 4 } });
  assert.equal(created.status, 200);
  const id = created.body.result.id;
  async function current() { return (await (await context.request.get(`${base}/api/ai-native`)).json()).cases.find(row => row.id === id); }
  async function mutate(command, extra = {}) {
    const row = await current();
    const result = await post({ command, id, revision: row.revision, ...extra });
    assert.equal(result.status, 200, `${command}:${JSON.stringify(result.body)}`);
    return result.body.result;
  }
  await mutate('plan');
  await mutate('request_approval');
  let row = await current();
  const decision = row.decisions.find(value => value.kind === 'PLAN' && value.status === 'PENDING');
  await mutate('decide', { decisionId: decision.id, approved: true, reason: 'Allow the bounded local source check.' });
  await mutate('execute');
  row = await current();
  assert.equal(row.steps.find(step => step.id === 'sources').state, 'PENDING');
  await mutate('execute');
  row = await current();
  const result = row.steps.find(step => step.id === 'sources').result;
  assert.ok(result.blocker?.includes('No published tenant-owned Shopify corpus'));
  assert.equal(result.evidence.length, 0);
  assert.equal(result.candidates.length, 0);

  await page.goto(`${base}/data/missions`);
  await page.getByRole('navigation', { name: 'Mission Control screens' }).getByRole('button', { name: 'Mission canvas', exact: true }).click();
  await page.waitForFunction(desired => [...document.querySelector('.mc-case-select select').options].some(option => option.textContent?.trim() === desired), objective);
  await page.getByLabel('Current case').selectOption({ label: objective });
  await page.getByText(/No source tool has returned evidence/).waitFor();
  const receipt = { result: 'PASS', emptySourceHandled: true, account: 'fresh disposable local test account', icpId, missionId: id, blocker: result.blocker, evidenceCount: 0, candidateCount: 0, browserShowsEmptyEvidenceState: true, fixtureOrProspectsInvented: false };
  await page.screenshot({ path: `${evidence}/v5-empty-source.png`, fullPage: true });
  await writeFile(`${evidence}/v5-empty-source.json`, `${JSON.stringify(receipt, null, 2)}\n`);
  console.log(JSON.stringify(receipt));
  await context.close();
} catch (error) {
  const location = error instanceof Error ? error.stack?.match(/noro-final-empty-source-acceptance\.mjs:\d+:\d+/)?.[0] : undefined;
  console.error(`empty_source_acceptance_failed:${error instanceof Error ? error.name : 'unknown'}:${location ?? 'location_unavailable'}`);
  if (page) console.error(`empty_source_ui_state:${(await page.locator('body').innerText().catch(() => '')).replace(/[\w.+-]+@[\w.-]+/g, 'LOCAL_TEST_ACCOUNT').slice(0, 1000).replace(/\s+/g, ' ')}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
