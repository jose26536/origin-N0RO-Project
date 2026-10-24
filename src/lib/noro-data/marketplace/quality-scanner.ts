import type { CsvParseResult } from "./csv-import";
import type { QualityReport, QualityStatus } from "./types";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[\d\s().-]{7,20}$/;
const DOMAIN_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i;

const SENSITIVE_NAME_RE =
  /(ssn|social.?security|passport|national.?id|date.?of.?birth|dob|credit.?card|cvv|password|secret)/i;

function redact(value: string): string {
  if (!value) return "";
  if (EMAIL_RE.test(value)) {
    const [u, d] = value.split("@");
    return `${(u || "").slice(0, 1)}***@${d || "***"}`;
  }
  const digits = value.replace(/\D/g, "");
  if (digits.length >= 7) return `***-***-${digits.slice(-4)}`;
  if (value.length <= 4) return "***";
  return `${value.slice(0, 2)}…${value.slice(-1)}`;
}

function inferType(values: string[]): string {
  const nonEmpty = values.filter((v) => v.trim());
  if (!nonEmpty.length) return "empty";
  let n = 0, e = 0, p = 0, d = 0, dt = 0;
  for (const v of nonEmpty.slice(0, 200)) {
    if (!Number.isNaN(Number(v)) && v.trim() !== "") n++;
    if (EMAIL_RE.test(v)) e++;
    if (PHONE_RE.test(v) && v.replace(/\D/g, "").length >= 7) p++;
    if (DOMAIN_RE.test(v)) d++;
    if (!Number.isNaN(Date.parse(v)) && /[-/]/.test(v)) dt++;
  }
  const t = nonEmpty.length;
  if (e / t > 0.6) return "email";
  if (p / t > 0.6) return "phone";
  if (d / t > 0.6) return "domain";
  if (dt / t > 0.6) return "date";
  if (n / t > 0.8) return "number";
  return "string";
}

function clamp(n: number, lo = 0, hi = 100) {
  return Math.max(lo, Math.min(hi, n));
}

/**
 * Deterministic quality assessment. Format checks are syntactic only —
 * never claims mailbox deliverability or independent verification.
 */
export function runQualityScan(datasetId: string, parsed: CsvParseResult, opts?: { asOf?: string }): QualityReport {
  const columns = parsed.headers.map((name) => {
    const values = parsed.rows.map((r) => r[name] ?? "");
    const missing = values.filter((v) => !String(v).trim()).length;
    const nonEmpty = values.filter((v) => String(v).trim());
    const inferredType = inferType(values);
    const uniq = new Set(nonEmpty.map((v) => v.trim().toLowerCase()));
    const duplicatePct = nonEmpty.length ? clamp(100 * (1 - uniq.size / nonEmpty.length)) : 0;
    let malformed = 0;
    for (const v of nonEmpty) {
      if (inferredType === "email" && !EMAIL_RE.test(v)) malformed++;
      if (inferredType === "phone" && v.replace(/\D/g, "").length < 7) malformed++;
      if (inferredType === "domain" && !DOMAIN_RE.test(v)) malformed++;
      if (inferredType === "number" && Number.isNaN(Number(v))) malformed++;
    }
    const malformedPct = nonEmpty.length ? clamp(100 * (malformed / nonEmpty.length)) : 0;
    return {
      name,
      inferredType,
      missingPct: values.length ? clamp(100 * (missing / values.length)) : 100,
      duplicatePct,
      malformedPct,
      samplesRedacted: nonEmpty.slice(0, 3).map(redact),
    };
  });

  const completeness =
    columns.length === 0
      ? 0
      : clamp(100 - columns.reduce((s, c) => s + c.missingPct, 0) / columns.length);
  const uniqueness =
    columns.length === 0
      ? 0
      : clamp(100 - columns.reduce((s, c) => s + c.duplicatePct, 0) / columns.length);
  const typeConsistency =
    columns.length === 0
      ? 0
      : clamp(100 - columns.reduce((s, c) => s + c.malformedPct, 0) / columns.length);

  let formatValidity = 100;
  const formatCols = columns.filter((c) => ["email", "phone", "domain"].includes(c.inferredType));
  if (formatCols.length) {
    formatValidity = clamp(100 - formatCols.reduce((s, c) => s + c.malformedPct, 0) / formatCols.length);
  }

  const freshness = opts?.asOf && !Number.isNaN(Date.parse(opts.asOf))
    ? clamp(100 - Math.max(0, (Date.now() - Date.parse(opts.asOf)) / (1000 * 60 * 60 * 24 * 3)))
    : 70;

  const sensitiveFlags: string[] = [];
  for (const c of columns) {
    if (SENSITIVE_NAME_RE.test(c.name)) sensitiveFlags.push(`column:${c.name}`);
    if (c.inferredType === "email") sensitiveFlags.push("contains_email_shaped_values");
    if (c.inferredType === "phone") sensitiveFlags.push("contains_phone_shaped_values");
  }
  const sensitivityPenalty = clamp(sensitiveFlags.length * 8, 0, 40);

  const score = clamp(
    Math.round(
      completeness * 0.3 +
        uniqueness * 0.2 +
        typeConsistency * 0.2 +
        formatValidity * 0.15 +
        freshness * 0.15 -
        sensitivityPenalty,
    ),
  );

  let status: QualityStatus = "PASS";
  const notes: string[] = [
    "Format checks are syntactic only — not deliverability or independent verification.",
    "Score is deterministic from completeness, uniqueness, type consistency, format validity, freshness, and sensitivity penalty.",
  ];
  if (parsed.rowCount < 1) {
    status = "FAIL";
    notes.push("No data rows found.");
  } else if (score < 40 || completeness < 30) {
    status = "FAIL";
    notes.push("Quality below minimum threshold.");
  } else if (score < 70 || sensitiveFlags.length > 0) {
    status = "WARN";
    notes.push("Quality warnings require human review before publication.");
  }

  return {
    datasetId,
    scoredAt: new Date().toISOString(),
    score,
    components: {
      completeness: Math.round(completeness),
      uniqueness: Math.round(uniqueness),
      typeConsistency: Math.round(typeConsistency),
      formatValidity: Math.round(formatValidity),
      freshness: Math.round(freshness),
      sensitivityPenalty,
    },
    rowCount: parsed.rowCount,
    columnCount: columns.length,
    columns,
    sensitiveFlags: [...new Set(sensitiveFlags)],
    notes,
    status,
  };
}
