import { createHash, randomUUID } from 'node:crypto';
import { assertPublicHttpUrl } from '../ssrf';
import type { Evidence } from './types';
export class AccessBlocked extends Error { constructor() { super('Public access blocked or policy unknown'); } }
export interface AccessPolicy { assert(url: string): Promise<void>; evidence(): Evidence[] }
export function robotsAllowed(body: string, path: string): boolean {
  if (/<(?:html|script|form)\b/i.test(body)) throw new AccessBlocked();
  const groups: { agents: string[]; rules: { allow: boolean; pattern: string }[] }[] = [];
  let group: typeof groups[number] | undefined;
  for (const line of body.split(/\r?\n/)) {
    const m = /^\s*(user-agent|allow|disallow)\s*:\s*(.*?)\s*$/i.exec(line.split('#')[0]);
    if (!m) continue;
    if (m[1].toLowerCase() === 'user-agent') {
      if (!group || group.rules.length) { group = { agents: [], rules: [] }; groups.push(group); }
      group.agents.push(m[2].toLowerCase());
    } else if (group && m[2]) group.rules.push({ allow: m[1].toLowerCase() === 'allow', pattern: m[2] });
  }
  const specific = groups.filter(g => g.agents.some(a => a !== '*' && 'n0rocommerce'.includes(a)));
  const applicable = specific.length ? specific : groups.filter(g => g.agents.includes('*'));
  let longest = -1; let allowed = true;
  for (const rule of applicable.flatMap(g => g.rules)) {
    const expression = '^' + rule.pattern.split('*').map(p => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*').replace(/\\\$$/, '$');
    if (new RegExp(expression).test(path)) {
      const length = rule.pattern.replace(/\*/g, '').length;
      if (length > longest || (length === longest && rule.allow)) { longest = length; allowed = rule.allow; }
    }
  }
  return allowed;
}
export class PublicAccessPolicy implements AccessPolicy {
  private cache = new Map<string, { expires: number; body: string; evidence: Evidence }>();
  constructor(private fetcher: typeof fetch = fetch, private validate: (url: string) => Promise<unknown> = assertPublicHttpUrl) {}
  evidence() { return [...this.cache.values()].map(v => v.evidence); }
  async assert(input: string) {
    const target = new URL(input);
    if (target.protocol !== 'https:') throw new AccessBlocked();
    await this.validate(input);
    let policy = this.cache.get(target.origin);
    if (!policy || policy.expires <= Date.now()) {
      let url = `${target.origin}/robots.txt`;
      for (let redirect = 0; redirect < 5; redirect++) {
        await this.validate(url);
        const response = await this.fetcher(url, { redirect: 'manual', signal: AbortSignal.timeout(10000), headers: { 'User-Agent': 'N0roCommerce/1.0' } });
        if ([301,302,303,307,308].includes(response.status)) {
          const location = response.headers.get('location'); await response.body?.cancel();
          if (!location) throw new AccessBlocked(); url = new URL(location, url).href;
          if (new URL(url).protocol !== 'https:') throw new AccessBlocked(); continue;
        }
        if (![200,404,410].includes(response.status)) { await response.body?.cancel(); throw new AccessBlocked(); }
        const parts: Uint8Array[] = []; let size = 0; const reader = response.body?.getReader();
        if (reader) while (true) { const chunk = await reader.read(); if (chunk.done) break; size += chunk.value.length; if (size > 256000) { await reader.cancel(); throw new AccessBlocked(); } parts.push(chunk.value); }
        const raw = Buffer.concat(parts).toString('utf8');
        const body = response.status === 200 ? raw : ''; // HTTP absence permits collection; retain the actual response as evidence.
        policy = { expires: Date.now() + 3600000, body, evidence: { id: randomUUID(), url, fetchedAt: new Date().toISOString(), sha256: createHash('sha256').update(JSON.stringify({ status: response.status, body: raw })).digest('hex'), body: JSON.stringify({ status: response.status, body: raw }), contentType: 'application/json' } };
        if (this.cache.size >= 100) this.cache.delete(this.cache.keys().next().value!);
        this.cache.set(target.origin, policy); break;
      }
    }
    if (!policy || !robotsAllowed(policy.body, target.pathname + target.search)) throw new AccessBlocked();
  }
}
export function assertNoAccessChallenge(body: string) {
  if (/<title>[^<]*(?:captcha|access denied|just a moment)/i.test(body) || /<form[^>]+action=["'][^"']*\/password/i.test(body)) throw new AccessBlocked();
}
