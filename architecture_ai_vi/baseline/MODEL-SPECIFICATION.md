# Đặc tả Model (Model Specification)

> Bản gốc tên file là `MODEL-SPECIFICATION.md ` (có dấu cách thừa ở cuối). Bản dịch bỏ dấu cách này.
> Code giữ nguyên tiếng Anh vì đó là contract kỹ thuật; chú thích tiếng Việt được thêm sau `//`.

## 1. Mục đích

Định nghĩa canonical semantic model (model ngữ nghĩa chuẩn) phục vụ architecture discovery, validation, review, versioning và sinh architecture view.

Semantic model là nguồn sự thật cho các fact kiến trúc đã được chấp nhận. Quan hệ giữa các entity chỉ được lưu trong collection `relationships`.

## 2. Nguyên tắc thiết kế

- Dùng entity có kiểu, với ID ổn định và duy nhất toàn cục trong một project.
- Lưu quan hệ giữa các entity trong canonical relationship collection.
- Giữ thuộc tính intrinsic trên chính entity sở hữu nó.
- Tách fact kiến trúc khỏi evidence, confidence, trạng thái review và proposed change.
- Biểu diễn thông tin chưa biết một cách tường minh thay vì tự bịa chi tiết.
- Validate model theo lifecycle profile của nó.

## 3. Các kiểu dùng chung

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

type EntityRef = {      // tham chiếu tới một entity = loại + ID
  type: EntityType;
  id: EntityId;
};

type EntityStatus =
  | "active"       // đang hoạt động
  | "planned"      // đã lên kế hoạch
  | "deprecated";  // không khuyến khích dùng nữa

type Environment = "prod" | "dr";   // production hoặc disaster recovery

type DeploymentTarget = {
  environment: Environment;
  target: string; // ID của topology node
  replicas?: number;
  version?: string;
};

type DeploymentMetadata = {
  targets: DeploymentTarget[];
};

type AttributeRole = "pk" | "fk" | "important";  // khóa chính, khóa ngoại, thuộc tính quan trọng

type DataAttribute = {
  name: string;
  role?: AttributeRole;
  description?: string;
};

type WaitFor = {                    // bước chờ: chờ event hoặc chờ một khoảng thời gian
  type: "event" | "duration";
  event_id?: EntityId;
  timeout?: string;
};

type FlowOutcome = {                // một nhánh kết quả của bước condition
  name: string;
  transition_to: EntityId; // ID của FlowStep
};
```

## 4. Các loại Entity

### 4.1 System

```typescript
type System = {
  id: EntityId;
  name: string;
  description?: string;
  type: "internal" | "external";   // nội bộ ngân hàng hay bên ngoài (vd NAPAS)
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
  domain?: string;                 // cụm năng lực (vd document-processing); V01 gom nhóm theo field này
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

Biểu diễn một data entity logic của nghiệp vụ hoặc ứng dụng, mặc định không phải là bảng database vật lý.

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
  reference?: EntityRef; // Chỉ được trỏ tới Application hoặc System
};
```

### 4.11 Use Case

```typescript
type UseCase = {
  id: EntityId;
  name: string;
  description?: string;
  requirement_refs?: string[];   // ID requirement bên ngoài, không cần tồn tại trong model
};
```

### 4.12 Flow

```typescript
type Flow = {
  id: EntityId;
  name: string;
  description?: string;
  trigger: "api" | "event" | "schedule" | "user" | "system";  // cái gì khởi động flow
};
```

### 4.13 Flow Step

```typescript
type FlowStep = {
  id: EntityId;
  name: string;
  description?: string;
  type: "action" | "invoke" | "condition" | "parallel" | "event" | "wait";
  source?: EntityRef; // Actor, ApplicationComponent, Service, System (ai thực hiện bước này)
  condition?: string;
  wait_for?: WaitFor;
  outcomes?: FlowOutcome[];
  branches?: EntityId[]; // Các ID FlowStep (dùng cho bước parallel)
};
```

Các field `source`, `condition`, `wait_for`, `outcomes` và `branches` của FlowStep là thuộc tính intrinsic của bước. Các liên kết sang entity khác như invokes-capability, triggers-event, reads-data, writes-data và transitions-to được lưu dưới dạng relationship.

## 5. Các loại Relationship

23 loại relationship chuẩn được định nghĩa trong `relationships.yaml`.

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

`contains` được dùng lại cho nhiều cặp endpoint khác nhau; chính cặp endpoint quyết định rule relationship cụ thể áp dụng (R01, R02, R03, R04 hay R17).

> Lưu ý: catalogue có 23 mục nhưng chỉ có 19 nhãn `type`, vì `contains` xuất hiện 5 lần.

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

Deployment topology biểu diễn cấu trúc hạ tầng và mạng. Nó tách biệt khỏi 13 loại architecture entity.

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
  parent?: string; // ID của TopologyNode cha
  description?: string;
};

type TopologyConnection = {
  from: string; // ID TopologyNode
  to: string;   // ID TopologyNode
  type: "network" | "route" | "access" | "replication" | "other";
  description?: string;
};

type DeploymentTopology = {
  nodes: TopologyNode[];
  connections: TopologyConnection[];
};
```

Một System như Kafka là một nền tảng logic; còn cluster chạy thực tế của nó được biểu diễn bằng một topology node.

## 8. Quy tắc định danh và tham chiếu

- Entity ID phải duy nhất trên toàn bộ các entity collection trong model.
- Relationship ID phải duy nhất trong relationship collection.
- ID giữ nguyên khi đổi tên và khi cập nhật thông thường.
- Mọi `EntityRef` phải trỏ tới một entity đúng loại được khai báo.
- Mọi relationship phải tuân thủ endpoint type đã khai báo.
- Deployment target phải trỏ tới topology node ID có thật.
- Relationship trùng ngữ nghĩa bị từ chối, trừ khi đặc tả relationship cho phép tường minh.

## 9. Tách biệt mối quan tâm (Separation of Concerns)

Những thứ sau KHÔNG phải field của canonical architecture entity:

- Evidence, vị trí nguồn và confidence.
- Đề xuất của AI và quyết định review.
- Kết quả các lần chạy validation.
- Trạng thái so sánh version.
- Bản ghi phê duyệt và exception.

Chúng thuộc về các tầng evidence, workflow, validation, governance và versioning.

## 10. Migration từ v0.1

- Giữ nguyên ID hiện có khi có thể.
- Chuyển các tham chiếu giữa entity đang nhúng bên trong entity thành bản ghi relationship.
- Giữ các field intrinsic của FlowStep.
- Ánh xạ relationship cũ theo `relationships.yaml`.
- Giải các tham chiếu deployment theo topology node.
- Báo cáo tham chiếu chưa giải được, relationship trùng và cardinality không hợp lệ.
- Validate model sau migration trước khi review và phê duyệt.
- Không bao giờ tự động phê duyệt một baseline vừa migrate.
