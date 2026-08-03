import type {
  DatabaseEngine,
  DatabaseScorecard,
  DatabaseSignals,
  DatabaseValidationIssue,
  OrmChoice,
} from "./types";

export function validateDatabaseArchitecture(input: {
  database: DatabaseEngine;
  comparison: DatabaseScorecard[];
  signals: DatabaseSignals;
  orm: OrmChoice;
  indexCount: number;
  cache: string;
  search: string;
}): DatabaseValidationIssue[] {
  const issues: DatabaseValidationIssue[] = [];
  let i = 1;
  const push = (
    type: DatabaseValidationIssue["type"],
    severity: DatabaseValidationIssue["severity"],
    summary: string,
    refs: string[] = [],
  ) => {
    issues.push({
      id: `DAV-${String(i).padStart(3, "0")}`,
      type,
      severity,
      summary,
      refs,
    });
    i += 1;
  };

  const top = input.comparison[0]?.database;
  if (top && top !== input.database) {
    push(
      "wrong_database",
      "error",
      `Selected ${input.database} is not the top-scored database (${top})`,
      [input.database, top],
    );
  }

  if (
    input.signals.relationshipCount >= 10 &&
    (input.database === "DynamoDB" ||
      input.database === "ScyllaDB" ||
      input.database === "MongoDB")
  ) {
    push(
      "bad_schema_choice",
      "error",
      `${input.database} poorly fits a highly relational domain model (${input.signals.relationshipCount} relationships)`,
      [input.database],
    );
  }

  if (
    input.database === "SQLite" &&
    (input.signals.prefersMicroservices ||
      input.signals.nfrScalabilityCount > 0 ||
      input.signals.geoHint)
  ) {
    push(
      "scalability_bottleneck",
      "error",
      "SQLite cannot satisfy microservice/geo/scalability expectations",
      ["SQLite"],
    );
  }

  if (input.indexCount >= 7) {
    push(
      "over_indexing",
      "warning",
      "Index strategy lists many index families — risk of write amplification",
      [],
    );
  }

  if (
    input.signals.relationshipCount >= 5 &&
    input.indexCount < 3
  ) {
    push(
      "missing_indexes",
      "warning",
      "Relational density suggests stronger unique/composite index coverage",
      [],
    );
  }

  if (
    input.signals.nfrPerformanceCount >= 2 &&
    input.comparison.find((c) => c.database === input.database)!.criteria
      .performance < 80
  ) {
    push(
      "performance_risk",
      "warning",
      `${input.database} performance score is soft relative to performance NFRs`,
      [input.database],
    );
  }

  if (
    input.signals.nfrScalabilityCount >= 2 &&
    input.comparison.find((c) => c.database === input.database)!.criteria
      .horizontalScaling < 75
  ) {
    push(
      "scalability_bottleneck",
      "warning",
      `${input.database} horizontal scaling score is weak for stated scalability NFRs`,
      [input.database],
    );
  }

  if (
    (input.database === "CockroachDB" ||
      input.database === "ScyllaDB" ||
      input.database === "DynamoDB") &&
    input.signals.entityCount <= 5 &&
    !input.signals.prefersMicroservices
  ) {
    push(
      "storage_risk",
      "warning",
      `${input.database} operational cost may be excessive for a small modular domain`,
      [input.database],
    );
  }

  if (
    (input.orm === "Hibernate" &&
      input.signals.backendFramework !== "Spring Boot") ||
    (input.orm === "Entity Framework" &&
      input.signals.backendFramework !== "ASP.NET Core")
  ) {
    push(
      "bad_schema_choice",
      "warning",
      `ORM ${input.orm} is atypical for backend framework ${input.signals.backendFramework}`,
      [input.orm, input.signals.backendFramework],
    );
  }

  if (
    input.signals.searchRequirementCount > 0 &&
    input.search === "None"
  ) {
    push(
      "missing_indexes",
      "warning",
      "Search requirements exist but search layer is None",
      ["search"],
    );
  }

  return issues;
}
