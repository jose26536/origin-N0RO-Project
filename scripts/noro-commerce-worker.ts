// Explicit worker entrypoint only. Importing the app never starts monitoring or migrates a database.
import { prisma } from '../src/lib/db';
import { CommerceScheduler } from '../src/lib/noro-data/commerce/scheduler';
import { CommerceRepository } from '../src/lib/noro-data/commerce/repository';
import { ShopifyProviderChain } from '../src/lib/noro-data/commerce/provider-chain';
import { normalizeStoreDomain } from '../src/lib/noro-data/commerce/identity';
const scheduler = new CommerceScheduler(prisma);
const repository = new CommerceRepository(prisma);
const providers = new Map([['shopify-storefront-public', new ShopifyProviderChain()]]);
let stopping = false;
process.on('SIGINT', () => { stopping = true; }); process.on('SIGTERM', () => { stopping = true; });
async function main() {
  if (process.env.NORO_COMMERCE_WORKER_ENABLED !== 'true') throw new Error('Commerce worker requires explicit enablement');
  do {
    try {
      const processed = await scheduler.tick(async (accountId, storeId, url, providerId) => {
        const provider = providers.get(providerId); if (!provider) throw new Error('Unknown commerce provider');
        const catalog = await provider.crawl(url, true);
        if (normalizeStoreDomain(catalog.domain) !== normalizeStoreDomain(url) && catalog.identity?.requestedDomain !== normalizeStoreDomain(url)) throw new Error('Invalid store identity');
        const result = await repository.ingest(accountId, catalog); if (result.storeId !== storeId) throw new Error('Invalid store mapping');
        return { completeness: catalog.completeness ?? (catalog.complete ? 'COMPLETE' : 'PARTIAL') };
      }, 25);
      console.log(JSON.stringify({ product: 'commerce', processed }));
    } catch { console.error('Commerce batch unavailable; retrying without exposing source diagnostics'); }
    if (process.argv.includes('--once')) break;
    if (!stopping) await new Promise(r => setTimeout(r, 30000));
  } while (!stopping);
}
main().catch(e => { console.error(e.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
