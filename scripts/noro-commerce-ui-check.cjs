// UI acceptance harness: requires an explicit local app, local database and locally installed Playwright.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.NORO_PLAYWRIGHT_PATH || 'playwright');
const { PrismaClient } = require('@prisma/client');
(async () => {
  const database = process.env.NORO_COMMERCE_TEST_DATABASE_URL;
  const base = process.env.NORO_COMMERCE_TEST_APP_URL;
  if (!database || new URL(database).hostname !== '127.0.0.1' || !base || !['localhost','127.0.0.1'].includes(new URL(base).hostname)) throw new Error('Explicit local test app/database required');
  const db = new PrismaClient({ datasources: { db: { url: database } } });
  const accountId = process.env.NORO_COMMERCE_UI_ACCOUNT || 'local-public-store-proof';
  const store = await db.noroDataCommerceStore.findFirst({ where: { accountId } });
  const products = await db.noroDataCommerceProduct.findMany({ where: { accountId, active: true }, orderBy: { title: 'asc' }, take: 50 });
  const snapshots = await db.noroDataCommerceSnapshot.findMany({ where: { accountId, storeId: store.id }, orderBy: { observedAt: 'desc' } });
  const observations = await db.noroDataCommerceObservation.findMany({ where: { accountId }, orderBy: { observedAt: 'desc' } });
  const signals = await db.noroDataCommerceChange.findMany({ where: { accountId }, orderBy: { detectedAt: 'desc' }, take: 50 });
  const firstEvidence = await db.noroDataCommerceEvidence.findFirst({ where: { accountId, id: products[0].current.evidenceId } });
  store.discoveryEvidence = await db.noroDataCommerceDiscoveryEvidence.findMany({ where: { accountId, storeId: store.id }, select: { id: true, sourceUrl: true, fetchedAt: true, method: true } });
  for (const product of products) { const history = observations.filter(o => o.entityId === product.id); product.firstObservedAt = history.at(-1)?.observedAt ?? null; product.lastObservedAt = history[0]?.observedAt ?? null; }
  await db.$disconnect();
  const browser = await chromium.launch({ executablePath: process.env.NORO_CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
  try {
    for (const width of [1440,390]) {
      const context = await browser.newContext({ viewport: { width, height: 900 } }); const errors = []; let authorized = true;
      await context.route('**/*', async route => {
        const request = route.request(); const url = new URL(request.url());
        if (url.origin !== new URL(base).origin) return route.abort();
        const reply = data => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
        if (url.pathname === '/api/noro-data/console') return authorized ? reply({ ok: true, account: { id: 'ui-test-only', email: 'ui-test@example.invalid', creditBalance: 0, plan: 'test', paidCentsLifetime: 0 }, keys: [], usage: [] }) : route.fulfill({ status: 401, contentType: 'application/json', body: '{"ok":false}' });
        if (url.pathname.startsWith('/api/v1/noro-data/commerce/')) {
          if (request.method() !== 'GET') return route.fulfill({ status: 405, body: '{}' });
          const [,resource,id] = url.pathname.match(/commerce\/([^/]+)(?:\/([^/]+))?/) || [];
          if (resource === 'stores') return reply({ data: id ? store : url.searchParams.get('q') === 'not-a-real-store' ? [] : [store] });
          if (resource === 'products') return reply({ data: id ? products.find(p => p.id === id) : products.filter(p => p.title.toLowerCase().includes((url.searchParams.get('q') || '').toLowerCase())) });
          if (resource === 'snapshots') return reply({ data: snapshots });
          if (resource === 'discovery') return route.fulfill({ status: 403, body: '{}' });
          if (resource === 'signals') return reply({ data: signals.filter(s => (!url.searchParams.get('storeId') || s.storeId === url.searchParams.get('storeId')) && (!url.searchParams.get('type') || s.eventType === url.searchParams.get('type'))) });
          if (resource === 'observations') return reply({ data: observations.filter(o => o.entityId === id).slice(0,50) });
          if (resource === 'evidence') return reply({ data: firstEvidence });
        }
        // No mutation from other UI components is allowed during acceptance checks.
        if (!['GET','HEAD'].includes(request.method())) return reply({ ok: true });
        return route.continue();
      });
      const page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
      for (const path of ['/data/stores', `/data/stores/${store.id}`, '/data/products', `/data/products/${products[0].id}`, '/commerce', '/commerce/stores', '/commerce/products', '/commerce/signals', `/commerce/stores/${store.id}`, `/commerce/products/${products[0].id}`]) {
        const response = await page.goto(base + path, { waitUntil: 'networkidle' }); assert.equal(response.status(),200);
        await page.getByRole('heading', { level: 1 }).waitFor();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1); assert.equal(overflow,false,`${width} ${path} overflow`);
        assert.equal(errors.length,0,errors.join('\n'));
        if (path.startsWith('/data/stores/')) { const link = page.getByRole('link', { name: products[0].current.title, exact: true }).first(); assert.equal(await link.getAttribute('href'), `/data/products/${products[0].id}`); await page.getByText('Observation history', { exact: true }).waitFor(); }
        if (path === '/data/stores') { await page.getByLabel('Search', { exact: true }).fill('not-a-real-store'); await page.getByText('No stores or products observed yet.', { exact: false }).waitFor(); }
        if (path === '/data/products') { await page.getByLabel('Currency', { exact: true }).fill('USD'); await page.getByLabel('Minimum price').fill('10'); await page.getByLabel('Sort', { exact: true }).selectOption('price_asc'); await page.waitForTimeout(150); assert.ok((await page.locator('article').count()) > 0); }
        if (path === '/commerce/products') { await page.getByLabel('Search', { exact: true }).fill('not-a-real-product'); await page.getByText('No stores or products observed yet.', { exact: false }).waitFor(); }
        if (path.startsWith('/commerce/stores/')) { await page.getByText('Recent changes and signals', { exact: true }).waitFor(); assert.equal(await page.getByRole('link', { name: products[0].current.title, exact: true }).first().getAttribute('href'), `/commerce/products/${products[0].id}`); }
        if (path.startsWith('/commerce/products/')) await page.getByText('Price and product history', { exact: true }).waitFor();
        if (path === '/commerce/signals') { await page.getByLabel('Signal type').selectOption('PRICE_DROP'); await page.getByText('No signals observed yet.', { exact: true }).waitFor(); await page.getByLabel('Signal type').selectOption(''); await page.locator('article').first().waitFor(); }
        if (width === 1440 && ['/commerce','/commerce/stores','/commerce/products','/commerce/signals'].includes(path)) { if (path === '/commerce/products') { await page.getByLabel('Search', { exact: true }).fill(''); await page.locator('article').first().waitFor(); } await page.screenshot({ path: `docs/noro-commerce-phase1c-${path === '/commerce' ? 'commerce' : path.split('/').pop()}.png`, fullPage: false }); }
        if (path.includes('/data/products/')) { await page.getByRole('button', { name: 'Inspect raw source evidence' }).click(); await page.getByText('Raw evidence', { exact: true }).waitFor(); assert.ok(await page.getByRole('link', { name: 'View public source' }).count()); }
        console.log(JSON.stringify({ width, path, status: response.status(), hydrationErrors: errors.length, overflow, realLocalCatalog: true, authAndHttpTransport: 'mocked-for-ui-only' }));
      }
      authorized = false; await page.goto(base + '/commerce/stores', { waitUntil: 'networkidle' }); await page.getByRole('button', { name: /create account/i }).waitFor();
      authorized = false; await page.goto(base + '/data/stores', { waitUntil: 'networkidle' }); await page.getByRole('button', { name: /create account/i }).waitFor();
      await context.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
