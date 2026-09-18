import type { CanonicalCompany, CompanyClassification } from "../types";

export const CLASSIFICATION_VERSION = "noro-class/rules/2026-09-18";

const GEO: Record<string, string> = {
  US: "United States",
  GB: "United Kingdom",
  FR: "France",
  DE: "Germany",
  MA: "Morocco",
  CA: "Canada",
  JP: "Japan",
  CN: "China",
  IN: "India",
  AU: "Australia",
  NL: "Netherlands",
  SE: "Sweden",
  CH: "Switzerland",
  IL: "Israel",
  AE: "United Arab Emirates",
  SA: "Saudi Arabia",
  EG: "Egypt",
  BR: "Brazil",
  KR: "South Korea",
  SG: "Singapore",
};

function blob(company: CanonicalCompany): string {
  return `${company.name} ${company.legalName ?? ""} ${company.industry ?? ""} ${company.description ?? ""} ${company.companyClass}`.toLowerCase();
}

export function classifyCompany(company: CanonicalCompany): CompanyClassification {
  const text = blob(company);
  const evidence: string[] = [];
  let industry: string | null = null;
  let subindustry: string | null = null;
  let businessModel: string | null = null;
  let customerType: string | null = null;
  let technology: string | null = null;
  let productCategory: string | null = null;
  let companyStage: string | null = null;
  const topics: string[] = [];
  let confidence = 0.55;

  if (company.companyClass === "public_issuer") {
    industry = "Capital Markets";
    subindustry = "Public Issuer";
    companyStage = "public";
    customerType = "B2B";
    evidence.push("sec_public_issuer");
    confidence = 0.86;
    topics.push("Public Markets");
  } else if (company.companyClass === "research_institution") {
    industry = "Education";
    subindustry = "Research Institution";
    customerType = "Institution";
    companyStage = "institution";
    evidence.push("openalex_institution");
    confidence = 0.84;
    topics.push("Research");
  }

  if (/\b(ai|artificial intelligence|machine learning|llm)\b/.test(text)) {
    subindustry = subindustry ?? "AI Infrastructure";
    technology = "AI";
    productCategory = productCategory ?? "Developer Tools";
    topics.push("AI");
    evidence.push("keyword:ai");
    confidence = Math.max(confidence, 0.72);
  }
  if (company.identifiers.sic) {
    const sic = company.identifiers.sic;
    evidence.push(`sic:${sic}`);
    if (/^737[0-4]/.test(sic)) {
      industry = "Software";
      subindustry = subindustry && subindustry !== "Public Issuer" ? subindustry : "Software";
      topics.push("Software");
      evidence.push("sic:software");
      confidence = Math.max(confidence, 0.82);
    }
    if (company.identifiers.sicDescription) {
      evidence.push(`sicDescription:${company.identifiers.sicDescription}`);
    }
  }
  if (/\b(saas|software|platform|api|developer)\b/.test(text)) {
    industry = industry ?? "Software";
    businessModel = businessModel ?? "SaaS";
    customerType = customerType ?? "B2B";
    topics.push("Software");
    evidence.push("keyword:software");
  }
  if (/\b(bank|fintech|payment|capital|finance)\b/.test(text)) {
    industry = industry && industry !== "Education" ? industry : industry ?? "Financial Services";
    if (company.companyClass !== "public_issuer") industry = industry ?? "Financial Services";
    subindustry = subindustry ?? "Fintech";
    topics.push("Fintech");
    evidence.push("keyword:finance");
  }
  if (/\b(ecommerce|e-commerce|retail|shop)\b/.test(text)) {
    industry = industry ?? "Retail";
    subindustry = subindustry ?? "Ecommerce";
    topics.push("Ecommerce");
    evidence.push("keyword:ecommerce");
  }
  if (/\b(health|pharma|bio|hospital)\b/.test(text)) {
    industry = industry ?? "Healthcare";
    topics.push("Health");
    evidence.push("keyword:health");
  }
  if (/\b(energy|oil|gas|solar)\b/.test(text)) {
    industry = industry ?? "Energy";
    topics.push("Energy");
    evidence.push("keyword:energy");
  }
  if (company.companyClass === "private_company") {
    companyStage = companyStage ?? "private";
    evidence.push("private_company_evidence");
  }
  if (company.industry && company.industry !== "public_issuer" && company.industry !== "research_institution") {
    evidence.push(`source_industry:${company.industry}`);
  }

  const geography = company.country ? GEO[company.country] ?? company.country : null;
  if (geography) evidence.push(`country:${company.country}`);

  return {
    industry,
    subindustry,
    businessModel,
    customerType,
    technology,
    productCategory,
    geography,
    companyStage,
    topics: [...new Set(topics)],
    confidence: Math.min(0.95, confidence),
    evidence,
    version: CLASSIFICATION_VERSION,
  };
}

export function applyClassification(company: CanonicalCompany): CompanyClassification {
  const row = classifyCompany(company);
  company.classification = row;
  company.topics = row.topics;
  if (row.industry && !company.industry) company.industry = row.industry;
  return row;
}
