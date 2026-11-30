# URD-11 — Architecture Data Modeling & ERD Design: Input / Output

> Yêu cầu nguồn: `../urds/R2/URD-11 — Architecture Data Modeling & ERD Design.md`. Dùng lại `DataEntity`, `DataAttribute`, `DataStore`, R10/R12/R20/R21/R23, rule DATA-001..005 và view V06 của baseline/R1.

## 1. Input

| Input | Người/khâu cung cấp | Bắt buộc | Quyền cần | FR |
|---|---|---|---|---|
| `RequirementSet` (id + version), requirement liên quan dữ liệu | URD-08 | Có | `model.read` | FR-11.01, FR-11.03 |
| Business concept (danh sách khái niệm nghiệp vụ, nhập tay) | Data Architect / SA | Không | `model.edit` | FR-11.01 |
| `ArchitectureContextPackage` đã `confirmed` (item `data_entity`, `data_store`) | URD-09 | Có | `model.read` | FR-11.01, FR-11.02 |
| `SolutionOption` đã `selected` (khi data model đi kèm một option) | URD-10 | Không | `model.read` | FR-11.01 |
| Model nền: baseline approved hoặc candidate | R1 URD-07 / URD-06 | Có | `model.read` | FR-11.02, FR-11.09 |
| Lệnh AI đề xuất entity/attribute/quan hệ | Data Architect | Không | `change.propose` | FR-11.03, FR-11.04, FR-11.05 |
| Chỉnh sửa entity, attribute, quan hệ, bố cục ERD | Data Architect / SA | Không | `model.edit` | FR-11.08 |
| Bộ lọc ERD (phạm vi, entity, relationship) | Người xem | Không | `model.read` | FR-11.07 |
| Cấu hình cho phép đề xuất mapping vật lý (`physical_mapping_enabled`) | Project Owner / Data Architect | Không (mặc định tắt) | `model.edit` | FR-11.11 |
| Lệnh tạo candidate model changes | Data Architect | Khi cần | `change.propose` | FR-11.15 |

## 2. Output

| Output | Khâu dùng tiếp | FR |
|---|---|---|
| `DataModelWorkspace` | Data Architect, URD-12 | FR-11.01, FR-11.12 |
| `ReusableDataItem[]` (DataEntity/DataStore hiện hữu) | `DataModelWorkspace.entities` | FR-11.02 |
| `LogicalEntity[]` + `LogicalRelation[]` | ERD, chuyển thành change | FR-11.03, FR-11.04, FR-11.05 |
| `DataModelIssue[]` | Data Architect, URD-12 | FR-11.06, FR-11.09 |
| ERD: `ViewArtifact` V06 (Mermaid `erDiagram`) | Review, URD-12 deliverable | FR-11.07 |
| `ErdLayout` (bố cục riêng, không thuộc model) | Giao diện ERD | FR-11.08 |
| `PhysicalMappingProposal[]` | Data Architect (chỉ khi bật) | FR-11.10, FR-11.11 |
| `DataModelDecision[]` (dùng `ArchitectureDecision` R1) | Decision log | FR-11.12 |
| `DataModelDiff` | Data Architect | FR-11.13 |
| Export: YAML/JSON phần data của model, ERD `.mmd` | Người dùng | FR-11.14 |
| `ProposedModelChange[]` (DataEntity, R10, R12, R23) | R1 URD-06 → ChangeSet → URD-07 | FR-11.15 |

## 3. Kiểu dữ liệu

```typescript
// [baseline] MODEL-SPECIFICATION.md §4.8, architecture.schema.md
type AttributeRole = "pk" | "fk" | "important";
type DataAttribute = { name: string; role?: AttributeRole; description?: string };
type DataEntity = { id: EntityId; name: string; description?: string; attributes: DataAttribute[] };

// [baseline] relationships.yaml R23 — quan hệ giữa hai DataEntity nằm trong Relationship[], không nhúng vào attribute.
// attributes: { cardinality: "1:1" | "1:N" | "N:1" | "N:M" | "unknown"; relation_name: string }  (cả hai required)

// [đề xuất] Workspace mô hình dữ liệu. Không phải model; chỉ là nơi soạn trước khi thành ProposedModelChange.
type DataModelWorkspace = {
  id: string;
  project_id: string;
  requirement_set: { id: string; version: number };
  context_package_id: string;
  option_id?: string;                       // SolutionOption.id nếu gắn với option
  base_model: { version?: string; fingerprint: string };
  business_concepts: string[];              // FR-11.01
  entities: LogicalEntity[];
  relations: LogicalRelation[];
  physical_mapping_enabled: boolean;        // FR-11.11, mặc định false
  decision_ids: string[];                   // FR-11.12
  revision: number;                         // tăng mỗi lần sửa, dùng cho FR-11.13
  status: DataModelStatus;
  created_by: string;
  created_at: string;
  updated_at: string;
};

// [từ FR] FR-11.02. Entity/store có sẵn; giữ nguyên ID của model nguồn (BR8).
type ReusableDataItem = {
  ref: EntityRef;                           // DataEntity hoặc DataStore
  source_project_id: string;
  source_version?: string;
  matched_requirement_ids: string[];
};

// [đề xuất] Một entity trong workspace. reuse: trỏ tới DataEntity có sẵn, giữ ID gốc.
type LogicalEntity = {
  entity: DataEntity;                       // đúng shape baseline
  mode: "reuse" | "extend" | "new";         // FR-11.02, giống OptionElement.mode của URD-10
  origin: Origin;                           // ai | manual | source
  assessment: AiAssessment;
  requirement_ids: string[];
  evidence_ids: string[];
  rationale?: string;
  assumptions: string[];                    // FR-11.12
  status: ReviewState;
};

// [đề xuất] Quan hệ R23 trong workspace.
type LogicalRelation = {
  id: string;                               // thành Relationship.id khi chuyển sang change
  source: string;                           // DataEntity.id
  target: string;
  cardinality: "1:1" | "1:N" | "N:1" | "N:M" | "unknown";   // [baseline] R23
  relation_name: string;                    // [baseline] R23, bắt buộc
  origin: Origin;
  assessment: AiAssessment;
  requirement_ids: string[];
  status: ReviewState;
};

// [từ FR] FR-11.06, FR-11.09.
type DataModelIssue = {
  id: string;
  kind:
    | "duplicate_attribute"        // DATA-002
    | "invalid_role"               // DATA-001
    | "missing_pk"                 // khóa chưa xác định
    | "fk_unresolved"              // DATA-004
    | "relation_incomplete"        // R23 thiếu cardinality/relation_name hoặc cardinality = unknown
    | "self_relation"              // ràng buộc R23
    | "same_name_attribute"        // cùng tên attribute ở nhiều entity, nghĩa có thể khác
    | "model_mismatch";            // FR-11.09: ERD/workspace lệch canonical model
  rule_id?: string;                // DATA-001..005 khi khớp rule baseline
  severity: "ERROR" | "WARNING" | "INFO";
  targets: string[];               // DataEntity.id / LogicalRelation.id
  message: string;
};

// [đề xuất] Bố cục ERD lưu riêng (FR-11.08); sửa bố cục không đổi model (BR6).
type ErdLayout = {
  workspace_id: string;
  positions: Record<string, { x: number; y: number }>;   // theo DataEntity.id
  hidden: string[];
};

// [từ FR] FR-11.10, FR-11.11. Chỉ là đề xuất; không có column type/index/partition (BR5).
type PhysicalMappingProposal = {
  entity_id: string;
  data_store: EntityRef;           // DataStore có sẵn hoặc đề xuất mới
  structure?: string;              // ví dụ tên bảng/bucket/collection, chỉ khi có căn cứ
  evidence_ids: string[];
  assessment: AiAssessment;
  status: ReviewState;
};

// [đề xuất] FR-11.13: so sánh hai revision của workspace hoặc hai model version.
type DataModelDiff = {
  from: string;                    // "rev:3" hoặc model version
  to: string;
  entities: { added: string[]; removed: string[]; changed: string[] };
  attributes: { entity_id: string; added: string[]; removed: string[]; changed: string[] }[];
  relations: { added: string[]; removed: string[]; changed: string[] };
};

// [R1] ProposedModelChange, ViewArtifact (V06), ArchitectureDecision — xem R1-IO URD-03/05/07.
```

## 4. Trạng thái

| Đối tượng | Lifecycle |
|---|---|
| `DataModelWorkspace.status` | `drafting` → `in_review` → `submitted` (đã tạo ProposedModelChange); → `stale` khi requirement set hoặc model nền đổi |
| `LogicalEntity.status`, `LogicalRelation.status`, `PhysicalMappingProposal.status` | `ReviewState`: `proposed` → `accepted` / `rejected` / `needs_clarification` |
| ERD (`ViewArtifact.sync_status`) | [R1] `synchronized` / `outdated` / `needs-review` / `generation-failed` |
| `ProposedModelChange.status` | [R1] theo AI-WORKFLOWS (FR-07.05) |

```typescript
type DataModelStatus = "drafting" | "in_review" | "submitted" | "stale";   // [đề xuất]
```

## 5. Ràng buộc I/O

- DataEntity là khái niệm logic; DataStore là nơi lưu. R10 (owns), R11 (accesses), R12 (stored-in) là ba quan hệ khác nhau (BR1, DATA-005).
- Quan hệ giữa hai DataEntity chỉ lưu dưới dạng Relationship R23 với `cardinality` và `relation_name` (BR2). Attribute `fk` không thay cho R23 (BR3).
- `role` của attribute chỉ là `pk`/`fk`/`important` (DATA-001); tên attribute duy nhất trong entity (DATA-002); nhiều `pk` được phép, báo INFO (DATA-003); `fk` không trỏ được tới entity/quan hệ nào thì báo theo DATA-004 (BR4).
- Không sinh column type, index, partition, cấu hình lưu trữ. `PhysicalMappingProposal` không có field cho các thứ đó và chỉ tạo khi `physical_mapping_enabled = true` (BR5, FR-11.11).
- ERD là view V06 sinh từ model/workspace. Sửa bố cục ghi vào `ErdLayout`; sửa entity/attribute ghi vào workspace, không ghi thẳng vào model (BR6).
- Chuyển workspace thành `ProposedModelChange[]` chỉ lấy item `accepted`; change đi qua validation (profile `draft`) và review của R1 (BR7, FR-11.15).
- Entity `mode: "reuse"` giữ nguyên `DataEntity.id` của model nguồn; không tạo bản sao với ID mới (BR8).
- AI chỉ tạo item `origin: "ai"`, `status: "proposed"`; accept/reject là việc của human có `change.review`.

## 6. Ví dụ (KBM)

Requirement `REQ-KBM-04` "Lưu lịch sử phiên bản tài liệu" → workspace đề xuất:

- `DE-DOCUMENT` (`mode: reuse`, giữ ID của baseline) attributes `document_id:pk`, `title:important`.
- `DE-DOCUMENT-VERSION` (`mode: new`, `origin: ai`, `assessment: inference`) attributes `version_id:pk`, `document_id:fk`, `uploaded_at`.
- `LogicalRelation` `REL-DOC-VER` `DE-DOCUMENT` → `DE-DOCUMENT-VERSION`, `cardinality: "1:N"`, `relation_name: "có"`.
- Issue: không có (fk `document_id` khớp R23). Nếu bỏ R23 thì có `fk_unresolved` (DATA-004, WARNING ở profile review).
- Sau khi Data Architect accept → 2 `ProposedModelChange` (create DataEntity, create Relationship R23) vào candidate R1.

> Ghi chú khi làm engine (2026-11-23): baseline KBM đã có `DE-DOCUMENT-VERSION` và quan hệ REL-186, nên test và smoke dùng `DE-VERSION-NOTE` (`DE-DOCUMENT-VERSION` → `DE-VERSION-NOTE`, `1:N`, "có ghi chú") làm entity mới.

## 7. Ghi chú triển khai (engine, 2026-11-23)

Code: `engine/src/datamodel-ops.ts`, CLI `sa-datamodel` (`engine/src/datamodel-cli.ts`), test `engine/tests/datamodel-ops.test.ts`.

- Ví dụ §6 đã cũ với fixture KBM hiện tại: baseline đã có `DE-DOCUMENT-VERSION` và quan hệ `REL-186`. Test và smoke dùng entity mới `DE-VERSION-NOTE` (pk `id`, fk `id_document_version`, `content:important`) và quan hệ `DE-DOCUMENT-VERSION` → `DE-VERSION-NOTE` `1:N` "có ghi chú".
- Nơi lưu `<store>/datamodel/<id>.json` [đề xuất].
- Field/kiểu thêm [đề xuất]: `owner_service` (Service.id, sinh R10 cho entity mới), `scope_requirement_ids`, `history` (snapshot từng revision cho FR-11.13), `validation` (gắn revision + fingerprint), `candidate_id`, `ErdLayout` nằm trong workspace, issue kind `duplicate_entity`, id mapping `PM-NNN`, id quan hệ `REL-<ws>-NNN`, id issue `DMI-NNN`.
- `submit` tạo `ReviewCandidate` `RC-<ws>-R<rev>`; gate chặn issue ERROR và finding ERROR `MOD-SCH/ID/REF` (như URD-10). Lỗi có sẵn của baseline (ví dụ FLOW-002 của KBM) không chặn.
- Output AI không phải JSON → lỗi `bad_response`, không ghi gì vào workspace.
- Chuyển `drafting → in_review` là lệnh riêng `start-review` (cần `model.edit`), vì reviewer chỉ có `change.review`.
