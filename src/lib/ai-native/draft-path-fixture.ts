import type { PrismaClient } from '@prisma/client';
import { createHash } from 'node:crypto';
import { CommerceRepository } from '../noro-data/commerce/repository';
import { persistCompanyResolution } from '../noro-data/commerce/intelligence/company-resolution';
import { extractLegalFacts } from '../noro-data/commerce/intelligence/legal-identity';
import { processStoreIntelligence } from '../noro-data/commerce/intelligence/processor';
import type { Catalog, Evidence } from '../noro-data/commerce/types';

/** Local acceptance input only: built through the real Commerce ingest, identity and signal code. Never a real company or prospect. */
export const DRAFT_FIXTURE_TAG = 'N0RO_LOCAL_DRAFT_PATH_FIXTURE_ONLY';
const sha = (body: string) => createHash('sha256').update(body).digest('hex');
const day = 86_400_000;

function catalog(domain: string, name: string, products: number, at: number): Catalog {
  const fetchedAt = new Date(at).toISOString(), evidenceId = `${DRAFT_FIXTURE_TAG.toLowerCase()}:${domain}:${at}`;
  const body = JSON.stringify({ classification: DRAFT_FIXTURE_TAG, note: 'Synthetic catalog. Not a real storefront.', products: Array.from({ length: products }, (_, i) => `p${i}`) });
  return {
    domain, name, url: `https://${domain}`, provider: 'LOCAL_FIXTURE_ONLY', observedAt: fetchedAt, complete: true, completeness: 'COMPLETE', pageHash: sha(body),
    evidence: [{ id: evidenceId, url: `https://${domain}/products.json`, fetchedAt, body, sha256: sha(body), contentType: 'application/json' }],
    products: Array.from({ length: products }, (_, i) => ({ id: `p${i}`, title: `${DRAFT_FIXTURE_TAG} product ${i}`, handle: `p${i}`, description: '', vendor: '', category: '', url: null, price: '10', currency: 'GBP', collections: [], evidenceId })),
  };
}
function legalPages(domain: string, legalName: string, at: number): Evidence[] {
  return [['/policies/terms-of-service', 'Terms of service'], ['/pages/contact', 'Contact']].map(([path, title]) => {
    const body = `<h1>${title} (${DRAFT_FIXTURE_TAG})</h1><p>Synthetic page. This website is operated by ${legalName}.</p>`;
    return { id: `${DRAFT_FIXTURE_TAG.toLowerCase()}:${domain}${path}`, url: `https://${domain}${path}`, fetchedAt: new Date(at).toISOString(), sha256: sha(body), body, contentType: 'text/html' };
  });
}

/** Two resolved stores: one with an audited catalog-expansion signal, one without any signal. */
export async function seedDraftPathFixture(db: PrismaClient, accountId: string, prefix: string, now = Date.now()) {
  const commerce = new CommerceRepository(db), out = [];
  for (const [kind, withSignal] of [['signal', true], ['no-signal', false]] as const) {
    const domain = `${prefix}-${kind}.noro.invalid`, legalName = `N0RO Draft Fixture ${withSignal ? 'Signal' : 'Quiet'} Limited`, name = `N0RO Draft Fixture Storefront (${kind})`;
    let storeId = '';
    if (withSignal) storeId = (await commerce.ingest(accountId, catalog(domain, name, 2, now - 2 * day))).storeId;
    storeId = (await commerce.ingest(accountId, catalog(domain, name, withSignal ? 4 : 2, now - day))).storeId;
    const pages = legalPages(domain, legalName, now - day);
    const resolution = await persistCompanyResolution(db, accountId, storeId, pages.flatMap(extractLegalFacts), pages, new Date(now - day + 60_000));
    if (resolution.status !== 'RESOLVED') throw new Error(`fixture_identity_not_resolved:${kind}`);
    const intelligence = withSignal ? await processStoreIntelligence(db, accountId, storeId) : null;
    if (withSignal && !intelligence?.signals) throw new Error('fixture_signal_not_generated');
    out.push({ kind, domain, storeId, companyId: resolution.companyId!, legalName, signals: intelligence?.signals ?? 0 });
  }
  return out;
}
