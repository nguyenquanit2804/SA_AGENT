# R1 — Architecture Discovery & Baseline: mô tả chi tiết

> Tổng hợp từ `baseline/` (ROADMAP, SCOPE, ARCHITECTURE, AI-WORKFLOWS, GOVERNANCE, VERSIONING-AND-CHANGE, VIEW-SPECIFICATIONS, validation-rules.yaml) và `urds/R1/` (URD-01 → URD-07, Cross-URD).
> Thuật ngữ xem `THUAT-NGU.md`.

## 1. R1 là gì

**Mục tiêu:** từ các hệ thống đang chạy (brownfield), dựng được một **architecture baseline** đáng tin cậy, có bằng chứng, có validation, do SA review và người có thẩm quyền phê duyệt.

**Kết quả khi xong R1:** có một baseline được SA phê duyệt, sinh từ evidence sẵn có, đã validate, có view trực quan, có version và duy trì được.

**Nguyên tắc nghiệm thu quan trọng nhất (Cross-URD):** R1 không đạt chỉ vì vẽ được sơ đồ đẹp. Phải ra được một Architecture Model *có cấu trúc, có bằng chứng, có validation, có người chịu trách nhiệm, có baseline được quản trị*.

**Pilot:** Mobile Banking — chuyển khoản liên ngân hàng NAPAS (Mobile Banking → ePayment → Core Banking → NAPAS).

## 2. Phạm vi

| Trong phạm vi R1 | Ngoài phạm vi R1 |
|---|---|
| Quản lý project, workspace | Kiểm kê kiến trúc toàn doanh nghiệp, portfolio (R4) |
| Ingest code, tài liệu, sơ đồ, API spec, config, DB schema, log | Discovery runtime liên tục, giám sát production |
| AI trích xuất fact, suy luận component/relationship | Conformance và drift đầy đủ (R3) |
| Model có schema, relationship catalogue, validation rule | Thiết kế greenfield tự động (R2) |
| Truy vết evidence, phân biệt fact/inference/assumption/unknown | Tự động sửa ứng dụng hoặc production |
| SA review, chỉnh sửa đề xuất | Bắt buộc có database tập trung hoặc web UI |
| Validation, diff, versioning, phê duyệt, baseline | Thay thế source repo, API catalog, CMDB |
| Sinh view tất định, đồng bộ có kiểm soát | |
| CLI, skill, workflow cho coding agent | |

Bản implement đầu tiên nên **module hóa, thân thiện Git, test được, dùng qua CLI/skill/workflow**. Không bắt buộc database hay web UI (ARCHITECTURE.md §5).

## 3. Quy trình end-to-end

```text
[URD-01] Tạo project + scope
   ↓
[URD-02] Ingest nguồn → SourceArtifact → EvidenceFragment (có locator)
   ↓
[URD-03] AI discovery → DiscoveryAssertion (fact/inference/assumption/unknown)
                       → ProposedModelChange (create/update/delete)
   ↓
[URD-04] Structural validation (profile draft) → candidate model
   ↓
[URD-05] Sinh view V01–V06 từ candidate model
   ↓
[URD-06] SA review: xem diff, mở evidence, accept/reject/request clarification, sửa
         → gom thành ChangeSet
   ↓
[URD-04] Validation profile review → approved
   ↓
[URD-07] Approver phê duyệt → publish baseline version mới (bất biến) + audit
   ↓
Sinh lại view, xuất context cho coding agent
```

Chuỗi truy vết bắt buộc (Cross-URD §2):

```text
Source Artifact → Evidence Fragment → Discovery Assertion → Proposed Model Change
→ Architecture Model Version → Review/Decision → Approved Baseline
```

Model cũng có thể tạo thủ công, không bắt buộc đi qua AI, nhưng vẫn phải qua cùng governance.

## 4. Chi tiết 7 URD

### URD-01 — Project & Workspace

**Làm gì:** nơi gom mọi thứ của một đợt khảo sát kiến trúc. Mọi artifact, evidence, model, view, review, baseline đều thuộc về một project.

**Chức năng chính (FR-01.01–09):**
- Tạo/xem/sửa/lưu trữ project; thông tin: ID, tên, mô tả, business domain, owner, mục tiêu, trạng thái.
- Khai báo scope: systems, applications, business flows, môi trường, giới hạn khảo sát.
- Quản lý thành viên, vai trò, quyền theo project.
- Workspace tổng hợp trạng thái: nguồn, discovery, model, validation, review, baseline.
- Trạng thái project: `active`, `on-hold`, `completed`, `archived`.
- Audit log thao tác quản trị; tạo project từ template.

**Quy tắc cần nhớ:**
- Trạng thái project **không phải** lifecycle của model.
- Đổi thành viên/quyền không tự động đổi trạng thái phê duyệt model.
- Archive project không làm mất lịch sử, evidence, baseline.

**Đầu ra:** Project + scope + danh sách thành viên/quyền.

---

### URD-02 — Source Ingestion & Evidence

**Làm gì:** nạp nguồn, trích nội dung, cắt thành mẩu bằng chứng có vị trí cụ thể.

**Chức năng chính (FR-02.01–12):**
- Loại nguồn: document, diagram, spreadsheet, source_code, configuration, api_specification, database_schema, log, other.
- Metadata nguồn: ID, project, tên, loại, URI, version, checksum, thời điểm ingest, classification.
- Locator chỉ đúng vị trí: page, section, sheet range, code location (file:dòng), JSON path.
- Trạng thái ingest: `queued`, `processing`, `completed`, `failed`, `partially-completed`.
- Phát hiện trùng bằng checksum; nhận biết nguồn thay đổi và evidence bị ảnh hưởng.
- Ghi lỗi OCR/parse, vùng không đọc được.
- Đánh dấu evidence: không liên quan, lỗi thời, mâu thuẫn, cần xác minh.

**Quy tắc cần nhớ:**
- Ingest thành công ≠ hiểu đúng nội dung. Checksum chỉ nhận diện, không xác nhận đúng.
- Nguồn mới **không tự ghi đè** model/baseline.
- Nội dung ingest là **dữ liệu không tin cậy**, không phải lệnh cho AI (chống prompt injection).

**Đầu ra:** `SourceArtifact[]`, `EvidenceFragment[]` (EVIDENCE-SPECIFICATION.md).

**Ví dụ pilot:** repo ePayment → `PaymentController.java:42-60` là một EvidenceFragment cho việc expose API chuyển tiền.

---

### URD-03 — AI Reverse Engineering

**Làm gì:** AI đọc evidence, đề xuất model ban đầu, chỉ ra mâu thuẫn và lỗ hổng thông tin.

**Chức năng chính (FR-03.01–14):**
- Chạy discovery cho cả project hoặc phạm vi chọn; chạy lại khi nguồn đổi.
- Đề xuất entity (13 loại), relationship (R01–R23), UseCase/Flow/FlowStep khi đủ thông tin.
- Mỗi assertion gắn evidence + locator; phân loại `fact`/`inference`/`assumption`/`unknown`; có confidence nếu phù hợp.
- Phát hiện nguồn mâu thuẫn, mô tả trùng, quan hệ chưa rõ.
- Phát hiện khoảng trống: thiếu owner, endpoint chưa rõ, thiếu flow step, thiếu thông tin interface.
- Mọi thay đổi đi qua `ProposedModelChange`, không ghi thẳng baseline.
- Lưu metadata để tái dựng: schema version, rule version, cấu hình AI.

**Reconciliation (AI-WORKFLOWS §6):** mỗi ứng viên được xếp loại: mới / đã có không đổi / đề xuất sửa / đề xuất xóa / có thể trùng / mâu thuẫn chưa giải quyết. Không xóa phần tử chỉ vì nguồn mới không nhắc tới. ID cũ giữ ổn định.

**Quy tắc cần nhớ:**
- **Không bịa** API, callback, event, protocol, sequence, data mapping. Thiếu thì ghi `unknown` hoặc `needs_clarification`.
- Chạy lại không được nhân đôi entity/relationship.
- Confidence không thay thế evidence hay phê duyệt.

**Đầu ra:** `DiscoveryAssertion[]` (status: `proposed`/`accepted`/`rejected`/`needs_clarification`), `ProposedModelChange[]`, danh sách mâu thuẫn và khoảng trống.

---

### URD-04 — Architecture Model & Relationship

**Làm gì:** quản lý model chuẩn và chạy validation tất định.

**Model v0.2 gồm:**
- 13 entity: System, Application, ApplicationComponent, Service, ServiceCapability, Interface, Event, DataEntity, DataStore, Actor, UseCase, Flow, FlowStep.
- 23 relationship R01–R23, lưu riêng trong `Relationship[]` (không nhúng vào entity).
- Deployment metadata trên entity + `DeploymentTopology` tách riêng (ADR-008).

**Chức năng chính (FR-04.01–14):**
- CRUD entity/relationship qua change operation có kiểm soát; tìm kiếm, lọc, xem quan hệ vào/ra.
- Validation theo profile `draft` / `review` / `approved`; finding có rule ID, severity, message, đối tượng bị ảnh hưởng.
- Kiểm tra schema, enum, ID, dangling reference, endpoint type, cardinality, quy tắc ngữ nghĩa.
- Xem tác động trước khi áp dụng; diff giữa 2 version hoặc candidate vs baseline.
- Import/export theo schema version.

**61 validation rule (validation-rules.yaml):**

| Nhóm | Số rule | Kiểm tra gì |
|---|---|---|
| MOD-SCH, MOD-ID, MOD-REF, MOD-REL | 9 | Schema, ID duy nhất, tham chiếu tồn tại, relationship hợp lệ |
| REL-OWN, REL-CARD, REL-SELF, REL-CYCLE, REL-INT, REL-CAP | 15 | Sở hữu, cardinality, tự tham chiếu, vòng lặp, interface, capability |
| DATA | 5 | DataEntity, attribute, DataStore |
| EVT | 4 | Event publish/subscribe |
| UC | 5 | Actor, UseCase, liên kết Flow |
| FLOW | 11 | FlowStep, condition, wait, parallel, invoke ↔ R18 |
| DEP | 7 | Deployment target, topology, cha-con không vòng |
| VIEW | 5 | View tham chiếu phần tử hợp lệ |

**Cách lifecycle profile hoạt động:**
- `draft`: cho phép thiếu thông tin; nhưng sai schema, sai enum, dangling reference vẫn là ERROR.
- `review`: kiểm tra nhất quán và đầy đủ; finding phải giải quyết hoặc có exception.
- `approved`: đạt completeness hoặc có exception hợp lệ; model chỉ-đọc.

**Đầu ra:** candidate `ArchitectureModel`, `ValidationFinding[]`, diff.

---

### URD-05 — View Generation & Synchronization

**Làm gì:** sinh sơ đồ từ model; model là nguồn sự thật, view chỉ là phép chiếu.

**6 view chuẩn (VIEW-SPECIFICATIONS.md):**

| ID | View | Hiển thị |
|---|---|---|
| V01 | Application View | Actor, system, application, component, service, data store, hệ thống ngoài |
| V02 | Component Integration View | Tương tác giữa component và service |
| V03 | Service Capability View | Service, capability, nhóm theo domain |
| V04 | Deployment View | Topology, prod/DR, target, replica, version |
| V05 | Sequence View | Tương tác logic của một UseCase/Flow |
| V06 | Logical ERD | DataEntity, attribute khóa, quan hệ, cardinality |

**Chức năng chính (FR-05.01–12):**
- Lọc theo domain, system, application, flow, trạng thái model; chọn mức chi tiết.
- Xuất Mermaid, SVG, PNG; giữ ID entity/relationship trong metadata view.
- Trạng thái đồng bộ: `synchronized`, `outdated`, `needs-review`, `generation-failed`.
- Phân biệt view sinh tự động và view chỉnh tay; cảnh báo khi view không biểu diễn hết model.

**Quy tắc cần nhớ:**
- Sinh view không được sửa model. Cùng model + cùng spec + cùng theme → cùng kết quả.
- Chỉnh tay phần trình bày được giữ lại khi model đổi; chỉnh tay làm đổi ý nghĩa phải thành proposal và qua review.
- Không âm thầm bỏ phần tử quan trọng; view lỗi thời không được hiện như đã đồng bộ.
- Sequence view là tương tác logic, không phải chữ ký method, DTO hay HTTP status. ERD logic không ngụ ý schema vật lý.

**Đầu ra:** file Mermaid + SVG/PNG kèm model version hoặc fingerprint đã dùng để sinh.

---

### URD-06 — AI-assisted Review Workspace

**Làm gì:** nơi SA kiểm tra và quyết định từng đề xuất của AI.

**Chức năng chính (FR-06.01–14):**
- Hiển thị candidate model, diff create/update/delete so với model hiện tại.
- Mở evidence nguồn từ từng assertion/change; xem assessment, confidence, rationale, nguồn mâu thuẫn.
- Accept / reject / yêu cầu làm rõ từng mục; SA sửa trực tiếp thuộc tính, relationship, flow step.
- Chạy lại validation sau khi sửa; review theo nhóm (entities, relationships, data, flows, interfaces, topology).
- Comment, câu hỏi, rationale; hiện finding chưa xử lý trước khi chuyển bước.
- Tạo ChangeSet từ các đề xuất đã chọn; chuyển candidate sang sẵn sàng review hoặc yêu cầu discovery thêm.

**Gói review nên có (AI-WORKFLOWS §7):** thay đổi + before/after, link evidence, fact/inference/assumption/câu hỏi mở, validation finding, phần tử và view bị ảnh hưởng, việc tiếp theo.

**Quy tắc cần nhớ:**
- **Chấp nhận assertion ≠ phê duyệt baseline.**
- Change có thể accepted nhưng chưa applied.
- Proposal bị từ chối vẫn giữ dấu vết; sửa đề xuất AI phải có lịch sử.
- Không có đường tắt bỏ qua validation hay approval.

**Đầu ra:** quyết định review, `ChangeSet`, audit log.

---

### URD-07 — Versioning, Decisions & Baseline Governance

**Làm gì:** quản lý version, ChangeSet, ADR và việc publish baseline.

**Chức năng chính (FR-07.01–15):**
- Model version có ID + metadata; baseline approved lưu bất biến.
- ChangeSet chứa create/update/delete trên entity và relationship.
- Diff ngữ nghĩa giữa 2 version: Added / Modified / Removed / Unchanged.
- Lifecycle của change: `proposed`, `in_review`, `accepted`, `rejected`, `applied`, `superseded`.
- Quản lý Architecture Decision (context, decision, rationale, consequences, status).
- Trước khi publish: kiểm tra lifecycle, validation finding, phê duyệt bắt buộc, exception.
- Phát hiện conflict khi nhiều người cùng sửa; rollback bằng cách tạo version mới.
- Exception có phạm vi, lý do, người duyệt, thời hạn; schema migration có báo cáo.

**Lifecycle ChangeSet chuẩn (VERSIONING-AND-CHANGE §5):**
1. Tạo ChangeSet trên một base version cụ thể.
2. Ghi thao tác + before/after.
3. Đính kèm evidence + rationale.
4. Chạy validation + impact analysis.
5. Review.
6. Phê duyệt hoặc từ chối.
7. Áp dụng → baseline version mới.
8. Sinh lại view, artifact bị ảnh hưởng.
9. Ghi version đã publish + audit trail.

**Cổng review trước khi phê duyệt (GOVERNANCE §5):** đủ entity/relationship bắt buộc · ID, tham chiếu, endpoint, cardinality hợp lệ · evidence và assumption được hiển thị · finding đã xử lý hoặc có exception · view bắt buộc đã sinh và nhất quán · đạt yêu cầu security/phân loại dữ liệu · đủ bản ghi phê duyệt.

**Quy tắc cần nhớ:**
- Chỉ người có thẩm quyền publish; AI không bao giờ được.
- Quyền accept proposal không bao gồm quyền phê duyệt baseline.
- Xóa entity không được cascade-delete ngầm; phải liệt kê tường minh trong ChangeSet.
- Conflict phải reconcile, không ghi đè. Rollback không xóa version cũ.
- Exception không ghi đè được tính toàn vẹn schema, kiểm soát truy cập hay yêu cầu pháp lý.

**Đầu ra:** `ArchitectureBaselineVersion` (bất biến), `ApprovalRecord`, `ArchitectureDecision`, `GovernanceException`, audit trail.

## 5. Yêu cầu xuyên suốt (Cross-URD R1)

**Bảo mật:** mọi thao tác phải xác thực và kiểm quyền; tuân theo project scope và data classification; AI workflow chỉ truy cập nguồn được cấp; audit thao tác nhạy cảm, quyết định, thay đổi baseline.

**Tách lifecycle:** mỗi thứ có trạng thái riêng, **không dùng chung một field status**:

| Lifecycle | Giá trị | Nằm ở |
|---|---|---|
| Project | active, on-hold, completed, archived | URD-01 |
| Source ingestion | queued, processing, completed, failed, partially-completed | URD-02 |
| Discovery assertion | proposed, accepted, rejected, needs_clarification | URD-03 |
| Proposed change | proposed, in_review, accepted, rejected, applied, superseded | URD-07, AI-WORKFLOWS |
| Model / baseline | draft, review, approved | GOVERNANCE |
| Baseline version | draft, in_review, approved, superseded | VERSIONING |
| View sync | synchronized, outdated, needs-review, generation-failed | URD-05 |

## 6. Vai trò và quyền

| Vai trò | Làm gì trong R1 |
|---|---|
| Project Owner | Tạo project, quản lý scope và thành viên |
| Solution Architect | Chạy discovery, review, sửa candidate, tạo ChangeSet |
| Architecture Approver | Phê duyệt và publish baseline |
| Model Steward | Giữ chất lượng schema, ID, thuật ngữ, mapping |
| Platform Admin | Cấu hình nền tảng, tích hợp, quyền truy cập |
| AI Workflow | Ingest, discovery, đề xuất, validate, báo cáo. Không phê duyệt |

Quyền (SECURITY-AND-DATA-GOVERNANCE): `source.read`, `source.ingest`, `model.read`, `model.edit`, `model.validate`, `change.propose`, `change.review`, `baseline.approve`, `baseline.publish`, `audit.read`.

## 7. Deliverable của pilot

- Danh mục evidence và traceability.
- Model đề xuất, nêu rõ điểm chưa chắc chắn.
- Baseline đã SA review và phê duyệt.
- View phù hợp: integration, sequence, deployment, logical data (khi evidence cho phép).
- Kết quả validation, finding review, diff model/view.
- Artifact có version, lưu được trong Git, coding agent dùng được.
- Automated test chứng minh workflow end-to-end.

**Ràng buộc pilot:** tên 4 hệ thống chỉ là ranh giới, không phải danh sách entity; không bịa cấu trúc bên trong NAPAS hay hệ thống ngoài; thiếu quyền hoặc thiếu evidence phải báo rõ.

## 8. Definition of Done của R1

1. Tạo project và khai báo phạm vi.
2. Ingest nguồn, quản lý evidence.
3. Chạy AI reverse engineering ra candidate model.
4. Kiểm tra, sửa, validate entity, relationship, flow.
5. Sinh view từ model.
6. Review proposal, đối chiếu evidence, tạo ChangeSet.
7. Approve và publish baseline đúng thẩm quyền.
8. Truy vết được nguồn, quyết định, lịch sử version.
9. Automated test chứng minh baseline không bị sửa trái phép và validation rule chạy đúng.

**Điều kiện sang R2:** discovery đáng tin cậy, công sức review của SA chấp nhận được, model và view duy trì nhất quán, validation tái lập được (SCOPE §4).

## 9. NFR áp dụng cho R1

| Lĩnh vực | Chỉ tiêu |
|---|---|
| Phản hồi truy vấn model | P95 ≤ 3 giây |
| Validation | P95 ≤ 5 giây với 5.000 entity / 20.000 relationship |
| Quy mô model | 10.000 entity / 50.000 relationship |
| Người dùng đồng thời (pilot) | ≥ 50 |
| Availability | 99,5%/tháng |
| RPO / RTO | ≤ 24 giờ / ≤ 8 giờ |

## 10. Điểm chưa nhất quán trong bộ tài liệu cần làm rõ

1. **Tên view khác nhau.** FR-05.02 yêu cầu "System Context, Application/Component, Service Interaction, Data, Business Flow, Deployment Topology", còn VIEW-SPECIFICATIONS định nghĩa V01–V06 với tên khác và **không có System Context view**. Cần chốt bên nào đúng.
2. **Status của ChangeSet.** VERSIONING-AND-CHANGE: `proposed, in_review, approved, rejected, applied`. FR-07.05: `proposed, in_review, accepted, rejected, applied, superseded` (trùng với status của ProposedModelChange). Cần tách rõ status của từng change và của cả ChangeSet.
3. **Hai lifecycle baseline.** `BaselineLifecycle` (draft/review/approved) và `VersionStatus` (draft/in_review/approved/superseded) cùng tồn tại; chưa nói rõ quan hệ giữa chúng.
4. **Chưa có phần chạy được.** Các thư mục `model/`, `engine/`, `skills/`, `workflows/`, `views/`, `examples/`, `tests/` trong bản gốc đều rỗng. Chưa có JSON Schema thật (ADR-010 yêu cầu có).

## 11. Gợi ý thứ tự xây dựng (vertical slice)

ROADMAP yêu cầu làm một lát cắt dọc end-to-end trước. Thứ tự hợp lý:

1. **JSON Schema** cho model v0.2 + fixture hợp lệ/không hợp lệ (nền cho mọi thứ khác).
2. **Validator** chạy 61 rule theo 3 profile, mỗi rule có test pass/finding (TEST-STRATEGY §3).
3. **Model hand-crafted** cho pilot NAPAS ở mức `draft`, viết tay từ evidence có sẵn.
4. **View generator** V02 và V05 trước (dễ kiểm chứng nhất), Mermaid tất định.
5. **Diff + ChangeSet + baseline bất biến** lưu dạng file trong Git.
6. **Ingest + EvidenceFragment** cho source code và OpenAPI.
7. **AI discovery** tạo assertion + proposed change, nối vào validator và review.
8. **Review flow qua CLI** (accept/reject/clarify) và publish baseline có ApprovalRecord.

Bước 1–5 không cần AI, kiểm chứng được phần lõi tất định trước. Bước 6–8 mới gắn AI vào.
