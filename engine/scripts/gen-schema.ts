// Sinh schema/architecture-model.schema.json từ định nghĩa trong baseline/architecture.schema.md (v0.2).
// Chạy: npx tsx scripts/gen-schema.ts
import { writeFileSync } from "node:fs";

const str = { type: "string" };
const id = { type: "string", minLength: 1 };
const en = (...v: string[]) => ({ type: "string", enum: v });
const arr = (items: object) => ({ type: "array", items });
const obj = (required: string[], properties: Record<string, object>) => ({
  type: "object", additionalProperties: false, required, properties,
});

const ENTITY_TYPES = ["System", "Application", "ApplicationComponent", "Service", "ServiceCapability",
  "Interface", "Event", "DataEntity", "DataStore", "Actor", "UseCase", "Flow", "FlowStep"];
const REL_TYPES = ["contains", "uses", "depends-on", "provides", "exposed-by", "calls", "owns", "accesses",
  "stored-in", "publishes", "subscribes", "participates-in", "realized-by", "invokes", "triggers", "reads",
  "writes", "transitions-to", "relates-to"];

const defs: Record<string, object> = {
  EntityRef: obj(["type", "id"], { type: en(...ENTITY_TYPES), id }),
  EntityStatus: en("active", "planned", "deprecated"),
  DeploymentTarget: obj(["environment", "target"], {
    environment: en("prod", "dr"), target: id, replicas: { type: "number" }, version: str,
  }),
  DeploymentMetadata: obj(["targets"], { targets: arr({ $ref: "#/$defs/DeploymentTarget" }) }),
  DataAttribute: obj(["name"], { name: id, role: en("pk", "fk", "important"), description: str }),
  WaitFor: obj(["type"], { type: en("event", "duration"), event_id: id, timeout: str }),
  FlowOutcome: obj(["name", "transition_to"], { name: id, transition_to: id }),
  System: obj(["id", "name", "type", "category", "status"], {
    id, name: id, description: str, type: en("internal", "external"),
    category: en("business", "application-platform", "data-platform", "integration", "observability",
      "security", "infrastructure", "other"),
    status: { $ref: "#/$defs/EntityStatus" }, domain: str, deployment: { $ref: "#/$defs/DeploymentMetadata" },
  }),
  Application: obj(["id", "name", "type", "status"], {
    id, name: id, description: str, type: en("web", "mobile", "backend", "desktop", "other"),
    architecture: str, status: { $ref: "#/$defs/EntityStatus" }, deployment: { $ref: "#/$defs/DeploymentMetadata" },
  }),
  ApplicationComponent: obj(["id", "name", "type"], {
    id, name: id, description: str,
    type: en("frontend-shell", "module", "micro-frontend", "shared-library", "plugin", "other"),
  }),
  Service: obj(["id", "name", "status"], {
    id, name: id, description: str, domain: str, status: { $ref: "#/$defs/EntityStatus" },
    deployment: { $ref: "#/$defs/DeploymentMetadata" },
  }),
  ServiceCapability: obj(["id", "name"], { id, name: id, description: str }),
  Interface: obj(["id", "name", "type"], {
    id, name: id, description: str, type: en("rest", "grpc", "event", "messaging", "batch", "other"),
    protocol: str, version: str, contract: str,
  }),
  Event: obj(["id", "name", "type", "delivery_type"], {
    id, name: id, description: str, type: en("domain", "integration", "system"),
    delivery_type: en("messaging", "webhook", "callback", "other"), channel: str,
  }),
  DataEntity: obj(["id", "name", "attributes"], {
    id, name: id, description: str, attributes: arr({ $ref: "#/$defs/DataAttribute" }),
  }),
  DataStore: obj(["id", "name", "type"], {
    id, name: id, description: str,
    type: en("relational", "nosql", "cache", "object-storage", "file", "vector", "search", "message-store", "other"),
    deployment: { $ref: "#/$defs/DeploymentMetadata" },
  }),
  Actor: obj(["id", "name", "type"], {
    id, name: id, type: en("human", "application", "system"), reference: { $ref: "#/$defs/EntityRef" },
  }),
  UseCase: obj(["id", "name"], { id, name: id, description: str, requirement_refs: arr(id) }),
  Flow: obj(["id", "name", "trigger"], {
    id, name: id, description: str, trigger: en("api", "event", "schedule", "user", "system"),
  }),
  FlowStep: obj(["id", "name", "type"], {
    id, name: id, description: str, type: en("action", "invoke", "condition", "parallel", "event", "wait"),
    source: { $ref: "#/$defs/EntityRef" }, condition: str, wait_for: { $ref: "#/$defs/WaitFor" },
    outcomes: arr({ $ref: "#/$defs/FlowOutcome" }), branches: arr(id),
  }),
  Relationship: obj(["id", "type", "source", "target"], {
    id, type: en(...REL_TYPES), source: { $ref: "#/$defs/EntityRef" }, target: { $ref: "#/$defs/EntityRef" },
    attributes: { type: "object", additionalProperties: { type: ["string", "number", "boolean"] } },
  }),
  TopologyNode: obj(["id", "name", "type"], {
    id, name: id,
    type: en("network", "datacenter", "waf", "load-balancer", "vip", "gateway", "ingress", "vm", "kubernetes",
      "cluster", "database", "messaging", "storage", "other"),
    parent: id, description: str,
  }),
  TopologyConnection: obj(["from", "to", "type"], {
    from: id, to: id, type: en("network", "route", "access", "replication", "other"), description: str,
  }),
  DeploymentTopology: obj(["nodes", "connections"], {
    nodes: arr({ $ref: "#/$defs/TopologyNode" }), connections: arr({ $ref: "#/$defs/TopologyConnection" }),
  }),
};

const collections: Record<string, string> = {
  systems: "System", applications: "Application", application_components: "ApplicationComponent",
  services: "Service", service_capabilities: "ServiceCapability", interfaces: "Interface", events: "Event",
  data_entities: "DataEntity", data_stores: "DataStore", actors: "Actor", use_cases: "UseCase",
  flows: "Flow", flow_steps: "FlowStep",
};

const schema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://sa-agent.local/schema/architecture-model/0.2",
  title: "ArchitectureModel v0.2",
  description: "Sinh từ architecture_ai_vi/baseline/architecture.schema.md. Không sửa tay; sửa scripts/gen-schema.ts.",
  ...obj(["model_version", "metadata", "entities", "relationships"], {
    model_version: { type: "string", const: "0.2" },
    metadata: obj(["id", "name", "lifecycle"], {
      id, name: id, description: str, owner: str, lifecycle: en("draft", "review", "approved"),
      created_at: str, updated_at: str,
    }),
    entities: obj(Object.keys(collections),
      Object.fromEntries(Object.entries(collections).map(([k, t]) => [k, arr({ $ref: `#/$defs/${t}` })]))),
    relationships: arr({ $ref: "#/$defs/Relationship" }),
    deployment_topology: { $ref: "#/$defs/DeploymentTopology" },
  }),
  $defs: defs,
};

writeFileSync(new URL("../schema/architecture-model.schema.json", import.meta.url), JSON.stringify(schema, null, 2) + "\n");
console.log("Đã ghi schema/architecture-model.schema.json");
