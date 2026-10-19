/**
 * Public Company Data product catalog (customer-facing metadata only).
 * Internal acquisition / cleaning tooling is not part of this module.
 */

export type DatasetFieldAvailability =
  | "included"
  | "included_source_confirmed"
  | "not_in_source"
  | "paid_access_only";

export type CompanyDataDataset = {
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  description: string;
  niche: string;
  source: {
    publisher: string;
    datasetName: string;
    datasetId: string;
    sourceUrl: string;
    updateFrequency: string;
    attribution: string;
  };
  sourceTerms: {
    /** Published Open Data / Local Law review — not a substitute for operator launch approval. */
    commercialUsePermitted: boolean;
    status: "permitted_with_attribution";
    summary: string;
    attributionRequired: boolean;
    warranty: string;
    reviewedAt: string;
    references: { title: string; url: string }[];
  };
  coverage: {
    asOf: string;
    geography: string;
    activeRecords: number;
    withOrganizationPhone: number;
    uniquePhones: number;
    withEmail: number;
    withWebsite: number;
  };
  fields: {
    name: string;
    availability: DatasetFieldAvailability;
    notes: string;
  }[];
  limitations: string[];
  filters: {
    sourceCode: string;
    status: string;
    companyType: string;
  };
  pricing: {
    currency: "USD";
    model: "monthly_subscription";
    monthlyUsd: number;
    includedRecords: string;
    includes: string[];
    excludes: string[];
  };
  commercial: {
    listingReady: boolean;
    paidAccessEnabled: boolean;
    publicDistributionEnabled: boolean;
    liveCheckoutEnabled: boolean;
    redistributionRightsConfirmed: boolean;
    purchaseContactEmail: string;
    offerSummary: string;
    blockedReason: string;
  };
};

export const NYC_ACTIVE_HIC_DATASET_ID = "nyc_active_home_improvement_contractor" as const;

export const NYC_ACTIVE_HIC_DATASET: CompanyDataDataset = {
  id: NYC_ACTIVE_HIC_DATASET_ID,
  slug: "nyc-active-home-improvement-contractors",
  title: "NYC Active Home Improvement Contractors",
  shortDescription:
    "Active NYC-licensed Home Improvement Contractors with organization phone numbers as published by NYC DCWP — searchable via the N0RO Company Data API.",
  description:
    "A cleaned commercial niche product: Active Home Improvement Contractor licenses from NYC Department of Consumer and Worker Protection (DCWP) Legally Operating Businesses. Each record includes license identity, address, and organization phone when present in the official public dataset. Phones are source-confirmed only — not independently verified and not TCPA consent.",
  niche: NYC_ACTIVE_HIC_DATASET_ID,
  source: {
    publisher: "NYC Department of Consumer and Worker Protection (DCWP)",
    datasetName: "Legally Operating Businesses",
    datasetId: "w7w3-xahh",
    sourceUrl: "https://data.cityofnewyork.us/Business/Legally-Operating-Businesses/w7w3-xahh",
    updateFrequency: "Weekly (portal metadata)",
    attribution:
      "Data: NYC DCWP Legally Operating Businesses (w7w3-xahh), via NYC Open Data. N0RO provides filtering, packaging, and API access.",
  },
  sourceTerms: {
    commercialUsePermitted: true,
    status: "permitted_with_attribution",
    summary:
      "NYC Local Law 11 of 2012 (§ 23-502 d) and the NYC Open Data Technical Standards Manual require public datasets to be available without registration, license, or usage restrictions. Third parties may be required to identify source, version, and modifications when republishing or incorporating the data into an application. City data is provided AS IS without warranty.",
    attributionRequired: true,
    warranty: "AS IS / AS AVAILABLE — City does not warrant completeness, accuracy, or fitness for a particular purpose.",
    reviewedAt: "2026-10-19",
    references: [
      {
        title: "NYC Open Data Technical Standards Manual — Public Policies",
        url: "https://cityofnewyork.github.io/opendatatsm/publicpolicies.html",
      },
      {
        title: "NYC Open Data Terms of Use",
        url: "https://data.cityofnewyork.us/stories/s/Terms-of-Use/k9k7-3cje/",
      },
      {
        title: "Legally Operating Businesses dataset",
        url: "https://data.cityofnewyork.us/Business/Legally-Operating-Businesses/w7w3-xahh",
      },
    ],
  },
  coverage: {
    asOf: "2026-10-19",
    geography: "NYC licensees (some addresses Outside NYC)",
    activeRecords: 13_385,
    withOrganizationPhone: 12_983,
    uniquePhones: 12_845,
    withEmail: 0,
    withWebsite: 0,
  },
  fields: [
    { name: "companyNumber", availability: "included", notes: "NYC license id (N0RO-prefixed)" },
    { name: "legalName", availability: "included", notes: "Business name on license" },
    { name: "status", availability: "included", notes: "Active for this product" },
    { name: "companyType", availability: "included", notes: "Home Improvement Contractor" },
    { name: "registeredAddress", availability: "included", notes: "Street, city, postcode, borough when present" },
    {
      name: "business_phone",
      availability: "paid_access_only",
      notes: "Organization phone from the public dataset; delivered only after paid access is enabled by operator.",
    },
    { name: "email", availability: "not_in_source", notes: "Not available in this niche" },
    { name: "website", availability: "not_in_source", notes: "Not available in this niche" },
  ],
  limitations: [
    "Organization phones are source-confirmed from the public dataset only — not dial-verified or TCPA consent.",
    "No email, website, or named decision-maker fields.",
    "Coverage is Active NYC Home Improvement Contractor licenses — not unlicensed operators or national contractors.",
    "Buyer remains responsible for calling/SMS compliance and suppression lists.",
  ],
  filters: {
    sourceCode: "us_nyc_lob",
    status: "Active",
    companyType: "Home Improvement Contractor",
  },
  pricing: {
    currency: "USD",
    model: "monthly_subscription",
    monthlyUsd: 299,
    includedRecords: "Full Active HIC niche (~13.4k identity records; ~13.0k with organization phone)",
    includes: [
      "API search and record retrieval for this niche",
      "Monthly refresh from the official public source",
      "Source attribution and snapshot metadata on every row",
      "Organization phone delivery once paid access is enabled",
    ],
    excludes: [
      "Independent phone verification",
      "Email / website enrichment",
      "Unlimited bulk dump outside API fair-use limits",
      "TCPA / consent warranties",
    ],
  },
  commercial: {
    listingReady: true,
    paidAccessEnabled: true,
    publicDistributionEnabled: false,
    liveCheckoutEnabled: false,
    redistributionRightsConfirmed: true,
    purchaseContactEmail: "contact@n0ro.com",
    offerSummary:
      "NYC Active Home Improvement Contractors — $299/month draft list price. Live checkout remains off until operator approval.",
    blockedReason:
      "Product is launch-ready. Live Stripe checkout is disabled until explicit operator approval (livePayments + liveCheckout).",
  },
};

export const COMPANY_DATA_DATASETS: readonly CompanyDataDataset[] = [NYC_ACTIVE_HIC_DATASET];

export function listCompanyDataDatasets(): CompanyDataDataset[] {
  return COMPANY_DATA_DATASETS.map((d) => ({ ...d }));
}

export function getCompanyDataDataset(idOrSlug: string): CompanyDataDataset | null {
  const key = idOrSlug.trim().toLowerCase();
  if (!key) return null;
  const hit = COMPANY_DATA_DATASETS.find(
    (d) => d.id.toLowerCase() === key || d.slug.toLowerCase() === key || d.niche.toLowerCase() === key,
  );
  return hit ? { ...hit } : null;
}

export function datasetAllowsPhoneValues(dataset: CompanyDataDataset): boolean {
  return (
    dataset.commercial.redistributionRightsConfirmed &&
    dataset.commercial.paidAccessEnabled &&
    dataset.commercial.publicDistributionEnabled
  );
}

export function datasetPurchaseAllowed(dataset: CompanyDataDataset, livePaymentsGlobal: boolean): boolean {
  return (
    dataset.commercial.listingReady &&
    dataset.commercial.redistributionRightsConfirmed &&
    dataset.commercial.paidAccessEnabled &&
    dataset.commercial.liveCheckoutEnabled &&
    livePaymentsGlobal
  );
}

/** Public-safe catalog projection (no phone values, no credentials, no internal process notes). */
export function publicDatasetCatalogEntry(
  dataset: CompanyDataDataset,
  livePaymentsGlobal = false,
) {
  const purchaseAvailable = datasetPurchaseAllowed(dataset, livePaymentsGlobal);
  return {
    id: dataset.id,
    slug: dataset.slug,
    title: dataset.title,
    shortDescription: dataset.shortDescription,
    description: dataset.description,
    niche: dataset.niche,
    source: dataset.source,
    sourceTerms: {
      commercialUsePermitted: dataset.sourceTerms.commercialUsePermitted,
      status: dataset.sourceTerms.status,
      summary: dataset.sourceTerms.summary,
      attributionRequired: dataset.sourceTerms.attributionRequired,
      warranty: dataset.sourceTerms.warranty,
      reviewedAt: dataset.sourceTerms.reviewedAt,
      references: dataset.sourceTerms.references,
    },
    coverage: dataset.coverage,
    fields: dataset.fields,
    limitations: dataset.limitations,
    filters: dataset.filters,
    pricing: dataset.pricing,
    commercial: {
      listingReady: dataset.commercial.listingReady,
      paidAccessEnabled: dataset.commercial.paidAccessEnabled,
      publicDistributionEnabled: dataset.commercial.publicDistributionEnabled,
      liveCheckoutEnabled: dataset.commercial.liveCheckoutEnabled,
      redistributionRightsConfirmed: dataset.commercial.redistributionRightsConfirmed,
      purchaseAvailable,
      purchaseContactEmail: dataset.commercial.purchaseContactEmail,
      offerSummary: dataset.commercial.offerSummary,
      blockedReason: dataset.commercial.blockedReason,
      livePaymentsGlobal,
    },
  };
}
