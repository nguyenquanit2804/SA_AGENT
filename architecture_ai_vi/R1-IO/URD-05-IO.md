# URD-05 — Architecture View Generation & Synchronization: Input / Output

> Tương ứng `../R1-CHI-TIET.md` §4 (URD-05), `../baseline/VIEW-SPECIFICATIONS.md`, `../baseline/validation-rules.yaml` (VIEW-001…005).

## 1. Input

| Input | Người/khâu cung cấp | Bắt buộc | Quyền cần | FR |
|---|---|---|---|---|
| `ArchitectureModel` đã validate: baseline version hoặc candidate | URD-04 / URD-07 | Có | `model.read` | FR-05.01 |
| View specification: 1 trong V01–V06 | Cấu hình nền tảng | Có | `model.read` | FR-05.01, FR-05.02 |
| Phạm vi + entity types + relationship types + mức chi tiết | Architect | Không (có mặc định theo view) | `model.read` | FR-05.03 |
| Bộ lọc: domain, system, application, flow, trạng thái model | Architect, Viewer | Không | `model.read` | FR-05.04 |
| Định dạng xuất: `mermaid` / `svg` / `png` | Người dùng | Có | `model.read` | FR-05.05 |
| Theme | Cấu hình nền tảng | Có (để tất định) | — | VIEW-SPEC §3 |
| Chỉnh sửa trình bày thủ công (Mermaid đã tinh chỉnh) | Architect | Không | `model.edit` | FR-05.09 |
| Use Case + Flow cụ thể (chỉ cho V05) | Architect | Có với V05 | `model.read` | VIEW-SPEC §2 |
| Yêu cầu tái sinh view khi model đổi (từ `ImpactReport.affected_views`) | URD-04, Architect | Không | `model.read` | FR-05.07 |
| Hai model version cần so sánh view | URD-07 | Khi so sánh | `model.read` | FR-05.12 |

## 2. Output

| Output | Khâu dùng tiếp | FR |
|---|---|---|
| `ViewArtifact` (Mermaid source + SVG/PNG + metadata) | URD-06 review, URD-07 publish, Git/coding agent | FR-05.01, FR-05.05, FR-05.06 |
| `ValidationFinding[]` nhóm VIEW | URD-06, URD-07 (cổng review §5.5) | FR-05.08, FR-05.10 |
| `ViewDiff` (tạm thời) | URD-06, URD-07 | FR-05.12 |
| `AuditRecord` khi sinh/sửa view | Audit | Cross-URD §1 |

## 3. Kiểu dữ liệu

```typescript
// [baseline] VIEW-SPECIFICATIONS.md §2
type ViewId = "V01" | "V02" | "V03" | "V04" | "V05" | "V06";
// V01 Application View, V02 Component Integration View, V03 Service Capability View,
// V04 Deployment View, V05 Sequence View, V06 Logical ERD

// [từ FR] FR-05.03, FR-05.04
type ViewRequest = {
  project_id: string;
  view_id: ViewId;
  model_ref: { baseline_version?: string; change_set_id?: string };
  scope?: EntityRef[];                     // ví dụ 1 System, hoặc UseCase + Flow cho V05
  entity_types?: EntityType[];
  relationship_types?: string[];
  detail_level?: string;
  // engine nhận nhiều giá trị mỗi chiều: trong một chiều là OR, giữa các chiều là AND
  filters?: { domain?: string[]; system?: string[]; application?: string[]; flow?: string[]; model_status?: string[] };
  format: "mermaid" | "svg" | "png";
  theme: string;
};

// [đề xuất] Baseline yêu cầu nội dung (FR-05.06, 05.08, 05.09, 05.11) nhưng chưa có type.
type ViewSyncStatus = "synchronized" | "outdated" | "needs-review" | "generation-failed";  // [từ FR] FR-05.11

type ViewArtifact = {
  id: string;
  project_id: string;
  view_id: ViewId;
  format: "mermaid" | "svg" | "png";
  content_uri: string;                     // file Mermaid / ảnh render
  model_version?: string;                  // baseline version đã dùng
  model_fingerprint: string;               // checksum model input, để phát hiện outdated (FR-05.08)
  view_spec_version: string;
  theme: string;
  element_refs: (EntityRef | RelationshipRef)[];  // FR-05.06
  generation_mode: "generated" | "manually_refined";  // FR-05.09
  sync_status: ViewSyncStatus;
  warnings: ValidationFinding[];           // FR-05.10, VIEW-004
  classification: DataClassification;      // kế thừa từ nguồn (SECURITY §4)
  generated_at: string;
  generated_by: string;
};

// [đề xuất] FR-05.12. Trạng thái diff chỉ nằm ở kết quả so sánh (VIEW-005).
type ViewDiff = {
  view_id: ViewId;
  key: string;                 // [đề xuất] V01, V05-FL-01… để tách các view V05 theo flow
  scope?: string;              // Flow ID cho V05
  status: "added" | "removed" | "changed" | "unchanged";   // [đề xuất] trạng thái cả view
  from_version: string;
  to_version: string;
  elements: { ref: EntityRef | RelationshipRef; kind: "added" | "modified" | "removed" | "unchanged" }[];
};
```

## 4. Trạng thái

`ViewArtifact.sync_status` là lifecycle riêng của view, tách khỏi lifecycle model:

| Status | Khi nào |
|---|---|
| `synchronized` | `model_fingerprint` khớp model đang xem |
| `outdated` | Model đổi sau lần sinh (FR-05.08); URD-04 `ImpactReport.affected_views` trỏ tới |
| `needs-review` | Có chỉnh sửa thủ công lệch model (VIEW-002) hoặc phần tử không biểu diễn được (VIEW-004) |
| `generation-failed` | Mermaid lỗi cú pháp, render lỗi, hoặc VIEW-001 ERROR |

## 5. Ràng buộc I/O

| Rule | Tên | Severity (draft/review/approved) |
|---|---|---|
| VIEW-001 | view-projection-references | ERROR / ERROR / ERROR |
| VIEW-002 | manual-diagram-drift | WARNING / WARNING / WARNING |
| VIEW-003 | no-silent-semantic-change | ERROR / ERROR / ERROR |
| VIEW-004 | unresolved-view-elements | WARNING / WARNING / WARNING |
| VIEW-005 | comparison-diff-is-transient | ERROR / ERROR / ERROR |

- Tất định: cùng model, view spec, theme → cùng output (VIEW-SPEC §3).
- Không bịa relationship hay chi tiết implementation; thiếu thì bỏ qua hoặc ghi `unknown`.
- V05 thể hiện tương tác logic, không có method signature, DTO, HTTP status. V06 không ngụ ý physical schema.
- Model là nguồn sự thật về ngữ nghĩa. Sửa view không được đổi model; muốn đổi ngữ nghĩa phải đi qua `ProposedModelChange` (VIEW-003).
- Khi model đổi: cập nhật view, giữ chỉnh sửa trình bày đã duyệt, không sinh đè mù quáng (VIEW-SPEC §4).
- Chỉ sinh view khi đã có evidence và phần tử model cần thiết (VIEW-SPEC §6).

- Cài đặt trong engine:
  - FR-05.04 (`engine/src/view-filter.ts`): lọc là phép chiếu trên bản sao model, model gốc không đổi. Mỗi chiều chọn hạt giống rồi mở xuống theo quan hệ chứa/sở hữu (R01–R04, R07, R08, R10, R12); flow lấy step (R17), use case (R16), actor (R15), đích của step (R18–R21) và service cung cấp capability (R07). Thêm hàng xóm trực tiếp làm ngữ cảnh. `model_status` loại entity khác trạng thái. Relationship giữ khi cả hai đầu còn [đề xuất, cần Model Steward chốt].
  - View đã lọc ghi `%% @filter {…}` trong bảng ánh xạ và `filters` trong `.view.json`, để VIEW-002/003 sinh lại đúng phạm vi.
  - FR-05.12 (`engine/src/view-compare.ts`): `compareViews` ghép view theo key, phân loại phần tử bằng `element_refs`, `diffModels` (update) và fact ngữ nghĩa của view. Kết quả chỉ in ra, không ghi file view, không sửa model (VIEW-005).

**Lệch tên view:** FR-05.02 liệt kê System Context, Application/Component, Service Interaction, Data, Business Flow, Deployment Topology. Bộ I/O dùng V01–V06 làm chuẩn; không có view System Context riêng (xem `../R1-CHI-TIET.md` §10).

## 6. Ví dụ pilot NAPAS

```yaml
view_artifact:
  id: VA-V05-0001
  project_id: PRJ-NAPAS-TRANSFER
  view_id: V05
  format: mermaid
  content_uri: views/v05-interbank-transfer.mmd
  model_fingerprint: "sha256:9f2c…"
  view_spec_version: "0.2"
  theme: default
  element_refs:
    - { type: UseCase, id: UC-INTERBANK-TRANSFER }
    - { type: Flow, id: FL-INTERBANK-TRANSFER-MAIN }
    - { type: Service, id: SVC-EPAY-TRANSFER }
  generation_mode: generated
  sync_status: synchronized
  warnings: []
  classification: internal
  generated_at: "2026-10-03T08:20:00Z"
  generated_by: wf.view-generator
```
