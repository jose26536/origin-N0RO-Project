/**
 * Commercial pricing for Company Data API + niche products.
 * Live Stripe checkout stays off until explicit operator approval.
 */
export const COMPANY_DATA_PRICING_DRAFT = {
  headline: "How much are you currently spending on contact data?",
  supporting:
    "Compare your current contact-data spend with a company-data API built for registry search and niche commercial datasets. Enterprise API access starts at $599/month. Niche products such as NYC Active Home Improvement Contractors are listed separately.",
  spendOptionsUsd: [250, 500, 1500] as const,
  enterprise: {
    fromMonthlyUsd: 599,
    label: "Enterprise API access — from $599/month",
    contactEmail: "contact@n0ro.com",
    note: "Starting price for a tailored agreement. Not unlimited access.",
  },
  tiers: [
    {
      id: "starter",
      monthlyUsd: 250,
      credits: 25_000,
      ratePerMinute: 60,
      summary: "Registry search + profile with provenance",
    },
    {
      id: "growth",
      monthlyUsd: 500,
      credits: 75_000,
      ratePerMinute: 120,
      summary: "Higher volume registry lookups",
    },
    {
      id: "scale",
      monthlyUsd: 1500,
      credits: 300_000,
      ratePerMinute: 300,
      summary: "Scale tier with fair-use anti-enumeration",
    },
  ],
  inclusions: [
    "US legal-entity registry search in the local Company Data corpus",
    "Niche dataset: NYC Active Home Improvement Contractors (listing + API search)",
    "Source URL, attribution, and snapshot metadata on every row",
    "Revocable API keys via the existing N0RO console",
  ],
  exclusions: [
    "Live checkout is off until operator approval",
    "Organization phones are not publicly distributed; paid delivery enables after launch approval",
    "No SMTP/deliverability verification",
    "No unlimited full-database download",
  ],
  /** Global live Stripe for Company Data — false until operator approval. */
  livePayments: false,
  nicheListings: [
    {
      datasetId: "nyc_active_home_improvement_contractor",
      title: "NYC Active Home Improvement Contractors",
      status: "ready_for_launch_checkout_disabled" as const,
      purchaseAvailable: false,
      monthlyUsd: 299,
      currency: "USD" as const,
      offer:
        "$299/month for Active NYC HIC niche API access (~13.4k records; org phones after paid delivery enablement).",
      contactEmail: "contact@n0ro.com",
    },
  ],
} as const;
