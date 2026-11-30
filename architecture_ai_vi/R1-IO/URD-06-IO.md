# URD-06 — AI-assisted Architecture Review Workspace: Input / Output

> Tương ứng `../R1-CHI-TIET.md` §4 (URD-06), `../baseline/GOVERNANCE.md`, `../baseline/VERSIONING-AND-CHANGE.md`, `../baseline/AI-WORKFLOWS.md`.

## 1. Input

| Input | Người/khâu cung cấp | Bắt buộc | Quyền cần | FR |
|---|---|---|---|---|
| Candidate model (entity, relationship, flow đề xuất) | URD-04 | Có | `model.read` | FR-06.01 |
| `ModelDiff` candidate ↔ model hiện tại | URD-04 | Có | `model.read` | FR-06.02 |
| `DiscoveryAssertion[]`, `ProposedModelChange[]` | URD-03 | Có | `model.read` | FR-06.04, FR-06.05 |
| `EvidenceFragment[]` + `SourceArtifact` để mở nguồn | URD-02 | Có | `source.read` | FR-06.03 |
| `DiscoveryIssue[]` (xung đột, gap) + `ValidationReport` | URD-03, URD-04 | Có | `model.read` | FR-06.10 |
| `ViewArtifact[]` của candidate | URD-05 | Không | `model.read` | FR-06.01 |
| Quyết định review từng item: accept / reject / request_changes | Reviewer, Architect | Có | `change.review` | FR-06.05 |
| Chỉnh sửa candidate (thuộc tính, relationship, flow step) | Architect | Không | `model.edit` | FR-06.06 |
| Comment, câu hỏi, rationale | Mọi người review | Không | `change.review` | FR-06.09 |
| Lựa chọn change đưa vào ChangeSet | Architect | Có | `change.propose` | FR-06.11 |

Khi URD-02 và URD-03 chưa có, engine nhận candidate qua một file `CandidatePackage` [đề xuất] (YAML/JSON, lệnh `sa-review open --package`). Gói gồm assertion, proposed change, artifact, fragment và issue. Khi có URD-03, `DiscoveryRun` sinh gói này.

## 2. Output

| Output | Khâu dùng tiếp | FR |
|---|---|---|
| `ReviewItemDecision[]` | Cập nhật `DiscoveryAssertion.status`, `ProposedModelChange.status`; audit | FR-06.05, FR-06.09, FR-06.12 |
| `ReviewComment[]` | Người review, URD-03 (nếu cần discovery thêm) | FR-06.09 |
| `ProposedModelChange` mới/sửa từ chỉnh sửa của SA | URD-04 validate | FR-06.06 |
| `ValidationReport` sau chỉnh sửa (gọi URD-04) | URD-06, URD-07 | FR-06.07 |
| `ChangeSet` (status `proposed` → `in_review`) | URD-07 | FR-06.11, FR-06.13 |
| Yêu cầu discovery bổ sung | URD-03 (`DiscoveryRun` mới) | FR-06.13 |
| `AuditRecord` | Audit | FR-06.12 |

## 3. Kiểu dữ liệu

```typescript
// [baseline] GOVERNANCE.md §4
type ReviewDecision = "accept" | "reject" | "request_changes";

// [từ FR] FR-06.05, FR-06.09, FR-06.12 (người, thời điểm, hành động, lý do)
type ReviewItemDecision = {
  id: string;
  project_id: string;
  item: { kind: "assertion" | "proposed_change"; id: string };
  decision: ReviewDecision;
  rationale?: string;
  reviewer_id: string;
  decided_at: string;
};

// [từ FR] FR-06.09
type ReviewComment = {
  id: string;
  project_id: string;
  item: { kind: "assertion" | "proposed_change" | "finding" | "change_set"; id: string };
  kind: "comment" | "question";
  text: string;
  author_id: string;
  created_at: string;
};

// [baseline] VERSIONING-AND-CHANGE.md §4
type ArchitectureChange = {
  id: string;
  target: EntityRef | RelationshipRef;
  operation: "create" | "update" | "delete";
  before?: unknown;
  after?: unknown;
  assertion_ids: string[];
  evidence_ids: string[];
  rationale: string;
  // proposed_change_id?: string;   [đề xuất] để nối ngược về ProposedModelChange (README)
};

type ChangeSet = {
  id: string;
  project_id: string;
  base_version: string;
  changes: ArchitectureChange[];
  status: "proposed" | "in_review" | "approved" | "rejected" | "applied";
  created_by: string;
  created_at: string;
  reviewed_by?: string;
  approved_by?: string;
  applied_version?: string;
};

// [đề xuất] gói candidate đưa vào review (engine/src/review-ops.ts). Cần Model Steward chốt.
type CandidatePackage = {
  id: string;
  project_id: string;
  base_version: string;              // version trong BaselineStore (URD-07)
  run_id?: string;                   // DiscoveryRun sinh ra gói
  assertions: DiscoveryAssertion[];
  proposed_changes: ProposedModelChange[];
  artifacts?: SourceArtifact[];
  fragments?: EvidenceFragment[];
  issues?: DiscoveryIssue[];
};

// [đề xuất] FR-06.06: lịch sử SA sửa đề xuất AI (bản trước / bản sau).
type ProposalEdit = {
  id: string;
  change_id: string;
  previous: { after?: unknown; before?: unknown; rationale: string };
  next: { after?: unknown; before?: unknown; rationale: string };
  edited_by: string;
  edited_at: string;
  note?: string;
};

// [đề xuất] FR-06.13: yêu cầu discovery bổ sung gửi URD-03.
type DiscoveryRequest = {
  id: string;
  candidate_id: string;
  reason: string;
  refs: (EntityRef | RelationshipRef)[];
  requested_by: string;
  requested_at: string;
};

// [đề xuất] trạng thái candidate trong review, tách khỏi lifecycle model và status ChangeSet.
type CandidateStatus = "in_review" | "ready_for_review" | "needs_discovery";
```

Engine lưu candidate ở `<store>/reviews/<id>.json` [đề xuất], gồm gói trên cộng `status`, `decisions`, `comments`, `edits`, `discovery_requests`, ChangeSet nháp và validation gần nhất (kèm fingerprint model).

## 4. Trạng thái

Ánh xạ từ quyết định review sang status của từng đối tượng (mỗi đối tượng giữ field status riêng):

| `ReviewDecision` | `DiscoveryAssertion.status` | `ProposedModelChange.status` |
|---|---|---|
| `accept` | `accepted` | `accepted` |
| `reject` | `rejected` | `rejected` |
| `request_changes` | `needs_clarification` | giữ `in_review` |

`ChangeSet.status` ở URD-06: tạo ra với `proposed`, chuyển `in_review` khi SA đánh dấu sẵn sàng review (FR-06.13). `approved` / `rejected` / `applied` do URD-07 đặt. Sau khi gửi, status của change lấy theo URD-07 và không còn quyết định hay sửa được ở URD-06.

`CandidateStatus` [đề xuất]: mở ra là `in_review`; `ready_for_review` khi ChangeSet đã gửi URD-07; `needs_discovery` khi reviewer yêu cầu discovery bổ sung.

## 5. Ràng buộc I/O

- Chỉ `ProposedModelChange` có status `accepted` được đưa vào `ChangeSet.changes`.
- `ArchitectureChange` phải chép nguyên `assertion_ids`, `evidence_ids`, `rationale` từ change gốc (truy vết, Cross-URD §2).
- `ChangeSet.base_version` phải là một `ArchitectureBaselineVersion` có thật; lệch base → URD-07 báo xung đột (FR-07.10).
- Chạy lại validation (URD-04) sau mỗi chỉnh sửa và trước khi chuyển `in_review` (FR-06.07); finding ERROR chưa xử lý vẫn hiển thị (FR-06.10).
- Review được theo nhóm: entities, relationships, data, flows, interfaces, topology (FR-06.08).
- Confidence chỉ để tham khảo; không thay evidence và không tự chấp nhận (FR-03.07).
- AI workflow không được ghi `ReviewItemDecision` (`actor_kind` của audit phải là `human`).
- Quyền theo role: review cần `change.review`, sửa cần `model.edit`, tạo ChangeSet cần `change.propose` (FR-06.14).
- Reject và request_changes phải có rationale. Một change chỉ thuộc tối đa một ChangeSet.
- Chuyển `ready_for_review` bị chặn khi ChangeSet lệch nội dung change hiện tại, validation đã cũ, hoặc còn mục mở mà SA chưa xác nhận.
- Không xoá assertion, proposed change hay lịch sử (quyết định, comment, lần sửa, yêu cầu discovery).

## 6. Ví dụ pilot NAPAS

```yaml
review_item_decision:
  id: RD-0001
  project_id: PRJ-NAPAS-TRANSFER
  item: { kind: proposed_change, id: PMC-0001 }
  decision: accept
  rationale: "Khớp PaymentController.java:42-60"
  reviewer_id: u.sa01
  decided_at: "2026-10-04T10:00:00Z"
change_set:
  id: CS-0001
  project_id: PRJ-NAPAS-TRANSFER
  base_version: "1"
  changes:
    - id: AC-0001
      target: { type: Interface, id: IF-EPAY-INTERBANK-API }
      operation: create
      after: { id: IF-EPAY-INTERBANK-API, name: "Interbank Transfer API" }
      assertion_ids: [DA-0001]
      evidence_ids: [EF-EPAY-0001]
      rationale: "Controller expose endpoint chuyển khoản liên ngân hàng"
  status: in_review
  created_by: u.sa01
  created_at: "2026-10-04T10:05:00Z"
```
