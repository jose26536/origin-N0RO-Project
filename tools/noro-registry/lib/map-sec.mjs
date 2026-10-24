import { normaliseName } from "./normalize.mjs";
import { SEC_PROFILE } from "./profiles.mjs";

/** One row per CIK — company_tickers.json lists share-class tickers separately. */
export function rowsFromSecTickers(data, snapshotDate) {
  const byCik = new Map();
  for (const v of Object.values(data)) {
    const cik = String(v.cik_str ?? "").padStart(10, "0");
    const ticker = String(v.ticker ?? "").trim().toUpperCase();
    const title = String(v.title ?? "").trim();
    if (!cik || !title) continue;
    const prev = byCik.get(cik);
    if (!prev) {
      byCik.set(cik, { cik, title, tickers: ticker ? [ticker] : [] });
    } else {
      if (ticker && !prev.tickers.includes(ticker)) prev.tickers.push(ticker);
      if (title.length > prev.title.length) prev.title = title;
    }
  }
  const out = [];
  const profile = SEC_PROFILE;
  for (const { cik, title, tickers } of byCik.values()) {
    out.push({
      id: `us_sec:${cik}`,
      jurisdiction: profile.jurisdiction,
      companyNumber: cik,
      legalName: title,
      nameNormalised: normaliseName(title),
      status: "Active",
      companyType: "EDGAR Issuer",
      incorporationDate: null,
      registeredAddress: JSON.stringify({ country: "US" }),
      facts: JSON.stringify({
        cik,
        tickers,
        usageRestrictions: profile.usageRestrictions,
        datasetDate: snapshotDate,
      }),
      flags: "{}",
      inConservative: true,
      source: profile.label,
      sourceUrl: `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik}`,
      licenceId: profile.licenceId,
      snapshotDate,
      datasetTags: profile.datasetTags,
      country: "US",
      sourceCode: profile.code,
      sourceRecordId: cik,
      recordStatus: "active",
    });
  }
  return out;
}
