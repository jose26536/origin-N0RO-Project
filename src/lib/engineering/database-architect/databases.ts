import type {
  DatabaseEngine,
  DatabaseScorecard,
  DatabaseSignals,
  DbCriterionKey,
} from "./types";

const BASE: Record<DatabaseEngine, Record<DbCriterionKey, number>> = {
  PostgreSQL: {
    acid: 95,
    transactions: 95,
    joins: 95,
    scalability: 78,
    horizontalScaling: 70,
    verticalScaling: 88,
    partitioning: 82,
    replication: 84,
    performance: 84,
    writeThroughput: 80,
    readThroughput: 84,
    storageCost: 78,
    cloudCompatibility: 92,
    backupStrategy: 90,
    recoveryStrategy: 88,
    analytics: 86,
    search: 80,
    geoDistribution: 68,
    developerExperience: 90,
    operationalComplexity: 78,
    enterpriseReadiness: 92,
  },
  MySQL: {
    acid: 88,
    transactions: 88,
    joins: 86,
    scalability: 76,
    horizontalScaling: 72,
    verticalScaling: 84,
    partitioning: 78,
    replication: 86,
    performance: 82,
    writeThroughput: 82,
    readThroughput: 84,
    storageCost: 82,
    cloudCompatibility: 90,
    backupStrategy: 86,
    recoveryStrategy: 84,
    analytics: 72,
    search: 70,
    geoDistribution: 66,
    developerExperience: 88,
    operationalComplexity: 80,
    enterpriseReadiness: 86,
  },
  MariaDB: {
    acid: 88,
    transactions: 88,
    joins: 86,
    scalability: 76,
    horizontalScaling: 74,
    verticalScaling: 84,
    partitioning: 80,
    replication: 86,
    performance: 82,
    writeThroughput: 82,
    readThroughput: 84,
    storageCost: 84,
    cloudCompatibility: 84,
    backupStrategy: 84,
    recoveryStrategy: 82,
    analytics: 74,
    search: 70,
    geoDistribution: 66,
    developerExperience: 84,
    operationalComplexity: 80,
    enterpriseReadiness: 82,
  },
  MongoDB: {
    acid: 72,
    transactions: 74,
    joins: 55,
    scalability: 88,
    horizontalScaling: 90,
    verticalScaling: 78,
    partitioning: 88,
    replication: 90,
    performance: 84,
    writeThroughput: 88,
    readThroughput: 86,
    storageCost: 76,
    cloudCompatibility: 92,
    backupStrategy: 84,
    recoveryStrategy: 82,
    analytics: 78,
    search: 82,
    geoDistribution: 84,
    developerExperience: 86,
    operationalComplexity: 76,
    enterpriseReadiness: 84,
  },
  CockroachDB: {
    acid: 94,
    transactions: 94,
    joins: 88,
    scalability: 92,
    horizontalScaling: 94,
    verticalScaling: 80,
    partitioning: 90,
    replication: 94,
    performance: 82,
    writeThroughput: 80,
    readThroughput: 84,
    storageCost: 70,
    cloudCompatibility: 90,
    backupStrategy: 86,
    recoveryStrategy: 90,
    analytics: 74,
    search: 68,
    geoDistribution: 96,
    developerExperience: 78,
    operationalComplexity: 68,
    enterpriseReadiness: 88,
  },
  DynamoDB: {
    acid: 70,
    transactions: 72,
    joins: 40,
    scalability: 96,
    horizontalScaling: 98,
    verticalScaling: 70,
    partitioning: 96,
    replication: 94,
    performance: 90,
    writeThroughput: 94,
    readThroughput: 92,
    storageCost: 72,
    cloudCompatibility: 98,
    backupStrategy: 88,
    recoveryStrategy: 86,
    analytics: 60,
    search: 55,
    geoDistribution: 92,
    developerExperience: 74,
    operationalComplexity: 72,
    enterpriseReadiness: 86,
  },
  ScyllaDB: {
    acid: 68,
    transactions: 65,
    joins: 35,
    scalability: 94,
    horizontalScaling: 96,
    verticalScaling: 78,
    partitioning: 94,
    replication: 92,
    performance: 94,
    writeThroughput: 96,
    readThroughput: 92,
    storageCost: 74,
    cloudCompatibility: 82,
    backupStrategy: 78,
    recoveryStrategy: 78,
    analytics: 62,
    search: 50,
    geoDistribution: 90,
    developerExperience: 66,
    operationalComplexity: 62,
    enterpriseReadiness: 78,
  },
  SQLite: {
    acid: 90,
    transactions: 88,
    joins: 84,
    scalability: 35,
    horizontalScaling: 20,
    verticalScaling: 55,
    partitioning: 25,
    replication: 30,
    performance: 78,
    writeThroughput: 60,
    readThroughput: 80,
    storageCost: 96,
    cloudCompatibility: 50,
    backupStrategy: 70,
    recoveryStrategy: 68,
    analytics: 55,
    search: 60,
    geoDistribution: 15,
    developerExperience: 94,
    operationalComplexity: 96,
    enterpriseReadiness: 40,
  },
};

const CRITERIA = Object.keys(BASE.PostgreSQL) as DbCriterionKey[];

export function scoreDatabases(signals: DatabaseSignals): DatabaseScorecard[] {
  const weights = weightsFor(signals);
  return (Object.keys(BASE) as DatabaseEngine[])
    .map((database) => {
      const criteria = { ...BASE[database] };
      applyAdjustments(database, criteria, signals);
      let weighted = 0;
      let sum = 0;
      for (const key of CRITERIA) {
        weighted += criteria[key] * weights[key];
        sum += weights[key];
      }
      return {
        database,
        total: clamp(Math.round(weighted / sum)),
        criteria,
        summary: `${database} ranked for ${topKeys(criteria).join(", ")} under ${signals.softwarePatterns.join(" + ") || "baseline"}`,
      };
    })
    .sort((a, b) => b.total - a.total || a.database.localeCompare(b.database));
}

function weightsFor(signals: DatabaseSignals): Record<DbCriterionKey, number> {
  const w: Record<DbCriterionKey, number> = {
    acid: 1,
    transactions: 1,
    joins: 1,
    scalability: 1,
    horizontalScaling: 1,
    verticalScaling: 0.8,
    partitioning: 0.8,
    replication: 0.8,
    performance: 1,
    writeThroughput: 0.9,
    readThroughput: 0.9,
    storageCost: 0.7,
    cloudCompatibility: 0.8,
    backupStrategy: 0.8,
    recoveryStrategy: 0.8,
    analytics: 0.7,
    search: 0.7,
    geoDistribution: 0.7,
    developerExperience: 0.9,
    operationalComplexity: 0.9,
    enterpriseReadiness: 0.9,
  };
  if (signals.relationshipCount >= 8 || signals.prefersCqrs === false) {
    w.joins += 0.6;
    w.acid += 0.4;
    w.transactions += 0.4;
  }
  if (signals.prefersMicroservices || signals.nfrScalabilityCount > 0) {
    w.horizontalScaling += 0.8;
    w.scalability += 0.6;
    w.replication += 0.4;
  }
  if (signals.geoHint) w.geoDistribution += 1;
  if (signals.nfrAnalyticsCount > 0) w.analytics += 0.8;
  if (signals.searchRequirementCount > 0) w.search += 0.8;
  if (signals.entityCount <= 6 && !signals.prefersMicroservices) {
    w.developerExperience += 0.5;
    w.operationalComplexity += 0.5;
    w.storageCost += 0.3;
  }
  if (signals.prefersEventSourcing) {
    w.writeThroughput += 0.5;
    w.scalability += 0.3;
  }
  return w;
}

function applyAdjustments(
  database: DatabaseEngine,
  criteria: Record<DbCriterionKey, number>,
  signals: DatabaseSignals,
) {
  if (signals.relationshipCount >= 10) {
    if (database === "MongoDB" || database === "DynamoDB" || database === "ScyllaDB") {
      bump(criteria, "joins", -10);
      bump(criteria, "acid", -4);
    }
    if (database === "PostgreSQL" || database === "CockroachDB") {
      bump(criteria, "joins", 6);
    }
  }
  if (signals.prefersMicroservices && signals.geoHint) {
    if (database === "CockroachDB" || database === "DynamoDB") bump(criteria, "geoDistribution", 8);
    if (database === "SQLite") bump(criteria, "scalability", -20);
  }
  if (signals.entityCount <= 5 && signals.boundedContextCount <= 2) {
    if (database === "SQLite") {
      bump(criteria, "developerExperience", 8);
      bump(criteria, "operationalComplexity", 6);
    }
    if (database === "DynamoDB" || database === "ScyllaDB" || database === "CockroachDB") {
      bump(criteria, "operationalComplexity", -8);
      bump(criteria, "developerExperience", -4);
    }
  }
  if (signals.nfrAnalyticsCount >= 1 && database === "PostgreSQL") {
    bump(criteria, "analytics", 6);
  }
  if (signals.backendFramework === "NestJS" || signals.backendFramework === "Express") {
    if (database === "PostgreSQL" || database === "MySQL") bump(criteria, "developerExperience", 3);
  }
  if (signals.backendFramework === "Spring Boot" && database === "PostgreSQL") {
    bump(criteria, "enterpriseReadiness", 3);
  }
  if (signals.backendFramework === "ASP.NET Core" && (database === "PostgreSQL" || database === "MySQL")) {
    bump(criteria, "developerExperience", 2);
  }
  if (signals.backendFramework === "Laravel" && (database === "MySQL" || database === "MariaDB" || database === "PostgreSQL")) {
    bump(criteria, "developerExperience", 4);
  }
}

function bump(c: Record<DbCriterionKey, number>, key: DbCriterionKey, d: number) {
  c[key] = clamp(c[key] + d);
}

function topKeys(c: Record<DbCriterionKey, number>): string[] {
  return (Object.entries(c) as [DbCriterionKey, number][])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k]) => k);
}

function clamp(n: number) {
  return Math.max(0, Math.min(100, Math.round(n)));
}
