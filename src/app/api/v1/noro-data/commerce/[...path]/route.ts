import { commerceHttp } from '@/lib/noro-data/commerce/http';
import { CommerceRepository } from '@/lib/noro-data/commerce/repository';
import { ShopifyProviderChain } from '@/lib/noro-data/commerce/provider-chain';
import { requireAccount } from '@/lib/noro-data/console-session';
import { getStore } from '@/lib/noro-data/store';
import { withStoreCrawlLock } from '@/lib/noro-data/commerce/scheduler';
import { commerceId, normalizeStoreDomain } from '@/lib/noro-data/commerce/identity';
import { findRegisteredStore } from '@/lib/noro-data/commerce/registry';
const provider = new ShopifyProviderChain();
export const runtime = 'nodejs';
export const maxDuration = 300;
async function handle(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  return commerceHttp(request, path, {
    provider,
    async intelligenceQuery(account,path,params) { const {prisma}=await import("@/lib/db"); const {IntelligenceRepository}=await import("@/lib/noro-data/commerce/intelligence/repository"); return new IntelligenceRepository(prisma).query(account,path,params); },
    async authenticate(req) {
      const authorization = req.headers.get('authorization');
      if (authorization) {
        const match = /^Bearer (\S+)$/.exec(authorization);
        const key = match ? await getStore().findKey(match[1]) : undefined;
        const scope = req.method === 'POST' ? 'commerce:write' : 'commerce:read';
        if (!key || key.revokedAt || (!key.scopes.includes('*') && !key.scopes.includes(scope))) return null;
        return (await getStore().getAccount(key.accountId))?.id ?? null;
      }
      return (await requireAccount())?.id ?? null;
    },
    rateLimit: (account, write) => getStore().hitRateLimit(`commerce:${account}:${write ? 'write' : 'read'}`, write ? 2 : 60),
    repository: {
      async observe(account, url, refresh) {
        const { prisma } = await import('@/lib/db');
        const domain = normalizeStoreDomain(url);
        const existing = await findRegisteredStore(prisma, account, domain);
        return withStoreCrawlLock(prisma, account, existing?.id ?? commerceId(account, domain), async () => {
          const catalog = await provider.crawl(url, refresh);
          if (normalizeStoreDomain(catalog.domain) !== domain && catalog.identity?.requestedDomain !== domain) throw new Error('Invalid store identity');
          return new CommerceRepository(prisma).ingest(account, catalog);
        });
      },
      async ingest(account, catalog) { const { prisma } = await import('@/lib/db'); return new CommerceRepository(prisma).ingest(account, catalog); },
      async query(account, resource, id, search) { const { prisma } = await import('@/lib/db'); return new CommerceRepository(prisma).query(account, resource, id, search); },
    },
  });
}
export const GET = handle;
export const POST = handle;
