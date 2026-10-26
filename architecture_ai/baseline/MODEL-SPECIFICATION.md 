# Model Specification

## 1. Purpose

Define the canonical semantic model for architecture discovery, validation, review, versioning, and architecture view generation.

The semantic model is the source of truth for accepted architecture facts. Cross-entity relationships are stored exclusively in the `relationships` collection.

## 2. Design Principles

- Use typed entities and globally unique, stable IDs within a project.
- Store cross-entity relationships in the canonical relationship collection.
- Keep intrinsic properties on their owning entity.
- Separate architecture facts from evidence, confidence, review status, and proposed changes.
- Represent unknown facts explicitly rather than inventing details.
- Validate the model according to its lifecycle profile.

## 3. Common Types

```typescript
type EntityId = string;
type RelationshipId = string;
type ModelVersion = string;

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

type EntityRef = {
  type: EntityType;
  id: EntityId;
};

type EntityStatus =
  | "active"
  | "planned"
  | "deprecated";

type Environment = "prod" | "dr";

type DeploymentTarget = {
  environment: Environment;
  target: string; // Topology node ID
  replicas?: number;
  version?: string;
};

type DeploymentMetadata = {
  targets: DeploymentTarget[];
};

type AttributeRole = "pk" | "fk" | "important";

type DataAttribute = {
  name: string;
  role?: AttributeRole;
  description?: string;
};

type WaitFor = {
  type: "event" | "duration";
  event_id?: EntityId;
  timeout?: string;
};

type FlowOutcome = {
  name: string;
  transition_to: EntityId; // FlowStep ID
};
```

## 4. Entity Types

### 4.1 System

```typescript
type System = {
  id: EntityId;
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
```

### 4.2 Application

```typescript
type Application = {
  id: EntityId;
  name: string;
  description?: string;
  type: "web" | "mobile" | "backend" | "desktop" | "other";
  architecture?: string;
  status: EntityStatus;
  deployment?: DeploymentMetadata;
};
```

### 4.3 Application Component

```typescript
type ApplicationComponent = {
  id: EntityId;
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
```

### 4.4 Service

```typescript
type Service = {
  id: EntityId;
  name: string;
  description?: string;
  domain?: string;
  status: EntityStatus;
  deployment?: DeploymentMetadata;
};
```

### 4.5 Service Capability

```typescript
type ServiceCapability = {
  id: EntityId;
  name: string;
  description?: string;
};
```

### 4.6 Interface

```typescript
type Interface = {
  id: EntityId;
  name: string;
  description?: string;
  type: "rest" | "grpc" | "event" | "messaging" | "batch" | "other";
  protocol?: string;
  version?: string;
  contract?: string;
};
```

### 4.7 Event

```typescript
type Event = {
  id: EntityId;
  name: string;
  description?: string;
  type: "domain" | "integration" | "system";
  delivery_type: "messaging" | "webhook" | "callback" | "other";
  channel?: string;
};
```

### 4.8 Data Entity

```typescript
type DataEntity = {
  id: EntityId;
  name: string;
  description?: string;
  attributes: DataAttribute[];
};
```

Represents a logical business or application data entity, not a physical database table by default.

### 4.9 Data Store

```typescript
type DataStore = {
  id: EntityId;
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
```

### 4.10 Actor

```typescript
type Actor = {
  id: EntityId;
  name: string;
  type: "human" | "application" | "system";
  reference?: EntityRef; // Application or System only
};
```

### 4.11 Use Case

```typescript
type UseCase = {
  id: EntityId;
  name: string;
  description?: string;
  requirement_refs?: string[];
};
```

### 4.12 Flow

```typescript
type Flow = {
  id: EntityId;
  name: string;
  description?: string;
  trigger: "api" | "event" | "schedule" | "user" | "system";
};
```

### 4.13 Flow Step

```typescript
type FlowStep = {
  id: EntityId;
  name: string;
  description?: string;
  type: "action" | "invoke" | "condition" | "parallel" | "event" | "wait";
  source?: EntityRef; // Actor, ApplicationComponent, Service, System
  condition?: string;
  wait_for?: WaitFor;
  outcomes?: FlowOutcome[];
  branches?: EntityId[]; // FlowStep IDs
};
```

FlowStep's `source`, `condition`, `wait_for`, `outcomes`, and `branches` are intrinsic step properties. Cross-entity links such as invokes-capability, triggers-event, reads-data, writes-data, and transitions-to are stored as relationships.

## 5. Relationship Types

The 23 canonical relationship types are defined in `relationships.yaml`.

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
  id: RelationshipId;
  type: RelationshipType;
  source: EntityRef;
  target: EntityRef;
  attributes?: Record<string, string | number | boolean>;
};
```

`contains` is reused for different endpoint types; the endpoint pair determines the specific relationship rule.

## 6. Root Architecture Model

```typescript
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

type ArchitectureModel = {
  model_version: ModelVersion;
  metadata: ArchitectureMetadata;
  entities: ArchitectureEntities;
  relationships: Relationship[];
  deployment_topology?: DeploymentTopology;
};
```

## 7. Deployment Topology

Deployment topology represents infrastructure and network structure. It is separate from the 13 architecture entity types.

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
  parent?: string; // TopologyNode ID
  description?: string;
};

type TopologyConnection = {
  from: string; // TopologyNode ID
  to: string; // TopologyNode ID
  type: "network" | "route" | "access" | "replication" | "other";
  description?: string;
};

type DeploymentTopology = {
  nodes: TopologyNode[];
  connections: TopologyConnection[];
};
```

A System such as Kafka is a logical platform system; its runtime cluster is represented as a topology node.

## 8. Identity and Reference Rules

- Entity IDs must be unique across all entity collections within the model.
- Relationship IDs must be unique within the relationship collection.
- IDs remain stable across renames and ordinary updates.
- Every `EntityRef` must resolve to an entity of the declared type.
- Every relationship must comply with its declared endpoint types.
- Deployment targets must resolve to topology node IDs.
- Duplicate semantic relationships are rejected unless the relationship specification explicitly permits them.

## 9. Separation of Concerns

The following are not canonical architecture entity fields:

- Evidence, source locations, and confidence.
- AI proposals and review decisions.
- Validation run results.
- Version comparison status.
- Approval and exception records.

These belong to evidence, workflow, validation, governance, and versioning layers.

## 10. Migration from v0.1

- Preserve existing IDs where possible.
- Convert embedded cross-entity references into relationship records.
- Preserve intrinsic FlowStep fields.
- Map old relationships using `relationships.yaml`.
- Resolve deployment references against topology nodes.
- Report unresolved references, duplicate relationships, and invalid cardinalities.
- Validate the migrated model before review and approval.
- Never auto-approve a migrated baseline.
