# URD-08 — Requirement Ingestion & Analysis: Input / Output

> Nguồn: `../urds/R2/URD-08 — Requirement Ingestion & Analysis.md`. Kiểu dùng chung: [00-COMMON-TYPES.md](00-COMMON-TYPES.md), `../R1-IO/00-COMMON-TYPES.md`.

## 1. Input

| Input | Người/khâu cung cấp | Bắt buộc | Quyền cần | FR |
|---|---|---|---|---|
| File requirement: Markdown/text (tài liệu), CSV (spreadsheet), JSON (backlog export hoặc payload API) | Business Analyst / Solution Architect | Có | `source.ingest` | FR-08.01 |
| Metadata Requirement Set: tên, initiative, business domain | Business Analyst | Có (initiative tuỳ chọn) | `source.ingest` | FR-08.02 |
| Ánh xạ cột (CSV/JSON): cột nào là ID, nội dung, owner, priority, status, loại | Business Analyst | Không (có mặc định theo tên cột) | — | FR-08.03 |
| Classification của nguồn | Business Analyst | Không (mặc định `internal`) | — | Cross-URD R1 |
| Lệnh chạy phân tích AI (phân rã, phát hiện vấn đề, NFR, quan hệ, câu hỏi) | Solution Architect / AI Workflow | Không | `change.propose` | FR-08.05..08.09 |
| Quyết định review: sửa, accept, reject, needs_clarification | Requirement Reviewer / BA (human) | Khi review | `change.review` | FR-08.10 |
| Liên kết requirement → evidence, use case, element, decision, validation criteria | Solution Architect | Không | `model.edit` | FR-08.11 |
| Bộ lọc truy vấn | Mọi vai đọc | Không | `model.read` | FR-08.13 |
| Template xuất catalogue/RTM | Project Owner | Không (có mặc định) | `model.read` | FR-08.14 |

## 2. Output

| Output | Khâu dùng tiếp | FR |
|---|---|---|
| `RequirementSet` (có `version`, mỗi lần ingest lại tăng version) | URD-09, 10, 11, 12 | FR-08.02, FR-08.12 |
| `Requirement[]` (gốc và phân rã) | URD-09 scope, URD-10 drivers, URD-12 coverage | FR-08.03..08.05, FR-08.07 |
| `RequirementIssue[]` (ambiguous, incomplete, conflict, duplicate, unverifiable) | Review, URD-10 unresolved questions | FR-08.06 |
| `RequirementRelation[]` (dependency, conflict, refinement, trace) | URD-12 traceability | FR-08.08 |
| `ClarificationQuestion[]` | BA/stakeholder | FR-08.09 |
| `RequirementLink[]` | URD-12 RTM, trace | FR-08.11 |
| `RequirementSetDiff` + artifact bị ảnh hưởng | URD-12 stale deliverable | FR-08.12 |
| Requirement Catalogue (Markdown) + traceability matrix (CSV/Markdown) | Deliverable | FR-08.14 |
| `AuditRecord` (`requirement.*`) | URD-07 audit | Cross-URD R1 |

## 3. Kiểu dữ liệu

```typescript
// [từ FR] FR-08.04
type RequirementType = "business" | "functional" | "non-functional" | "constraint" | "assumption" | "other";

// [từ FR] FR-08.07
type NfrCategory = "performance" | "availability" | "security" | "scalability" | "recovery" | "interoperability" | "other";

// [từ FR] FR-08.03 + FR-08.10 + BR1. status là trạng thái review của platform, khác source_status của hệ thống nguồn.
type Requirement = {
  id: string;                     // ID ổn định trong set (BR2). Lấy source_id nếu có, nếu không sinh REQ-NNN
  set_id: string;
  text: string;
  type: RequirementType;
  origin: Origin;                 // "source" = gốc; "ai" = do AI phân rã; "manual" = người nhập
  parent_id?: string;             // requirement gốc khi origin="ai" (FR-08.05)
  source?: SourceRef;             // bắt buộc khi origin="source" (BR2)
  owner?: string;
  priority?: string;              // giữ nguyên giá trị nguồn; AI không đổi (BR3)
  source_status?: string;         // status trong hệ thống nguồn
  domain?: string;
  nfr?: { category: NfrCategory; metric?: string; target?: string; quantified: boolean; commitment: boolean };  // FR-08.07, BR5
  status: ReviewState;            // FR-08.10
  assessment?: AiAssessment;      // chỉ cho item AI sinh
  completeness: "complete" | "partial" | "insufficient";   // FR-08.13 "mức độ đầy đủ" [đề xuất cách tính]
};

// [từ FR] FR-08.02
type RequirementSet = {
  id: string;
  project_id: string;
  name: string;
  initiative?: string;
  business_domain: string;
  version: number;                // tăng mỗi lần ingest lại / chỉnh sửa được chốt
  requirements: Requirement[];
  issues: RequirementIssue[];
  relations: RequirementRelation[];
  questions: ClarificationQuestion[];
  links: RequirementLink[];
  history: { version: number; at: string; by: string; snapshot: Requirement[] }[];   // FR-08.12, BR7
};

// [từ FR] FR-08.06
type RequirementIssue = {
  id: string;
  kind: "ambiguous" | "incomplete" | "conflict" | "duplicate" | "unverifiable";
  requirement_ids: string[];
  rationale: string;
  origin: Origin;                 // phát hiện bằng rule hay AI
  status: "open" | "resolved" | "dismissed";
};

// [từ FR] FR-08.08
type RequirementRelation = {
  from: string; to: string;
  type: "depends_on" | "conflicts_with" | "refines" | "traces_to";
  origin: Origin;
  status: ReviewState;
};

// [từ FR] FR-08.09
type ClarificationQuestion = { id: string; requirement_id: string; question: string; addressed_to?: string; answer?: string };

// [từ FR] FR-08.11
type RequirementLink = {
  requirement_id: string;
  target:
    | { kind: "evidence"; id: string }                 // EvidenceFragment.id
    | { kind: "use_case"; id: string }                 // UseCase.id (cùng chiều với UseCase.requirement_refs [baseline])
    | { kind: "element"; ref: EntityRef }
    | { kind: "decision"; id: string }                 // ArchitectureDecision.id
    | { kind: "validation_criterion"; text: string };
  created_by: string;
};

// [đề xuất] FR-08.12
type RequirementSetDiff = {
  from_version: number; to_version: number;
  added: string[]; removed: string[]; changed: { id: string; fields: string[] }[];
  impacted: { requirement_id: string; target: RequirementLink["target"] }[];
};
```

## 4. Trạng thái

- `Requirement.status`: `proposed` → `accepted` | `rejected` | `needs_clarification`; `needs_clarification` → `accepted` | `rejected`. Requirement `origin: "source"` khởi tạo `proposed`.
- `RequirementIssue.status`: `open` → `resolved` | `dismissed`.
- `RequirementSet.version`: số nguyên tăng dần; bản cũ giữ trong `history`.
- `accepted` không nghĩa là solution đã duyệt (BR6). Không có status nào của requirement chạm baseline.

## 5. Ràng buộc I/O

- ID ổn định (BR2): ingest lại cùng nguồn giữ nguyên ID theo `source_id`; requirement không có ID nguồn sinh ID theo hash nội dung.
- Requirement AI phân rã có `origin: "ai"`, `parent_id`; không sửa `text`, `priority`, mức bắt buộc của requirement gốc (BR1, BR3).
- AI workflow không đổi `status` sang `accepted`/`rejected` và không đổi `priority` (chỉ human, `change.review`).
- NFR không có số đo trong nguồn: `quantified: false`, `commitment: false` (BR5). `commitment: true` chỉ do human đặt.
- Requirement mơ hồ/mâu thuẫn phải có `RequirementIssue` mở (BR4).
- Ingest lại hoặc chốt chỉnh sửa tạo version mới, giữ lịch sử, sinh `RequirementSetDiff` (BR7).
- Không sửa canonical model. Liên kết tới use case/element chỉ lưu trong `links`.

## 6. Ví dụ (KBM)

```text
REQ-KBM-001  functional      "Người dùng upload tài liệu PDF/DOCX tối đa 50MB và xem trạng thái xử lý."
REQ-KBM-002  non-functional  "Tìm kiếm trả kết quả nhanh."       → issue ambiguous + unverifiable; nfr performance, quantified=false
REQ-KBM-003  non-functional  "Tìm kiếm p95 ≤ 2 giây với 100 người dùng đồng thời." → nfr performance, quantified=true, commitment=false
REQ-KBM-001.1 (origin=ai, parent REQ-KBM-001) "Hệ thống kiểm định dạng file trước khi lưu."
Question: REQ-KBM-002 → "Ngưỡng 'nhanh' là bao nhiêu giây, ở tải nào?"
```
