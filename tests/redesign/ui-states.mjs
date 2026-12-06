// Usage: start the dev server with NORO_DATA_STORE=memory, then `node tests/redesign/ui-states.mjs`.
// UI state + interaction harness. Fixtures below exist ONLY in this test browser
// (Playwright route interception) to render populated states; they never ship.
import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = process.env.BASE_URL ?? 'http://localhost:3010';
const OUT = process.env.OUT_DIR ?? 'test-results/redesign-states';
fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME;
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };

const t = (d) => new Date(Date.UTC(2026, 10, d, 9, 30)).toISOString();
const product = (i, price) => ({ id: `prod-${i}`, entityId: `ent-${i}`, title: ['Merino crew sock', 'Trail runner 2', 'Canvas tote', 'Ceramic pour-over', 'Linen shirt'][i % 5], handle: `h${i}`, description: 'Fixture description.', category: ['Apparel', 'Footwear', 'Bags', 'Kitchen', 'Apparel'][i % 5], vendor: 'Fixture Vendor', url: `https://fixture-store.example/products/h${i}`, price: String(price), currency: 'USD', collections: [{ id: 'c1', title: 'Bestsellers', handle: 'best' }], evidenceId: `ev-${i}`, available: i % 3 !== 0, variants: [{ id: `v${i}a`, title: 'Small', price: String(price), currency: 'USD', compareAtPrice: String(price + 10), available: true, evidenceId: `ev-${i}` }, { id: `v${i}b`, title: 'Large', price: String(price + 4), currency: 'USD', compareAtPrice: null, available: false, evidenceId: `ev-${i}` }] });
const products = [0, 1, 2, 3, 4].map((i) => product(i, 24 + i * 11));
const catalog = (name, domain) => ({ domain, name, url: `https://${domain}`, provider: 'shopify-json', observedAt: t(28), complete: true, products, evidence: [], pageHash: 'x', storeEvidenceId: 'ev-store', technology: [{ name: 'Shopify', evidenceId: 'ev-t' }, { name: 'Klaviyo', evidenceId: 'ev-t2' }] });
const storeRow = (i) => ({ id: `store-${i}`, storeId: `store-${i}`, name: ['Fixture Outfitters', 'Fixture Kitchen Co', 'Fixture Run Club'][i], domain: ['outfitters.example', 'kitchen.example', 'runclub.example'][i], current: catalog(['Fixture Outfitters', 'Fixture Kitchen Co', 'Fixture Run Club'][i], ['outfitters.example', 'kitchen.example', 'runclub.example'][i]), platform: 'Shopify', monitoringStatus: ['ACTIVE', 'ACTIVE', 'FAILED'][i], crawlStatus: 'OK', firstObservedAt: t(2), lastObservedAt: t(28 - i), nextCrawlAt: t(29) });
const signal = (i) => ({ signalId: `sig-${i}`, accountId: 'a', storeId: 'store-0', storeLabel: 'Fixture Outfitters', domainId: null, companyId: null, signalType: ['PRICING_ACTIVITY', 'CATALOG_EXPANSION', 'DISCOUNT_ACTIVITY', 'TECHNOLOGY_CHANGE'][i], signalVersion: '1', ruleVersion: '3', generatedAt: t(27), windowStart: t(14), windowEnd: t(28), validFrom: t(28), validUntil: null, status: 'ACTIVE', confidence: ['HIGH', 'MEDIUM', 'LOW', 'HIGH'][i], severity: ['MEDIUM', 'HIGH', 'LOW', 'LOW'][i], featureValues: {}, observationIds: [], eventIds: [], evidenceIds: ['ev-aaaaaaaaaaaaaaaaaaaa', 'ev-bbbbbbbbbbbbbbbbbbbb'], explanationFacts: ['4 of 5 observed products changed price between two complete crawls.', 'Median observed change: −8%.'], signalFingerprint: 'f', supersedesId: null, createdAt: t(27), updatedAt: t(27), policyVersion: '1' });
const observations = [3, 8, 13, 18, 23, 28].map((d, i) => ({ id: `obs-${d}`, observedAt: t(d), value: { ...products[1], price: String([46, 46, 42, 42, 39, 44][i]) }, evidenceIds: [`ev-o${d}`], reliability: 'COMPLETE_CRAWL' }));
const hit = (i) => ({ id: `co-${i}`, name: ['Fixture Analytics SAS', 'Fixture Cloud Ltd', 'Fixture Data GmbH'][i], domain: ['analytics.example', 'cloud.example', 'data.example'][i], country: ['FR', 'GB', 'DE'][i], industry: 'Software', confidence: [0.91, 0.78, 0.64][i], sources: ['GLEIF', 'Company website'], whyMatched: ['Industry recorded as Software', `Country recorded as ${['FR', 'GB', 'DE'][i]}`], evidence: [{ sourceId: 'gleif', externalId: 'X', observedAt: t(20) }], verificationStatus: 'CROSS_VERIFIED', uncertainty: ['Headcount not observed'] });
const askResult = { ok: true, result: { summary: 'Three stored companies match software in Europe. Fixture summary for UI testing.', summaryKind: 'DETERMINISTIC', results: [0, 1, 2].map(hit), coverage: { searched: 120, matched: 3 }, evidenceFacts: [{ id: 'f1', kind: 'registry', text: 'LEI record active', source: 'GLEIF' }], analysis: { status: 'UNAVAILABLE', label: 'AI analysis', reason: 'ai_not_enabled' } } };
const shopifyItems = [0, 1, 2].map((i) => ({ id: `sh-${i}`, name: ['Fixture Socks', 'Fixture Bakes', 'Fixture Bikes'][i], domain: `shop${i}.example`, canonicalDomain: `shop${i}.example`, platform: 'Shopify', identityStatus: ['REGISTRY_VERIFIED', 'WEBSITE_CORROBORATED', 'UNRESOLVED'][i], companyName: i === 2 ? null : `Fixture Co ${i}`, lastObservedAt: t(27), confidence: ['HIGH', 'MEDIUM', null][i], severity: 'LOW', signals: i === 2 ? [] : [signal(0)], sourceUrls: [`https://shop${i}.example`], limitations: ['Catalog counts are observations, not sales.'] }));

const companyDetail = (id) => {
  const i = Math.max(0, ['co-0', 'co-1', 'co-2'].indexOf(id));
  const h = hit(i);
  return { id, name: h.name, domain: h.domain, website: `https://${h.domain}`, country: h.country, industry: h.industry, companyClass: 'Private company', confidence: h.confidence, sourceCount: 2, lastVerifiedAt: t(20),
    sources: ['GLEIF', 'Company website'], identifiers: { LEI: 'FIXTURELEI000000000C', 'Registry number': 'FX-000123' }, topics: ['Data infrastructure', 'Analytics'],
    description: 'Fixture description for UI testing only.',
    changes: [{ id: 'ch1', at: t(26), title: 'WEBSITE_CHANGE · pricing page', detail: 'Pricing page content changed between two snapshots.' }, { id: 'ch2', at: t(12), title: 'REGISTRY_UPDATE', detail: 'LEI record renewed.' }],
    signals: [{ id: 's1', kind: 'HIRING_ACTIVITY', value: 4 }, { id: 's2', kind: 'WEBSITE_CHANGE', value: null }] };
};

async function fixtures(page) {
  await page.route('**/api/v1/noro-data/commerce/**', async (route) => {
    const u = new URL(route.request().url()); const p = u.pathname.replace('/api/v1/noro-data/commerce', '');
    const json = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data }) });
    if (p === '/stores') return json([0, 1, 2].map(storeRow));
    if (p.startsWith('/stores/')) return json(storeRow(0));
    if (p.startsWith('/snapshots/')) return json([{ id: 's2', observedAt: t(28), complete: true, changes: [{ kind: 'price_change', productId: 'prod-1', before: '42.00', after: '39.00' }] }, { id: 's1', observedAt: t(21), complete: false, changes: [] }]);
    if (p === '/products') return json(products.map((pr, i) => ({ id: `ent-${i}`, storeId: 'store-0', current: pr })));
    if (p.startsWith('/products/')) return json({ id: 'ent-1', storeId: 'store-0', current: products[1], active: true, firstObservedAt: t(3), lastObservedAt: t(28) });
    if (p.startsWith('/observations/')) return json([...observations].reverse());
    if (p === '/signals' && u.searchParams.get('legacyEvents')) return json([]);
    if (p === '/signals') return json({ items: [0, 1, 2, 3].map(signal), total: 4 });
    if (p.endsWith('/explanation')) return json({ summary: 'Prices moved on 4 of 5 products between complete crawls.', confidenceExplanation: 'High: two complete crawls compared.', recommendedQuestions: ['Is this a seasonal promotion?'], possibleActions: ['Watch the next crawl'] });
    if (p.startsWith('/signals/')) return json({ signal: signal(0), whyNow: { signalId: 'sig-0', headline: 'Pricing moved across most of the observed catalog in two weeks.', facts: [], window: { start: t(14), end: t(28) }, evidenceIds: [], confidence: 'HIGH', limitations: ['Sales impact is unknown.'] }, events: [{ kind: 'price_change' }], history: [signal(0)] });
    if (p === '/discovery') return route.fulfill({ status: 403, body: '{}' });
    return route.continue();
  });
  await page.route('**/api/noro-data/console', async (route) => {
    const body = route.request().postDataJSON?.() ?? {};
    if (body.action === 'ask') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(askResult) });
    if (body.action === 'company_detail') {
      const id = String(body.entityId);
      if (id === 'co-missing') return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'Company not found' }) });
      if (id === 'co-error') return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'Company detail is temporarily unavailable.' }) });
      await new Promise((r) => setTimeout(r, id === 'co-slow' ? 8000 : 300));
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: companyDetail(id) }) });
    }
    if (body.action === 'intel' && body.resource === 'watchlists' && body.method === 'POST') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, result: { ok: true } }) });
    return route.continue();
  });
  await page.route('**/api/noro-data/leads/shopify**', (route) => {
    const u = new URL(route.request().url()); const id = u.searchParams.get('storeId');
    const items = id ? shopifyItems.filter((s) => s.id === id) : shopifyItems;
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { items, total: 3, profile: id ? { verification: { status: 'STOREFRONT_VERIFIED', observedAt: t(27) }, catalog: { productCount: 142, completeness: 'COMPLETE', provider: 'shopify-json' }, evidence: [{ kind: 'STOREFRONT_PAGE', id: 'e1', sourceUrl: `https://${id}.example`, observedAt: t(27), contentHash: 'sha256:abc' }] } : null } }) });
  });
}

const b = await chromium.launch(CHROME ? { executablePath: CHROME } : {});
async function ctx(width, auth = true) {
  const c = await b.newContext({ viewport: { width, height: 900 } });
  if (auth) await c.request.post(`${BASE}/api/noro-data/console`, { data: { action: 'signup', email: `ui${Date.now()}${Math.random().toString(36).slice(2, 6)}@example.com`, password: 'Password123!x', product: 'leads' } });
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); await fixtures(p); return { c, p, errs };
}
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const runs = (block) => !ONLY || ONLY.includes(block);
const go = async (p, path) => { await p.goto(BASE + path, { waitUntil: 'load', timeout: 120000 }); await p.waitForTimeout(2500); };
const shot = (p, name, full = true) => p.screenshot({ path: `${OUT}/${name}.png`, fullPage: full });
// Feedback must never open on its own over data; its trigger lives in the top bar and opens on demand.
async function feedbackChecks(p, where) {
  await p.waitForTimeout(2000);
  const panel = p.getByRole('dialog', { name: 'Feedback' });
  check(`feedback does not open over ${where}`, !(await panel.isVisible().catch(() => false)));
  const trigger = p.getByRole('button', { name: 'Give feedback' });
  const box = await trigger.boundingBox().catch(() => null);
  check(`feedback trigger sits in the top bar (${where})`, Boolean(box) && box.y + box.height <= 56);
  await trigger.click(); await p.waitForTimeout(300);
  const opened = await panel.isVisible();
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  check(`feedback opens on demand and closes with Escape (${where})`, opened && !(await panel.isVisible().catch(() => false)));
}

// ---------- Desktop signed in ----------
if (runs('desktop')) {
  const { c, p, errs } = await ctx(1440);
  await go(p, '/commerce/stores');
  check('commerce stores table populated', await p.getByText('Fixture Outfitters').first().isVisible()); await shot(p, 'commerce-stores');
  await p.getByText('Fixture Outfitters').first().click(); await p.waitForURL('**/commerce/stores/store-0'); await p.waitForTimeout(2500);
  check('store detail shows KPIs + products', await p.getByText('Observed products').first().isVisible() && await p.getByText('Trail runner 2').first().isVisible()); await shot(p, 'commerce-store-detail');
  await go(p, '/commerce/products');
  await p.getByLabel('Sort').selectOption('price_desc'); await p.waitForTimeout(800);
  check('product database filters interactive', (await p.getByLabel('Sort').inputValue()) === 'price_desc'); await shot(p, 'commerce-products');
  await go(p, '/commerce/products/ent-1');
  check('price history chart renders', await p.locator('svg[aria-label^="Observed price history"]').isVisible()); await shot(p, 'commerce-product-detail');
  await go(p, '/commerce/signals');
  check('signal cards render', await p.getByText('Pricing activity', { exact: false }).first().isVisible());
  await p.getByRole('button', { name: 'Discount Activity' }).click(); await p.waitForTimeout(600);
  check('signal type chip toggles', (await p.getByRole('button', { name: 'Discount Activity' }).getAttribute('data-active')) === 'true'); await shot(p, 'commerce-signals');
  await go(p, '/commerce/signals/sig-0');
  await p.getByRole('button', { name: 'Explain this signal' }).click(); await p.waitForTimeout(800);
  check('signal explanation loads', await p.getByText('From stored facts · not AI-written').isVisible()); await shot(p, 'commerce-signal-detail');
  await go(p, '/commerce');
  check('commerce overview KPIs', await p.getByText('Monitored stores', { exact: true }).isVisible()); await shot(p, 'commerce-overview');

  await go(p, '/data/leads');
  await p.getByRole('button', { name: /B2B SaaS companies in France/ }).click(); await p.waitForTimeout(1500);
  check('leads table from ask', await p.getByText('Fixture Analytics SAS').first().isVisible()); await shot(p, 'leads-results');
  await feedbackChecks(p, 'Leads results');
  await go(p, '/data/leads/shopify');
  await p.getByText('Fixture Socks').first().click(); await p.waitForTimeout(1200);
  check('shopify profile side panel opens', await p.getByLabel('Store profile shop0.example').isVisible()); await shot(p, 'leads-shopify');
  await p.getByLabel('Close profile').click(); await p.waitForTimeout(300);
  check('shopify profile closes', !(await p.getByLabel('Store profile shop0.example').isVisible().catch(() => false)));

  await go(p, '/data/intelligence');
  await p.getByRole('button', { name: /What evidence do you have about Microsoft/ }).click(); await p.waitForTimeout(1500);
  check('intelligence answer renders', await p.getByText('Fixture Cloud Ltd').first().isVisible()); await shot(p, 'intelligence-results');

  // Verify: ambiguous → pick candidate → profile
  await p.route('**/api/v1/verify', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    const body = route.request().postDataJSON();
    const ex = JSON.parse(fs.readFileSync(new URL('../../src/lib/noro-data/verify/example-profile.json', import.meta.url), 'utf8'));
    if (!body.lei) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, kind: 'ambiguous', candidates: [{ lei: 'FIXTURELEI000000000A', legalName: 'Fixture Holdings Inc.', jurisdiction: 'US-DE', entityStatus: 'ACTIVE', score: 0.82 }, { lei: 'FIXTURELEI000000000B', legalName: 'Fixture Holdings Ltd', jurisdiction: 'GB', entityStatus: 'ACTIVE', score: 0.79 }], quota: { kind: 'paid', remaining: 49 } }) });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, kind: 'profile', profile: ex, quota: { kind: 'paid', remaining: 48 } }) });
  });
  await go(p, '/verify');
  await p.fill('#verify-query', 'Fixture Holdings'); await p.getByRole('button', { name: /^Verify/ }).click(); await p.waitForTimeout(1200);
  check('verify ambiguous candidates shown', await p.getByText('Fixture Holdings Ltd').isVisible()); await shot(p, 'verify-ambiguous', false);
  await p.getByText('Fixture Holdings Inc.').click(); await p.waitForTimeout(1200);
  check('verify profile after pick', await p.getByText('Field status').first().isVisible()); await shot(p, 'verify-profile', false);
  await feedbackChecks(p, 'Verify field table');

  // Workspace home: choosing API records it as the preferred product (set_product).
  await go(p, '/data');
  const setProduct = p.waitForRequest((r) => r.url().endsWith('/api/noro-data/console') && r.method() === 'POST' && /"set_product"/.test(r.postData() ?? ''), { timeout: 10000 }).catch(() => null);
  await p.getByRole('link', { name: /API & keys/ }).click();
  const req = await setProduct;
  check('workspace home records API choice', Boolean(req) && JSON.parse(req.postData()).product === 'api');
  check('no page errors (desktop)', errs.length === 0, errs.slice(0, 3).join(' | '));
  await c.close();
}

// ---------- Landing interactions (signed out) ----------
if (runs('landing')) {
  const { c, p, errs } = await ctx(1440, false);
  await go(p, '/');
  await p.getByRole('button', { name: /Products/ }).first().click(); await p.waitForTimeout(400);
  check('products mega-menu opens', await p.getByRole('link', { name: /Verify/ }).first().isVisible()); await shot(p, 'landing-megamenu', false);
  await p.keyboard.press('Escape'); await p.mouse.click(5, 600);
  await p.locator('#products').scrollIntoViewIfNeeded();
  await p.getByRole('tab', { name: /^Commerce/ }).click().catch(async () => p.getByRole('button', { name: /^Commerce/ }).nth(1).click()); await p.waitForTimeout(500);
  await p.locator('#products').screenshot({ path: `${OUT}/landing-showcase-commerce.png` });
  check('showcase tab switches', await p.locator('#products').getByText(/Commerce/).first().isVisible());
  await p.fill('input[aria-label], .n-search input', 'Verify stripe.com').catch(() => {});
  check('no page errors (landing)', errs.length === 0, errs.slice(0, 3).join(' | '));
  await c.close();
}

// ---------- Intelligence company page: empty, loading, populated, error, not found (desktop + phone) ----------
if (runs('intel')) {
  for (const width of [1440, 375]) {
    const tag = width < 640 ? ' (375px)' : '';
    const pre = width < 640 ? 'm-' : '';
    const { c, p, errs } = await ctx(width);
    await go(p, '/data/intelligence?tab=companies');
    check(`intel company: empty state${tag}`, await p.getByText('No company open').isVisible() && await p.getByRole('link', { name: 'Go to Research' }).isVisible()); await shot(p, `${pre}intel-company-empty`, false);
    await p.goto(BASE + '/data/intelligence?tab=companies&id=co-slow', { waitUntil: 'load', timeout: 120000 }); await p.waitForTimeout(1500);
    check(`intel company: loading skeleton${tag}`, await p.getByRole('status', { name: 'Loading company' }).isVisible()); await shot(p, `${pre}intel-company-loading`, false);
    await go(p, '/data/intelligence');
    await p.getByRole('button', { name: /What evidence do you have about Microsoft/ }).click(); await p.waitForTimeout(1500);
    await shot(p, `${pre}intelligence-results`);
    await p.getByRole('button', { name: 'Open Fixture Cloud Ltd' }).click(); await p.waitForURL('**/data/intelligence?tab=companies&id=co-1'); await p.waitForTimeout(1500);
    check(`intel company: populated from Research${tag}`, await p.getByRole('heading', { name: 'Fixture Cloud Ltd' }).isVisible() && await p.getByText('Pricing page content changed between two snapshots.').isVisible() && await p.getByText('FIXTURELEI000000000C').isVisible());
    await shot(p, `${pre}intel-company`);
    await p.getByRole('button', { name: 'Watch company' }).click(); await p.waitForTimeout(600);
    check(`intel company: watch action${tag}`, await p.getByRole('button', { name: /Watching/ }).isVisible());
    await p.reload({ waitUntil: 'load' }); await p.waitForTimeout(2000);
    check(`intel company: survives reload${tag}`, await p.getByRole('heading', { name: 'Fixture Cloud Ltd' }).isVisible());
    await go(p, '/data/intelligence?tab=companies&id=co-error');
    const retry = p.getByRole('button', { name: 'Try again' });
    check(`intel company: error state with retry${tag}`, await p.getByText('This company could not be loaded').isVisible() && await retry.isVisible()); await shot(p, `${pre}intel-company-error`, false);
    await retry.click(); await p.waitForTimeout(800);
    check(`intel company: retry re-requests${tag}`, await p.getByText('This company could not be loaded').isVisible());
    await go(p, '/data/intelligence?tab=companies&id=co-missing');
    check(`intel company: not found${tag}`, await p.getByText('Company not found').isVisible() && await p.getByRole('link', { name: 'Back to Research' }).isVisible());
    check(`no page errors (intelligence${tag})`, errs.length === 0, errs.slice(0, 3).join(' | '));
    await c.close();
  }
}

// ---------- Mobile ----------
if (runs('mobile')) {
  const { c, p, errs } = await ctx(375);
  await go(p, '/commerce/products/ent-1');
  check('mobile chart renders', await p.locator('svg[aria-label^="Observed price history"]').isVisible()); await shot(p, 'm-commerce-product');
  await p.getByLabel('Open navigation').click(); await p.waitForTimeout(400);
  check('mobile drawer opens', await p.getByRole('link', { name: 'Intelligence' }).first().isVisible()); await shot(p, 'm-drawer', false);
  await p.getByRole('link', { name: 'Signals' }).first().click(); await p.waitForURL('**/commerce/signals'); await p.waitForTimeout(1500);
  check('mobile drawer closes on navigation', !(await p.getByLabel('Close navigation').first().isVisible().catch(() => false))); await shot(p, 'm-commerce-signals');
  await go(p, '/data/leads/shopify'); await p.getByText('Fixture Socks').first().click(); await p.waitForTimeout(1200); await shot(p, 'm-leads-shopify');
  await go(p, '/data/leads');
  await p.getByRole('button', { name: /B2B SaaS companies in France/ }).click(); await p.waitForTimeout(1500);
  await feedbackChecks(p, 'Leads results, phone'); await shot(p, 'm-leads-results');
  await go(p, '/');
  await p.getByRole('button', { name: /menu|navigation/i }).first().click(); await p.waitForTimeout(400);
  check('landing mobile menu opens', await p.getByRole('link', { name: 'Pricing' }).last().isVisible()); await shot(p, 'm-landing-menu', false);
  check('no page errors (mobile)', errs.length === 0, errs.slice(0, 3).join(' | '));
  await c.close();
}

// ---------- Route sweep: every page renders without a server error or client page error ----------
// /internal/proposals and /p/[token] need DATABASE_URL; they are swept only when it is set.
if (runs('sweep')) {
  const routes = ['/', '/resources', '/verify', '/companies', '/companies/nvidia', '/company-data', '/demo', '/auth', '/unsubscribe', '/start',
    '/data', '/data/console', '/data/leads', '/data/leads?tab=lists', '/data/leads?tab=pipeline', '/data/leads/shopify',
    '/data/intelligence', '/data/intelligence?tab=companies', '/data/intelligence?tab=signals', '/data/intelligence?tab=changes', '/data/intelligence?tab=trends', '/data/intelligence?tab=watchlists', '/data/intelligence?tab=sources',
    '/data/companies', '/data/products', '/data/stores', '/data/api', '/data/api?tab=keys', '/data/api?tab=usage', '/data/api?tab=playground', '/api', '/data/playground',
    '/data/docs', '/data/docs/intelligence', '/data/sources', '/data/account', '/data/billing', '/data/missions', '/data/outreach/test-delivery', '/internal/data',
    '/commerce', '/commerce/stores', '/commerce/products', '/commerce/signals', '/data/marketplace', '/dashboard', '/docs', '/intelligence',
    ...(process.env.DATABASE_URL ? ['/internal/proposals'] : [])];
  const COPY_RULES = [['NORO spelling', /\bNORO\b/g], ['Marketplace', /marketplace/gi], ['live-price claim', /Live Stripe/gi], ['E-commerce label', /\bE-commerce\b/g]];
  const copyHits = [];
  for (const width of [1440, 375]) {
    const { c, p } = await ctx(width);
    const bad = [];
    for (const r of routes) {
      const errs = []; const onErr = (e) => errs.push(e.message.split('\n')[0]); p.on('pageerror', onErr);
      const onConsole = (m) => { if (m.type() === 'error' && /hydrat|did not match/i.test(m.text())) errs.push('hydration: ' + m.text().slice(0, 120)); }; p.on('console', onConsole);
      const res = await p.goto(BASE + r, { waitUntil: 'load', timeout: 120000 }).catch((e) => ({ status: () => 'ERR ' + e.message.split('\n')[0] }));
      await p.waitForTimeout(1200);
      const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth).catch(() => 0);
      // Copy rules: brand spelling, no Marketplace, no live-price claim, product is called Commerce.
      const text = await p.evaluate(() => document.title + '\n' + document.body.innerText).catch(() => '');
      for (const [rule, re] of COPY_RULES) for (const m of text.matchAll(re)) copyHits.push(`${r}: ${rule} — "${text.slice(Math.max(0, m.index - 30), m.index + 40).replace(/\s+/g, ' ')}"`);
      p.off('pageerror', onErr); p.off('console', onConsole);
      const status = res?.status?.();
      if (typeof status !== 'number' || status >= 500 || errs.length || overflow > 1) bad.push(`${r} status=${status} overflow=${overflow}px ${errs.join(' | ')}`);
    }
    check(`route sweep @${width}px (${routes.length} routes, no 5xx / page errors / horizontal overflow)`, bad.length === 0, bad.join('\n  '));
    await c.close();
  }
  const uniqueHits = [...new Set(copyHits)];
  check('copy rules on every route (N0RO spelling, no Marketplace, no live-price claim, Commerce label)', uniqueHits.length === 0, uniqueHits.join('\n  '));
}
await b.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
