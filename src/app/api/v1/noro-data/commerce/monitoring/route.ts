import { requireInternalOperator } from '@/lib/auth/guards';
import { commerceAccount } from '@/lib/noro-data/commerce/runtime';
import { monitoringSummary } from '@/lib/noro-data/commerce/monitoring';
import { getStore } from '@/lib/noro-data/store';
export const runtime = 'nodejs';
export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'private, no-store' };
  try {
    const account = await commerceAccount(request); if (!account) return Response.json({ error: 'Authentication required' }, { status: 401, headers });
    try { await requireInternalOperator(); } catch { return Response.json({ error: 'Operator authorization required' }, { status: 403, headers }); }
    if (await getStore().hitRateLimit(`commerce:monitoring:${account}`, 60)) return Response.json({ error: 'Rate limit exceeded' }, { status: 429, headers });
    const { prisma } = await import('@/lib/db'); return Response.json({ data: await monitoringSummary(prisma, account) }, { headers });
  } catch { return Response.json({ error: 'Monitoring temporarily unavailable' }, { status: 503, headers }); }
}
