import { customerReturnPath } from './oauth-return';
import { isLaunchProduct, type LaunchProduct } from './launch-catalog';
import { LAUNCH_OFFERS } from './launch-offers';

export function requestedTrialProduct(next: string): LaunchProduct | null {
  const url = new URL(customerReturnPath(next), 'https://www.n0ro.com');
  const selected = url.searchParams.get('product');
  if (['/data', '/dashboard'].includes(url.pathname) && selected && isLaunchProduct(selected)) return selected;
  if (url.pathname === '/data/billing') return selected && isLaunchProduct(selected) ? selected : null;
  if (/^\/verify(?:\/|$)/.test(url.pathname)) return 'verify';
  const match = url.pathname.match(/^\/data\/(api|leads|intelligence)(?:\/|$)/);
  return match ? match[1] as LaunchProduct : null;
}

export function productReturnPath(product: LaunchProduct, value?: string | null) {
  const next = customerReturnPath(value, LAUNCH_OFFERS[product].href);
  return requestedTrialProduct(next) === product && !next.startsWith('/data/billing') ? next : LAUNCH_OFFERS[product].href;
}

/** Authentication persists first; missing entitlement leads to the existing activation surface. */
export async function postAuthenticationPath(accountId: string, rawNext: string, entitled: (accountId: string, product: LaunchProduct) => Promise<unknown>) {
  const next = customerReturnPath(rawNext);
  const product = requestedTrialProduct(next);
  if (!product) return next;
  if (await entitled(accountId, product)) return next.startsWith('/data/billing') ? productReturnPath(product, new URL(next, 'https://www.n0ro.com').searchParams.get('returnTo')) : next;
  const query = new URLSearchParams({ product, activate: '1', returnTo: productReturnPath(product, next) });
  return `/data/billing?${query}`;
}
