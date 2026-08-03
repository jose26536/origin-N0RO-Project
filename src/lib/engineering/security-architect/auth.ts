import type {
  AuthCriterion,
  AuthScorecard,
  AuthStrategyChoice,
  SecuritySignals,
} from "./types";

const BASE: Record<AuthStrategyChoice, Record<AuthCriterion, number>> = {
  JWT: {
    userExperience: 78,
    federationFit: 70,
    apiFit: 92,
    serviceToService: 72,
    statelessness: 94,
    revocationEase: 55,
    opsSimplicity: 82,
    complianceFit: 74,
    phishingResistance: 60,
    enterpriseReadiness: 78,
  },
  OAuth2: {
    userExperience: 84,
    federationFit: 92,
    apiFit: 88,
    serviceToService: 80,
    statelessness: 78,
    revocationEase: 78,
    opsSimplicity: 68,
    complianceFit: 86,
    phishingResistance: 72,
    enterpriseReadiness: 90,
  },
  "OpenID Connect": {
    userExperience: 88,
    federationFit: 96,
    apiFit: 84,
    serviceToService: 70,
    statelessness: 76,
    revocationEase: 80,
    opsSimplicity: 66,
    complianceFit: 90,
    phishingResistance: 78,
    enterpriseReadiness: 94,
  },
  "Magic Link": {
    userExperience: 92,
    federationFit: 40,
    apiFit: 58,
    serviceToService: 20,
    statelessness: 70,
    revocationEase: 72,
    opsSimplicity: 86,
    complianceFit: 62,
    phishingResistance: 48,
    enterpriseReadiness: 50,
  },
  "Session Authentication": {
    userExperience: 86,
    federationFit: 55,
    apiFit: 62,
    serviceToService: 35,
    statelessness: 40,
    revocationEase: 92,
    opsSimplicity: 80,
    complianceFit: 70,
    phishingResistance: 68,
    enterpriseReadiness: 72,
  },
  "API Keys": {
    userExperience: 50,
    federationFit: 30,
    apiFit: 86,
    serviceToService: 78,
    statelessness: 88,
    revocationEase: 84,
    opsSimplicity: 84,
    complianceFit: 58,
    phishingResistance: 55,
    enterpriseReadiness: 60,
  },
  "Machine-to-Machine Authentication": {
    userExperience: 30,
    federationFit: 70,
    apiFit: 90,
    serviceToService: 96,
    statelessness: 90,
    revocationEase: 76,
    opsSimplicity: 70,
    complianceFit: 80,
    phishingResistance: 70,
    enterpriseReadiness: 88,
  },
};

const KEYS = Object.keys(BASE.JWT) as AuthCriterion[];

export function scoreAuthStrategies(signals: SecuritySignals): AuthScorecard[] {
  const weights = weightsFor(signals);
  return (Object.keys(BASE) as AuthStrategyChoice[])
    .map((strategy) => {
      const criteria = { ...BASE[strategy] };
      adjust(strategy, criteria, signals);
      let weighted = 0;
      let sum = 0;
      for (const key of KEYS) {
        weighted += criteria[key] * weights[key];
        sum += weights[key];
      }
      let total = Math.round(weighted / sum);
      // Align gently with backend architect auth choices
      for (const backend of signals.backendAuthStrategies) {
        if (backend === "JWT" && strategy === "JWT") total += 4;
        if (backend === "OAuth" && strategy === "OAuth2") total += 5;
        if (backend === "Magic Link" && strategy === "Magic Link") total += 4;
        if (backend === "Session" && strategy === "Session Authentication")
          total += 4;
        if (backend === "API Keys" && strategy === "API Keys") total += 4;
        if (backend === "M2M" && strategy === "Machine-to-Machine Authentication")
          total += 5;
      }
      return {
        strategy,
        total: clamp(total),
        criteria,
        summary: `${strategy} ranked for ${top(criteria).join(", ")} given ${signals.softwarePatterns.join(" + ") || "baseline"}`,
      };
    })
    .sort((a, b) => b.total - a.total || a.strategy.localeCompare(b.strategy));
}

function weightsFor(s: SecuritySignals): Record<AuthCriterion, number> {
  const w: Record<AuthCriterion, number> = {
    userExperience: 1,
    federationFit: 0.8,
    apiFit: 1,
    serviceToService: 0.8,
    statelessness: 0.9,
    revocationEase: 0.9,
    opsSimplicity: 0.9,
    complianceFit: 0.9,
    phishingResistance: 0.7,
    enterpriseReadiness: 0.8,
  };
  if (s.authRequirementCount > 0) w.userExperience += 0.4;
  if (s.complianceHints.length > 0) w.complianceFit += 0.8;
  if (s.prefersMicroservices || s.m2mHint) w.serviceToService += 0.8;
  if (s.publicApiHint) w.apiFit += 0.5;
  if (s.entityCount <= 6) w.opsSimplicity += 0.4;
  if (s.organizationHint) w.enterpriseReadiness += 0.4;
  return w;
}

function adjust(
  strategy: AuthStrategyChoice,
  c: Record<AuthCriterion, number>,
  s: SecuritySignals,
) {
  if (s.m2mHint && strategy === "Machine-to-Machine Authentication") {
    bump(c, "serviceToService", 8);
    bump(c, "apiFit", 4);
  }
  if (s.complianceHints.includes("SOC2") || s.complianceHints.includes("ISO27001")) {
    if (strategy === "OpenID Connect" || strategy === "OAuth2") {
      bump(c, "complianceFit", 6);
      bump(c, "enterpriseReadiness", 4);
    }
  }
  if (s.entityCount <= 5 && strategy === "Magic Link") {
    bump(c, "opsSimplicity", 6);
    bump(c, "userExperience", 4);
  }
  if (s.prefersMicroservices && strategy === "Session Authentication") {
    bump(c, "statelessness", -10);
    bump(c, "opsSimplicity", -6);
  }
  if (s.publicApiHint && strategy === "API Keys") {
    bump(c, "apiFit", 5);
  }
  if (!s.authRequirementCount && strategy === "JWT") {
    bump(c, "opsSimplicity", -4);
  }
}

function bump(c: Record<AuthCriterion, number>, k: AuthCriterion, d: number) {
  c[k] = clamp(c[k] + d);
}

function top(c: Record<AuthCriterion, number>) {
  return (Object.entries(c) as [AuthCriterion, number][])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k]) => k);
}

function clamp(n: number) {
  return Math.max(0, Math.min(100, Math.round(n)));
}
