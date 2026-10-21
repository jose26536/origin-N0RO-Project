import ExcelJS from "exceljs";
import type { CsvParseResult } from "./csv-import";
import { neutralizeSpreadsheetFormula } from "./file-validation";
import { MARKETPLACE_MAX_COLUMNS, MARKETPLACE_MAX_ROWS } from "./storage";

/**
 * Parse first worksheet of an .xlsx buffer into the same shape as CSV/JSON import.
 */
export async function parseXlsxBuffer(
  buffer: Buffer,
  opts?: { maxRows?: number; maxColumns?: number },
): Promise<CsvParseResult> {
  const maxRows = opts?.maxRows ?? MARKETPLACE_MAX_ROWS;
  const maxColumns = opts?.maxColumns ?? MARKETPLACE_MAX_COLUMNS;
  const workbook = new ExcelJS.Workbook();
  // exceljs typings accept Buffer via load()
  await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) {
    return { headers: [], rows: [], rowCount: 0, truncated: false, errors: ["empty_workbook"] };
  }

  const errors: string[] = [];
  let headers: string[] = [];
  const rows: Record<string, string>[] = [];
  let truncated = false;

  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (truncated) return;
    const values = row.values;
    // ExcelJS row.values is 1-indexed; index 0 unused.
    const cells = Array.isArray(values) ? values.slice(1) : [];
    const asText = cells.map((c) => {
      if (c == null) return "";
      if (typeof c === "object" && c !== null && "text" in c) {
        return neutralizeSpreadsheetFormula(String((c as { text: string }).text ?? ""));
      }
      if (c instanceof Date) return c.toISOString().slice(0, 10);
      return neutralizeSpreadsheetFormula(String(c));
    });

    if (rowNumber === 1) {
      headers = asText.map((h, i) => h.trim() || `column_${i + 1}`).slice(0, maxColumns);
      if (asText.length > maxColumns) {
        errors.push(`column_limit_${maxColumns}`);
        truncated = true;
      }
      return;
    }

    if (!headers.length) return;
    if (rows.length >= maxRows) {
      truncated = true;
      errors.push(`row_limit_${maxRows}`);
      return;
    }

    const record: Record<string, string> = {};
    for (let i = 0; i < headers.length; i++) {
      record[headers[i]!] = asText[i] ?? "";
    }
    // Skip fully empty rows
    if (Object.values(record).every((v) => !v.trim())) return;
    rows.push(record);
  });

  return { headers, rows, rowCount: rows.length, truncated, errors };
}
