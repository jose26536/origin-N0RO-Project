/**
 * Hunter contact-path pre-flight. Read-only; prints JSON. Contact addresses are reported as hashes.
 *   licensing                               licence entry for hunter (offline)
 *   config [--approved-cap N]               enable flag, key presence (never its value), cap, budget file (offline)
 *   retention <accountId> | retention --all account outreach file(s) under NORO_DATA_ROOT (offline)
 *   company-gates <accountId> [companyId…]  draft gates on the loopback test database (no network)
 *   account --live                          LIVE GET /v2/account (free per Hunter docs); refused unless
 *                                           NORO_HUNTER_PREFLIGHT_LIVE_APPROVED=1 and HUNTER_API_KEY are set
 */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { listCampaigns } from '../src/lib/noro-data/gtm';
import { listIcps } from '../src/lib/noro-data/leads/icp';
import { DatabaseCompanySource } from '../src/lib/noro-data/leads/phase3/company';
import { fileHunterBudget, hunterBudgetPath } from '../src/lib/noro-data/leads/phase3/hunter';
import { auditContactRetention, companyDraftGates, hunterAccountPreflight, hunterConfigPreflight, hunterLicensingPreflight } from '../src/lib/noro-data/leads/phase3/hunter-preflight';
import { OwnedPublicPeopleProvider } from '../src/lib/noro-data/leads/phase3/owned-people';
import { OutreachRepository } from '../src/lib/noro-data/outreach/repository';
import type { OutreachState } from '../src/lib/noro-data/outreach/types';
import { getStore } from '../src/lib/noro-data/store';

const [command, ...rest] = process.argv.slice(2), positional = rest.filter(a => !a.startsWith('--'));
const flag = (name: string) => { const i = rest.indexOf(name); return i >= 0 ? rest[i + 1] : undefined; };
const print = (value: unknown) => console.log(JSON.stringify(value, null, 2));

function loopbackDatabase() {
  let url: URL;
  try { url = new URL(process.env.DATABASE_URL ?? ''); } catch { throw new Error('database_url_required'); }
  if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(url.hostname)) throw new Error('loopback_database_required');
}

async function retention() {
  const repository = new OutreachRepository();
  if (rest.includes('--all')) {
    const files = (await readdir(repository.root).catch(() => [] as string[])).filter(f => /^[a-f0-9]{64}\.json$/.test(f)).sort();
    const accounts = [];
    for (const file of files) {
      const state: OutreachState = JSON.parse(await readFile(join(repository.root, file), 'utf8'));
      accounts.push({ file: file.slice(0, 12), ...auditContactRetention(state) });
    }
    return { root: repository.root, files: files.length, accounts };
  }
  const [accountId] = positional;
  if (!accountId) throw new Error('usage: retention <accountId> | retention --all');
  return { accountId, ...auditContactRetention(await repository.read(accountId)) };
}

async function companyGates() {
  const [accountId, ...ids] = positional;
  if (!accountId) throw new Error('usage: company-gates <accountId> [companyId…]');
  loopbackDatabase();
  const prisma = new PrismaClient(), repository = new OutreachRepository(), store = getStore();
  try {
    let companyIds = ids;
    if (!companyIds.length) {
      const rows = await prisma.noroDataCommerceAssessment.findMany({ where: { accountId, kind: 'COMPANY_RESOLUTION' }, orderBy: { observedAt: 'desc' }, select: { storeId: true, payload: true } });
      const latest = new Map<string, { status?: string; companyId?: string | null }>();
      for (const r of rows) if (!latest.has(r.storeId)) latest.set(r.storeId, r.payload as { status?: string; companyId?: string | null });
      companyIds = [...new Set([...latest.values()].filter(p => p.status === 'RESOLVED' && p.companyId).map(p => p.companyId!))];
    }
    const deps = {
      source: new DatabaseCompanySource(prisma, repository), people: new OwnedPublicPeopleProvider(prisma), readState: (a: string) => repository.read(a),
      icps: (a: string) => listIcps(store, a), lists: (a: string) => store.listSavedLists(a, 'leads'), campaigns: (a: string) => listCampaigns(store, a),
    };
    const companies = [];
    for (const companyId of companyIds) companies.push(await companyDraftGates(deps, accountId, companyId));
    return { accountId, resolvedCompanies: companyIds.length, companies };
  } finally { await prisma.$disconnect(); }
}

async function main() {
  if (command === 'licensing') return print(hunterLicensingPreflight());
  if (command === 'config') { const cap = flag('--approved-cap'); return print(await hunterConfigPreflight(process.env, cap === undefined ? {} : { approvedCap: Number(cap) })); }
  if (command === 'retention') return print(await retention());
  if (command === 'company-gates') return print(await companyGates());
  if (command === 'account') {
    if (!rest.includes('--live') || process.env.NORO_HUNTER_PREFLIGHT_LIVE_APPROVED !== '1') throw new Error('live_hunter_call_requires_--live_and_NORO_HUNTER_PREFLIGHT_LIVE_APPROVED=1');
    const report = await hunterAccountPreflight(process.env.HUNTER_API_KEY ?? ''), credits = report.remaining?.credits;
    const left = credits ? credits.remaining ?? (credits.available !== null && credits.used !== null ? credits.available - credits.used : null) : null;
    let recorded: string | null = null;
    // The budget refuses billable requests until a fresh plan check records the credits actually left.
    if (report.gate.status === 'PASS' && left !== null && process.env.NORO_DATA_ROOT) {
      const requestCap = Number(process.env.NORO_HUNTER_LOOKUP_CAP), creditCap = Number(process.env.NORO_HUNTER_CREDIT_CAP);
      if (requestCap > 0 && creditCap > 0) { const path = hunterBudgetPath(process.env.NORO_DATA_ROOT); await fileHunterBudget(path, { requestCap, creditCap }).recordAccountCheck(left); recorded = path; }
    }
    return print({ ...report, creditsLeft: left, budgetAccountCheckRecorded: recorded });
  }
  throw new Error('usage: licensing | config [--approved-cap N] | retention <accountId>|--all | company-gates <accountId> [companyId…] | account --live');
}
main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
