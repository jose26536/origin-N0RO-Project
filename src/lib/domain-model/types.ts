export type PackageStatus = "draft" | "approved" | "archived";

export type RelationshipType =
  | "one_to_one"
  | "one_to_many"
  | "many_to_many"
  | "composition"
  | "aggregation"
  | "inheritance";

export type DomainField = {
  name: string;
  type: string;
  required: boolean;
  notes?: string;
};

export type DomainEntity = {
  id: string;
  name: string;
  description: string;
  purpose: string;
  owner: string;
  kind: "entity" | "aggregate_root" | "value_object" | "enum";
  fields: DomainField[];
  validationRules: string[];
  relationshipIds: string[];
  businessRuleIds: string[];
  lifecycle: string[];
  relatedRequirements: string[];
  relatedUseCases: string[];
  boundedContextId: string;
};

export type DomainRelationship = {
  id: string;
  type: RelationshipType;
  fromEntityId: string;
  toEntityId: string;
  label: string;
  relatedRequirements: string[];
  relatedUseCases: string[];
};

export type DomainBusinessRule = {
  id: string;
  statement: string;
  relatedRequirements: string[];
  relatedUseCases: string[];
  relatedEntityIds: string[];
};

export type DomainEvent = {
  id: string;
  name: string;
  description: string;
  relatedRequirements: string[];
  relatedUseCases: string[];
  relatedEntityIds: string[];
};

export type DomainCommand = {
  id: string;
  name: string;
  description: string;
  relatedRequirements: string[];
  relatedUseCases: string[];
  relatedEntityIds: string[];
};

export type DomainQuery = {
  id: string;
  name: string;
  description: string;
  readModel: string;
  relatedRequirements: string[];
  relatedUseCases: string[];
  relatedEntityIds: string[];
};

export type BoundedContext = {
  id: string;
  name: string;
  description: string;
  entityIds: string[];
  useCaseIds: string[];
};

export type ContextMapLink = {
  id: string;
  fromContextId: string;
  toContextId: string;
  via: "event" | "command" | "query";
  artifactId: string;
  label: string;
};

export type DomainModule = {
  id: string;
  name: string;
  boundedContextId: string;
  entityIds: string[];
};

export type DomainValidationIssue = {
  id: string;
  type:
    | "duplicate_entity"
    | "missing_entity"
    | "circular_dependency"
    | "invalid_relationship"
    | "unused_entity"
    | "missing_business_rule";
  severity: "warning" | "error";
  entityIds: string[];
  summary: string;
};

export type DomainCoverage = {
  requirementsWithEntities: string[];
  requirementsWithoutEntities: string[];
  useCasesWithEntities: string[];
  useCasesWithoutEntities: string[];
  coveragePercent: number;
};

export type PackageHistoryEvent = {
  id: string;
  action: "created" | "regenerated" | "approved" | "archived" | "commented";
  note: string;
  createdAt: string;
};

export type PackageDiff = {
  fromVersion: number | null;
  toVersion: number;
  summary: string;
  addedEntityIds: string[];
  removedEntityIds: string[];
  changedEntityIds: string[];
};

export type DomainModelPackagePayload = {
  id: string;
  projectId: string;
  startupName: string;
  version: number;
  status: PackageStatus;
  requirementsPackageId: string;
  requirementsPackageVersion: number;
  useCasesPackageId: string;
  useCasesPackageVersion: number;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  entities: DomainEntity[];
  relationships: DomainRelationship[];
  businessRules: DomainBusinessRule[];
  events: DomainEvent[];
  commands: DomainCommand[];
  queries: DomainQuery[];
  boundedContexts: BoundedContext[];
  contextMap: ContextMapLink[];
  modules: DomainModule[];
  erDiagramMermaid: string;
  validation: DomainValidationIssue[];
  coverage: DomainCoverage;
  history: PackageHistoryEvent[];
  diff: PackageDiff;
  comments: Array<{ id: string; body: string; createdAt: string }>;
};

export type DomainModelOverview = {
  projectId: string;
  startupName: string;
  requirementsPackageId: string | null;
  requirementsPackageVersion: number | null;
  requirementsStatus: PackageStatus | null;
  useCasesPackageId: string | null;
  useCasesPackageVersion: number | null;
  useCasesStatus: PackageStatus | null;
  current: DomainModelPackagePayload | null;
  history: Array<{
    id: string;
    version: number;
    status: PackageStatus;
    createdAt: string;
    approvedAt: string | null;
  }>;
};
