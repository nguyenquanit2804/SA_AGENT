# R1 — Định nghĩa Input / Output theo URD

> Bổ sung cho `../R1-CHI-TIET.md`. Mọi kiểu dữ liệu lấy từ `../baseline/`; thuật ngữ xem `../THUAT-NGU.md`.

## Cách đọc

Mỗi file mô tả một URD theo cùng khung:

1. **Input**: dữ liệu đi vào, ai/khâu nào cung cấp, có bắt buộc không.
2. **Output**: dữ liệu đi ra, khâu nào dùng tiếp.
3. **Kiểu dữ liệu**: định nghĩa TypeScript-style (theo ADR-010, chỉ là ký pháp tài liệu, JSON Schema thật sẽ làm sau).
4. **Trạng thái**: lifecycle riêng của đối tượng output (Cross-URD §3: không dùng chung một field status).
5. **Ràng buộc I/O**: quy tắc nghiệp vụ và validation rule áp lên input/output.
6. **Ví dụ pilot NAPAS**.

## Nhãn nguồn gốc của kiểu dữ liệu

| Nhãn | Nghĩa |
|---|---|
| `[baseline]` | Kiểu có sẵn trong baseline, chép nguyên văn. Ghi rõ file nguồn. |
| `[từ FR]` | Baseline chưa có type, nhưng trường/giá trị được liệt kê trong FR của URD. Tôi dựng type từ FR, không thêm trường ngoài FR. |
| `[đề xuất]` | Baseline và FR đều chưa định nghĩa; cần để nối I/O giữa các URD. Phải được Model Steward chốt (nên ghi ADR). |

## Danh sách file

| File | URD | Input chính | Output chính |
|---|---|---|---|
| [00-COMMON-TYPES.md](00-COMMON-TYPES.md) | Dùng chung | — | `EntityRef`, `RelationshipRef`, `ValidationFinding`, `AuditRecord` |
| [URD-01-IO.md](URD-01-IO.md) | Project & Workspace | Thông tin project, scope, thành viên | `Project`, `ProjectScope`, `ProjectAccessGrant[]`, `WorkspaceSummary` |
| [URD-02-IO.md](URD-02-IO.md) | Source Ingestion & Evidence | File/repo/URI nguồn | `SourceArtifact[]`, `EvidenceFragment[]`, `IngestionJob` |
| [URD-03-IO.md](URD-03-IO.md) | AI Reverse Engineering | Evidence, model hiện tại, schema, catalogue, rule | `DiscoveryRun`, `DiscoveryAssertion[]`, `ProposedModelChange[]`, `DiscoveryIssue[]` |
| [URD-04-IO.md](URD-04-IO.md) | Model & Relationship | Change operation, model, profile | `ArchitectureModel`, `ValidationReport`, `ModelDiff`, `ImpactReport` |
| [URD-05-IO.md](URD-05-IO.md) | View Generation & Sync | Model đã validate, view spec | `ViewArtifact[]` (Mermaid/SVG/PNG + metadata) |
| [URD-06-IO.md](URD-06-IO.md) | Review Workspace | Candidate, diff, evidence, finding | `ReviewItemDecision[]`, `ChangeSet` (proposed) |
| [URD-07-IO.md](URD-07-IO.md) | Versioning & Governance | ChangeSet, finding, exception | `ArchitectureBaselineVersion`, `ApprovalRecord`, `ArchitectureDecision`, `GovernanceException` |

## Dòng chảy dữ liệu giữa các URD

```text
URD-01 Project, ProjectScope, ProjectAccessGrant
   │  (project_id, scope, quyền) ──────────────► dùng bởi mọi URD
   ▼
URD-02 SourceArtifact, EvidenceFragment
   ▼
URD-03 DiscoveryAssertion ──► ProposedModelChange
   ▼                                  │
URD-04 apply (candidate) + ValidationReport(draft) + ModelDiff
   ├──► URD-05 ViewArtifact (từ candidate hoặc baseline)
   ▼
URD-06 ReviewItemDecision ──► ChangeSet (status: proposed)
   ▼
URD-04 ValidationReport(review/approved) + ImpactReport
   ▼
URD-07 ApprovalRecord ──► ArchitectureBaselineVersion (approved, bất biến)
   └──► URD-05 sinh lại view bị ảnh hưởng
```

Chuỗi truy vết (Cross-URD §2) được bảo toàn qua các khóa:

| Mắt xích | Khóa nối |
|---|---|
| SourceArtifact → EvidenceFragment | `EvidenceFragment.artifact_id` |
| EvidenceFragment → DiscoveryAssertion | `DiscoveryAssertion.evidence_ids[]` |
| DiscoveryAssertion → ProposedModelChange | `ProposedModelChange.assertion_ids[]`, `evidence_ids[]` |
| ProposedModelChange → ChangeSet | `ArchitectureChange` sao chép `assertion_ids`, `evidence_ids` [baseline]; `proposed_change_id` [đề xuất] |
| ChangeSet → Baseline version | `ArchitectureBaselineVersion.change_set_id`, `ChangeSet.applied_version` |
| Baseline → Review/Decision | `ApprovalRecord.baseline_version` |

## Điểm cần chốt (kế thừa R1-CHI-TIET §10 và phát hiện thêm)

1. **Status ChangeSet** khác nhau giữa VERSIONING-AND-CHANGE (`approved`) và FR-07.05 (`accepted`, `superseded`). Ở bộ I/O này: FR-07.05 áp cho **từng change** (`ProposedModelChange.status`, khớp AI-WORKFLOWS), còn **ChangeSet** dùng type của VERSIONING-AND-CHANGE.
2. **Hai lifecycle baseline**: `ArchitectureMetadata.lifecycle` / `BaselineLifecycle` (draft/review/approved) là *mức validation của nội dung model*; `VersionStatus` (draft/in_review/approved/superseded) là *trạng thái của bản ghi version*. Bộ I/O giữ cả hai với nghĩa này cho tới khi có ADR.
3. **Tên view**: FR-05.02 khác V01–V06. Bộ I/O dùng V01–V06 (VIEW-SPECIFICATIONS) làm output chuẩn.
4. **`RelationshipRef`** được AI-WORKFLOWS và VERSIONING-AND-CHANGE nhắc là "định nghĩa trong model specification", nhưng MODEL-SPECIFICATION không có. Định nghĩa đề xuất ở `00-COMMON-TYPES.md`.
5. **`ValidationFinding`** chỉ có danh sách field trong `validation-rules.yaml`, chưa có kiểu. Kiểu được dựng từ danh sách đó ở `00-COMMON-TYPES.md`.
6. Các type `Project`, `IngestionJob`, `DiscoveryRun`, `ViewArtifact`, `AuditRecord`, `ReviewItemDecision` chưa có trong baseline (nhãn `[từ FR]` / `[đề xuất]`).
