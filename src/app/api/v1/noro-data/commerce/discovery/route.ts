import { requireInternalOperator } from '@/lib/auth/guards';
import { commerceAccount } from '@/lib/noro-data/commerce/runtime';
import { discoveryHttp } from '@/lib/noro-data/commerce/discovery-http';
import { ShopifyImportDetection } from '@/lib/noro-data/commerce/discovery';
import { StoreRegistry } from '@/lib/noro-data/commerce/registry';
import { getStore } from '@/lib/noro-data/store';
const provider = new ShopifyImportDetection();
export const runtime = 'nodejs';
export const maxDuration = 300;
async function handle(request: Request) {
  return discoveryHttp(request, { account: req => commerceAccount(req, req.method === 'POST'), operator: async () => { try { await requireInternalOperator(); return true; } catch { return false; } }, rateLimit: account => getStore().hitRateLimit(`commerce:discovery:${account}`, 2), provider, registry: { async register(account, row, detection) { const { prisma } = await import('@/lib/db'); return new StoreRegistry(prisma).register(account, row, detection); } } as StoreRegistry });
}
export const POST = handle;
export const GET = handle;
