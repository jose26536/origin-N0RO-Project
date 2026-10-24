/**
 * Company Data product catalog.
 * Customer-facing brand/copy stays under N0RO; full provenance is internal-only
 * except legally required attribution/disclaimers on public projections.
 */

export type DatasetFieldAvailability =
  | "included"
  | "included_source_confirmed"
  | "not_in_source"
  | "paid_access_only";

/** Full provenance retained for internal use and legal attribution. Not marketing copy. */
export type DatasetInternalProvenance = {
  publisher: string;
  datasetName: string;
  datasetId: string;
  sourceUrl: string;
  sourceCode: string;
  licenceId: string;
  snapshotDate: string;
  updateFrequency: string;
  /** Exact attribution string for republishing / incorporation requirements. */
  requiredAttribution: string;
  termsSummary: string;
  termsReferences: { title: string; url: string }[];
};

export type CompanyDataDataset = {
  id: string;
  /** Stable aliases (including legacy ids) accepted by API lookup. */
  aliases: string[];
  slug: string;
  title: string;
  shortDescription: string;
  description: string;
  niche: string;
  /** Customer-safe geographic framing (no acquisition/source portal branding). */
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
  /** Internal query filters — not customer marketing. */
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
    /** False until source terms / redistribution requirements are confirmed. */
    redistributionRightsConfirmed: boolean;
    purchaseContactEmail: string;
    offerSummary: string;
    blockedReason: string;
  };
  /** Internal-only provenance (not copied wholesale into public marketing fields). */
  internalProvenance: DatasetInternalProvenance;
  /** Short public legal notice (attribution + non-ownership / non-verification). */
  publicLegalNotice: string;
};

export const NORO_CONTRACTOR_INTELLIGENCE_ID = "noro_contractor_intelligence" as const;

/** @deprecated Prefer NORO_CONTRACTOR_INTELLIGENCE_ID — kept for import compatibility. */
export const NYC_ACTIVE_HIC_DATASET_ID = NORO_CONTRACTOR_INTELLIGENCE_ID;

export const NORO_CONTRACTOR_INTELLIGENCE: CompanyDataDataset = {
  id: NORO_CONTRACTOR_INTELLIGENCE_ID,
  aliases: [
    "noro_contractor_intelligence",
    "noro-contractor-intelligence",
    // Legacy API ids (still resolve; not used in customer-facing labels)
    "nyc_active_home_improvement_contractor",
    "nyc-active-home-improvement-contractors",
  ],
  slug: "noro-contractor-intelligence",
  title: "N0RO Contractor Intelligence",
  shortDescription:
    "A curated directory of active home improvement contractors, with business identity, address, and available business phone data.",
  description:
    "A curated directory of active home improvement contractors, with business identity, address, and available business phone data. Records are packaged for search and API access. Phone values, when available, are source-attributed only — N0RO does not independently verify every record and does not claim ownership of the underlying source data.",
  niche: NORO_CONTRACTOR_INTELLIGENCE_ID,
  coverage: {
    asOf: "2026-10-19",
    geography: "Licensed home improvement contractors (curated active directory)",
    activeRecords: 13_385,
    withOrganizationPhone: 12_983,
    uniquePhones: 12_845,
    withEmail: 0,
    withWebsite: 0,
  },
  fields: [
    { name: "companyNumber", availability: "included", notes: "Stable business / license identifier" },
    { name: "legalName", availability: "included", notes: "Business name" },
    { name: "status", availability: "included", notes: "Active records in this product" },
    { name: "companyType", availability: "included", notes: "Home improvement contractor" },
    { name: "registeredAddress", availability: "included", notes: "Business address when available" },
    {
      name: "business_phone",
      availability: "paid_access_only",
      notes: "Available business phone when present; not independently verified by N0RO.",
    },
    { name: "email", availability: "not_in_source", notes: "Not available in this product" },
    { name: "website", availability: "not_in_source", notes: "Not available in this product" },
  ],
  limitations: [
    "N0RO does not independently verify every record.",
    "N0RO does not own the underlying source data; this product is a curated packaging layer.",
    "Business phones, when available, are source-attributed only — not dial-verified or TCPA consent.",
    "No email, website, or named decision-maker fields in this product.",
    "Buyer remains responsible for outreach compliance and suppression lists.",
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
    includedRecords: "Full curated active directory (~13.4k identity records; ~13.0k with business phone)",
    includes: [
      "API search and record retrieval",
      "Periodic refresh of the curated directory",
      "Provenance metadata on API rows where applicable",
      "Business phone delivery once paid access is enabled",
    ],
    excludes: [
      "Independent verification of every record",
      "Email / website enrichment",
      "Unlimited bulk dump outside API fair-use limits",
      "TCPA / consent warranties",
    ],
  },
  commercial: {
    listingReady: true,
    paidAccessEnabled: false,
    publicDistributionEnabled: false,
    liveCheckoutEnabled: false,
    redistributionRightsConfirmed: false,
    purchaseContactEmail: "contact@n0ro.com",
    offerSummary:
      "N0RO Contractor Intelligence — $299/month list price. Purchase disabled until source terms and redistribution requirements are confirmed.",
    blockedReason:
      "Purchase is disabled until applicable source terms and redistribution requirements are confirmed. Live payments remain off.",
  },
  internalProvenance: {
    publisher: "NYC Department of Consumer and Worker Protection (DCWP)",
    datasetName: "Legally Operating Businesses",
    datasetId: "w7w3-xahh",
    sourceUrl: "https://data.cityofnewyork.us/Business/Legally-Operating-Businesses/w7w3-xahh",
    sourceCode: "us_nyc_lob",
    licenceId: "us-nyc-open-data-tou",
    snapshotDate: "2026-10-19",
    updateFrequency: "Weekly (portal metadata)",
    requiredAttribution:
      "Includes data from NYC Department of Consumer and Worker Protection — Legally Operating Businesses (dataset w7w3-xahh). N0RO curates and packages this directory; underlying source data remains with the publishing agency.",
    termsSummary:
      "Published portal terms and Local Law 11 materials indicate public datasets are available without registration, license, or usage restrictions, and may require identification of source, version, and modifications when republished. Commercial redistribution for paid product use remains gated until requirements are confirmed. Data is provided AS IS without warranty by the City.",
    termsReferences: [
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
  publicLegalNotice:
    "N0RO Contractor Intelligence is a curated directory. N0RO does not independently verify every record and does not own the underlying source data. Snapshot 2026-10-19. Required attribution: includes data from NYC Department of Consumer and Worker Protection — Legally Operating Businesses (w7w3-xahh).",
};

export const COMPANY_DATA_DATASETS: readonly CompanyDataDataset[] = [NORO_CONTRACTOR_INTELLIGENCE];

export function listCompanyDataDatasets(): CompanyDataDataset[] {
  return COMPANY_DATA_DATASETS.map((d) => ({ ...d }));
}

export function getCompanyDataDataset(idOrSlug: string): CompanyDataDataset | null {
  const key = idOrSlug.trim().toLowerCase();
  if (!key) return null;
  const hit = COMPANY_DATA_DATASETS.find(
    (d) =>
      d.id.toLowerCase() === key ||
      d.slug.toLowerCase() === key ||
      d.niche.toLowerCase() === key ||
      d.aliases.some((a) => a.toLowerCase() === key),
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

/**
 * Public catalog projection for API/UI.
 * Omits internal acquisition fields; keeps snapshot date + required attribution/disclaimer.
 */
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
    coverage: {
      asOf: dataset.coverage.asOf,
      geography: dataset.coverage.geography,
      activeRecords: dataset.coverage.activeRecords,
      withOrganizationPhone: dataset.coverage.withOrganizationPhone,
      uniquePhones: dataset.coverage.uniquePhones,
      withEmail: dataset.coverage.withEmail,
      withWebsite: dataset.coverage.withWebsite,
    },
    fields: dataset.fields,
    limitations: dataset.limitations,
    pricing: dataset.pricing,
    legal: {
      snapshotDate: dataset.internalProvenance.snapshotDate,
      notice: dataset.publicLegalNotice,
      attribution: dataset.internalProvenance.requiredAttribution,
      independentlyVerified: false,
      ownsUnderlyingSourceData: false,
    },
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

/** Internal helper — full provenance for operators; not used in marketing UI. */
export function internalDatasetProvenance(dataset: CompanyDataDataset): DatasetInternalProvenance {
  return { ...dataset.internalProvenance };
}
