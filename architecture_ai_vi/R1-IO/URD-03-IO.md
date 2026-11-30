# URD-03 — AI-powered Architecture Reverse Engineering: Input / Output

> Tương ứng `../R1-CHI-TIET.md` §4 (URD-03), `../baseline/AI-WORKFLOWS.md`, `../baseline/EVIDENCE-SPECIFICATION.md`.

## 1. Input

| Input | Người/khâu cung cấp | Bắt buộc | Quyền cần | FR |
|---|---|---|---|---|
| Lệnh chạy discovery + phạm vi (toàn project hoặc chọn) | Architect | Có | `change.propose` | FR-03.01 |
| `EvidenceFragment[]` (+ `SourceArtifact`), trừ fragment bị flag `irrelevant`/`outdated` | URD-02 | Có | `source.read` | FR-02.12, FR-03.05 |
| Model hiện tại: baseline approved mới nhất hoặc model `draft` | URD-04 / URD-07 | Không (lần đầu có thể rỗng) | `model.read` | FR-03.10 |
| Canonical schema v0.2 (13 entity type) | `baseline/architecture.schema.md` | Có | — | FR-03.02 |
| Relationship catalogue R01–R23 | `baseline/relationships.yaml` | Có | — | FR-03.03 |
| Validation rules (61 rule) | `baseline/validation-rules.yaml` | Có | — | FR-03.14 |
| Cấu hình workflow + mô hình AI | Architect theo chính sách nền tảng | Có | — | FR-03.13 |
| Trigger chạy lại khi nguồn đổi (`SourceChangeImpact`) | URD-02 | Không | — | FR-03.11 |

## 2. Output

| Output | Khâu dùng tiếp | FR |
|---|---|---|
| `DiscoveryRun` | Workspace, tái lập workflow | FR-03.12, FR-03.14 |
| `DiscoveryAssertion[]` | URD-06 review, `ProposedModelChange.assertion_ids` | FR-03.02, FR-03.03, FR-03.04, FR-03.05, FR-03.06, FR-03.07 |
| `ProposedModelChange[]` | URD-04 (apply lên candidate, validate draft), URD-06 | FR-03.10 |
| `DiscoveryIssue[]` (conflict, duplicate, unclear, gap) | URD-06 (FR-06.10) | FR-03.08, FR-03.09 |

## 3. Kiểu dữ liệu

```typescript
// [baseline] EVIDENCE-SPECIFICATION.md §3
type DiscoveryAssertion = {
  id: string;
  project_id: string;
  subject?: EntityRef;
  predicate: string;
  proposed_value: unknown;
  evidence_ids: string[];
  assessment: "fact" | "inference" | "assumption" | "unknown";   // FR-03.06
  confidence?: number;
  status: "proposed" | "accepted" | "rejected" | "needs_clarification";
  rationale?: string;
  created_at: string;
};

// [baseline] AI-WORKFLOWS.md §4
type ProposedChangeOperation = "create" | "update" | "delete";

type ProposedModelChange = {
  id: string;
  project_id: string;
  target: EntityRef | RelationshipRef;
  operation: ProposedChangeOperation;
  before?: unknown;
  after?: unknown;
  assertion_ids: string[];
  evidence_ids: string[];
  rationale: string;
  validation_findings: ValidationFinding[];   // kết quả validate draft từ URD-04
  status: "proposed" | "in_review" | "accepted" | "rejected" | "applied" | "superseded";
  created_by: string;                         // ID AI workflow
  created_at: string;
};

// [từ FR] FR-03.12 + FR-03.14
type DiscoveryRunStatus = "queued" | "running" | "completed" | "failed" | "needs_human_input"; // [đề xuất] giá trị cụ thể
type DiscoveryRun = {
  id: string;
  project_id: string;
  scope: { all: boolean; artifact_ids?: string[]; refs?: string[] };   // FR-03.01 (artifact_ids [đề xuất])
  input_fragment_ids: string[];
  base_model_version?: string;
  status: DiscoveryRunStatus;
  progress?: number;                          // 0..1
  errors: string[];
  human_actions_required: string[];           // FR-03.12
  reproducibility: {                          // FR-03.14
    schema_version: string;                   // $id của JSON Schema v0.2 (engine ghi nguyên $id)
    rules_version: string;
    catalogue_version: string;
    ai_config: { workflow: string; model: string; parameters?: Record<string, unknown> }; // model "deterministic" khi không dùng AI; không chứa key
  };
  // [đề xuất] engine thêm, cần Model Steward chốt:
  warnings: string[];                         // evidence giống chỉ thị, fragment không gửi cho AI vì classification
  rejected_items: { source: "deterministic" | "llm"; item: string; reason: string }[]; // output bị loại khi kiểm
  candidate_id?: string;                      // CAND-<run id>, mở bằng sa-review open
  stats: {
    fragments_read: number; fragments_sent_to_llm: number; fragments_withheld: number;
    proposed_changes: number; assertions: number; issues: number;
    skipped_existing: number; skipped_previous: number; superseded: number;   // FR-03.11
  };
  started_at: string;
  finished_at?: string;
};

// [từ FR] FR-03.08 + FR-03.09
type DiscoveryIssue = {
  id: string;
  run_id: string;
  kind:
    | "conflicting_sources" | "duplicate_description" | "unclear_relationship"     // FR-03.08
    | "missing_owner" | "unclear_endpoint" | "missing_flow_step" | "missing_interface_info"; // FR-03.09
  refs: (EntityRef | RelationshipRef)[];
  evidence_ids: string[];
  description: string;
};
```

## 4. Trạng thái

- `DiscoveryAssertion.status`: `proposed` → `accepted` | `rejected` | `needs_clarification` (quyết định ở URD-06).
- `ProposedModelChange.status` (theo FR-07.05): `proposed` → `in_review` → `accepted` | `rejected`; `accepted` → `applied` khi ChangeSet chứa nó được áp dụng; `superseded` khi có đề xuất mới thay thế (vd. lần chạy lại).
- `DiscoveryRun.status`: lifecycle riêng của workflow: `queued` → `running` → `completed` | `failed` (lỗi và không ra kết quả) | `needs_human_input` (mô hình AI lỗi, hoặc evidence có nội dung giống chỉ thị).

## 5. Ràng buộc I/O

- Không ghi trực tiếp vào baseline; output chỉ là đề xuất (FR-03.10, AI-WORKFLOWS).
- Entity đề xuất phải thuộc 13 type; relationship phải thuộc R01–R23 với endpoint type hợp lệ (`MOD-REL-001`, `MOD-REL-002`).
- Mỗi assertion có `evidence_ids`; không có evidence thì `assessment = "unknown"` hoặc `"assumption"`, không được bịa API, event, deployment, quan hệ dữ liệu.
- `confidence` chỉ bổ sung, không thay evidence hay phê duyệt (FR-03.07).
- `ProposedModelChange` copy `assertion_ids`, `evidence_ids` để giữ chuỗi truy vết.
- UseCase/Flow/FlowStep chỉ đề xuất khi đủ evidence (FR-03.04).
- Pilot: không bịa cấu trúc bên trong NAPAS; thiếu quyền/evidence phải sinh `DiscoveryIssue`.

## 6. Ví dụ pilot NAPAS

```yaml
assertion:
  id: DA-0001
  project_id: PRJ-NAPAS-TRANSFER
  subject: { type: Interface, id: IF-EPAY-INTERBANK-API }
  predicate: exposes
  proposed_value: { name: "Interbank Transfer API", protocol: REST }
  evidence_ids: [EF-EPAY-0001]
  assessment: fact
  confidence: 0.9
  status: proposed
  created_at: "2026-10-03T08:00:00Z"
proposed_change:
  id: PMC-0001
  project_id: PRJ-NAPAS-TRANSFER
  target: { type: Interface, id: IF-EPAY-INTERBANK-API }
  operation: create
  after: { id: IF-EPAY-INTERBANK-API, name: "Interbank Transfer API" }
  assertion_ids: [DA-0001]
  evidence_ids: [EF-EPAY-0001]
  rationale: "Controller expose endpoint chuyển khoản liên ngân hàng"
  validation_findings: []
  status: proposed
  created_by: wf.discovery
  created_at: "2026-10-03T08:00:05Z"
issue:
  { id: DI-01, run_id: DR-01, kind: unclear_endpoint, refs: [], evidence_ids: [EF-EPAY-0007],
    description: "Có gọi NAPAS nhưng không rõ interface phía NAPAS" }
```
