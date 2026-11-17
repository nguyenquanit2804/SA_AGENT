// Structural contract of Architecture Model v0.2.
// Source: architecture_ai/baseline/architecture.schema.md and MODEL-SPECIFICATION.md.
// Objects are strict (undeclared fields are rejected, schema §7). Cross-entity
// rules (references, cardinality, completeness) live in the validator, not here.
import { z } from "zod";

export const ENTITY_TYPES = [
  "System",
  "Application",
  "ApplicationComponent",
  "Service",
  "ServiceCapability",
  "Interface",
  "Event",
  "DataEntity",
  "DataStore",
  "Actor",
  "UseCase",
  "Flow",
  "FlowStep",
] as const;

export const RELATIONSHIP_TYPES = [
  "contains",
  "uses",
  "depends-on",
  "provides",
  "exposed-by",
  "calls",
  "owns",
  "accesses",
  "stored-in",
  "publishes",
  "subscribes",
  "participates-in",
  "realized-by",
  "invokes",
  "triggers",
  "reads",
  "writes",
  "transitions-to",
  "relates-to",
] as const;

export const LIFECYCLES = ["draft", "review", "approved"] as const;

const Id = z.string().min(1);

export const EntityType = z.enum(ENTITY_TYPES);
export const EntityRef = z.strictObject({ type: EntityType, id: Id });
export const EntityStatus = z.enum(["active", "planned", "deprecated"]);

export const DeploymentTarget = z.strictObject({
  environment: z.enum(["prod", "dr"]),
  target: Id,
  // Integer >= 1 is checked by DEP-002 so it reports under its own rule ID.
  replicas: z.number().optional(),
  version: z.string().optional(),
});
export const DeploymentMetadata = z.strictObject({ targets: z.array(DeploymentTarget) });

export const DataAttribute = z.strictObject({
  name: z.string().min(1),
  role: z.enum(["pk", "fk", "important"]).optional(),
  description: z.string().optional(),
});

export const WaitFor = z.strictObject({
  type: z.enum(["event", "duration"]),
  event_id: Id.optional(),
  timeout: z.string().optional(),
});

export const FlowOutcome = z.strictObject({ name: z.string().min(1), transition_to: Id });

const base = { id: Id, name: z.string().min(1), description: z.string().optional() };

export const System = z.strictObject({
  ...base,
  type: z.enum(["internal", "external"]),
  category: z.enum([
    "business",
    "application-platform",
    "data-platform",
    "integration",
    "observability",
    "security",
    "infrastructure",
    "other",
  ]),
  status: EntityStatus,
  deployment: DeploymentMetadata.optional(),
});

export const Application = z.strictObject({
  ...base,
  type: z.enum(["web", "mobile", "backend", "desktop", "other"]),
  architecture: z.string().optional(),
  status: EntityStatus,
  deployment: DeploymentMetadata.optional(),
});

export const ApplicationComponent = z.strictObject({
  ...base,
  type: z.enum(["frontend-shell", "module", "micro-frontend", "shared-library", "plugin", "other"]),
});

export const Service = z.strictObject({
  ...base,
  domain: z.string().optional(),
  status: EntityStatus,
  deployment: DeploymentMetadata.optional(),
});

export const ServiceCapability = z.strictObject({ ...base });

export const Interface = z.strictObject({
  ...base,
  type: z.enum(["rest", "grpc", "event", "messaging", "batch", "other"]),
  protocol: z.string().optional(),
  version: z.string().optional(),
  contract: z.string().optional(),
});

export const Event = z.strictObject({
  ...base,
  type: z.enum(["domain", "integration", "system"]),
  delivery_type: z.enum(["messaging", "webhook", "callback", "other"]),
  channel: z.string().optional(),
});

export const DataEntity = z.strictObject({ ...base, attributes: z.array(DataAttribute) });

export const DataStore = z.strictObject({
  ...base,
  type: z.enum([
    "relational",
    "nosql",
    "cache",
    "object-storage",
    "file",
    "vector",
    "search",
    "message-store",
    "other",
  ]),
  deployment: DeploymentMetadata.optional(),
});

export const Actor = z.strictObject({
  id: Id,
  name: z.string().min(1),
  type: z.enum(["human", "application", "system"]),
  reference: EntityRef.optional(),
});

export const UseCase = z.strictObject({ ...base, requirement_refs: z.array(z.string()).optional() });

export const Flow = z.strictObject({
  ...base,
  trigger: z.enum(["api", "event", "schedule", "user", "system"]),
});

export const FlowStep = z.strictObject({
  ...base,
  type: z.enum(["action", "invoke", "condition", "parallel", "event", "wait"]),
  source: EntityRef.optional(),
  condition: z.string().optional(),
  wait_for: WaitFor.optional(),
  outcomes: z.array(FlowOutcome).optional(),
  branches: z.array(Id).optional(),
});

export const Relationship = z.strictObject({
  id: Id,
  type: z.enum(RELATIONSHIP_TYPES),
  source: EntityRef,
  target: EntityRef,
  attributes: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
});

export const TopologyNode = z.strictObject({
  id: Id,
  name: z.string().min(1),
  type: z.enum([
    "network",
    "datacenter",
    "waf",
    "load-balancer",
    "vip",
    "gateway",
    "ingress",
    "vm",
    "kubernetes",
    "cluster",
    "database",
    "messaging",
    "storage",
    "other",
  ]),
  parent: Id.optional(),
  description: z.string().optional(),
});

export const TopologyConnection = z.strictObject({
  from: Id,
  to: Id,
  type: z.enum(["network", "route", "access", "replication", "other"]),
  description: z.string().optional(),
});

export const DeploymentTopology = z.strictObject({
  nodes: z.array(TopologyNode),
  connections: z.array(TopologyConnection),
});

export const ArchitectureMetadata = z.strictObject({
  id: Id,
  name: z.string().min(1),
  description: z.string().optional(),
  owner: z.string().optional(),
  lifecycle: z.enum(LIFECYCLES),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});

/** Entity collection key → entity type and schema. Order is the canonical output order. */
export const COLLECTIONS = {
  systems: { type: "System", schema: System },
  applications: { type: "Application", schema: Application },
  application_components: { type: "ApplicationComponent", schema: ApplicationComponent },
  services: { type: "Service", schema: Service },
  service_capabilities: { type: "ServiceCapability", schema: ServiceCapability },
  interfaces: { type: "Interface", schema: Interface },
  events: { type: "Event", schema: Event },
  data_entities: { type: "DataEntity", schema: DataEntity },
  data_stores: { type: "DataStore", schema: DataStore },
  actors: { type: "Actor", schema: Actor },
  use_cases: { type: "UseCase", schema: UseCase },
  flows: { type: "Flow", schema: Flow },
  flow_steps: { type: "FlowStep", schema: FlowStep },
} as const;

export type CollectionKey = keyof typeof COLLECTIONS;
export const COLLECTION_KEYS = Object.keys(COLLECTIONS) as CollectionKey[];

export const ArchitectureEntities = z.strictObject({
  systems: z.array(System),
  applications: z.array(Application),
  application_components: z.array(ApplicationComponent),
  services: z.array(Service),
  service_capabilities: z.array(ServiceCapability),
  interfaces: z.array(Interface),
  events: z.array(Event),
  data_entities: z.array(DataEntity),
  data_stores: z.array(DataStore),
  actors: z.array(Actor),
  use_cases: z.array(UseCase),
  flows: z.array(Flow),
  flow_steps: z.array(FlowStep),
});

export const ArchitectureModel = z.strictObject({
  model_version: z.string().min(1),
  metadata: ArchitectureMetadata,
  entities: ArchitectureEntities,
  relationships: z.array(Relationship),
  deployment_topology: DeploymentTopology.optional(),
});

export type EntityType = z.infer<typeof EntityType>;
export type EntityRef = z.infer<typeof EntityRef>;
export type RelationshipType = z.infer<typeof Relationship>["type"];
export type Lifecycle = (typeof LIFECYCLES)[number];
export type System = z.infer<typeof System>;
export type Application = z.infer<typeof Application>;
export type ApplicationComponent = z.infer<typeof ApplicationComponent>;
export type Service = z.infer<typeof Service>;
export type ServiceCapability = z.infer<typeof ServiceCapability>;
export type Interface = z.infer<typeof Interface>;
export type Event = z.infer<typeof Event>;
export type DataEntity = z.infer<typeof DataEntity>;
export type DataStore = z.infer<typeof DataStore>;
export type Actor = z.infer<typeof Actor>;
export type UseCase = z.infer<typeof UseCase>;
export type Flow = z.infer<typeof Flow>;
export type FlowStep = z.infer<typeof FlowStep>;
export type Relationship = z.infer<typeof Relationship>;
export type DeploymentTopology = z.infer<typeof DeploymentTopology>;
export type ArchitectureModel = z.infer<typeof ArchitectureModel>;
export type AnyEntity = ArchitectureModel["entities"][CollectionKey][number];

/** JSON Schema (draft 2020-12) generated from the Zod contract. */
export function toJsonSchema(): unknown {
  return z.toJSONSchema(ArchitectureModel, { target: "draft-2020-12" });
}
