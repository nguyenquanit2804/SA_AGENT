# URD-09 — Architecture Context & Capability Discovery: Input / Output

> Nguồn: `../urds/R2/URD-09 — Architecture Context & Capability Discovery.md`. Kiểu dùng chung: [00-COMMON-TYPES.md](00-COMMON-TYPES.md), `../R1-IO/00-COMMON-TYPES.md`.

## 1. Input

| Input | Người/khâu cung cấp | Bắt buộc | Quyền cần | FR |
|---|---|---|---|---|
| `RequirementSet` (id + version), chọn requirement trong scope | URD-08 | Có | `model.read` | FR-09.01 |
| Design scope: business domain, use case, system liên quan | Solution Architect | Có (ít nhất một) | `model.edit` | FR-09.01 |
| Các nguồn context: baseline approved của project hiện tại và các project khác người dùng được đọc | URD-07 (R1) | Có (ít nhất một) | `model.read` trên từng project | FR-09.02, BR1 |
| Từ khoá tìm kiếm, loại entity, project | Solution Architect | Không | `model.read` | FR-09.02 |
| `ArchitectureDecision[]`, `GovernanceException[]` của project nguồn | URD-07 (R1) | Không | `model.read` | FR-09.06 |
| Standards/constraints cấu hình: `{ id, text, mandatory }` | Enterprise Architect | Không | `model.edit` | FR-09.06, BR7 |
| Quyết định của SA với context item: add, remove, confirm | Solution Architect (human) | Khi review | `change.review` | FR-09.10 |
| Lệnh chạy lại khi requirement hoặc baseline đổi | Solution Architect | Không | `change.propose` | FR-09.12 |

## 2. Output

| Output | Khâu dùng tiếp | FR |
|---|---|---|
| `SearchHit[]` (entity, relationship, view) theo project được phép | SA chọn đưa vào package | FR-09.02 |
| `ArchitectureContextPackage` | URD-10, URD-11 | FR-09.08 |
| `ContextItem[]` (capability, service, interface, data entity, integration, reusable asset, dependency) | URD-10 `OptionElement` reuse | FR-09.03..09.05 |
| `ContextConstraint[]` (standard, technology, security, decision) | URD-10 constraint, URD-12 compliance | FR-09.06 |
| `ContextGap[]` | URD-10 unresolved items | FR-09.07 |
| `ImpactedElement[]` | URD-10, URD-12 | FR-09.11 |
| `stale` flag + lý do khi đầu vào đổi | SA chạy lại | FR-09.12 |
| `AuditRecord` (`context.*`) | URD-07 audit | Cross-URD R1 |

## 3. Kiểu dữ liệu

```typescript
// [từ FR] FR-09.08 + BR6
type ArchitectureContextPackage = {
  id: string;
  project_id: string;
  requirement_set: { id: string; version: number };
  scope: { domains: string[]; use_cases: string[]; systems: string[]; requirement_ids: string[] };
  sources: ContextSource[];          // BR6: phiên bản nguồn dùng
  items: ContextItem[];
  constraints: ContextConstraint[];
  gaps: ContextGap[];
  impacted: ImpactedElement[];
  limitations: string[];             // FR-09.09
  status: "draft" | "confirmed" | "stale";
  stale_reasons?: string[];
  created_at: string; created_by: string;
};

// [từ FR] FR-09.09, BR4
type ContextSource = {
  project_id: string;
  baseline_version: string;          // ArchitectureBaselineVersion.version
  model_version: string;             // ArchitectureMetadata.model_version
  model_checksum: string;
};

// [từ FR] FR-09.03..09.05. ref giữ nguyên ID và project của nguồn (BR4).
type ContextItem = {
  id: string;
  kind: "capability" | "service" | "system" | "interface" | "data_entity" | "data_store" | "integration" | "dependency" | "event";
  ref: EntityRef | RelationshipRef;
  source_project_id: string;
  name: string;
  reusable: boolean;                 // FR-09.04
  overlap_with?: string[];           // FR-09.05: item khác cùng chức năng
  requirement_ids: string[];         // lý do được chọn
  match: "confirmed" | "inferred" | "search_hit";   // BR3
  confidence?: number;
  status: ReviewState;
  origin: Origin;                    // "manual" khi SA tự thêm (FR-09.10)
};

// [từ FR] FR-09.06, BR7
type ContextConstraint = {
  id: string;
  kind: "standard" | "technology" | "security" | "decision" | "exception";
  text: string;
  mandatory: boolean;                // bắt buộc vs gợi ý/best practice
  source: { project_id?: string; decision_id?: string; exception_id?: string; config_id?: string };
};

// [từ FR] FR-09.07, BR2: "không tìm thấy" chỉ là gap, không phải kết luận không tồn tại.
type ContextGap = {
  id: string;
  kind: "unmapped_capability" | "unclear_dependency" | "needs_verification" | "not_found";
  requirement_ids: string[];
  ref?: EntityRef;
  description: string;
};

// [từ FR] FR-09.11
type ImpactedElement = { ref: EntityRef; project_id: string; reason: string; requirement_ids: string[] };

// [đề xuất] FR-09.02
type SearchHit = { project_id: string; kind: "entity" | "relationship" | "view"; id: string; type: string; name: string; score: number };
```

## 4. Trạng thái

- `ArchitectureContextPackage.status`: `draft` → `confirmed` (SA xác nhận, human) → `stale` khi `RequirementSet.version` hoặc baseline nguồn đổi. `stale` → chạy lại tạo package `draft` mới.
- `ContextItem.status`: `ReviewState`. Item `origin: "manual"` khởi tạo `accepted`.
- URD-10 chỉ dùng item `accepted` của package `confirmed`.

## 5. Ràng buộc I/O

- Chỉ đọc baseline của project mà actor có `model.read` (BR1). Project không có quyền không xuất hiện trong kết quả, kể cả số lượng.
- Không ghi gì vào baseline nguồn; package chỉ giữ tham chiếu (BR5, AC6).
- Mỗi item giữ nguyên `ref.id` và `source_project_id` của nguồn (BR4).
- `match`: `confirmed` khi item có trong baseline approved và trùng requirement theo liên kết tường minh (`UseCase.requirement_refs`, `RequirementLink`); `inferred` khi khớp theo tên/quan hệ; `search_hit` khi chỉ khớp từ khoá (BR3).
- Requirement không khớp item nào sinh `ContextGap` kind `not_found` với mô tả "chưa tìm thấy trong repository", không kết luận "không tồn tại" (BR2).
- Constraint lấy từ `ArchitectureDecision` `accepted` hoặc cấu hình; `mandatory` chỉ true khi nguồn đánh dấu bắt buộc (BR7).
- Package ghi `requirement_set.version` và `sources[].model_checksum` để phát hiện stale (BR6, FR-09.12).

## 6. Ví dụ (KBM)

```text
Requirement: REQ-KBM-001 upload tài liệu, REQ-KBM-003 tìm kiếm p95 ≤ 2s
Source: PRJ-KBM baseline v2 (model 0.2.0, checksum sha256:…)
Items:  SVC-FILE (service, reusable, confirmed qua UseCase UC-01.requirement_refs)
        SVC-RETRIEVAL (service, reusable, inferred theo tên "search")
        DS-MINIO (data_store, reusable)
Constraint: ADR-005 "AI không phê duyệt" (decision, mandatory)
Gap: REQ-KBM-003 không có capability đo latency → not_found "chưa tìm thấy trong repository"
```
