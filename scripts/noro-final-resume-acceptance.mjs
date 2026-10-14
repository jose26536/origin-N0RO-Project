/** Verify same authenticated mission after an actual app process restart. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:3252';
const root = '/private/tmp/noro-master-loop-v4-db';
const evidence = 'reports/noro-master-loop/evidence';
const prior = JSON.parse(await readFile(`${evidence}/v5-browser-acceptance.json`, 'utf8'));
const missionId = prior.acceptance.mission.id;
const icpId = prior.acceptance.icpCreate.id;
const { chromium } = await import(process.env.NORO_PLAYWRIGHT_CORE_PATH ?? '');
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] });
let page;
try {
  const context = await browser.newContext({ storageState: process.env.NORO_ACCEPTANCE_STATE ?? `${root}/browser-state-tenant-b.json` });
  await context.route('**/*', route => {
    const url = route.request().url();
    return url.startsWith(base) || url.startsWith('data:') || url.startsWith('blob:') ? route.continue() : route.abort('blockedbyclient');
  });
  page = await context.newPage();
  page.on('response', response => { if (new URL(response.url()).pathname === '/api/ai-native') console.log(`mission_api_status:${response.status()}`); });
  const auth = await context.request.get(`${base}/api/noro-data/console`);
  assert.equal(auth.status(), 200);
  const response = await context.request.get(`${base}/api/ai-native`);
  assert.equal(response.status(), 200);
  const snapshot = await response.json();
  const mission = snapshot.cases.find(row => row.id === missionId);
  assert.ok(mission, 'same mission id recovered after app restart');
  assert.equal(mission.state, 'COMPLETED');
  assert.equal(mission.contract.icpId, icpId);
  const icpResponse = await context.request.post(`${base}/api/noro-data/console`, { headers: { Origin: base }, data: { action: 'intel', resource: 'leads/icps', method: 'GET', input: {} } });
  const icps = (await icpResponse.json()).result?.data?.icps ?? [];
  const icp = icps.find(row => row.id === icpId);
  assert.ok(icp, 'same persisted ICP recovered after app restart');
  assert.ok(mission.steps.find(step => step.id === 'sources').result.evidence.some(item => item.id.includes('n0ro_local_acceptance_fixture_only')));
  assert.ok(mission.decisions.some(decision => decision.kind === 'PLAN' && decision.status === 'APPROVED'));
  assert.ok(mission.decisions.some(decision => decision.kind === 'DELIVERABLE' && decision.status === 'APPROVED'));
  const duplicate = await context.request.post(`${base}/api/ai-native`, { headers: { Origin: base }, data: { command: 'decide', id: missionId, revision: mission.revision, decisionId: mission.decisions.find(decision => decision.kind === 'DELIVERABLE').id, approved: true, reason: 'Post-restart duplicate retry.' } });
  assert.equal(duplicate.status(), 409);

  await page.goto(`${base}/data/missions`);
  await page.getByRole('heading', { name: /Mission Control/ }).waitFor();
  await page.getByRole('navigation', { name: 'Mission Control screens' }).getByRole('button', { name: 'Mission canvas', exact: true }).click();
  const missionSelect = page.getByLabel('Current case');
  const objective = mission.contract.objective;
  await page.waitForFunction(desired => [...document.querySelector('.mc-case-select select').options].some(option => option.textContent?.trim() === desired), objective);
  const options = await missionSelect.locator('option').allTextContents();
  assert.ok(options.includes(objective));
  await missionSelect.selectOption({ label: objective });
  await page.getByText(`Linked ICP: ${icp.name}`).waitFor();
  await page.getByRole('heading', { name: 'Source evidence' }).waitFor();
  const sourceDetail = page.getByText(/Inspect 1 recorded source references/);
  await sourceDetail.click();
  await page.getByText(/noro-local-fixture\.noro\.invalid/).waitFor();
  const receipt = {
    result: 'PASS', processRestart: true, authenticatedSessionReopened: true,
    missionId, state: mission.state, icpId, sourceEvidenceCount: mission.steps.find(step => step.id === 'sources').result.evidence.length,
    planAndDeliverableApprovalsPersisted: true, duplicateMutationStatus: duplicate.status(),
  };
  await page.screenshot({ path: `${evidence}/v5-resumed-mission.png`, fullPage: true });
  await writeFile(`${evidence}/v5-restart-resume.json`, `${JSON.stringify(receipt, null, 2)}\n`);
  console.log(JSON.stringify(receipt));
  await context.close();
} catch (error) {
  const location = error instanceof Error ? error.stack?.match(/noro-final-resume-acceptance\.mjs:\d+:\d+/)?.[0] : undefined;
  console.error(`resume_acceptance_failed:${error instanceof Error ? error.name : 'unknown'}:${location ?? 'location_unavailable'}`);
  if (page) console.error(`mission_ui_state:${(await page.locator('body').innerText().catch(() => '')).replace(/[\w.+-]+@[\w.-]+/g, 'LOCAL_TEST_ACCOUNT').slice(0, 1600).replace(/\s+/g, ' ')}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
