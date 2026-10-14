/** Authenticated local browser/MCP acceptance. Requires an already-running loopback N0RO app. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { randomBytes } from 'node:crypto';
import { readFile, writeFile, chmod } from 'node:fs/promises';

const base = 'http://127.0.0.1:3252';
const phase = process.argv[2] ?? 'prepare';
if (!['prepare', 'resume'].includes(phase)) throw new Error('phase_must_be_prepare_or_resume');
const playwrightPath = process.env.NORO_PLAYWRIGHT_CORE_PATH;
if (!playwrightPath) throw new Error('NORO_PLAYWRIGHT_CORE_PATH_required');
const { chromium } = await import(playwrightPath);
const evidenceDir = 'reports/noro-master-loop/evidence';
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] });
const checks = [];
const results = {};
async function redact(page) {
  await page.evaluate(() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (node.textContent?.includes('@journey.invalid')) node.textContent = node.textContent.replace(/[\w.+-]+@journey\.invalid/g, 'LOCAL_TEST_ACCOUNT');
    }
  });
}

async function createMcpClient(cookie, apiKey) {
  const child = spawn(process.execPath, ['scripts/noro-leads-mcp-server.mjs'], {
    cwd: process.cwd(),
    env: { PATH: process.env.PATH, NORO_MCP_BASE_URL: base, NORO_MCP_SESSION_COOKIE: cookie, NORO_MCP_API_KEY: apiKey },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let stderr = '';
  child.stderr.on('data', chunk => { stderr += chunk.toString(); });
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity })[Symbol.asyncIterator]();
  let id = 0;
  async function request(method, params = {}) {
    const requestId = ++id;
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: requestId, method, params })}\n`);
    const line = await lines.next();
    if (line.done) throw new Error(`mcp_server_exited:${stderr.slice(-500)}`);
    const message = JSON.parse(line.value);
    assert.equal(message.id, requestId);
    return message;
  }
  function notify(method, params = {}) {
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method, params })}\n`);
  }
  async function close() { child.stdin.end(); await new Promise(resolve => child.once('exit', resolve)); }
  return { request, notify, close };
}

try {
  const context = await browser.newContext(phase === 'resume' ? { storageState: '/private/tmp/noro-master-loop-v4-db/browser-state.json' } : {});
  await context.route('**/*', route => {
    const url = route.request().url();
    if (url.startsWith(base) || url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
    return route.abort('blockedbyclient');
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  const api = context.request;

  if (phase === 'prepare') {
    const anonymous = await api.get(`${base}/api/ai-native`);
    assert.equal(anonymous.status(), 401);
    checks.push('Unauthenticated mission API access denied (401).');
    console.log('CHECK unauthenticated-denied');

    const email = `noro-loop-${Date.now()}@journey.invalid`;
    const password = `LocalOnly-${randomBytes(20).toString('hex')}`;
    await page.goto(`${base}/data/leads?tab=campaigns`);
    await page.getByRole('button', { name: 'Create account', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Create account', exact: true }).click();
    await page.getByPlaceholder('you@company.com').fill(email);
    await page.getByPlaceholder('Password (8+ characters)').fill(password);
    const signupResponse = page.waitForResponse(response => {
      if (!response.url().endsWith('/api/noro-data/console') || response.request().method() !== 'POST') return false;
      return response.request().postDataJSON()?.action === 'signup';
    });
    await page.getByRole('button', { name: 'Start free', exact: true }).click();
    const signupBody = await (await signupResponse).json();
    const apiKeyA = signupBody.keys?.find(key => typeof key.plaintextOnce === 'string')?.plaintextOnce;
    assert.ok(apiKeyA, 'supported signup did not return the newly issued one-time API key');
    await page.waitForURL(/\/data\/billing/, { timeout: 20000 });
    console.log('CHECK signup-returned-to-billing');
    const authenticated = await api.get(`${base}/api/noro-data/console`);
    assert.equal(authenticated.status(), 200);
    const missionApiStatus = await api.get(`${base}/api/ai-native`);
    results.authenticatedMissionApiStatus = missionApiStatus.status();
    console.log('CHECK authenticated-mission-api', missionApiStatus.status());
    console.log('CHECK authenticated-console-session');
    checks.push('Fresh account created through visible email/password signup; server established its normal session.');
    results.authenticatedWorkspaceRedirect = new URL(page.url()).pathname;

    const cookies = await context.cookies(base);
    const session = cookies.find(cookie => cookie.name === 'noro_data_sid');
    assert.ok(session?.value, 'N0RO session cookie missing after supported signup');
    const cookieHeader = `noro_data_sid=${session.value}`;
    const mcp = await createMcpClient(cookieHeader, apiKeyA);
    console.log('CHECK mcp-process-started');
    const init = await mcp.request('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'noro-loop-test-client', version: '1' } });
    assert.equal(init.result.serverInfo.name, 'noro-leads-local');
    mcp.notify('notifications/initialized');
    const listing = await mcp.request('tools/list');
    console.log('CHECK mcp-initialized-tools-listed');
    const names = listing.result.tools.map(tool => tool.name);
    for (const name of ['create_campaign', 'get_icp', 'approve_icp', 'list_prospects', 'leads_draft', 'pause_campaign', 'get_stats', 'list_replies', 'get_credits']) assert.ok(names.includes(name), `missing MCP tool ${name}`);
    for (const disabled of ['preview_emails', 'approve_first_batch', 'launch_campaign', 'send_reply', 'book_meeting', 'reallocate_budget', 'top_up']) assert.ok(!names.includes(disabled), `disabled MCP tool was advertised: ${disabled}`);
    results.mcpToolCount = names.length;
    results.mcpToolNames = names;
    checks.push('Real MCP stdio initialize and tools/list succeeded with verified session identity.');

    await page.goto(`${base}/data/leads?tab=campaigns`);
    await page.getByRole('heading', { name: 'Campaigns', exact: true }).waitFor();
    console.log('CHECK leads-campaign-workspace-open');
    await page.getByRole('button', { name: 'New', exact: true }).click();
    await page.getByRole('button', { name: /New campaign/ }).waitFor();
    const consoleState = await (await api.post(`${base}/api/noro-data/console`, { headers: { Origin: base }, data: { action: 'gtm_list' } })).json();
    const webCampaign = consoleState.result.campaigns.find(row => row.name === 'New campaign');
    assert.ok(webCampaign?.id);
    const readWebCampaign = await mcp.request('tools/call', { name: 'get_stats', arguments: { campaign_id: webCampaign.id } });
    console.log('CHECK mcp-read-website-campaign');
    assert.ok(readWebCampaign.result?.structuredContent || readWebCampaign.result?.content?.length);
    checks.push('Website-created local campaign was readable through a real MCP call to the existing analytics service.');

    const created = await mcp.request('tools/call', { name: 'create_campaign', arguments: { name: 'MCP local draft' } });
    assert.equal(created.result.isError, undefined);
    const mcpCampaignId = created.result.structuredContent?.result?.campaign?.id;
    assert.ok(mcpCampaignId, JSON.stringify(created.result).slice(0, 300));
    results.mcpCampaignId = mcpCampaignId;
    await page.reload();
    await page.getByRole('button', { name: /MCP local draft/ }).waitFor();
    checks.push('MCP-created local campaign persisted in PostgreSQL and appeared in the existing website.');

    const prospects = await mcp.request('tools/call', { name: 'list_prospects', arguments: {} });
    assert.ok(prospects.result?.structuredContent || prospects.result?.content?.length);
    const icp = await mcp.request('tools/call', { name: 'get_icp', arguments: {} });
    assert.equal(icp.result?.isError, true);
    results.icpAccess = 'BLOCKED_BY_EXISTING_LEADS_TRIAL_POLICY';
    const deniedCaller = await mcp.request('tools/call', { name: 'list_prospects', arguments: { tenantId: 'untrusted-tenant' } });
    assert.equal(deniedCaller.result?.isError, true);
    const sending = await mcp.request('tools/call', { name: 'launch_campaign', arguments: { campaign_id: mcpCampaignId } });
    assert.equal(sending.result?.isError, true);
    assert.match(sending.result.content[0].text, /BLOCKED/);
    checks.push('MCP reads caller-scoped Leads records, rejects caller-supplied tenant IDs, and reports sending as disabled.');
    await mcp.close();

    // Second independently authenticated local account: API and MCP must not
    // read or mutate either A-owned campaign record.
    const tenantBContext = await browser.newContext();
    await tenantBContext.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort('blockedbyclient'));
    const tenantBPage = await tenantBContext.newPage();
    await tenantBPage.goto(`${base}/data/leads`);
    await tenantBPage.getByRole('button', { name: 'Create account', exact: true }).click();
    await tenantBPage.getByPlaceholder('you@company.com').fill(`noro-loop-b-${Date.now()}@journey.invalid`);
    await tenantBPage.getByPlaceholder('Password (8+ characters)').fill(`LocalOnly-${randomBytes(20).toString('hex')}`);
    const tenantBSignup = tenantBPage.waitForResponse(response => {
      if (!response.url().endsWith('/api/noro-data/console') || response.request().method() !== 'POST') return false;
      return response.request().postDataJSON()?.action === 'signup';
    });
    await tenantBPage.getByRole('button', { name: 'Start free', exact: true }).click();
    const tenantBSignupBody = await (await tenantBSignup).json();
    const apiKeyB = tenantBSignupBody.keys?.find(key => typeof key.plaintextOnce === 'string')?.plaintextOnce;
    assert.ok(apiKeyB, 'tenant B signup did not return its newly issued one-time API key');
    await tenantBPage.waitForURL(/\/data\/billing/, { timeout: 20000 });
    const tenantBSession = (await tenantBContext.cookies(base)).find(cookie => cookie.name === 'noro_data_sid');
    assert.ok(tenantBSession?.value);
    const tenantBApi = tenantBContext.request;
    const tenantBConsole = await (await tenantBApi.post(`${base}/api/noro-data/console`, { headers: { Origin: base }, data: { action: 'gtm_list' } })).json();
    assert.equal(tenantBConsole.ok, true);
    assert.equal(tenantBConsole.result.campaigns.some(row => row.id === webCampaign.id || row.id === mcpCampaignId), false);
    const apiMutation = await tenantBApi.post(`${base}/api/noro-data/console`, { headers: { Origin: base }, data: { action: 'gtm_update', campaignId: webCampaign.id, name: 'Tenant B unauthorized change' } });
    assert.equal(apiMutation.status(), 404);
    const tenantBMcp = await createMcpClient(`noro_data_sid=${tenantBSession.value}`, apiKeyB);
    const tenantBInit = await tenantBMcp.request('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'noro-loop-tenant-b', version: '1' } });
    assert.equal(tenantBInit.result.serverInfo.name, 'noro-leads-local');
    tenantBMcp.notify('notifications/initialized');
    const crossTenantRead = await tenantBMcp.request('tools/call', { name: 'get_stats', arguments: { campaign_id: webCampaign.id } });
    assert.equal(crossTenantRead.result.isError, true);
    assert.match(crossTenantRead.result.content[0].text, /noro_404/);
    const crossTenantWrite = await tenantBMcp.request('tools/call', { name: 'pause_campaign', arguments: { campaign_id: mcpCampaignId } });
    assert.equal(crossTenantWrite.result.isError, true);
    assert.match(crossTenantWrite.result.content[0].text, /noro_404/);
    await tenantBMcp.close();
    results.tenantBApiRead = 'A campaigns absent';
    results.tenantBApiWriteStatus = apiMutation.status();
    results.tenantBMcpRead = '404 campaign_not_found';
    results.tenantBMcpWrite = '404 campaign_not_found';
    checks.push('A second supported local account cannot read or mutate Tenant A campaign records through the authenticated API or real MCP server.');
    await tenantBContext.close();

    await page.goto(`${base}/data/leads?tab=discover`);
    await page.getByRole('heading', { name: 'Build an ideal customer profile' }).waitFor();
    const icpSaveResponse = page.waitForResponse(response => {
      if (!response.url().endsWith('/api/noro-data/console') || response.request().method() !== 'POST') return false;
      const body = response.request().postDataJSON();
      return body?.resource === 'leads/icps' && body?.method === 'POST';
    });
    await page.getByRole('button', { name: 'Save ICP', exact: true }).click();
    const icpSave = await icpSaveResponse;
    const icpBody = await icpSave.json();
    console.log('CHECK icp-save-response', JSON.stringify({ status: icpSave.status(), ok: icpBody.ok, code: icpBody.result?.code, resultKeys: Object.keys(icpBody.result ?? {}) }));
    assert.equal(icpSave.status(), 200);
    assert.equal(icpBody.ok, false);
    assert.equal(icpBody.result?.code, 'trial_required');
    results.icpUiError = icpBody.result?.message ?? 'Leads request unavailable';
    await page.waitForTimeout(300);
    results.icpDisplayedStatus = await page.locator('[role="status"]').innerText().catch(() => 'missing_status_region');
    results.icpCreation = 'BLOCKED_BY_EXISTING_CARD_REQUIRED_LEADS_ENTITLEMENT';
    checks.push('The existing ICP UI failed closed for an unentitled account; no trial, payment, or policy bypass was used.');

    await page.goto(`${base}/data/missions`);
    await page.getByRole('heading', { name: 'Mission Control', exact: false }).waitFor();
    await page.waitForTimeout(500);
    console.log('CHECK mission-workspace-text', (await page.locator('body').innerText()).replace(/[\w.+-]+@journey\.invalid/g, 'LOCAL_TEST_ACCOUNT').slice(0, 900));
    console.log('CHECK mission-page-errors', JSON.stringify(pageErrors));
    await page.getByRole('navigation', { name: 'Mission Control screens' }).getByRole('button', { name: /^Business twin/ }).click();
    await page.getByLabel('Company / business identity').fill('N0RO local acceptance account');
    await page.getByLabel('Product or offer').fill('Local test context; not market evidence.');
    await page.getByLabel('Business objectives · one per line').fill('Inspect persisted local workflow state');
    await page.getByLabel('Policies and constraints · one per line').fill('No email, provider calls, or payment.');
    await page.getByRole('button', { name: 'Save Business Twin', exact: true }).click();
    await page.getByRole('navigation', { name: 'Mission Control screens' }).getByRole('button', { name: /^Mission home/ }).click();
    await page.getByLabel('Objective', { exact: true }).fill('Review stored evidence and prepare a bounded local plan');
    await page.getByLabel('Success criteria · one per line').fill('Preserve evidence provenance');
    await page.getByLabel('Expected deliverables · one per line').fill('A reviewed local plan');
    await page.getByRole('button', { name: 'Create outcome contract', exact: true }).click();
    await page.getByRole('button', { name: 'Generate bounded plan', exact: true }).click();
    await page.getByRole('button', { name: 'Request owner approval', exact: true }).click();
    await page.getByRole('navigation', { name: 'Mission Control screens' }).getByRole('button', { name: /^Decision center/ }).click();
    await page.getByLabel('Decision reason').fill('Reject this local plan before any execution.');
    const rejectionResponse = page.waitForResponse(response => response.url().endsWith('/api/ai-native') && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Reject', exact: true }).click();
    const rejected = await rejectionResponse;
    assert.equal(rejected.status(), 200);
    const duplicateRetry = await api.post(`${base}/api/ai-native`, { headers: { Origin: base }, data: rejected.request().postDataJSON() });
    assert.equal(duplicateRetry.status(), 409);
    results.duplicateMutationRetryStatus = duplicateRetry.status();
    const missionSnapshotResponse = await api.get(`${base}/api/ai-native`);
    assert.equal(missionSnapshotResponse.status(), 200);
    const missionSnapshot = await missionSnapshotResponse.json();
    const mission = missionSnapshot.cases.find(row => row.contract.objective === 'Review stored evidence and prepare a bounded local plan');
    assert.ok(mission);
    assert.equal(mission.state, 'BLOCKED');
    assert.equal(mission.actions, 0);
    results.missionId = mission.id;
    checks.push('Website mission and owner rejection persisted; rejected plan had zero executed actions.');
    await page.goto(`${base}/data/missions`);
    await page.getByRole('heading', { name: 'Mission Control', exact: false }).waitFor();
    await redact(page);
    await page.screenshot({ path: `${evidenceDir}/v4-authenticated-mission.png`, fullPage: true });
    const state = await context.storageState();
    await writeFile('/private/tmp/noro-master-loop-v4-db/browser-state.json', JSON.stringify(state), { mode: 0o600 });
    await chmod('/private/tmp/noro-master-loop-v4-db/browser-state.json', 0o600);
    results.browserErrors = pageErrors.length;
    assert.equal(pageErrors.length, 0);
    await writeFile(`${evidenceDir}/v4-browser-prepare.json`, JSON.stringify({ phase, checks, results }, null, 2));
  } else {
    const prior = JSON.parse(await readFile(`${evidenceDir}/v4-browser-prepare.json`, 'utf8'));
    await page.goto(`${base}/data/leads?tab=campaigns`);
    await page.getByRole('heading', { name: 'Campaigns', exact: true }).waitFor();
    await page.getByRole('button', { name: /MCP local draft/ }).waitFor();
    const persistedCampaigns = await (await api.post(`${base}/api/noro-data/console`, { headers: { Origin: base }, data: { action: 'gtm_list' } })).json();
    assert.ok(persistedCampaigns.result.campaigns.some(row => row.id === prior.results.mcpCampaignId));
    checks.push('MCP-created campaign draft also survived the app restart in PostgreSQL and remained visible in the existing Leads website.');
    await page.goto(`${base}/data/intelligence`);
    await page.getByText('N0RO Command · Local', { exact: true }).last().waitFor();
    await page.getByRole('link', { name: 'Open Mission Control', exact: true }).click();
    await page.waitForURL(/\/data\/missions/);
    await page.getByRole('heading', { name: 'Mission Control', exact: false }).waitFor();
    const response = await api.get(`${base}/api/ai-native`);
    assert.equal(response.status(), 200);
    const snapshot = await response.json();
    const mission = snapshot.cases.find(row => row.contract.objective === 'Review stored evidence and prepare a bounded local plan');
    assert.ok(mission);
    assert.equal(mission.state, 'BLOCKED');
    assert.equal(mission.actions, 0);
    checks.push('Existing Intelligence workspace links to Command/Mission Control; after an actual app restart the same authenticated browser session reopened the persisted rejected mission.');
    results.missionId = mission.id;
    results.missionState = mission.state;
    results.browserErrors = pageErrors.length;
    assert.equal(pageErrors.length, 0);
    await redact(page);
    await page.screenshot({ path: `${evidenceDir}/v4-browser-resume.png`, fullPage: true });
    await writeFile(`${evidenceDir}/v4-browser-resume.json`, JSON.stringify({ phase, checks, results }, null, 2));
  }
  await context.close();
} finally {
  await browser.close();
}
