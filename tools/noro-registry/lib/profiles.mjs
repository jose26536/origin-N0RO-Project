export const STATE_PROFILES = {
  ny: {
    code: "us_ny",
    jurisdiction: "NY",
    label: "NYS DOS Active Corporations (Open NY snapshot)",
    licenceId: "us-ny-open-ny",
    registrationAuthority: "New York Department of State",
    sourceUrlBase: "https://apps.dos.ny.gov/publicInquiry/",
    usageRestrictions:
      "OPEN-NY ToU permits lawful commercial reuse. Dataset overview: not for legal reliance (loans/litigation/incorporation); active entities only; monthly snapshot.",
    datasetTags: ["ny_dos_active_corporations", "open_ny"],
    downloadUrl: "https://data.ny.gov/api/views/n9v6-gdp6/rows.csv?accessType=DOWNLOAD",
  },
  fl: {
    code: "us_fl",
    jurisdiction: "FL",
    label: "Florida Sunbiz corporate bulk (quarterly snapshot)",
    licenceId: "us-fl-sunbiz-informational",
    registrationAuthority: "Florida Division of Corporations",
    sourceUrlBase: "https://search.sunbiz.org/Inquiry/CorporationSearch/SearchResults/EntityName/",
    usageRestrictions:
      "FL DOS free downloads for informational purposes, offered as-is. Not a certificate of status; current status may differ. Commercial API redistribution requires separate legal clearance.",
    datasetTags: ["fl_sunbiz_cordata", "sunbiz_quarterly"],
    /** Official public portal — credentials published by FL DOS; do not invent alternatives. */
    sftpHost: "sftp.floridados.gov",
    sftpPath: "doc/quarterly/cor/cordata.zip",
    sftpDocsUrl: "https://dos.fl.gov/sunbiz/other-services/data-downloads/quarterly-data/",
    layoutUrl: "https://dos.sunbiz.org/data-definitions/cor.html",
  },
};

export const SEC_PROFILE = {
  code: "us_sec",
  jurisdiction: "US",
  label: "SEC EDGAR company tickers",
  licenceId: "us-sec-edgar-public",
  usageRestrictions: "SEC EDGAR public data; fair-access User-Agent required for live download.",
  datasetTags: ["sec_company_tickers"],
  downloadUrl: "https://www.sec.gov/files/company_tickers.json",
};
