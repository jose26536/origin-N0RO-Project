import type { discoveryProjection } from './lead-discovery';
type DiscoveryResult = ReturnType<typeof discoveryProjection>;

// Quote every cell, escape quotes, and neutralize spreadsheet formulas.
function cell(value: unknown) {
  const text = value == null ? '' : String(value);
  const safe = /^[\s\u0000-\u001f]*[=+@-]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}
const date = (value: unknown) => value && Number.isFinite(Date.parse(String(value))) ? new Date(String(value)).toISOString() : '';

/** Export the current authorized result page; no contacts, scores, or tenant IDs. */
export function shopifyCsv(result: DiscoveryResult) {
  const header = ['Store', 'Domain', 'Company', 'Identity evidence', 'Last observed UTC', 'Signal confidence', 'Signal severity', 'Active signals', 'Source URLs'];
  const rows = result.items.map(row => [row.name, row.canonicalDomain ?? row.domain, row.companyName, row.identityStatus,
    date(row.lastObservedAt), row.confidence, row.severity,
    [...new Set(row.signals.map(s => s.signalType))].join('; '), row.sourceUrls.join('; ')]);
  return '\uFEFF' + [header, ...rows].map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
}
