import type {
  CacheChoice,
  DatabaseEngine,
  DatabaseSignals,
  OrmChoice,
  SearchChoice,
  Slice,
} from "./types";

export function recommendOrm(
  signals: DatabaseSignals,
  database: DatabaseEngine,
): Slice & { choice: OrmChoice } {
  let choice: OrmChoice = "Prisma";
  let rationale =
    "Prisma balances typed models and migrations for mainstream Node backends";
  const alternatives: string[] = ["Drizzle", "TypeORM", "Raw SQL"];

  if (
    signals.backendFramework === "Spring Boot"
  ) {
    choice = "Hibernate";
    rationale =
      "Spring Boot backends typically pair with Hibernate/JPA for enterprise mapping";
    alternatives.splice(0, alternatives.length, "Raw SQL", "Prisma");
  } else if (signals.backendFramework === "ASP.NET Core") {
    choice = "Entity Framework";
    rationale =
      "ASP.NET Core delivery aligns with Entity Framework for relational mapping";
    alternatives.splice(0, alternatives.length, "Raw SQL", "Dapper-style Raw SQL");
  } else if (signals.backendFramework === "Go Fiber") {
    choice = "Raw SQL";
    rationale =
      "Go services often prefer explicit SQL or lightweight query builders over heavy ORMs";
    alternatives.splice(0, alternatives.length, "Prisma", "Drizzle");
  } else if (
    database === "DynamoDB" ||
    database === "ScyllaDB" ||
    database === "MongoDB"
  ) {
    choice = "Raw SQL";
    // For document/KV - Raw SQL label is misleading; use as "native drivers / raw access"
    rationale =
      "Document/KV engines fit native drivers or thin data-access layers better than relational ORMs";
    alternatives.splice(0, alternatives.length, "Prisma", "TypeORM");
  } else if (signals.prefersCqrs || signals.relationshipCount >= 12) {
    choice = "Drizzle";
    rationale =
      "CQRS/read-model heavy domains benefit from SQL-first Drizzle control without full ORM magic";
    alternatives.splice(0, alternatives.length, "Prisma", "Raw SQL");
  } else if (signals.backendFramework === "Laravel") {
    choice = "Raw SQL";
    rationale =
      "Laravel’s Eloquent is the natural data layer; treat ORM choice as framework-native access rather than a second ORM";
    alternatives.splice(0, alternatives.length, "Prisma", "Drizzle");
  }

  return {
    choice,
    primary: choice,
    alternatives,
    rationale,
  };
}

export function recommendCache(signals: DatabaseSignals): Slice & {
  choice: CacheChoice;
} {
  if (
    signals.nfrPerformanceCount === 0 &&
    signals.queryCount < 4 &&
    !signals.prefersMicroservices
  ) {
    return {
      choice: "No Cache",
      primary: "No Cache",
      alternatives: ["Redis", "Hybrid"],
      rationale: "No performance NFRs and modest query surface — defer cache complexity",
    };
  }
  if (signals.prefersMicroservices || signals.nfrScalabilityCount > 0) {
    return {
      choice: "Hybrid",
      primary: "Hybrid",
      alternatives: ["Redis", "Valkey"],
      rationale:
        "Distributed contexts need shared cache plus selective local buffering",
    };
  }
  return {
    choice: "Redis",
    primary: "Redis",
    alternatives: ["Valkey", "Memcached", "No Cache"],
    rationale: "Read/query pressure warrants a general-purpose cache beside the primary store",
  };
}

export function recommendSearch(
  signals: DatabaseSignals,
  database: DatabaseEngine,
): Slice & { choice: SearchChoice } {
  if (signals.searchRequirementCount === 0) {
    return {
      choice: "None",
      primary: "None",
      alternatives: ["PostgreSQL Full Text", "Meilisearch"],
      rationale: "No search-oriented requirements detected",
    };
  }
  if (database === "PostgreSQL" && signals.searchRequirementCount <= 2) {
    return {
      choice: "PostgreSQL Full Text",
      primary: "PostgreSQL Full Text",
      alternatives: ["Meilisearch", "OpenSearch"],
      rationale: "Light search needs can stay in PostgreSQL full-text before adding a search cluster",
    };
  }
  if (signals.searchRequirementCount >= 4 || signals.nfrAnalyticsCount > 0) {
    return {
      choice: "OpenSearch",
      primary: "OpenSearch",
      alternatives: ["Elasticsearch", "Meilisearch"],
      rationale: "Broader search/analytics demand justifies a dedicated search engine",
    };
  }
  return {
    choice: "Meilisearch",
    primary: "Meilisearch",
    alternatives: ["PostgreSQL Full Text", "OpenSearch"],
    rationale: "Product search UX fits Meilisearch without heavy ops overhead",
  };
}

export function recommendDataStrategy(signals: DatabaseSignals): Slice & {
  tactics: string[];
} {
  const tactics = ["Normalization", "Soft Delete", "Versioning"];
  if (signals.prefersCqrs) {
    tactics.push("Read Models", "CQRS Read DB");
  }
  if (signals.prefersEventSourcing) {
    tactics.push("Event Store");
  }
  if (signals.queryCount >= 6 && signals.nfrPerformanceCount > 0) {
    tactics.push("Materialized Views", "Denormalization");
  }
  tactics.push("Archive Strategy");
  return {
    primary: tactics.slice(0, 4).join(" + "),
    tactics: [...new Set(tactics)],
    alternatives: ["Denormalization", "Materialized Views", "Event Store"],
    rationale: signals.prefersCqrs
      ? "CQRS software decision implies separated write normalization and dedicated read models"
      : "Start normalized; denormalize only where query/NFR evidence appears",
  };
}

export function recommendIndexes(signals: DatabaseSignals): Slice & {
  indexes: string[];
} {
  const indexes = ["Primary Keys", "Unique Keys", "Composite Indexes"];
  if (signals.searchRequirementCount > 0) indexes.push("GIN");
  if (signals.entityCount >= 15 || signals.nfrAnalyticsCount > 0) {
    indexes.push("BRIN", "Partial Indexes");
  }
  if (signals.prefersCqrs || signals.queryCount >= 5) {
    indexes.push("Covering Indexes");
  }
  return {
    primary: indexes.slice(0, 4).join(", "),
    indexes: [...new Set(indexes)],
    alternatives: ["Partial Indexes", "Covering Indexes", "BRIN"],
    rationale:
      "Index types follow entity relationships, search needs, and read-model pressure — not blanket indexing",
  };
}

export function recommendStorageStrategy(signals: DatabaseSignals): Slice {
  return {
    primary: signals.prefersMicroservices
      ? "Per-context storage boundaries with shared backup policy"
      : "Single primary store with modular schemas by bounded context",
    alternatives: [
      "Shared database with schema namespaces",
      "Database-per-context",
    ],
    rationale: signals.prefersMicroservices
      ? "Microservice software architecture prefers storage isolation per context"
      : "Modular monolith keeps one engine with clear schema module boundaries",
  };
}

export function recommendMigrationStrategy(
  database: DatabaseEngine,
  orm: OrmChoice,
): Slice {
  return {
    primary: `${orm} migration workflow against ${database} with expand/contract releases`,
    alternatives: [
      "Expand/contract without ORM migrations",
      "Blue/green schema cutovers",
    ],
    rationale:
      "Prefer additive expand steps, dual-write where needed, then contract — never big-bang drops",
  };
}
