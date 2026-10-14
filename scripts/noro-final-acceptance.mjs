/** Real browser acceptance against the retained disposable local environment. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

const base = 'http://127.0.0.1:3252';
const root = '/private/tmp/noro-master-loop-v4-db';
const evidence = 'reports/noro-master-loop/evidence';
const accounts = JSON.parse(await readFile(`${root}/acceptance-accounts.json`, 'utf8'));
const primaryState = process.env.NORO_ACCEPTANCE_STATE ?? `${root}/browser-state.json`;
const otherTenantState = process.env.NORO_ACCEPTANCE_OTHER_STATE ?? `${root}/browser-state-tenant-b.json`;
const icpName = `N0RO Local Acceptance ICP ${Date.now()}`;
const { chromium } = await import(process.env.NORO_PLAYWRIGHT_CORE_PATH ?? '');
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] });
const out = { acceptance: {}, checks: [] };

function sessionCookie(context) {
  return context.cookies(base).then(cookies => cookies.find(cookie => cookie.name === 'noro_data_sid')?.value);
}

async function mcp(context) {
  const cookie = await sessionCookie(context);
  assert.ok(cookie, 'verified browser session cookie missing');
  const keyResponse = await context.request.post(`${base}/api/noro-data/console`, { headers: { Origin: base }, data: { action: 'issue_key', name: 'local-mcp-acceptance', scopes: ['leads:research', 'leads:approve', 'leads.outreach'] } });
  const keyBody = await keyResponse.json();
  const apiKey = keyBody.keys?.find(key => key.name === 'local-mcp-acceptance')?.plaintextOnce;
  assert.ok(apiKey, 'supported one-time scoped API key was not returned');
  const child = spawn(process.execPath, ['scripts/noro-leads-mcp-server.mjs'], {
    cwd: process.cwd(), env: { PATH: process.env.PATH, NORO_MCP_BASE_URL: base, NORO_MCP_SESSION_COOKIE: `noro_data_sid=${cookie}`, NORO_MCP_API_KEY: apiKey }, stdio: ['pipe', 'pipe', 'pipe'],
  });
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity })[Symbol.asyncIterator]();
  let id = 0;
  async function call(method, params = {}) {
    const requestId = ++id;
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: requestId, method, params })}\n`);
    const line = await lines.next();
    assert.ok(!line.done, 'MCP server closed its transport');
    const response = JSON.parse(line.value);
    assert.equal(response.id, requestId);
    return response;
  }
  return { call, close: () => new Promise(resolve => { child.once('exit', resolve); child.stdin.end(); }) };
}

async function post(context, body) {
  const response = await context.request.post(`${base}/api/ai-native`, { headers: { Origin: base }, data: body });
  const json = await response.json();
  return { status: response.status(), json };
}

try {
  const context = await browser.newContext({ storageState: primaryState });
  await context.route('**/*', route => {
    const url = route.request().url();
    return url.startsWith(base) || url.startsWith('data:') || url.startsWith('blob:') ? route.continue() : route.abort('blockedbyclient');
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  // Entitlement and caller isolation are exercised through authenticated routes.
  const deniedContext = await browser.newContext({ storageState: `${root}/browser-state-non-entitled.json` });
  const denied = await deniedContext.request.post(`${base}/api/noro-data/console`, { headers: { Origin: base }, data: { action: 'intel', resource: 'leads/icps', method: 'POST', input: { name: 'Should remain denied' } } });
  const deniedJson = await denied.json();
  assert.equal(denied.status(), 200);
  assert.equal(deniedJson.result?.message, 'Start the selected product trial or manage billing.');
  out.acceptance.nonEntitled = { status: 'PASS', responseMessage: deniedJson.result.message };
  out.checks.push('Non-entitled account remains subject to Leads trial_required policy.');
  await deniedContext.close();

  await page.goto(`${base}/data/leads?tab=discover`);
  await page.getByRole('heading', { name: 'Build an ideal customer profile' }).waitFor();
  await page.getByLabel('Profile name').fill(icpName);
  await page.getByLabel('Industry').fill('Software');
  await page.getByLabel('Domain recorded').check();
  const saveResponse = page.waitForResponse(response => response.url().endsWith('/api/noro-data/console') && response.request().method() === 'POST' && response.request().postDataJSON()?.resource === 'leads/icps');
  await page.getByRole('button', { name: 'Save ICP', exact: true }).click();
  const savedResponse = await saveResponse;
  assert.equal(savedResponse.status(), 200);
  const savedBody = await savedResponse.json();
  assert.equal(savedBody.result.ok, true);
  const icp = savedBody.result.data.icp;
  assert.ok(icp.id && icp.contentHash);
  out.acceptance.icpCreate = { status: 'PASS', id: icp.id, contentHash: icp.contentHash };
  await page.getByText('ICP saved.').waitFor();

  const listResponse = await context.request.post(`${base}/api/noro-data/console`, { headers: { Origin: base }, data: { action: 'intel', resource: 'leads/icps', method: 'GET', input: {} } });
  const listed = await listResponse.json();
  assert.ok(listed.result.data.icps.some(row => row.id === icp.id));
  const discoverResponse = page.waitForResponse(response => response.url().endsWith('/api/noro-data/console') && response.request().postDataJSON()?.resource === 'leads/discover');
  await page.getByRole('button', { name: 'Discover companies', exact: true }).click();
  const discovery = await discoverResponse;
  const discoveryBody = await discovery.json();
  assert.equal(discovery.status(), 200);
  assert.equal(discoveryBody.result?.ok, true, JSON.stringify({ response: discoveryBody.result, status: discovery.status() }));
  const companies = discoveryBody.result.data.companies;
  assert.ok(companies.length > 0, 'the labeled tenant-owned fixture should be discoverable');
  assert.ok(companies.some(company => company.sources.some(source => /N0RO_LOCAL_TEST_FIXTURE_ONLY|fixture/i.test(source)) || company.name.includes('Fixture')));
  await page.getByText(/N0RO Local Fixture Software Company/).waitFor();
  out.acceptance.discovery = { status: 'PASS', count: companies.length, fixturesOnly: true, firstName: companies[0].name, sources: companies[0].sources };
  out.checks.push('ICP was created/retrieved and UI discovery showed labeled stored fixture provenance.');

  const bridge = await mcp(context);
  const init = await bridge.call('initialize', { protocolVersion: '2025-03-26' });
  assert.equal(init.result.serverInfo.name, 'noro-leads-local');
  const listedTools = await bridge.call('tools/list');
  const toolNames = listedTools.result.tools.map(tool => tool.name);
  assert.ok(toolNames.includes('get_icp') && toolNames.includes('create_campaign'));
  for (const unavailable of ['preview_emails', 'approve_first_batch', 'launch_campaign', 'send_reply', 'book_meeting', 'reallocate_budget', 'top_up']) assert.ok(!toolNames.includes(unavailable));
  const mcpIcps = await bridge.call('tools/call', { name: 'get_icp', arguments: {} });
  assert.equal(mcpIcps.result.isError, undefined);
  assert.ok(JSON.stringify(mcpIcps.result.structuredContent).includes(icp.id));
  const icpApproval = await bridge.call('tools/call', { name: 'approve_icp', arguments: { icp_id: icp.id, content_hash: icp.contentHash, confirm: true } });
  assert.equal(icpApproval.result.isError, undefined);
  const prospects = await bridge.call('tools/call', { name: 'list_prospects', arguments: {} });
  assert.equal(prospects.result.isError, undefined);
  const created = await bridge.call('tools/call', { name: 'create_campaign', arguments: { name: 'N0RO Local MCP Draft' } });
  assert.equal(created.result.isError, undefined);
  const campaignId = created.result.structuredContent.result?.campaign?.id ?? created.result.structuredContent.campaign?.id;
  assert.ok(campaignId);
  const stats = await bridge.call('tools/call', { name: 'get_stats', arguments: { campaign_id: campaignId } });
  assert.equal(stats.result.isError, undefined);
  const replies = await bridge.call('tools/call', { name: 'list_replies', arguments: {} });
  assert.equal(replies.result.isError, undefined);
  const credits = await bridge.call('tools/call', { name: 'get_credits', arguments: {} });
  assert.equal(credits.result.isError, undefined);
  const fixtureDraft = await bridge.call('tools/call', { name: 'leads_draft', arguments: { lead_id: 'fixture-not-a-real-lead', campaign_id: campaignId, icp_id: icp.id, idempotency_key: 'fixture-draft-fail-closed', confirm: true } });
  assert.equal(fixtureDraft.result.isError, true);
  const disabledLaunch = await bridge.call('tools/call', { name: 'launch_campaign', arguments: {} });
  assert.equal(disabledLaunch.result.structuredContent.status, 'BLOCKED');
  const paused = await bridge.call('tools/call', { name: 'pause_campaign', arguments: { campaign_id: campaignId } });
  assert.equal(paused.result.isError, undefined);
  out.acceptance.mcp = { status: 'PASS', discoveredToolCount: toolNames.length, icpVisible: true, icpApproval: 'persisted', prospects: 'caller-scoped list read', campaignId, campaignStats: 'read', replies: 'read', credits: 'read', fixtureOutreachDraft: 'failed closed', unsupportedLaunch: 'blocked', pauseCampaign: 'disabled through N0RO service' };
  await bridge.close();
  out.checks.push('Actual MCP stdio client initialized, discovered only operational tools, read the website-created ICP, and created a persisted website service record.');

  const tenantB = await browser.newContext({ storageState: otherTenantState });
  const crossRead = await tenantB.request.post(`${base}/api/noro-data/console`, { headers: { Origin: base }, data: { action: 'intel', resource: 'leads/icps', method: 'GET', input: {} } });
  const crossBody = await crossRead.json();
  assert.equal(crossRead.status(), 200);
  assert.ok(!crossBody.result.data.icps.some(row => row.id === icp.id));
  const tenantBMcp = await mcp(tenantB);
  const crossMcp = await tenantBMcp.call('tools/call', { name: 'get_icp', arguments: {} });
  assert.equal(JSON.stringify(crossMcp.result.structuredContent).includes(icp.id), false);
  const crossApproval = await tenantBMcp.call('tools/call', { name: 'approve_icp', arguments: { icp_id: icp.id, content_hash: icp.contentHash, confirm: true } });
  assert.equal(crossApproval.result.isError, true);
  assert.match(crossApproval.result.content[0].text, /noro_404/);
  const crossMission = await tenantB.request.post(`${base}/api/ai-native`, { headers: { Origin: base }, data: { command: 'create', input: { objective: 'Read another account ICP', icpId: icp.id, successCriteria: ['test'], deliverables: ['test'], horizonDays: 30, budgetCents: 0, maxActions: 2 } } });
  assert.equal(crossMission.status(), 404);
  const forgedTenant = await tenantBMcp.call('tools/call', { name: 'create_campaign', arguments: { name: 'Must not cross tenant', tenantId: accounts.tenantA } });
  assert.equal(forgedTenant.result.isError, true);
  assert.match(forgedTenant.result.content[0].text, /caller_identity_is_server_verified/);
  await tenantBMcp.close();
  await tenantB.close();
  out.acceptance.tenantIsolation = { status: 'PASS', apiRead: 'A ICP absent for B', apiWrite: 'A ICP approval returned 404', missionIcpReference: 'A ICP reference returned 404', mcpRead: 'A ICP absent for B', mcpWrite: 'A ICP approval returned 404', untrustedTenantArgument: 'rejected' };

  // Mission control and real command API: successful approved read-only evidence workflow.
  await page.goto(`${base}/data/missions`);
  await page.getByRole('heading', { name: /Mission Control/ }).waitFor();
  const casesResponse = await context.request.get(`${base}/api/ai-native`);
  assert.equal(casesResponse.status(), 200);
  let snapshot = await casesResponse.json();
  const twin = snapshot.twin;
  if (!twin || twin.targetMarket !== 'EVIDENCED_STOREFRONTS') {
    const revision = twin?.revision ?? 0;
    const twinInput = twin ? { company: twin.company, offer: twin.offer, targetMarket: 'EVIDENCED_STOREFRONTS', objectives: twin.objectives, constraints: twin.constraints, capabilities: twin.capabilities, facts: twin.facts } : { company: 'Local acceptance test account', offer: 'Test workflow only', targetMarket: 'EVIDENCED_STOREFRONTS', objectives: ['Inspect locally stored fixture evidence'], constraints: ['No outreach or external providers'], capabilities: ['shopify.read'], facts: [] };
    const savedTwin = await post(context, { command: 'twin', revision, input: twinInput });
    assert.equal(savedTwin.status, 200, JSON.stringify(savedTwin.json));
    snapshot = (await (await context.request.get(`${base}/api/ai-native`)).json());
  }
  const objective = `Review labeled stored evidence and prepare a bounded local plan ${Date.now()}`;
  let createdCase = snapshot.cases.find(row => row.contract.objective === objective);
  if (!createdCase) {
    const create = await post(context, { command: 'create', input: { objective, icpId: icp.id, successCriteria: ['Inspect authorized fixture evidence'], deliverables: ['Evidence-backed local review'], horizonDays: 30, budgetCents: 0, maxActions: 10 } });
    assert.equal(create.status, 200, JSON.stringify(create.json));
    createdCase = create.json.result;
  }
  const missionId = createdCase.id;
  async function refresh() { snapshot = await (await context.request.get(`${base}/api/ai-native`)).json(); return snapshot.cases.find(row => row.id === missionId); }
  async function mutate(command, extra = {}) {
    const current = await refresh();
    const result = await post(context, { command, id: missionId, revision: current.revision, ...extra });
    assert.equal(result.status, 200, `${command}: ${JSON.stringify(result.json)}`);
    return result.json.result;
  }
  let current = await refresh();
  if (current.state === 'DRAFT') await mutate('plan');
  current = await refresh();
  if (current.state === 'PLANNED') await mutate('request_approval');
  current = await refresh();
  if (current.state === 'WAITING_FOR_APPROVAL') {
    const decision = current.decisions.find(item => item.kind === 'PLAN' && item.status === 'PENDING');
    await mutate('decide', { decisionId: decision.id, approved: true, reason: 'Approve bounded read-only local evidence review.' });
  }
  for (let i = 0; i < 7; i++) {
    current = await refresh();
    if (current.state !== 'RUNNING') break;
    await mutate('execute');
  }
  current = await refresh();
  assert.ok(current.steps.some(step => step.id === 'sources' && step.state === 'DONE'), JSON.stringify({ state: current.state, blocker: current.blocker, steps: current.steps.map(step => ({ id: step.id, state: step.state, error: step.error, result: step.result })) }));
  assert.ok(current.steps.find(step => step.id === 'sources').result.evidence.some(item => item.id.includes('n0ro_local_acceptance_fixture_only')));
  assert.ok(current.steps.find(step => step.id === 'qualify').result.candidates.length > 0, JSON.stringify(current.steps.map(step => ({ id: step.id, state: step.state, error: step.error, result: step.result }))));
  assert.ok(current.steps.find(step => step.id === 'packet').result.packet);
  assert.equal(current.state, 'WAITING_FOR_APPROVAL');
  const deliverableDecision = current.decisions.find(item => item.kind === 'DELIVERABLE' && item.status === 'PENDING');
  assert.ok(deliverableDecision);
  const approval = await post(context, { command: 'decide', id: missionId, revision: current.revision, decisionId: deliverableDecision.id, approved: true, reason: 'Approve the inspectable local fixture-based deliverable.' });
  assert.equal(approval.status, 200);
  current = await refresh();
  assert.equal(current.state, 'COMPLETED');
  await page.goto(`${base}/data/missions`);
  await page.getByRole('navigation', { name: 'Mission Control screens' }).getByRole('button', { name: 'Mission canvas', exact: true }).click();
  await page.getByLabel('Current case').selectOption({ label: objective });
  await page.getByText(`Linked ICP: ${icpName}`).waitFor();
  await page.getByText(/N0RO Labeled Fixture Storefront/).first().waitFor();
  out.acceptance.mission = { status: 'PASS', id: missionId, state: current.state, linkedIcp: icp.id, steps: current.steps.map(step => ({ id: step.id, state: step.state, evidenceCount: step.result?.evidence?.length ?? 0, candidateCount: step.result?.candidates?.length ?? 0 })), fixtureOnly: true };
  out.checks.push('Approved local mission consumed hash-verified fixture evidence, produced an inspectable qualification/packet, required plan and deliverable approvals, and completed without external calls.');

  const duplicate = await context.request.post(`${base}/api/ai-native`, { headers: { Origin: base }, data: { command: 'decide', id: missionId, revision: current.revision, decisionId: deliverableDecision.id, approved: true, reason: 'Duplicate retry.' } });
  assert.equal(duplicate.status(), 409);
  out.acceptance.duplicateMutation = { status: 'PASS', retryStatus: duplicate.status() };

  const rejectedObjective = `Reject a bounded local plan before execution ${Date.now()}`;
  const rejectedCreate = await post(context, { command: 'create', input: { objective: rejectedObjective, icpId: icp.id, successCriteria: ['Review approval gates'], deliverables: ['No actions before approval'], horizonDays: 30, budgetCents: 0, maxActions: 2 } });
  assert.equal(rejectedCreate.status, 200);
  const rejectedId = rejectedCreate.json.result.id;
  async function rejectMutate(command, extra = {}) {
    const caseRow = (await (await context.request.get(`${base}/api/ai-native`)).json()).cases.find(row => row.id === rejectedId);
    const result = await post(context, { command, id: rejectedId, revision: caseRow.revision, ...extra });
    assert.equal(result.status, 200, JSON.stringify(result.json));
    return result.json.result;
  }
  await rejectMutate('plan');
  await rejectMutate('request_approval');
  let rejectedCase = (await (await context.request.get(`${base}/api/ai-native`)).json()).cases.find(row => row.id === rejectedId);
  const planDecision = rejectedCase.decisions.find(item => item.kind === 'PLAN' && item.status === 'PENDING');
  await rejectMutate('decide', { decisionId: planDecision.id, approved: false, reason: 'Reject before executing any registered step.' });
  rejectedCase = (await (await context.request.get(`${base}/api/ai-native`)).json()).cases.find(row => row.id === rejectedId);
  const forbiddenExecution = await post(context, { command: 'execute', id: rejectedId, revision: rejectedCase.revision });
  assert.equal(forbiddenExecution.status, 409);
  const afterReject = (await (await context.request.get(`${base}/api/ai-native`)).json()).cases.find(row => row.id === rejectedId);
  assert.equal(afterReject.actions, 0);
  out.acceptance.approvalRejection = { status: 'PASS', missionState: afterReject.state, actions: afterReject.actions, executeAfterRejectStatus: forbiddenExecution.status };

  const unauth = await browser.newContext();
  const deniedMission = await unauth.request.get(`${base}/api/ai-native`);
  assert.equal(deniedMission.status(), 401);
  await unauth.close();
  out.acceptance.authenticatedWorkspace = { status: 'PASS', missionApi: 200, unauthenticatedMissionApi: 401, workspace: '/data/missions' };
  assert.equal(pageErrors.length, 0);

  const campaignPage = await context.request.get(`${base}/api/noro-data/console`);
  assert.equal(campaignPage.status(), 200);
  out.acceptance.existingRoutes = {};
  for (const path of ['/', '/auth', '/data', '/data/billing', '/data/intelligence']) {
    const response = await context.request.get(`${base}${path}`);
    assert.equal(response.status(), 200, `${path} route smoke`);
    out.acceptance.existingRoutes[path] = response.status();
  }
  await page.goto(`${base}/data/missions`);
  await page.getByRole('navigation', { name: 'Mission Control screens' }).getByRole('button', { name: 'Mission canvas', exact: true }).click();
  await page.getByLabel('Current case').selectOption({ label: objective });
  await page.evaluate(() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) if (node.textContent?.includes('@journey.invalid')) node.textContent = node.textContent.replace(/[\w.+-]+@journey\.invalid/g, 'LOCAL_TEST_ACCOUNT');
  });
  await page.screenshot({ path: `${evidence}/v5-entitled-mission.png`, fullPage: true });
  await page.goto(`${base}/data/leads?tab=campaigns`);
  await page.getByRole('button', { name: /N0RO Local MCP Draft DRAFT/ }).first().waitFor();
  out.acceptance.mcpCampaignVisibleInWebsite = { status: 'PASS', campaignId: campaignId ?? 'persisted_and_rendered' };
  await page.evaluate(() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) if (node.textContent?.includes('@journey.invalid')) node.textContent = node.textContent.replace(/[\w.+-]+@journey\.invalid/g, 'LOCAL_TEST_ACCOUNT');
  });
  await page.screenshot({ path: `${evidence}/v5-leads-campaigns.png`, fullPage: true });
  out.acceptance.browserErrors = pageErrors;
  await writeFile(`${evidence}/v5-browser-acceptance.json`, `${JSON.stringify(out, null, 2)}\n`);
  await context.storageState({ path: primaryState });
  console.log(JSON.stringify({ result: 'PASS', evidence: `${evidence}/v5-browser-acceptance.json`, acceptance: out.acceptance }, null, 2));
  await context.close();
} finally {
  await browser.close();
}
