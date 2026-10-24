import path from "node:path";

export type AllowedKind = "csv" | "json" | "xlsx" | "pdf" | "txt";

const KIND_BY_EXT: Record<string, AllowedKind> = {
  ".csv": "csv",
  ".json": "json",
  ".xlsx": "xlsx",
  ".pdf": "pdf",
  ".txt": "txt",
};

const MIME_ALLOW: Record<AllowedKind, string[]> = {
  csv: ["text/csv", "application/csv", "text/plain", "application/octet-stream"],
  json: ["application/json", "text/json", "text/plain", "application/octet-stream"],
  xlsx: [
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/octet-stream",
  ],
  pdf: ["application/pdf", "application/octet-stream"],
  txt: ["text/plain", "application/octet-stream"],
};

export function sanitizeFilename(name: string): string {
  const base = path.basename(name || "upload.bin").replace(/[^\w.\- ()[\]]+/g, "_");
  return base.slice(0, 180) || "upload.bin";
}

export function detectKind(filename: string): AllowedKind | null {
  const ext = path.extname(filename).toLowerCase();
  return KIND_BY_EXT[ext] ?? null;
}

export function validateUploadMeta(input: {
  filename: string;
  mimeType: string;
  byteSize: number;
  maxBytes: number;
  allowed: AllowedKind[];
}): { ok: true; kind: AllowedKind; filename: string } | { ok: false; code: string; message: string } {
  const filename = sanitizeFilename(input.filename);
  const kind = detectKind(filename);
  if (!kind || !input.allowed.includes(kind)) {
    return { ok: false, code: "unsupported_format", message: `Supported: ${input.allowed.join(", ")}` };
  }
  if (!Number.isFinite(input.byteSize) || input.byteSize <= 0) {
    return { ok: false, code: "empty_file", message: "File is empty." };
  }
  if (input.byteSize > input.maxBytes) {
    return { ok: false, code: "file_too_large", message: `Max size is ${input.maxBytes} bytes.` };
  }
  const mime = (input.mimeType || "").toLowerCase().split(";")[0]!.trim();
  if (mime && !MIME_ALLOW[kind].includes(mime)) {
    return { ok: false, code: "mime_mismatch", message: `Unexpected MIME type for ${kind}.` };
  }
  return { ok: true, kind, filename };
}

/** Magic-byte checks for common types. Returns false if clearly mismatched. */
export function signatureLooksValid(kind: AllowedKind, buf: Buffer): boolean {
  if (buf.length < 4) return false;
  if (kind === "pdf") return buf.subarray(0, 5).toString("utf8") === "%PDF-";
  if (kind === "xlsx") return buf[0] === 0x50 && buf[1] === 0x4b; // ZIP/OOXML
  if (kind === "json") {
    const start = buf.subarray(0, 64).toString("utf8").trimStart()[0];
    return start === "{" || start === "[";
  }
  if (kind === "csv" || kind === "txt") {
    // Reject ZIP/PDF/ELF pretending to be CSV
    if (buf[0] === 0x50 && buf[1] === 0x4b) return false;
    if (buf.subarray(0, 5).toString("utf8") === "%PDF-") return false;
    if (buf[0] === 0x7f && buf.subarray(1, 4).toString("utf8") === "ELF") return false;
    return true;
  }
  return true;
}

/** Neutralize spreadsheet formula injection when re-exporting cell text. */
export function neutralizeSpreadsheetFormula(value: string): string {
  if (/^[=+\-@\t\r]/.test(value)) return `'${value}`;
  return value;
}
