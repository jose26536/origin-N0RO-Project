import { requireAccount } from '../console-session';
import { getStore } from '../store';
export async function commerceAccount(request: Request, write = false) {
  const authorization = request.headers.get('authorization');
  if (!authorization) return (await requireAccount())?.id ?? null;
  const match = /^Bearer (\S+)$/.exec(authorization);
  const key = match ? await getStore().findKey(match[1]) : undefined;
  if (!key || key.revokedAt || (!key.scopes.includes('*') && !key.scopes.includes(write ? 'commerce:write' : 'commerce:read'))) return null;
  return (await getStore().getAccount(key.accountId))?.id ?? null;
}
