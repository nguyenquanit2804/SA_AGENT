# URD-04 — Architecture Model & Relationship Management: Input / Output

> Tương ứng `../R1-CHI-TIET.md` §4 (URD-04), `../baseline/MODEL-SPECIFICATION.md`, `../baseline/relationships.yaml`, `../baseline/validation-rules.yaml`.

## 1. Input

| Input | Người/khâu cung cấp | Bắt buộc | Quyền cần | FR |
|---|---|---|---|---|
| Change operation create/update/delete trên entity/relationship | Architect (thủ công) hoặc `ProposedModelChange` từ URD-03 | Có | `model.edit` | FR-04.01, FR-04.02, FR-04.05 |
| Model gốc: baseline version hoặc candidate | URD-07 / URD-06 | Có | `model.read` | FR-04.14 |
| Thuộc tính FlowStep (source, condition, wait_for, outcomes, branches) | Architect | Theo loại step | `model.edit` | FR-04.06 |
| DeploymentMetadata + DeploymentTopology | Architect | Không | `model.edit` | FR-04.07 |
| Lệnh validate + profile `draft` / `review` / `approved` | Architect, URD-06, URD-07 | Có | `model.validate` | FR-04.08 |
| `GovernanceException[]` đang `active` | URD-07 | Không | — | FR-07.12 |
| File import model + schema version | Architect | Khi import | `model.edit` | FR-04.13 |
| Truy vấn: ID, tên, type, domain, trạng thái, phân trang | Mọi role đọc | — | `model.read` | FR-04.03, FR-04.04 |
| Hai model cần so sánh (version–version, candidate–baseline) | URD-06, URD-07 | Khi so sánh | `model.read` | FR-04.14 |

## 2. Output

| Output | Khâu dùng tiếp | FR |
|---|---|---|
| `ArchitectureModel` (candidate hoặc snapshot) | URD-05, URD-06, URD-07 | FR-04.01, FR-04.02 |
| `ValidationReport` (chứa `ValidationFinding[]`) | URD-03 (gắn vào change), URD-06, URD-07 | FR-04.08, FR-04.09, FR-04.10 |
| `ImpactReport` | URD-06 review, URD-07 | FR-04.11 |
| `ModelDiff` | URD-06 (FR-06.02), URD-07 (FR-07.04) | FR-04.14 |
| `ImportReport` | Architect | FR-04.13 |
| `EntityNeighborhood` (quan hệ vào/ra) | UI, URD-05 | FR-04.04 |

## 3. Kiểu dữ liệu

```typescript
// [baseline] MODEL-SPECIFICATION.md §9 (rút gọn; chi tiết entity xem §3–§7)
type ArchitectureModel = {
  model_version: string;                 // "0.2"
  metadata: ArchitectureMetadata;        // lifecycle: "draft" | "review" | "approved"
  entities: {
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
  relationships: Relationship[];         // type theo R01–R23
  deployment_topology?: DeploymentTopology;
};

// [baseline] MODEL-SPECIFICATION.md §8
type Relationship = {
  id: RelationshipId;
  type: string;                          // 1 trong 19 nhãn type của catalogue
  source: EntityRef;
  target: EntityRef;
  attributes?: Record<string, unknown>;
};

// [từ FR] FR-04.11
type ImpactReport = {
  change_refs: string[];                 // ID ProposedModelChange / ArchitectureChange
  affected_entities: EntityRef[];
  affected_relationships: RelationshipRef[];
  affected_views: string[];              // ID ViewArtifact (URD-05) sẽ outdated
  new_findings: ValidationFinding[];
  resolved_findings: string[];           // finding id
};

// [đề xuất] FR-04.14 / FR-06.02 / FR-07.04. Diff là tạm thời, không lưu trạng thái thay đổi lên entity (VIEW-005).
type ModelDiff = {
  from: { model_version?: string; baseline_version?: string; change_set_id?: string };
  to:   { model_version?: string; baseline_version?: string; change_set_id?: string };
  items: {
    ref: EntityRef | RelationshipRef;
    kind: "create" | "update" | "delete";
    before?: unknown;
    after?: unknown;
    changed_fields?: string[];
  }[];
  summary: { create: number; update: number; delete: number; unchanged: number };  // engine thêm, cần Model Steward chốt
};
// Engine còn diff cả topology node (ref type "TopologyNode"), connection ("TopologyConnection") và metadata ("Metadata").
// ArchitectureChange.target trong engine nhận thêm { type: "TopologyNode"; id } để sửa deployment_topology; cần Model Steward chốt.

// [từ FR] FR-04.13
type ImportReport = {
  schema_version: string;
  accepted: boolean;
  unsupported_fields: string[];          // JSON path
  findings: ValidationFinding[];
};

// [từ FR] FR-04.04
type EntityNeighborhood = {
  entity: EntityRef;
  incoming: Relationship[];
  outgoing: Relationship[];
};
```

`ValidationReport`, `ValidationFinding`, `RelationshipRef` xem [00-COMMON-TYPES.md](00-COMMON-TYPES.md).

## 4. Trạng thái

- `ArchitectureMetadata.lifecycle` (`draft` / `review` / `approved`) = mức validation đang áp cho nội dung model, cũng là `ValidationReport.profile`.
- Entity có `EntityStatus` (`active` / `planned` / `deprecated`), là trạng thái của phần tử kiến trúc, không phải trạng thái review.
- URD-04 không đổi `VersionStatus`; việc đó thuộc URD-07.

## 5. Ràng buộc I/O: bộ validation rule

61 rule, 16 nhóm (validation-rules.yaml):

| Nhóm | Số rule | Rule ID |
|---|---|---|
| MOD-ID | 3 | MOD-ID-001 unique-global-ids, 002 required-identity, 003 stable-identity |
| MOD-SCH | 2 | MOD-SCH-001 schema-conformance, 002 enum-validity |
| MOD-REF | 1 | MOD-REF-001 reference-resolution |
| MOD-REL | 3 | MOD-REL-001 declared-relationship, 002 relationship-endpoint-types, 003 duplicate-semantic-relationships |
| REL-CARD | 1 | REL-CARD-001 relationship-cardinality |
| REL-OWN | 8 | REL-OWN-001…008 (application/service/data-store → system, component → application, capability → service, data, flow → use-case, step → flow) |
| REL-SELF | 2 | REL-SELF-001 no-component-self-dependency, 002 no-service-self-call |
| REL-CYCLE | 1 | REL-CYCLE-001 component-dependency-cycle |
| REL-CAP | 1 | REL-CAP-001 service-capability-completeness |
| REL-INT | 2 | REL-INT-001 interface-capability-ownership, 002 externally-consumable-capability-interface |
| DATA | 5 | DATA-001…005 |
| EVT | 4 | EVT-001…004 |
| UC | 5 | UC-001…005 |
| FLOW | 11 | FLOW-001…011 |
| DEP | 7 | DEP-001…007 |
| VIEW | 5 | VIEW-001…005 (chạy ở URD-05) |

Quy tắc chung:
- Severity tùy profile. Ở `draft`, lỗi schema, dangling reference và endpoint type sai vẫn là ERROR (GOVERNANCE §4).
- Cùng model, rule, cấu hình → cùng `findings` (tái lập được).
- Mọi thay đổi đi qua change operation; không sửa trực tiếp baseline `approved` (FR-04.05, FR-07.02).
- Thay đổi từ URD-03 phải giữ `assertion_ids`, `evidence_ids` (FR-04.12).
- Import gặp trường không hỗ trợ → `ImportReport.accepted = false` hoặc liệt kê `unsupported_fields`, không âm thầm bỏ.

## 6. Ví dụ pilot NAPAS

```yaml
validation_report:
  id: VR-0005
  project_id: PRJ-NAPAS-TRANSFER
  model_ref: { change_set_id: CS-0001 }
  profile: draft
  schema_version: "0.2"
  rules_version: "0.2"
  passed: false
  findings:
    - id: VF-01
      rule_id: REL-OWN-002
      severity: ERROR
      message: "Service SVC-EPAY-TRANSFER chưa thuộc System nào"
      affected_refs: [{ type: Service, id: SVC-EPAY-TRANSFER }]
      lifecycle: draft
  executed_at: "2026-10-03T08:10:00Z"
  executed_by: u.sa01
```
