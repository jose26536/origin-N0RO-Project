import { createHash } from 'node:crypto';
import { canonicalDomain } from '../intelligence';
export const commerceId = (...parts: string[]) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');
export function normalizeStoreDomain(value: string): string {
  const url = new URL(value.includes('://') ? value : `https://${value}`);
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || (url.port && !['443', '80'].includes(url.port))) throw new Error('Invalid public domain');
  const domain = canonicalDomain(url.hostname);
  if (domain.length > 253 || !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*$/.test(domain)) throw new Error('Invalid public domain');
  return domain;
}
