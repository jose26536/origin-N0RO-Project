export type DiscoveryHttpDependencies = {
  authenticate(): Promise<string | null>;
  entitled(accountId: string): Promise<boolean>;
  limited(accountId: string): Promise<boolean>;
  query(accountId: string, params: URLSearchParams): Promise<unknown>;
};
export async function discoveryHttp(request: Request, deps: DiscoveryHttpDependencies) {
  const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
  try {
    const account = await deps.authenticate();
    if (!account) return reply({ error: 'Authentication required' }, 401);
    if (!await deps.entitled(account)) return reply({ error: 'Verified Leads entitlement required', activation: '/data/billing?product=leads&activate=1&returnTo=%2Fdata%2Fleads%2Fshopify' }, 402);
    if (await deps.limited(account)) return reply({ error: 'Rate limit exceeded' }, 429);
    return reply({ data: await deps.query(account, new URL(request.url).searchParams) });
  } catch (error) {
    const invalid = error instanceof Error && error.message === 'Invalid discovery query';
    return reply({ error: invalid ? 'Invalid discovery query' : 'Commerce discovery temporarily unavailable' }, invalid ? 400 : 503);
  }
}
