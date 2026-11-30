# R2 — Định nghĩa Input / Output theo URD

> Yêu cầu nguồn: `../urds/R2/` (URD-08..12, Cross-URD). Kiểu dùng chung của R1 xem `../R1-IO/00-COMMON-TYPES.md`; kiểu dùng chung riêng của R2 xem [00-COMMON-TYPES.md](00-COMMON-TYPES.md). Mọi kiểu baseline lấy từ `../baseline/`.

## Cách đọc

Mỗi file dùng cùng khung 6 mục như R1-IO: Input, Output, Kiểu dữ liệu, Trạng thái, Ràng buộc I/O, Ví dụ (KBM).

| Nhãn | Nghĩa |
|---|---|
| `[baseline]` | Kiểu có sẵn trong baseline, chép nguyên văn, ghi file nguồn. |
| `[R1]` | Kiểu đã định nghĩa ở R1-IO hoặc đã có trong engine R1; R2 dùng lại, không định nghĩa lại. |
| `[từ FR]` | Baseline chưa có type; trường/giá trị lấy từ FR của URD, không thêm trường ngoài FR. |
| `[đề xuất]` | Baseline và FR đều chưa định nghĩa; cần để nối I/O. Model Steward phải chốt. |

Baseline gần như chưa có type cho R2. Những thứ có sẵn: `UseCase.requirement_refs`, `DataEntity`, `DataAttribute`, relationship R20/R21/R23, view V06 Logical ERD, rule DATA-001..005, `ArchitectureDecision`. Phần còn lại là `[từ FR]` hoặc `[đề xuất]`.

## Danh sách file

| File | URD | Input chính | Output chính |
|---|---|---|---|
| [00-COMMON-TYPES.md](00-COMMON-TYPES.md) | Dùng chung R2 | — | `AiAssessment`, `ReviewState`, `SourceRef`, `TraceLink` |
| [URD-08-IO.md](URD-08-IO.md) | Requirement Ingestion & Analysis | Tài liệu, CSV, backlog export | `RequirementSet`, `Requirement[]`, `RequirementIssue[]`, `RequirementLink[]` |
| [URD-09-IO.md](URD-09-IO.md) | Context & Capability Discovery | `RequirementSet`, baseline approved | `ArchitectureContextPackage` |
| [URD-10-IO.md](URD-10-IO.md) | Solution Architecture Design | `RequirementSet`, `ArchitectureContextPackage` | `DesignWorkspace`, `SolutionOption[]`, `ProposedModelChange[]`, `ArchitectureDecision` |
| [URD-11-IO.md](URD-11-IO.md) | Data Modeling & ERD | Requirement, Context Package, option | `DataModelWorkspace`, `ProposedModelChange[]` (DataEntity, R23), ERD (V06) |
| [URD-12-IO.md](URD-12-IO.md) | Assessment & Deliverable | Candidate/model version, requirement version | `AssessmentRun`, `AssessmentFinding[]`, `Deliverable[]` |

## Dòng chảy dữ liệu

```text
URD-08 RequirementSet (version) ──────────────────────────────┐
   ▼                                                           │
URD-09 ArchitectureContextPackage (ghi requirement_set_version, │
       baseline_version)                                       │
   ▼                                                           │
URD-10 DesignWorkspace → SolutionOption[] → chọn option        │
   │        └─ ArchitectureDecision (R1 addDecision)           │
   ▼                                                           │
URD-11 DataModelWorkspace (DataEntity + R23)                   │
   ▼                                                           │
ProposedModelChange[] → R1 URD-06 ReviewCandidate → ChangeSet → R1 URD-07 approve/publish
   ▼                                                           │
URD-12 AssessmentRun (model version + requirement version) ◄───┘
   ▼
Deliverable[] (SAD, RTM, decision log, ERD, diagrams), stale khi đầu vào đổi
```

R2 không có cơ chế phê duyệt riêng. Mọi thay đổi model đi qua `ProposedModelChange` → `ReviewCandidate` → `ChangeSet` → `publish` của R1 (Cross-URD R2 §2).

## Khóa truy vết

| Mắt xích | Khóa nối |
|---|---|
| Requirement → nguồn | `Requirement.source: SourceRef` (artifact/fragment của URD-02 khi ingest qua evidence) |
| Requirement → Context | `ArchitectureContextPackage.requirement_set` (id + version), `ContextItem.requirement_ids[]` |
| Context → Design Option | `DesignWorkspace.context_package_id`, `OptionElement.context_item_id` |
| Option → Model | `ProposedModelChange` do option sinh ra; `SolutionOption.change_ids[]` |
| Requirement → Model element | `RequirementLink` (target là `EntityRef`); `UseCase.requirement_refs` [baseline] |
| Option → Decision | `ArchitectureDecision.id` trong `DesignWorkspace.decision_ids[]` |
| Model → Finding | `AssessmentRun.model_version`, `AssessmentFinding.targets[]` |
| Finding → Deliverable | `Deliverable.inputs.assessment_run_id` |
| Deliverable → đầu vào | `Deliverable.inputs` (model version + fingerprint, requirement set version, decision ids) |

## Điểm cần chốt

1. Baseline chưa có type `Requirement`. `UseCase.requirement_refs` coi requirement là "ID bên ngoài, không cần tồn tại trong model". R2 lưu requirement ngoài canonical model (store riêng), không thêm entity type thứ 14.
2. `AssessmentFinding` dùng lại khung `ValidationFinding` của R1 (rule_id, severity, target) cộng trạng thái review, nhưng `rule_id` có thể là criterion của assessment (không thuộc 61 rule).
3. Tiêu chí và trọng số đánh giá option (FR-10.08) là cấu hình; bộ mặc định ở đây là `[đề xuất]`.
4. Template deliverable (FR-12.10/12.14): bản đầu chỉ xuất Markdown + Mermaid.
