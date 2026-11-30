# URD-12 — Architecture Assessment & Deliverable Generation: Input / Output

> Nguồn: `../urds/R2/URD-12 — Architecture Assessment & Deliverable Generation.md`. Kiểu dùng chung: [00-COMMON-TYPES.md](00-COMMON-TYPES.md), `../R1-IO/00-COMMON-TYPES.md`.

## 1. Input

| Input | Người/khâu cung cấp | Bắt buộc | Quyền cần | FR |
|---|---|---|---|---|
| Đối tượng đánh giá: candidate model (`ReviewCandidate`) hoặc model/baseline version | R1 URD-06 / URD-07 | Có | `model.read` | FR-12.01 |
| `RequirementSet` (id + version) | URD-08 | Có | `model.read` | FR-12.02, FR-12.03 |
| `ArchitectureContextPackage` `confirmed` (constraint, gap) | URD-09 | Không | `model.read` | FR-12.03, FR-12.04 |
| `DesignWorkspace` + option được chọn (assumption, unresolved) | URD-10 | Không | `model.read` | FR-12.03, FR-12.11 |
| `DataModelWorkspace` | URD-11 | Không | `model.read` | FR-12.06, FR-12.10 |
| `ArchitectureDecision[]` | R1 URD-07 / URD-10 | Không | `model.read` | FR-12.02, FR-12.10 |
| Bộ tiêu chí/checklist assessment theo dimension (`AssessmentCriterion[]`) | Enterprise/Security/Data Architect, cấu hình | Không (có bộ mặc định) | `model.edit` | FR-12.04, FR-12.06 |
| Lệnh chạy assessment (rule + AI) | SA / Reviewer | Có | `change.propose` | FR-12.01, FR-12.16 |
| Quyết định review finding: confirm, adjust, reject, needs_expert | Architecture Reviewer (human) | Khi review | `change.review` | FR-12.09 |
| Template deliverable + loại deliverable | Project Owner | Không (có template mặc định) | `model.read` | FR-12.10, FR-12.14 |
| Nội dung bổ sung thủ công vào section | SA | Không | `model.edit` | FR-12.15 |
| Phê duyệt deliverable | Architecture Approver (human) | Theo governance | `baseline.approve` | BR10 |

## 2. Output

| Output | Khâu dùng tiếp | FR |
|---|---|---|
| `AssessmentRun` | Reviewer, deliverable | FR-12.01, FR-12.16 |
| `CoverageItem[]` (requirement → element/decision/flow) | RTM, finding | FR-12.02, FR-12.03 |
| `AssessmentFinding[]` | Reviewer, remediation | FR-12.04..12.07, FR-12.09 |
| `RemediationOption[]` + link tới `ProposedModelChange` | R1 URD-06 | FR-12.08 |
| `Deliverable` (SAD, diagrams, RTM, decision log, ERD) | Người dùng, Approver | FR-12.10..12.12, FR-12.15 |
| File xuất: Markdown + Mermaid (`.md`, `.mmd`), RTM `.csv` | Người dùng | FR-12.14 |
| Cờ `stale` + lý do trên Deliverable và AssessmentRun | SA chạy lại | FR-12.13 |
| `RegenerationWarning[]` (section thủ công bị ảnh hưởng) | SA | BR8 |
| `AuditRecord` (`assessment.*`, `deliverable.*`) | URD-07 audit | Cross-URD R1 |

## 3. Kiểu dữ liệu

```typescript
// [từ FR] FR-12.06. Dimension lấy nguyên văn FR; "functional", "traceability", "compliance" thêm cho FR-12.02..12.04.
type AssessmentDimension =
  | "functional" | "traceability" | "compliance"
  | "security" | "resilience" | "performance" | "scalability" | "operability" | "data" | "integration";

// [đề xuất] Tiêu chí cấu hình. Dimension không có tiêu chí nào thì không được đánh giá (BR1).
type AssessmentCriterion = {
  id: string;                  // ví dụ "ASM-SEC-001"
  dimension: AssessmentDimension;
  text: string;
  kind: "rule" | "checklist";  // rule = engine tự kiểm; checklist = AI/human đánh giá
  severity: "ERROR" | "WARNING" | "INFO";
};

// [từ FR] FR-12.01, FR-12.12, FR-12.16.
type AssessmentRun = {
  id: string;
  project_id: string;
  target: { kind: "candidate" | "version"; id: string; model_fingerprint: string };
  requirement_set: { id: string; version: number };
  context_package_id?: string;
  design_workspace_id?: string;
  data_workspace_id?: string;
  decision_ids: string[];
  criteria_ids: string[];
  dimensions_checked: AssessmentDimension[];   // BR1: phạm vi đã kiểm
  dimensions_skipped: { dimension: AssessmentDimension; reason: string }[];
  validation_report_id?: string;               // [R1] ValidationReport của model đích
  coverage: CoverageItem[];
  findings: AssessmentFinding[];
  limitations: string[];                       // BR3, BR9
  status: "running" | "completed" | "failed" | "stale";
  stale_reasons?: string[];
  rerun_of?: string;                           // FR-12.16
  created_by: string; created_at: string;
};

// [từ FR] FR-12.02, FR-12.03.
type CoverageItem = {
  requirement_id: string;
  covered_by: (EntityRef | { kind: "decision"; id: string })[];
  via: "requirement_link" | "use_case_refs" | "option_element" | "none";
  status: "covered" | "partial" | "not_covered" | "unknown";   // BR4: thiếu evidence → unknown, không phải vi phạm
};

// [đề xuất] FR-12.07, FR-12.09. Dựa trên khung ValidationFinding R1 + trạng thái review.
type AssessmentFinding = {
  id: string;
  rule_id: string;                     // rule R1 (vd DATA-004), DES-*, hoặc AssessmentCriterion.id
  dimension: AssessmentDimension;
  severity: "ERROR" | "WARNING" | "INFO";
  rationale: string;
  targets: (EntityRef | RelationshipRef)[];
  requirement_ids: string[];
  evidence_ids: string[];
  assessment: AiAssessment;            // BR4, AC6
  origin: "rule" | "ai" | "manual";    // BR2: AI ≠ reviewer xác nhận
  status: FindingStatus;
  reviewer?: string;
  review_note?: string;
  adjusted?: { severity?: "ERROR" | "WARNING" | "INFO"; rationale?: string };   // FR-12.09 "điều chỉnh"
  remediation: RemediationOption[];
};

// [từ FR] FR-12.08.
type RemediationOption = {
  id: string;
  description: string;
  change_ids: string[];                // ProposedModelChange.id đề xuất
  origin: Origin;
};

// [từ FR] FR-12.10..12.13, FR-12.15.
type DeliverableKind = "sad" | "diagrams" | "rtm" | "decision_log" | "data_model";
type Deliverable = {
  id: string;
  project_id: string;
  kind: DeliverableKind;
  template_id: string;
  inputs: {                            // FR-12.12, BR5
    model: { kind: "candidate" | "version"; id: string; fingerprint: string };
    requirement_set: { id: string; version: number };
    assessment_run_id?: string;
    decision_ids: string[];
  };
  sections: DeliverableSection[];
  status: DeliverableStatus;
  stale_reasons?: string[];
  approved_by?: string;                // human, theo governance loại tài liệu (BR10)
  revision: number;
  created_by: string; created_at: string;
};

// [từ FR] FR-12.11, FR-12.15. Section "scope" | "context" | "options" | "components" | "interactions" | "data" | "deployment" | "nfr" | ...
type DeliverableSection = {
  key: string;
  title: string;
  content: string;                     // Markdown/Mermaid
  origin: "generated" | "manual";      // FR-12.15
  sources: { kind: "model" | "evidence" | "requirement" | "decision" | "finding"; id: string }[];
  gaps: string[];                      // BR6: chỗ thiếu ghi "unknown / cần xác minh", không bịa
};

// [đề xuất] BR8.
type RegenerationWarning = { deliverable_id: string; section_key: string; message: string };
```

## 4. Trạng thái

```typescript
// [đề xuất]
type FindingStatus = "proposed" | "confirmed" | "adjusted" | "rejected" | "needs_expert";   // FR-12.09
type DeliverableStatus = "draft" | "in_review" | "approved" | "stale";
```

| Lifecycle | Chuyển | Điều kiện |
|---|---|---|
| Finding | `proposed` → `confirmed` / `adjusted` / `rejected` / `needs_expert` | Human `change.review`. Finding `origin: "rule"` khởi tạo `confirmed` |
| Finding | `needs_expert` → `confirmed` / `adjusted` / `rejected` | Chuyên gia (human) |
| AssessmentRun | `running` → `completed` / `failed`; → `stale` | Model fingerprint hoặc requirement version đổi |
| Deliverable | `draft` → `in_review` → `approved` | `approved` cần human `baseline.approve` |
| Deliverable | bất kỳ → `stale` | Một input trong `inputs` đổi (FR-12.13); tái sinh tạo `revision` mới ở `draft` |

## 5. Ràng buộc I/O

- Chỉ đánh giá dimension có `AssessmentCriterion`; dimension không có tiêu chí ghi vào `dimensions_skipped`. Báo cáo không được ghi "tuân thủ đầy đủ" khi `dimensions_skipped` khác rỗng (BR1).
- Finding AI có `origin: "ai"`, `status: "proposed"`; chỉ human đổi status (BR2, AC3).
- Mỗi finding có `rationale` và `targets`; finding thiếu căn cứ có `assessment: "unknown"` hoặc `"assumption"` (BR3, BR4).
- FR-12.05: engine sinh finding cho dependency chưa rõ (ContextGap `unclear_dependency` còn mở), interface chưa xác định (relationship gọi qua Interface chưa có trong model), element thiếu so với flow (rule R1 dangling ref/FLOW-*), và mâu thuẫn design (RequirementRelation `conflicts_with` cả hai đều được cover). Các finding này có `origin: "rule"`.
- `CoverageItem.status = "unknown"` khi không có link nào kiểm được; không sinh finding ERROR chỉ vì thiếu evidence (BR4).
- Deliverable luôn ghi `inputs.model.fingerprint` và `inputs.requirement_set.version`; header tài liệu in hai giá trị này (BR5, FR-12.12).
- Section sinh tự động chỉ lấy nội dung từ model/requirement/decision/finding; thiếu thì ghi vào `gaps` và in "chưa có thông tin" (BR6).
- Section `manual` không ghi ngược vào model (BR7). Tái sinh giữ section `manual`, sinh `RegenerationWarning` nếu section đó tham chiếu element đã đổi (BR8).
- Report in dòng giới hạn: "Không thay thế penetration test, load test, compliance sign-off" (BR9).
- AI không approve deliverable (`Actor.kind` phải là `human`) (BR10, Out of scope).
- Remediation chỉ tạo `ProposedModelChange`; không sửa model trực tiếp (FR-12.08).

## 6. Ví dụ (KBM)

```text
AssessmentRun ASM-001 trên candidate CAND-003 (fingerprint sha256:…), REQSET-KBM v2
Coverage: REQ-KBM-001 covered (UC-01.requirement_refs), REQ-KBM-003 unknown (không có link)
Findings:
  DATA-004   WARNING rule  confirmed   DE-DOCUMENT-VERSION.document_id fk chưa có R23
  ASM-PERF-001 WARNING ai  proposed    REQ-KBM-003 p95 ≤ 2s chưa có element/decision nào nhận; assessment=unknown
Skipped: resilience (chưa có tiêu chí)
Deliverable SAD rev 1 (draft): inputs model=CAND-003, reqset v2; section "nfr" gaps=["Chưa có thiết kế đáp ứng REQ-KBM-003"]
REQSET-KBM lên v3 → SAD rev 1 stale, lý do "requirement_set 2 → 3"
```

## 7. Ghi chú triển khai (engine, 2026-11-23)

Code: `engine/src/assessment-ops.ts`, CLI `sa-assessment` (`engine/src/assessment-cli.ts`), test `engine/tests/assessment-ops.test.ts`.

- Ví dụ §6 dùng `CAND-003`; fixture hiện tại dùng candidate `RC-DW-001-OPT-02-R1` (URD-10) và version `1`. Trên version 1, REQ-KBM-004 là `not_covered` vì CAP-DOC-VERSION chỉ có trong option; trên candidate thì `covered`.
- Nơi lưu [đề xuất]: `<store>/assessment/ASM-NNN.json`, `<store>/deliverables/DLV-NNN.json`, `<store>/assessment-criteria.json`.
- Id [đề xuất]: `ASM-NNN` (run), `AF-NNN` (finding), `AF-NNN-R<n>` (remediation), `DLV-NNN`, template `TPL-<KIND>-v1`.
- Field thêm [đề xuất]: `AssessmentRun.stale_reasons`, `rerun_of`; `Deliverable.stale_reasons`, `approved_by`.
- Tiêu chí mặc định có 9 dimension (`ASM-FUNC/TRACE/COMP/SEC/PERF/SCAL/OPS/DATA/INT-001`); `resilience` không có tiêu chí nên luôn nằm trong `dimensions_skipped` cho tới khi `criteria set` thêm. Mỗi run có thêm limitation `SCOPE_NOTE` (BR9).
- Remediation (FR-12.08) gắn với `ProposedModelChange` đã có trong candidate qua `--changes`. Engine kiểm id có tồn tại nhưng không tự tạo change mới; change mới vẫn tạo qua design/datamodel workspace rồi submit.
- `deliverable generate --run` phải dùng assessment đánh giá cùng target, nếu không sẽ bị từ chối `invalid`.
- Quyền: `run`, `finding add`, `remediation`, `deliverable manual/regenerate/submit` cần `change.propose`/`model.edit`; `finding review` cần `change.review`; `deliverable approve` cần `baseline.approve` và human; `show/list/generate/export/check` cần `model.read`.
- Export: `md` cho mọi kind, `mmd` cho diagrams và data_model, `csv` chỉ cho rtm. Kind không có bảng (ví dụ decision_log) thì `csv` bị từ chối.
