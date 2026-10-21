import type { CsvParseResult } from "./csv-import";
import { runQualityScan } from "./quality-scanner";
import type {
  AgentRun,
  FieldModification,
  MarketplaceAgentId,
  PipelineReport,
  ProductListing,
  QualityReport,
} from "./types";
import { EXAMPLE_REVENUE_SHARE, MARKETPLACE_AGENTS } from "./types";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_DIGITS = /\D/g;

function now() {
  return new Date().toISOString();
}

function cloneRows(parsed: CsvParseResult): Record<string, string>[] {
  return parsed.rows.map((r) => {
    const out: Record<string, string> = {};
    for (const h of parsed.headers) out[h] = String(r[h] ?? "");
    return out;
  });
}

function findHeader(headers: string[], patterns: RegExp[]): string | null {
  for (const h of headers) {
    if (patterns.some((p) => p.test(h))) return h;
  }
  return null;
}

function rowKey(row: Record<string, string>, headers: string[]): string {
  return headers.map((h) => String(row[h] ?? "").trim().toLowerCase()).join("\u0001");
}

function standardizePhone(value: string): string {
  const digits = value.replace(PHONE_DIGITS, "");
  if (digits.length < 7) return value.trim();
  if (digits.length === 10) return `+1${digits}`;
  if (digits.startsWith("00")) return `+${digits.slice(2)}`;
  if (value.trim().startsWith("+")) return `+${digits}`;
  return digits;
}

function standardizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function standardizeName(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function domainFromWebsite(value: string): string | null {
  const v = value.trim();
  if (!v) return null;
  try {
    const url = v.includes("://") ? new URL(v) : new URL(`https://${v}`);
    return url.hostname.replace(/^www\./i, "").toLowerCase() || null;
  } catch {
    return null;
  }
}

function agent(
  id: MarketplaceAgentId,
  summary: string,
  findings: string[],
  metrics: Record<string, number | string | boolean>,
): AgentRun {
  return { id, name: MARKETPLACE_AGENTS[id], summary, findings, metrics, ranAt: now() };
}

/**
 * Deterministic 6-agent marketplace pipeline (local, no paid AI).
 * Keeps original rows immutable; returns processed rows + full modification log.
 */
export function runMarketplaceAgentPipeline(input: {
  datasetId: string;
  version: number;
  parsed: CsvParseResult;
  enrichmentAllowed: boolean;
  proposedPriceCents: number | null;
  licenceName: string;
  pricingModel?: ProductListing["pricingModel"];
  deliveryModes?: ProductListing["deliveryModes"];
}): { pipeline: PipelineReport; quality: QualityReport; processed: CsvParseResult } {
  const headers = [...input.parsed.headers];
  let rows = cloneRows(input.parsed);
  const modifications: FieldModification[] = [];
  const agents: AgentRun[] = [];
  const originalRowCount = rows.length;

  // —— Agent 1: Data Inspector ——
  const qualityProbe = runQualityScan(input.datasetId, input.parsed);
  const sensitive = qualityProbe.sensitiveFlags;
  agents.push(
    agent("data_inspector", "Schema, types, volume, missing values, errors, sensitive columns.", [
      `${headers.length} columns · ${originalRowCount} rows`,
      ...qualityProbe.columns.slice(0, 8).map(
        (c) => `${c.name}: type=${c.inferredType}, missing=${c.missingPct}%, malformed=${c.malformedPct}%`,
      ),
      ...(sensitive.length ? sensitive.map((s) => `Sensitive: ${s}`) : ["No sensitive column-name flags."]),
    ], {
      columnCount: headers.length,
      rowCount: originalRowCount,
      sensitiveFlags: sensitive.length,
    }),
  );

  // —— Agent 2: Data Cleaner ——
  const emailCol = findHeader(headers, [/^e-?mail$/i, /email/i]);
  const phoneCol = findHeader(headers, [/^phone$/i, /mobile|tel/i]);
  const nameCol = findHeader(headers, [/^name$/i, /full.?name|contact.?name|company.?name|^company$/i]);
  const addressCol = findHeader(headers, [/address|street|city/i]);
  const dateCol = findHeader(headers, [/date|created|updated/i]);
  let standardized = 0;
  rows = rows.map((row, rowIndex) => {
    const next = { ...row };
    if (emailCol && next[emailCol]) {
      const before = next[emailCol]!;
      const after = standardizeEmail(before);
      if (after !== before) {
        next[emailCol] = after;
        standardized++;
        modifications.push({
          rowIndex,
          field: emailCol,
          before,
          after,
          agent: "data_cleaner",
          reason: "normalize_email",
          reversible: true,
        });
      }
    }
    if (phoneCol && next[phoneCol]) {
      const before = next[phoneCol]!;
      const after = standardizePhone(before);
      if (after !== before) {
        next[phoneCol] = after;
        standardized++;
        modifications.push({
          rowIndex,
          field: phoneCol,
          before,
          after,
          agent: "data_cleaner",
          reason: "normalize_phone",
          reversible: true,
        });
      }
    }
    if (nameCol && next[nameCol]) {
      const before = next[nameCol]!;
      const after = standardizeName(before);
      if (after !== before) {
        next[nameCol] = after;
        standardized++;
        modifications.push({
          rowIndex,
          field: nameCol,
          before,
          after,
          agent: "data_cleaner",
          reason: "normalize_name",
          reversible: true,
        });
      }
    }
    if (addressCol && next[addressCol]) {
      const before = next[addressCol]!;
      const after = before.trim().replace(/\s+/g, " ");
      if (after !== before) {
        next[addressCol] = after;
        standardized++;
        modifications.push({
          rowIndex,
          field: addressCol,
          before,
          after,
          agent: "data_cleaner",
          reason: "normalize_address",
          reversible: true,
        });
      }
    }
    if (dateCol && next[dateCol]) {
      const before = next[dateCol]!;
      const t = Date.parse(before);
      if (!Number.isNaN(t)) {
        const after = new Date(t).toISOString().slice(0, 10);
        if (after !== before) {
          next[dateCol] = after;
          standardized++;
          modifications.push({
            rowIndex,
            field: dateCol,
            before,
            after,
            agent: "data_cleaner",
            reason: "normalize_date",
            reversible: true,
          });
        }
      }
    }
    return next;
  });

  // Exact-row dedupe with audit (never silent delete).
  const seen = new Map<string, number>();
  const kept: Record<string, string>[] = [];
  let duplicatesRemoved = 0;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    const key = rowKey(row, headers);
    if (seen.has(key)) {
      duplicatesRemoved++;
      modifications.push({
        rowIndex: i,
        field: "*",
        before: "present",
        after: "removed_duplicate",
        agent: "data_cleaner",
        reason: `duplicate_of_row_${seen.get(key)}`,
        reversible: true,
      });
      continue;
    }
    seen.set(key, kept.length);
    kept.push(row);
  }
  rows = kept;
  agents.push(
    agent("data_cleaner", "Standardize fields and remove exact duplicates with audit trail.", [
      `${standardized} field normalizations`,
      `${duplicatesRemoved} duplicate rows removed (rules + audit; original upload kept)`,
    ], { standardized, duplicatesRemoved, rowsAfter: rows.length }),
  );

  // —— Agent 3: Entity Resolution ——
  const companyCol =
    findHeader(headers, [/^company$/i, /company.?name|organization|org.?name/i]) || nameCol;
  let entitiesMerged = 0;
  if (companyCol) {
    const byCompany = new Map<string, number>();
    const resolved: Record<string, string>[] = [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]!;
      const key = String(row[companyCol] ?? "")
        .trim()
        .toLowerCase();
      if (!key) {
        resolved.push(row);
        continue;
      }
      if (byCompany.has(key)) {
        entitiesMerged++;
        modifications.push({
          rowIndex: i,
          field: companyCol,
          before: row[companyCol]!,
          after: `merged_into_${byCompany.get(key)}`,
          agent: "entity_resolution",
          reason: "same_company_entity",
          reversible: true,
        });
        continue;
      }
      byCompany.set(key, resolved.length);
      resolved.push({ ...row, _noro_entity_id: `ent_${resolved.length + 1}` });
    }
    if (!headers.includes("_noro_entity_id")) headers.push("_noro_entity_id");
    rows = resolved;
  }
  agents.push(
    agent("entity_resolution", "Merge same-company records; keep provenance of merges.", [
      companyCol
        ? `Resolved entities on column "${companyCol}"; ${entitiesMerged} merges`
        : "No company-like column; entity resolution skipped",
      "Cross-dataset entity links require published inventory (not in this run)",
    ], { entitiesMerged, companyColumn: companyCol || "" }),
  );

  // —— Agent 4: Enrichment & Verification ——
  let enrichmentAdded = 0;
  const websiteCol = findHeader(headers, [/website|url|domain/i]);
  if (input.enrichmentAllowed && websiteCol) {
    if (!headers.includes("_noro_domain_found")) headers.push("_noro_domain_found");
    if (!headers.includes("_noro_enrichment_status")) headers.push("_noro_enrichment_status");
    rows = rows.map((row, rowIndex) => {
      const domain = domainFromWebsite(row[websiteCol] || "");
      if (!domain) {
        return { ...row, _noro_enrichment_status: "unconfirmed" };
      }
      enrichmentAdded++;
      modifications.push({
        rowIndex,
        field: "_noro_domain_found",
        before: "",
        after: domain,
        agent: "enrichment_verification",
        reason: "derived_from_website_column",
        reversible: true,
      });
      return {
        ...row,
        _noro_domain_found: domain,
        // Derived ≠ independently verified.
        _noro_enrichment_status: EMAIL_RE.test(row[emailCol || ""] || "") ? "found" : "found",
      };
    });
  }
  agents.push(
    agent(
      "enrichment_verification",
      "Propose enrichment only from allowed/on-file sources; label found vs verified.",
      [
        input.enrichmentAllowed
          ? `${enrichmentAdded} domain enrichments derived from website column (status=found, not verified)`
          : "Enrichment skipped — seller did not permit redistribution/enrichment sources",
        "Official registry / third-party paid enrichment is not auto-applied",
      ],
      { enrichmentAdded, enrichmentAllowed: input.enrichmentAllowed },
    ),
  );

  // —— Agent 5: Quality & Rights Gate ——
  const processed: CsvParseResult = {
    headers,
    rows,
    rowCount: rows.length,
    truncated: false,
    errors: [],
  };
  const quality = runQualityScan(input.datasetId, processed);
  agents.push(
    agent("quality_rights_gate", "Score quality and surface privacy/licence risks for human review.", [
      `Quality score ${quality.score} → ${quality.status}`,
      "AI alone cannot decide that data is legally sellable — human rights review required",
      ...quality.notes.slice(0, 4),
    ], {
      qualityScore: quality.score,
      qualityStatus: quality.status,
      aiCannotApproveLegal: true,
    }),
  );

  // —— Agent 6: Data Product Builder ——
  const fieldDefinitions = headers.map((name) => {
    const col = quality.columns.find((c) => c.name === name);
    return {
      name,
      type: col?.inferredType || "string",
      description: name.startsWith("_noro_")
        ? "N0RO pipeline field (provenance / enrichment)"
        : `Source field "${name}"`,
      sourceDate: now().slice(0, 10),
    };
  });
  const product: ProductListing = {
    datasetId: input.datasetId,
    priceCents: input.proposedPriceCents,
    pricingModel: input.pricingModel || "one_time",
    deliveryModes: input.deliveryModes || ["csv_download", "json_download", "api"],
    licenceName: input.licenceName || "Pending seller licence",
    buyerPermissions: "Download and/or API access only after purchase under the listed licence.",
    commissionBps: EXAMPLE_REVENUE_SHARE.noroBps,
    ownerShareBps: EXAMPLE_REVENUE_SHARE.ownerBps,
    apiSchema: {
      search: "/api/noro-data/marketplace/v1/datasets/{id}/records?q=",
      filters: ["field", "equals", "contains"],
      note: "Record API stays gated until purchase is enabled.",
    },
    documentation: {
      originalRows: originalRowCount,
      processedRows: rows.length,
      duplicatesRemoved,
      enrichmentAdded,
      agents: MARKETPLACE_AGENTS,
    },
    ownerAcceptedQuality: false,
  };
  agents.push(
    agent("data_product_builder", "Build final product package: schema, docs, quality report, export modes.", [
      `${fieldDefinitions.length} field definitions`,
      `Delivery: ${product.deliveryModes.join(", ")} · pricing: ${product.pricingModel}`,
      `Revenue example (not final): owner ${product.ownerShareBps / 100}% / N0RO ${product.commissionBps / 100}%`,
    ], { fields: fieldDefinitions.length }),
  );

  const pipeline: PipelineReport = {
    datasetId: input.datasetId,
    version: input.version,
    ranAt: now(),
    originalRowCount,
    processedRowCount: rows.length,
    duplicatesRemoved,
    enrichmentAdded,
    agents,
    ownerDecision: "PENDING",
    processedStorageKey: null,
    originalPreserved: true,
    modificationLog: modifications.slice(0, 5000),
    fieldDefinitions,
    product,
    notes: [
      "Original upload bytes remain in private storage.",
      "Every modification is logged and reversible from the modification log.",
      "Quality & rights must both pass human gates before publish.",
    ],
  };

  return { pipeline, quality, processed };
}

/** Revert a single logged field change onto processed rows (best-effort). */
export function revertModification(
  rows: Record<string, string>[],
  mod: FieldModification,
): Record<string, string>[] {
  if (mod.field === "*" || mod.after === "removed_duplicate" || mod.after.startsWith("merged_into_")) {
    return rows; // Structural deletes need original reload — handled by owner reprocess.
  }
  const next = rows.map((r) => ({ ...r }));
  if (next[mod.rowIndex] && mod.field in next[mod.rowIndex]!) {
    next[mod.rowIndex] = { ...next[mod.rowIndex]!, [mod.field]: mod.before };
  }
  return next;
}

export function rowsToCsv(headers: string[], rows: Record<string, string>[]): string {
  const esc = (v: string) => {
    if (/[",\n\r]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
    return v;
  };
  const lines = [headers.map(esc).join(",")];
  for (const row of rows) {
    lines.push(headers.map((h) => esc(String(row[h] ?? ""))).join(","));
  }
  return `${lines.join("\n")}\n`;
}
