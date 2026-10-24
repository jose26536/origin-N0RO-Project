import { normalizeStoreDomain } from './identity';
import type { Catalog } from './types';
export function attachCatalogIdentity(input: string, catalog: Catalog): Catalog {
  const requestedDomain = normalizeStoreDomain(input); const canonicalDomain = normalizeStoreDomain(catalog.domain);
  const home = catalog.evidence.find(e => e.id === catalog.homeEvidenceId);
  if (!home) throw new Error('Identity evidence missing');
  const finalDomain = normalizeStoreDomain(home.url);
  // Match both public formats accepted by the existing Storefront discovery path.
  const hosts = [...home.body.matchAll(/(?:Shopify\.shop\s*=\s*["']|["']shop["']\s*:\s*["'])([a-z0-9-]+\.myshopify\.com)/gi)].map(m => m[1].toLowerCase());
  const source = catalog.evidence.find(e => e.id === catalog.storeEvidenceId);
  if (canonicalDomain !== requestedDomain && canonicalDomain !== finalDomain) {
    if (!source || new Set(hosts).size !== 1 || new URL(source.url).hostname !== hosts[0]) throw new Error('Unproven store identity alias');
    const primary = JSON.parse(source.body)?.data?.shop?.primaryDomain?.url;
    if (typeof primary !== 'string' || normalizeStoreDomain(primary) !== canonicalDomain) throw new Error('Conflicting store identity alias');
  }
  if (finalDomain !== requestedDomain && !catalog.evidence.some(e => e.status && e.status >= 300 && e.status < 400 && normalizeStoreDomain(e.url) === requestedDomain) && catalog.provider !== 'shopify-storefront-public') throw new Error('Redirect identity evidence missing');
  return { ...catalog, identity: { requestedDomain, finalDomain, canonicalDomain, evidenceIds: [home.id, ...(source ? [source.id] : [])], redirectChain: catalog.evidence.filter(e => e.status && e.status >= 300 && e.status < 400).map(e => ({ url: e.url, status: e.status!, location: e.headers?.location ?? null, evidenceId: e.id })) } };
}
