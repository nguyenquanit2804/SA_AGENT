# URD-01 — Project & Architecture Workspace Management: Input / Output

> Tương ứng `../R1-CHI-TIET.md` §4 (URD-01). Kiểu dùng chung xem [00-COMMON-TYPES.md](00-COMMON-TYPES.md).

## 1. Input

| Input | Người/khâu cung cấp | Bắt buộc | Quyền cần | FR |
|---|---|---|---|---|
| Thông tin project: ID, tên, mô tả, business domain, owner, mục tiêu | Project Owner | Có (trừ mô tả, mục tiêu) | — (quản trị project, xem ghi chú) | FR-01.01, FR-01.02 |
| Scope: systems, applications, business flows, môi trường, giới hạn khảo sát | Project Owner / Architect | Có, tối thiểu 1 ranh giới | — | FR-01.03 |
| Thành viên + vai trò (+ permission bổ sung, thời hạn) | Project Owner | Có, ít nhất 1 `project_owner` | — | FR-01.04 |
| Template project (cấu hình và scope mẫu) | Project Owner | Không | — | FR-01.09 |
| Lệnh đổi trạng thái project | Project Owner | Khi cần | — | FR-01.07 |

Ghi chú: baseline chưa có `Permission` cho quản trị project (`Permission` chỉ có source/model/change/baseline/audit). Ở đây giả định thao tác này thuộc role `project_owner`; nên chốt bằng ADR.

## 2. Output

| Output | Khâu dùng tiếp | FR |
|---|---|---|
| `Project` | Mọi URD dùng `project_id` | FR-01.01, FR-01.02, FR-01.07 |
| `ProjectScope` | URD-02 (giới hạn nguồn), URD-03 (phạm vi discovery), URD-05 (bộ lọc view) | FR-01.03 |
| `ProjectAccessGrant[]` | Authorization service, mọi URD | FR-01.04 |
| `WorkspaceSummary` | Màn hình workspace, Project Owner | FR-01.05, FR-01.06 |
| `AuditRecord[]` | URD-07 audit trail, `audit.read` | FR-01.08 |

## 3. Kiểu dữ liệu

```typescript
// [từ FR] FR-01.02 + FR-01.07. Baseline chưa có type Project.
type ProjectStatus = "active" | "on-hold" | "completed" | "archived";

type Project = {
  id: string;
  name: string;
  description?: string;
  business_domain: string;
  owner: string;                 // principal_id
  objectives?: string[];
  status: ProjectStatus;
  template_id?: string;          // [đề xuất] FR-01.09: ghi template đã dùng
};

// [từ FR] FR-01.03. Các ranh giới là tên/ID ứng viên, KHÔNG phải entity trong model.
type ProjectScope = {
  project_id: string;
  systems: string[];
  applications: string[];
  business_flows: string[];
  environments: string[];        // ví dụ "prod", "dr" (khớp Environment trong MODEL-SPECIFICATION)
  limits: string[];              // giới hạn khảo sát, ví dụ "không khảo sát nội bộ NAPAS"
};

// [baseline] SECURITY-AND-DATA-GOVERNANCE.md §3
type ProjectAccessGrant = {
  id: string;
  project_id: string;
  principal_id: string;
  role: ProjectRole;
  permissions?: Permission[];
  granted_by: string;
  granted_at: string;
  expires_at?: string;
};

// [từ FR] FR-01.05 + FR-01.06. Là phép tổng hợp, không lưu như nguồn sự thật.
type WorkspaceSummary = {
  project_id: string;
  sources: { total: number; by_ingest_status: Record<string, number> };       // URD-02
  discovery: { last_run_id?: string; open_assertions: number };              // URD-03
  model: { current_version?: string; candidate_change_sets: number };        // URD-04
  validation: { last_report_id?: string; errors: number; warnings: number }; // URD-04
  review: { pending_items: number };                                         // URD-06
  baseline: { latest_approved_version?: string };                            // URD-07
  linked: {                                                                  // FR-01.06
    artifact_ids: string[]; assertion_ids: string[]; change_ids: string[];
    view_ids: string[]; decision_ids: string[]; model_versions: string[];
  };
};
```

## 4. Trạng thái

`Project.status`: `active` → `on-hold` ↔ `active` → `completed` → `archived`. Lifecycle này độc lập với ingest, assertion, change, baseline (Cross-URD §3). Project `archived` chỉ còn đọc.

## 5. Ràng buộc I/O

- Mọi object ở URD-02…07 phải mang `project_id` của một `Project` tồn tại (FR-01.06).
- Tên 4 hệ thống trong scope chỉ là ranh giới, không tự sinh entity `System` (ràng buộc pilot, R1-CHI-TIET §7).
- Role cấp permission mặc định; permission hiệu lực do authorization service đánh giá. AI workflow không được nhận `baseline.approve` / `baseline.publish`.
- Ghi `AuditRecord` khi tạo/sửa/đổi trạng thái project, cấp/thu hồi quyền (FR-01.08).
- Cài đặt trong engine (`engine/src/project-ops.ts`, CLI `sa-project`):
  - `Project` + `ProjectScope` lưu ở `<store>/project.json` dạng `ProjectFile { project, scope }` [đề xuất]. Thành viên là `ProjectAccessGrant` trong `store.json`.
  - `ProjectTemplate { id, name, description?, business_domain?, objectives?, scope? }` [đề xuất], xuất bằng `template-export`. Giá trị nhập khi tạo được ưu tiên hơn giá trị trong template.
  - Baseline không có permission riêng cho quản trị project. Vì vậy sửa thông tin, đổi trạng thái và cấp/thu hồi thành viên cần một người có grant `project_owner` còn hiệu lực [đề xuất, cần ADR]. Sửa scope cần `project_owner` hoặc `model.edit`.
  - Thu hồi grant đặt `expires_at = now` và giữ lại bản ghi. Phải còn ít nhất một `project_owner`.

## 6. Ví dụ pilot NAPAS

```yaml
project:
  id: PRJ-NAPAS-TRANSFER
  name: Chuyển khoản liên ngân hàng NAPAS
  business_domain: payments
  owner: u.po01
  status: active
scope:
  systems: [Mobile Banking, ePayment, Core Banking, NAPAS]
  business_flows: [interbank-transfer]
  environments: [prod, dr]
  limits: ["NAPAS là external system, không khảo sát nội bộ"]
grants:
  - { id: G-1, project_id: PRJ-NAPAS-TRANSFER, principal_id: u.sa01, role: architect,
      granted_by: u.po01, granted_at: "2026-10-01T09:00:00Z" }
```
