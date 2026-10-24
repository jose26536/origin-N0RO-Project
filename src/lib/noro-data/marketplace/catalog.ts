/**
 * Catalog filtering for published listings (server-side).
 */

import type { MarketplaceDataset, ProductListing, QualityReport } from "./types";

export type CatalogFilters = {
  q?: string;
  minPriceCents?: number | null;
  maxPriceCents?: number | null;
  qualityMin?: number | null;
  format?: "csv" | "json" | "api" | null;
  sellerAccountId?: string | null;
  category?: string | null;
  updatedAfter?: string | null;
};

export type CatalogListingRow = {
  id: string;
  title: string;
  description: string;
  ownerAccountId: string;
  proposedPriceCents: number | null;
  rowCount: number | null;
  qualityScore: number | null;
  category: string;
  formats: string[];
  publishedAt: string | null;
  updatedAt: string;
};

function inferCategory(dataset: MarketplaceDataset): string {
  const blob = `${dataset.title} ${dataset.description} ${dataset.coverageSummary}`.toLowerCase();
  if (/compan|b2b|firm|business/.test(blob)) return "companies";
  if (/people|contact|lead|person/.test(blob)) return "people";
  if (/geo|location|address|map/.test(blob)) return "geo";
  if (/financ|price|market/.test(blob)) return "finance";
  return "general";
}

export function toCatalogRow(
  dataset: MarketplaceDataset,
  quality: QualityReport | null,
  product: ProductListing | null,
): CatalogListingRow {
  const formats = product?.deliveryModes?.length
    ? product.deliveryModes.map((m) => (m === "csv_download" ? "csv" : m === "json_download" ? "json" : "api"))
    : ["csv", "json"];
  return {
    id: dataset.id,
    title: dataset.title,
    description: dataset.description,
    ownerAccountId: dataset.ownerAccountId,
    proposedPriceCents: product?.priceCents ?? dataset.proposedPriceCents,
    rowCount: dataset.rowCount,
    qualityScore: quality?.score ?? null,
    category: inferCategory(dataset),
    formats,
    publishedAt: dataset.publishedAt,
    updatedAt: dataset.updatedAt,
  };
}

export function filterCatalogListings(
  rows: CatalogListingRow[],
  filters: CatalogFilters,
): CatalogListingRow[] {
  const q = filters.q?.trim().toLowerCase();
  return rows.filter((row) => {
    if (row.proposedPriceCents == null && (filters.minPriceCents != null || filters.maxPriceCents != null)) {
      return false;
    }
    if (filters.minPriceCents != null && (row.proposedPriceCents ?? 0) < filters.minPriceCents) return false;
    if (filters.maxPriceCents != null && (row.proposedPriceCents ?? Infinity) > filters.maxPriceCents) {
      return false;
    }
    if (filters.qualityMin != null && (row.qualityScore ?? 0) < filters.qualityMin) return false;
    if (filters.format && !row.formats.includes(filters.format)) return false;
    if (filters.sellerAccountId && row.ownerAccountId !== filters.sellerAccountId) return false;
    if (filters.category && row.category !== filters.category.trim().toLowerCase()) return false;
    if (filters.updatedAfter) {
      const t = Date.parse(filters.updatedAfter);
      if (Number.isFinite(t) && Date.parse(row.updatedAt) < t) return false;
    }
    if (q) {
      const hay = `${row.title} ${row.description} ${row.category}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}
