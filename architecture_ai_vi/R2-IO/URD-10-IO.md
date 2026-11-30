# URD-10 — AI-assisted Solution Architecture Design: Input / Output

> Yêu cầu nguồn: `../urds/R2/URD-10 — AI-assisted Solution Architecture Design.md`. Kiểu dùng chung xem [00-COMMON-TYPES.md](00-COMMON-TYPES.md) và `../R1-IO/00-COMMON-TYPES.md`.

## 1. Input

| Input | Người/khâu cung cấp | Bắt buộc | Quyền cần | FR |
|---|---|---|---|---|
| `RequirementSet` (id + version), chỉ requirement `accepted` hoặc `proposed` | URD-08 | Có | `model.read` | FR-10.01 |
| `ArchitectureContextPackage` trạng thái `confirmed` | URD-09 | Có | `model.read` | FR-10.01 |
| Baseline approved hoặc model `draft` làm base | R1 URD-07 / URD-04 | Không (greenfield thì rỗng) | `model.read` | FR-10.11, FR-10.13 |
| Bộ tiêu chí đánh giá + trọng số (`EvaluationCriterion[]`) | Solution Architect / cấu hình project | Không (có bộ mặc định) | `model.edit` | FR-10.08 |
| Lệnh chạy AI đề xuất option | Solution Architect | Có | `change.propose` | FR-10.03 |
| Chỉnh sửa option, điểm, rationale theo feedback | Solution Architect | Khi cần | `model.edit` | FR-10.14 |
| Quyết định chọn option, ghi ADR | Solution Architect (đề xuất), Approver (accept) | Khi cần | `change.propose` / `baseline.approve` | FR-10.10, FR-10.16 |
| Schema v0.2, catalogue R01–R23, 61 validation rule | `baseline/` | Có | — | FR-10.11, FR-10.15 |

## 2. Output

| Output | Khâu dùng tiếp | FR |
|---|---|---|
| `DesignWorkspace` | SA, URD-11, URD-12 | FR-10.01 |
| `DesignDriver[]` (concern, driver, constraint, question) | Option, assessment | FR-10.02, FR-10.07 |
| `SolutionOption[]` (mỗi option có element, flow, assumption, trade-off) | So sánh, chọn option | FR-10.03..10.07, FR-10.09 |
| `OptionScore[]` | So sánh option | FR-10.08 |
| `ProposedModelChange[]` của option được chọn | R1 URD-06 `ReviewCandidate` → `ChangeSet` | FR-10.11, FR-10.16 |
| `ViewArtifact[]` sinh từ candidate model của option | R1 URD-05, review | FR-10.12 |
| `ValidationReport` + `ConsistencyFinding[]` | SA, URD-12 | FR-10.13, FR-10.15 |
| `OptionDiff` giữa hai option hoặc hai revision | SA | FR-10.14 |
| `ArchitectureDecision` (`proposed`) | R1 URD-07 decision log, URD-12 | FR-10.10 |

## 3. Kiểu dữ liệu

```typescript
// [đề xuất] FR-10.01. Workspace thiết kế cho một initiative.
type DesignWorkspace = {
  id: string;
  project_id: string;
  name: string;
  requirement_set: { id: string; version: number };        // URD-08
  context_package_id: string;                              // URD-09
  base_version?: string;                                   // baseline approved làm base, nếu có
  criteria: EvaluationCriterion[];                         // FR-10.08
  drivers: DesignDriver[];                                 // FR-10.02
  options: SolutionOption[];
  selected_option_id?: string;                             // FR-10.16
  decision_ids: string[];                                  // ArchitectureDecision.id (FR-10.10)
  status: DesignWorkspaceStatus;
  created_by: string;
  created_at: string;
};

// [từ FR] FR-10.02, FR-10.07.
type DesignDriver = {
  id: string;
  kind: "concern" | "driver" | "constraint" | "question" | "assumption" | "dependency";
  statement: string;
  requirement_ids: string[];
  context_item_ids: string[];
  origin: Origin;
  status: ReviewState;
};

// [từ FR] FR-10.08. Danh sách tiêu chí mặc định lấy nguyên văn FR-10.08; trọng số là [đề xuất].
type EvaluationCriterion = {
  id: "functional_fit" | "security" | "performance" | "availability" | "scalability" | "operability" | "cost" | string;
  name: string;
  weight: number;          // 0..1, tổng các weight = 1
};

// [từ FR] FR-10.03..10.07, FR-10.09.
type SolutionOption = {
  id: string;
  name: string;
  summary: string;
  revision: number;                        // FR-10.14: tăng khi SA sửa
  elements: OptionElement[];               // FR-10.04, FR-10.06
  behaviour: { use_cases: EntityRef[]; flows: EntityRef[]; steps: EntityRef[] };   // FR-10.05
  assumptions: OptionNote[];               // FR-10.07
  unresolved: OptionNote[];
  dependencies: OptionNote[];
  pros: string[];                          // FR-10.09
  cons: string[];
  risks: OptionNote[];
  scores: OptionScore[];                   // FR-10.08
  change_ids: string[];                    // ProposedModelChange.id do option sinh ra (FR-10.11)
  feasibility: "unproven" | "analysed" | "evidenced";   // BR3: không trình bày là khả thi khi chưa có căn cứ
  origin: Origin;
  status: OptionStatus;
};

// [từ FR] FR-10.06: phân biệt asset hiện hữu với element mới.
type OptionElement = {
  ref: EntityRef | RelationshipRef;
  disposition: "reuse" | "extend" | "create";
  context_item_id?: string;                // bắt buộc khi reuse/extend: phải có trong Context Package
  requirement_ids: string[];
  rationale: string;
  assessment: AiAssessment;
};

type OptionNote = { id: string; text: string; requirement_ids: string[]; assessment: AiAssessment };

// [từ FR] FR-10.08 + BR4: điểm phải có rationale hoặc evidence, không coi là sự thật khách quan.
type OptionScore = {
  criterion_id: string;
  score: 1 | 2 | 3 | 4 | 5;
  rationale: string;
  evidence_ids: string[];
  origin: Origin;                          // "ai" = gợi ý, cần SA xác nhận
  confirmed_by?: string;
};

// [đề xuất] FR-10.13: kết quả kiểm nhất quán ngoài 61 rule của R1.
type ConsistencyFinding = {
  rule_id: "DES-REQ-001" | "DES-REUSE-001" | "DES-BASE-001" | "DES-CTX-001";
  severity: "ERROR" | "WARNING" | "INFO";
  option_id: string;
  target?: EntityRef | RelationshipRef;
  message: string;
};

// [đề xuất] FR-10.14.
type OptionDiff = {
  left: { option_id: string; revision: number };
  right: { option_id: string; revision: number };
  elements: { added: string[]; removed: string[]; disposition_changed: string[] };
  scores: { criterion_id: string; left?: number; right?: number }[];
  model: ModelDiff;                        // [R1] ModelDiff của URD-04 trên candidate model hai bên
};

// [baseline] DECISION-LOG.md. FR-10.10 nói "alternatives đã xem xét": baseline không có field riêng,
// nên alternatives ghi vào `context` và `consequences` (xem §5).
type ArchitectureDecision = {
  id: string;
  title: string;
  status: DecisionStatus;   // "proposed" | "accepted" | "superseded" (+ "rejected" trong engine R1)
  date?: string;
  decision_maker?: string;
  context: string;
  decision: string;
  rationale: string[];
  consequences: string[];
  supersedes?: string[];
};
```

## 4. Trạng thái

```typescript
// [đề xuất]
type DesignWorkspaceStatus = "drafting" | "options_ready" | "option_selected" | "submitted" | "stale";
type OptionStatus = "proposed" | "under_review" | "selected" | "rejected" | "superseded";
```

| Lifecycle | Chuyển | Điều kiện |
|---|---|---|
| Workspace | `drafting` → `options_ready` | Có ít nhất 1 option có `elements` |
| Workspace | `options_ready` → `option_selected` | Một option `selected` (human) |
| Workspace | `option_selected` → `submitted` | Change của option đã vào `ReviewCandidate` R1 (FR-10.16) |
| Workspace | bất kỳ → `stale` | `RequirementSet` hoặc Context Package đổi version |
| Option | `proposed` → `under_review` → `selected`/`rejected` | Chọn/loại do human; chọn option mới thì option cũ về `superseded` |

`SolutionOption.status` khác `ProposedModelChange.status` (R1). Option `selected` không có nghĩa change đã `accepted`.

## 5. Ràng buộc I/O

- AI chỉ tạo `SolutionOption` với `origin: "ai"`, `status: "proposed"`. Chọn option, xác nhận điểm, accept ADR là việc của human (`Actor.kind = "human"`) (BR1).
- Mỗi `OptionElement` phải có `disposition`. `reuse`/`extend` phải trỏ `context_item_id` có trong Context Package; nếu không thì `DES-CTX-001` ERROR (BR2, FR-10.06).
- Option có `feasibility: "unproven"` thì deliverable và UI phải ghi rõ "chưa chứng minh" (BR3).
- `OptionScore` thiếu `rationale` thì bị từ chối. Điểm `origin: "ai"` chưa có `confirmed_by` được hiển thị là gợi ý (BR4).
- ADR lưu trong decision log R1 (`addDecision`), không nằm trong prompt hay hội thoại (BR5). Alternatives: liệt kê tên các option không được chọn trong `context`, hệ quả so với chúng trong `consequences`.
- Change của option phải qua `applyChanges` + `validate` (profile `draft`) của R1 trước khi lưu; ERROR schema/ID/dangling ref chặn lưu (BR6, FR-10.11, FR-10.15).
- Không ghi baseline. Chuyển sang governance = tạo `ReviewCandidate` từ change của option và đi tiếp `ChangeSet` → `publish` R1 (BR7, BR8, FR-10.16).
- Cho phép nhiều option cùng hợp lệ; so sánh qua `OptionDiff` và bảng điểm, không ép một đáp án (BR9).
- `DES-REQ-001`: requirement `functional` `accepted` không được element hay flow nào trong option nhận (`requirement_ids`) → WARNING.
- `DES-REUSE-001`: option `create` element trùng tên/chức năng với context item `reusable` → INFO.
- `DES-BASE-001`: option `delete` hoặc sửa element của baseline approved → WARNING (cần impact R1 `impactOf`).

## 6. Ví dụ KBM

Initiative "Tìm kiếm ngữ nghĩa trên knowledge base":

- Option A "Mở rộng RETRIEVAL-SERVICE": `extend` SVC-INT (RETRIEVAL-SERVICE; trong model KBM id là `SVC-INT`), `create` DataStore vector `DS-VECTOR`, `reuse` SVC-IAM. Điểm security 4 (dùng lại IAM), cost 4.
- Option B "Dịch vụ search mới": `create` SVC-SEARCH và DS-VECTOR, `reuse` SVC-FILE. Điểm scalability 4, operability 2 (thêm service).
- SA chọn A, ghi ADR "Dùng RETRIEVAL-SERVICE cho tìm kiếm ngữ nghĩa" trạng thái `proposed`. Change của A vào `ReviewCandidate`, Approver accept ADR khi publish baseline.

## Ghi chú triển khai (engine)

- Workspace lưu ở `<store>/design/<id>.json` [đề xuất]; ReviewCandidate khi submit lưu ở `<store>/reviews/RC-<ws>-<opt>-R<rev>.json` như URD-06.
- Field [đề xuất] thêm khi triển khai, cần Model Steward chốt: `ElementDraft.after`, `SolutionOption.history` (revision), `SolutionOption.validation`, `DesignWorkspace.candidate_id`, `DesignWorkspace.scope_requirement_ids`, `feasibility_note`.
- Rule kiểm nhất quán `DES-*` (`DES-REUSE-001`, `DES-BASE-001`, …) và trọng số mặc định của `DEFAULT_CRITERIA` là [đề xuất].
- `ServiceCapability` chỉ có `id`, `name`, `description` (schema `additionalProperties: false`); `after` của capability không được có `status`.
