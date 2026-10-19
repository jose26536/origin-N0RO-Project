import { createInterface } from "node:readline";
import type { Readable } from "node:stream";
import { MARKETPLACE_MAX_COLUMNS, MARKETPLACE_MAX_ROWS } from "./storage";
import { neutralizeSpreadsheetFormula } from "./file-validation";

export type CsvParseResult = {
  headers: string[];
  rows: Record<string, string>[];
  rowCount: number;
  truncated: boolean;
  errors: string[];
};

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else inQuotes = false;
      } else cur += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

export async function parseCsvStream(
  source: Readable,
  opts?: { maxRows?: number; maxColumns?: number; previewLimit?: number },
): Promise<CsvParseResult> {
  const maxRows = opts?.maxRows ?? MARKETPLACE_MAX_ROWS;
  const maxColumns = opts?.maxColumns ?? MARKETPLACE_MAX_COLUMNS;
  const previewLimit = opts?.previewLimit ?? 5000;
  const rl = createInterface({ input: source, crlfDelay: Infinity });
  const errors: string[] = [];
  let headers: string[] = [];
  const rows: Record<string, string>[] = [];
  let rowCount = 0;
  let truncated = false;
  let lineNo = 0;

  for await (const line of rl) {
    lineNo++;
    if (!line.trim()) continue;
    if (line.length > 1_000_000) {
      errors.push(`Line ${lineNo}: exceeds max line length`);
      continue;
    }
    const cells = parseCsvLine(line).map((c) => neutralizeSpreadsheetFormula(c.trim()));
    if (!headers.length) {
      headers = cells.map((h, i) => h || `column_${i + 1}`);
      if (headers.length > maxColumns) {
        throw Object.assign(new Error("too_many_columns"), { code: "too_many_columns" });
      }
      continue;
    }
    rowCount++;
    if (rowCount > maxRows) {
      truncated = true;
      break;
    }
    if (rows.length < previewLimit) {
      const obj: Record<string, string> = {};
      for (let i = 0; i < headers.length; i++) obj[headers[i]!] = cells[i] ?? "";
      rows.push(obj);
    }
  }

  if (!headers.length) {
    throw Object.assign(new Error("missing_header"), { code: "invalid_csv" });
  }
  return { headers, rows, rowCount, truncated, errors };
}

export function parseJsonRecords(buf: Buffer, maxRows = MARKETPLACE_MAX_ROWS): CsvParseResult {
  const text = buf.toString("utf8");
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw Object.assign(new Error("invalid_json"), { code: "invalid_json" });
  }
  const arr = Array.isArray(data) ? data : Array.isArray((data as { records?: unknown }).records)
    ? (data as { records: unknown[] }).records
    : null;
  if (!arr) throw Object.assign(new Error("json_must_be_array"), { code: "invalid_json" });
  const headers = new Set<string>();
  const rows: Record<string, string>[] = [];
  let rowCount = 0;
  let truncated = false;
  for (const item of arr) {
    if (!item || typeof item !== "object") continue;
    rowCount++;
    if (rowCount > maxRows) {
      truncated = true;
      break;
    }
    const obj: Record<string, string> = {};
    for (const [k, v] of Object.entries(item as Record<string, unknown>)) {
      headers.add(k);
      obj[k] = neutralizeSpreadsheetFormula(v == null ? "" : String(v));
    }
    if (rows.length < 5000) rows.push(obj);
  }
  const headerList = [...headers];
  if (headerList.length > MARKETPLACE_MAX_COLUMNS) {
    throw Object.assign(new Error("too_many_columns"), { code: "too_many_columns" });
  }
  return { headers: headerList, rows, rowCount, truncated, errors: [] };
}
