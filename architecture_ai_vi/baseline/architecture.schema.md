# architecture.schema.md

> Code giữ nguyên tiếng Anh (là contract kỹ thuật). Các kiểu ở đây trùng nội dung với `MODEL-SPECIFICATION.md`; xem chú thích chi tiết từng field ở file đó.

## 1. Mục đích

Định nghĩa structural contract (hợp đồng cấu trúc) của Architecture Model v0.2.

Schema kiểm tra cấu trúc model, các field bắt buộc, kiểu dữ liệu và giá trị enum hợp lệ. Còn tham chiếu giữa các entity, cardinality của relationship, độ đầy đủ theo lifecycle và các ràng buộc nghiệp vụ thì được kiểm tra bởi `validation-rules.yaml`.

## 2. Cấu trúc kiểu chuẩn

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

## 3. Các kiểu dùng chung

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

## 4. Định nghĩa Entity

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
  domain?: string;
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

## 5. Relationship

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

Chỉ riêng relationship type không đủ để xác định endpoint có hợp lệ hay không. Validator phải kiểm tra loại của source và target theo `relationships.yaml`.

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

## 7. Yêu cầu cấu trúc

- Mọi object từ chối field không được khai báo, trừ khi có cơ chế extension được đưa vào tường minh.
- Field bắt buộc phải có mặt; field tùy chọn có thể bỏ qua.
- ID phải là chuỗi không rỗng.
- Mọi entity ID và relationship ID phải duy nhất trong phạm vi đã định.
- `EntityRef.type` phải dùng một `EntityType` đã khai báo.
- `Actor.reference`, nếu có, chỉ được trỏ tới Application hoặc System.
- Deployment target và topology connection phải dùng topology node ID.
- Tính tương thích endpoint và cardinality của relationship được kiểm tra bằng `relationships.yaml`.
- Độ đầy đủ phụ thuộc lifecycle được kiểm tra bằng `validation-rules.yaml`.

## 8. Ranh giới phạm vi

Tài liệu này định nghĩa schema contract ở dạng TypeScript dễ đọc. Bản implementation `architecture.schema.md` cho production phải mã hóa cùng cấu trúc đó dưới dạng JSON Schema, và không được thêm loại entity mới hoặc nhân đôi quan hệ giữa các entity.

> Ghi chú của người dịch: câu gốc ghi `architecture.schema.md` nhưng ý là file JSON Schema (`architecture.schema.json`), hiện chưa tồn tại trong repo.
