# architecture.schema.md

## 1. Purpose

Define the structural contract of an Architecture Model v0.2.

The schema validates model structure, required fields, data types, and allowed enum values. Cross-entity references, relationship cardinality, lifecycle completeness, and business constraints are validated by `validation-rules.yaml`.

## 2. Canonical Type Structure

```typescript
type ArchitectureModel = {
  model_version: string;
  metadata: ArchitectureMetadata;
  entities: ArchitectureEntities;
  relationships: Relationship[];
  deployment_topology?: DeploymentTopology;
};

type ArchitectureMetadata = {
  id: string;
  name: string;
  description?: string;
  owner?: string;
  lifecycle: "draft" | "review" | "approved";
  created_at?: string;
  updated_at?: string;
};

type ArchitectureEntities = {
  systems: System[];
  applications: Application[];
  application_components: ApplicationComponent[];
  services: Service[];
  service_capabilities: ServiceCapability[];
  interfaces: Interface[];
  events: Event[];
  data_entities: DataEntity[];
  data_stores: DataStore[];
  actors: Actor[];
  use_cases: UseCase[];
  flows: Flow[];
  flow_steps: FlowStep[];
};
```

## 3. Shared Types

```typescript
type EntityId = string;
type RelationshipId = string;

type EntityRef = {
  type: EntityType;
  id: EntityId;
};

type EntityType =
  | "System"
  | "Application"
  | "ApplicationComponent"
  | "Service"
  | "ServiceCapability"
  | "Interface"
  | "Event"
  | "DataEntity"
  | "DataStore"
  | "Actor"
  | "UseCase"
  | "Flow"
  | "FlowStep";

type EntityStatus = "active" | "planned" | "deprecated";

type DeploymentTarget = {
  environment: "prod" | "dr";
  target: string;
  replicas?: number;
  version?: string;
};

type DeploymentMetadata = {
  targets: DeploymentTarget[];
};

type DataAttribute = {
  name: string;
  role?: "pk" | "fk" | "important";
  description?: string;
};

type WaitFor = {
  type: "event" | "duration";
  event_id?: string;
  timeout?: string;
};

type FlowOutcome = {
  name: string;
  transition_to: string;
};
```

## 4. Entity Definitions

```typescript
type System = {
  id: string;
  name: string;
  description?: string;
  type: "internal" | "external";
  category:
    | "business"
    | "application-platform"
    | "data-platform"
    | "integration"
    | "observability"
    | "security"
    | "infrastructure"
    | "other";
  status: EntityStatus;
  deployment?: DeploymentMetadata;
};

type Application = {
  id: string;
  name: string;
  description?: string;
  type: "web" | "mobile" | "backend" | "desktop" | "other";
  architecture?: string;
  status: EntityStatus;
  deployment?: DeploymentMetadata;
};

type ApplicationComponent = {
  id: string;
  name: string;
  description?: string;
  type:
    | "frontend-shell"
    | "module"
    | "micro-frontend"
    | "shared-library"
    | "plugin"
    | "other";
};

type Service = {
  id: string;
  name: string;
  description?: string;
  domain?: string;
  status: EntityStatus;
  deployment?: DeploymentMetadata;
};

type ServiceCapability = {
  id: string;
  name: string;
  description?: string;
};

type Interface = {
  id: string;
  name: string;
  description?: string;
  type: "rest" | "grpc" | "event" | "messaging" | "batch" | "other";
  protocol?: string;
  version?: string;
  contract?: string;
};

type Event = {
  id: string;
  name: string;
  description?: string;
  type: "domain" | "integration" | "system";
  delivery_type: "messaging" | "webhook" | "callback" | "other";
  channel?: string;
};

type DataEntity = {
  id: string;
  name: string;
  description?: string;
  attributes: DataAttribute[];
};

type DataStore = {
  id: string;
  name: string;
  description?: string;
  type:
    | "relational"
    | "nosql"
    | "cache"
    | "object-storage"
    | "file"
    | "vector"
    | "search"
    | "message-store"
    | "other";
  deployment?: DeploymentMetadata;
};

type Actor = {
  id: string;
  name: string;
  type: "human" | "application" | "system";
  reference?: EntityRef;
};

type UseCase = {
  id: string;
  name: string;
  description?: string;
  requirement_refs?: string[];
};

type Flow = {
  id: string;
  name: string;
  description?: string;
  trigger: "api" | "event" | "schedule" | "user" | "system";
};

type FlowStep = {
  id: string;
  name: string;
  description?: string;
  type: "action" | "invoke" | "condition" | "parallel" | "event" | "wait";
  source?: EntityRef;
  condition?: string;
  wait_for?: WaitFor;
  outcomes?: FlowOutcome[];
  branches?: string[];
};
```

## 5. Relationships

```typescript
type RelationshipType =
  | "contains"
  | "uses"
  | "depends-on"
  | "provides"
  | "exposed-by"
  | "calls"
  | "owns"
  | "accesses"
  | "stored-in"
  | "publishes"
  | "subscribes"
  | "participates-in"
  | "realized-by"
  | "invokes"
  | "triggers"
  | "reads"
  | "writes"
  | "transitions-to"
  | "relates-to";

type Relationship = {
  id: string;
  type: RelationshipType;
  source: EntityRef;
  target: EntityRef;
  attributes?: Record<string, string | number | boolean>;
};
```

The relationship type alone does not determine endpoint validity. The validator must check the source and target types against `relationships.yaml`.

## 6. Deployment Topology

```typescript
type TopologyNode = {
  id: string;
  name: string;
  type:
    | "network"
    | "datacenter"
    | "waf"
    | "load-balancer"
    | "vip"
    | "gateway"
    | "ingress"
    | "vm"
    | "kubernetes"
    | "cluster"
    | "database"
    | "messaging"
    | "storage"
    | "other";
  parent?: string;
  description?: string;
};

type TopologyConnection = {
  from: string;
  to: string;
  type: "network" | "route" | "access" | "replication" | "other";
  description?: string;
};

type DeploymentTopology = {
  nodes: TopologyNode[];
  connections: TopologyConnection[];
};
```

## 7. Structural Requirements

- All objects reject undeclared fields unless an explicit extension mechanism is introduced.
- Required fields must be present; optional fields may be omitted.
- IDs must be non-empty strings.
- Every entity and relationship ID must be unique within its defined scope.
- `EntityRef.type` must use a declared `EntityType`.
- `Actor.reference`, when present, may reference only an Application or System.
- Deployment targets and topology connections must use topology node IDs.
- Relationship endpoint compatibility and cardinality are checked using `relationships.yaml`.
- Lifecycle-dependent completeness is checked using `validation-rules.yaml`.

## 8. Scope Boundary

This document defines the schema contract in readable TypeScript form. The production `architecture.schema.md` implementation must encode the same structure as JSON Schema and must not introduce additional entity types or duplicate cross-entity relationships.
