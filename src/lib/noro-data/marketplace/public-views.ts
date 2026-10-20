import type { MarketplaceEvidence, MarketplaceImport } from "./types";

/** Never return private disk keys to clients. */
export function publicImportView(imp: MarketplaceImport) {
  return {
    id: imp.id,
    status: imp.status,
    originalFilename: imp.originalFilename,
    byteSize: imp.byteSize,
    estimatedRows: imp.estimatedRows,
    processedRows: imp.processedRows,
    errorMessage: imp.errorMessage,
    createdAt: imp.createdAt,
    updatedAt: imp.updatedAt,
  };
}

export function publicEvidenceView(row: MarketplaceEvidence) {
  return {
    id: row.id,
    label: row.label,
    originalFilename: row.originalFilename,
    mimeType: row.mimeType,
    byteSize: row.byteSize,
    createdAt: row.createdAt,
  };
}

/** Reject oversized uploads before buffering the whole body into memory. */
export function assertFileWithinLimit(file: { size: number }, maxBytes: number): void {
  if (Number.isFinite(file.size) && file.size > maxBytes) {
    throw Object.assign(new Error(`Max size is ${maxBytes} bytes.`), { code: "file_too_large" });
  }
}
