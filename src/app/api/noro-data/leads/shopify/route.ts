import { requireAccount } from '@/lib/noro-data/console-session';
import { activeLaunchContract } from '@/lib/noro-data/billing-repository';
import { getStore } from '@/lib/noro-data/store';
import { readShopifyDiscovery } from '@/lib/noro-data/commerce/lead-discovery';
import { discoveryHttp } from '@/lib/noro-data/commerce/lead-discovery-http';
import { observeBehavior } from '@/lib/noro-data/behavior-request';
import { shopifyCsv } from '@/lib/noro-data/commerce/lead-export';
import type { NextRequest } from 'next/server';
export const runtime = 'nodejs';
export async function GET(request: NextRequest) {
  const response = await discoveryHttp(request, {
    authenticate: async () => (await requireAccount())?.id ?? null,
    entitled: async account => Boolean(await activeLaunchContract(account, 'leads')),
    limited: account => getStore().hitRateLimit(`leads-shopify:${account}`, 30),
    query: async (account, params) => {
      const { prisma } = await import('@/lib/db');
      const data = await readShopifyDiscovery(prisma, account, params);
      if (params.has('storeId') && data.items.length === 1) await observeBehavior(request, 'PRODUCT_ACTION_SUCCEEDED', 'leads', 'shopify_evidence_view', account);
      return data;
    },
  });
  if (!response.ok || request.nextUrl.searchParams.get('format') !== 'csv') return response;
  const { data } = await response.json();
  if (data.items.length) await observeBehavior(request, 'PRODUCT_ACTION_SUCCEEDED', 'leads', 'shopify_export');
  return new Response(shopifyCsv(data), { headers: {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="noro-shopify-leads.csv"',
    'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
  } });
}
