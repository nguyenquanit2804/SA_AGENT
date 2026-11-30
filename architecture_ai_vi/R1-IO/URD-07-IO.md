# URD-07 — Architecture Versioning, Decisions & Baseline Governance: Input / Output

> Tương ứng `../R1-CHI-TIET.md` §4 (URD-07), `../baseline/VERSIONING-AND-CHANGE.md`, `../baseline/GOVERNANCE.md`, `../baseline/DECISION-LOG.md`.

## 1. Input

| Input | Người/khâu cung cấp | Bắt buộc | Quyền cần | FR |
|---|---|---|---|---|
| `ChangeSet` status `in_review` | URD-06 | Có | `change.review` | FR-07.03, FR-07.07 |
| `ValidationReport` profile `review` / `approved` | URD-04 | Có | `model.validate` | FR-07.08 |
| `ImpactReport`, `ModelDiff` | URD-04 | Có | `model.read` | FR-07.04 |
| `ViewArtifact[]` bắt buộc, đã đồng bộ | URD-05 | Có | `model.read` | GOVERNANCE §5.5 |
| Quyết định phê duyệt + rationale | Approver | Có | `baseline.approve` | FR-07.09 |
| Lệnh publish | Approver / Model Steward | Có | `baseline.publish` | FR-07.08 |
| Đề nghị `GovernanceException` (rule, phạm vi, lý do, rủi ro, thời hạn) | Architect; duyệt bởi role có thẩm quyền | Không | `baseline.approve` | FR-07.12 |
| `ArchitectureDecision` (ADR) | Architect | Không | `model.edit` | FR-07.06 |
| Lệnh rollback về version X | Model Steward | Không | `baseline.publish` | FR-07.11 |
| Model cần migrate + schema version đích | Model Steward | Không | `model.edit` | FR-07.14 |

## 2. Output

| Output | Khâu dùng tiếp | FR |
|---|---|---|
| `ArchitectureBaselineVersion` (approved, bất biến) | Mọi URD đọc baseline; URD-05 sinh lại view | FR-07.01, FR-07.02 |
| Snapshot `ArchitectureModel` của version (lifecycle `approved`) | URD-04, URD-05, Git | FR-07.02 |
| `ApprovalRecord[]` | Audit, truy vết | FR-07.09 |
| `ChangeSet` cập nhật status + `applied_version` | Truy vết | FR-07.03 |
| `ArchitectureDecision[]` | Truy vết baseline | FR-07.06 |
| `GovernanceException[]` | URD-04 (tính `passed`) | FR-07.12 |
| `PublishGateResult` | Approver | FR-07.08 |
| `ConflictReport` | Architect | FR-07.10 |
| `MigrationReport` | Model Steward | FR-07.14 |
| `BaselineLink` | Workspace URD-01 | FR-07.15 |
| `AuditRecord` | Audit | FR-07.13 |

## 3. Kiểu dữ liệu

```typescript
// [baseline] VERSIONING-AND-CHANGE.md §3
type VersionStatus = "draft" | "in_review" | "approved" | "superseded";

type ArchitectureBaselineVersion = {
  id: string;
  project_id: string;
  version: string;                 // tăng dần, bất biến: "1", "2", …
  parent_version?: string;
  status: VersionStatus;
  model_checksum?: string;
  created_by: string;
  created_at: string;
  approved_by?: string;
  approved_at?: string;
  change_set_id?: string;
};

// [baseline] AI-WORKFLOWS: lifecycle ProposedModelChange (FR-07.05).
// Engine giữ theo ArchitectureChange.id vì ArchitectureChange không có field status.
type ProposalStatus = "proposed" | "in_review" | "accepted" | "rejected" | "applied" | "superseded";

// [đề xuất] Người/tiến trình thực hiện thao tác; chỉ "human" được approve/publish.
type ActorKind = "human" | "ai_workflow" | "system";

// [baseline] GOVERNANCE.md §4
type BaselineLifecycle = "draft" | "review" | "approved";
type ApprovalRecord = {
  id: string;
  baseline_version: string;
  decision: ReviewDecision;        // "accept" | "reject" | "request_changes"
  reviewer_id: string;
  decided_at: string;
  rationale?: string;
};

// [baseline] GOVERNANCE.md §6
type GovernanceException = {
  id: string;
  rule_id: string;
  scope: EntityRef[];
  rationale: string;
  risk_assessment: string;
  compensating_controls?: string[];
  owner: string;
  approved_by: string;
  approved_at: string;
  expires_at?: string;
  status: "active" | "expired" | "revoked";
};

// [baseline] DECISION-LOG.md
type DecisionStatus = "proposed" | "accepted" | "superseded" | "rejected";
type ArchitectureDecision = {
  id: string;
  title: string;
  status: DecisionStatus;
  date?: string;
  decision_maker?: string;
  context: string;
  decision: string;
  rationale: string[];
  consequences: string[];
  supersedes?: string[];
};

// [từ FR] FR-07.08: kiểm lifecycle, finding, approval bắt buộc, exception
type PublishGateResult = {
  change_set_id: string;
  validation_report_id: string;
  checks: {
    lifecycle_ok: boolean;
    no_uncovered_errors: boolean;
    mandatory_approvals_ok: boolean;
    exceptions_valid: boolean;
    required_views_synchronized: boolean;   // GOVERNANCE §5.5
  };
  passed: boolean;
  blocking_findings: string[];              // finding id
};

// [từ FR] FR-07.10
type ConflictReport = {
  change_set_id: string;
  base_version: string;
  current_version: string;
  conflicting_refs: (EntityRef | RelationshipRef)[];
};

// [từ FR] FR-07.14
type MigrationReport = {
  from_schema_version: string;     // ví dụ "0.1"
  to_schema_version: string;       // "0.2"
  migrated: boolean;
  errors: ValidationFinding[];
  unresolved_refs: (EntityRef | RelationshipRef)[];
};

// [từ FR] FR-07.15
type BaselineLink = {
  project_id: string;
  baseline_version: string;
  model_version: string;           // schema model, ví dụ "0.2"
  validation_report_id: string;
  decision_ids: string[];
  approval_ids: string[];
};
```

## 4. Trạng thái

Ba lifecycle, mỗi cái một field riêng:

| Đối tượng | Field | Chuyển trạng thái |
|---|---|---|
| ChangeSet | `ChangeSet.status` | `in_review` → `approved` / `rejected` → `applied` (khi tạo xong version) |
| Version | `ArchitectureBaselineVersion.status` | `draft` → `in_review` → `approved`; version cũ → `superseded` khi có version approved mới |
| Nội dung model | `ArchitectureMetadata.lifecycle` (`BaselineLifecycle`) | `draft` → `review` → `approved` = profile validation đã đạt |
| Exception | `GovernanceException.status` | `active` → `expired` (quá `expires_at`) / `revoked` |
| ADR | `ArchitectureDecision.status` | `proposed` → `accepted` / `rejected`; `accepted` → `superseded` |

Khi publish thành công: các `ProposedModelChange` trong ChangeSet chuyển `applied` (FR-07.05).

## 5. Ràng buộc I/O

Cổng publish (GOVERNANCE §5, FR-07.08). `PublishGateResult.passed = true` chỉ khi:
1. `ValidationReport` chạy profile `approved` trên đúng model sẽ publish, và `passed = true`.
2. Mọi ERROR còn lại được bao bởi `GovernanceException` `active`, khớp `rule_id` và `scope`. Exception không bao được lỗi schema, ID hay dangling reference (MOD-SCH-*, MOD-ID-*, MOD-REF-001).
3. Có đủ `ApprovalRecord` với `decision = accept` từ người giữ `baseline.approve`.
4. View bắt buộc ở `synchronized`.
5. Evidence và assumption chưa giải quyết được hiển thị cho người duyệt.

Ràng buộc khác:
- Version `approved` là bất biến; mọi sửa tạo version mới với `parent_version` (FR-07.02).
- Rollback = tạo version mới có nội dung của version cũ; không sửa, không xóa lịch sử (FR-07.11).
- `ChangeSet.base_version` khác version approved hiện tại → `ConflictReport`, không tự merge (FR-07.10).
- Entity ID và relationship ID giữ ổn định qua version, trừ migration được ủy quyền (MOD-ID-003).
- AI workflow không phê duyệt, không publish; `ApprovalRecord.reviewer_id` phải là người.
- Ghi `AuditRecord` cho change, review, approval, publication, exception (FR-07.13).

## 6. Ví dụ pilot NAPAS

```yaml
approval:
  id: AP-0001
  baseline_version: "2"
  decision: accept
  reviewer_id: u.approver01
  decided_at: "2026-10-05T09:00:00Z"
  rationale: "Không còn ERROR; WARNING đã ghi nhận"
baseline_version:
  id: BV-PRJ-NAPAS-2
  project_id: PRJ-NAPAS-TRANSFER
  version: "2"
  parent_version: "1"
  status: approved
  model_checksum: "sha256:9f2c…"
  created_by: u.sa01
  created_at: "2026-10-05T08:50:00Z"
  approved_by: u.approver01
  approved_at: "2026-10-05T09:00:00Z"
  change_set_id: CS-0001
exception:
  id: GE-0001
  rule_id: REL-INT-002
  scope: [{ type: ServiceCapability, id: CAP-NAPAS-SETTLE }]
  rationale: "NAPAS là external system, không có evidence về interface nội bộ"
  risk_assessment: "Thấp; chỉ ảnh hưởng mô tả phía NAPAS"
  owner: u.sa01
  approved_by: u.approver01
  approved_at: "2026-10-05T08:55:00Z"
  expires_at: "2027-04-05T00:00:00Z"
  status: active
```
