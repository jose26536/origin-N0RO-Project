/**
 * On-demand CC0 Wikidata CEO/founder lookup for one audited company. Read-only unless --write.
 *   --probe-domain <domain>          network read only, no database
 *   <accountId> <companyId>          dry run against the caller's audited company context
 *   <accountId> <companyId> --write  persist (refused in hosted environments)
 */
import { PrismaClient } from '@prisma/client';
import { DatabaseCompanySource } from '../src/lib/noro-data/leads/phase3/company';
import { ingestWikidataPeople, planWikidataPeople } from '../src/lib/noro-data/leads/phase3/wikidata-people';
import { OutreachRepository } from '../src/lib/noro-data/outreach/repository';

const args = process.argv.slice(2), write = args.includes('--write');
const hosted = process.env.NODE_ENV === 'production' || process.env.FLY_APP_NAME || process.env.FLY_MACHINE_ID || process.env.K_SERVICE || process.env.VERCEL || process.env.RAILWAY_ENVIRONMENT;
async function main() {
  if (args[0] === '--probe-domain') {
    const plan = await planWikidataPeople(args[1] ?? '');
    console.log(JSON.stringify({ status: plan.status, domain: plan.domain, wikidataId: plan.wikidataId, people: plan.people.map(p => ({ qid: p.qid, name: p.name, role: p.role })), skipped: plan.skipped, evidence: plan.evidence }, null, 2));
    return;
  }
  const [accountId, companyId] = args.filter(a => !a.startsWith('--'));
  if (!accountId || !companyId) throw new Error('usage: <accountId> <companyId> [--write] | --probe-domain <domain>');
  if (write && hosted) throw new Error('hosted_environment_refused');
  const prisma = new PrismaClient();
  try {
    const result = await ingestWikidataPeople(prisma, new DatabaseCompanySource(prisma, new OutreachRepository()), accountId, companyId, { write });
    console.log(JSON.stringify(result, null, 2));
  } finally { await prisma.$disconnect(); }
}
main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
