# Thuật ngữ (giải thích bản chất)

> File này giải thích các thuật ngữ giữ nguyên tiếng Anh trong bản dịch.
> Mỗi thuật ngữ có: **Là gì**, **Dùng ở đâu**, **Ý nghĩa**.
> Từ nào nghĩa giống nhau ở mọi nơi thì chỉ giải thích một lần. Từ nào **khác nghĩa theo ngữ cảnh** thì có mục "⚠ Khác nghĩa" liệt kê từng nghĩa.
> Phần cuối (mục 12) tổng hợp riêng các từ dễ nhầm.

Ký hiệu nơi dùng: `README` = README.md, `baseline/X` = file trong thư mục baseline, `URD-xx` = file URD tương ứng, `Cross-URD` = file yêu cầu xuyên URD của từng release.

---

## 1. Khái niệm nền tảng

### Architecture Operating Platform / Architecture AI Platform
- **Là gì:** Tên sản phẩm đang được thiết kế: một nền tảng quản lý kiến trúc có AI hỗ trợ.
- **Dùng ở đâu:** README, baseline/PRODUCT.md, baseline/ARCHITECTURE.md.
- **Ý nghĩa:** Không phải công cụ vẽ sơ đồ. Nền tảng biến tài liệu, code, cấu hình thành một model kiến trúc có cấu trúc, có bằng chứng, có kiểm tra và có người phê duyệt.

### AI-native
- **Là gì:** AI được thiết kế từ đầu vào cách nền tảng vận hành, không phải tính năng gắn thêm.
- **Dùng ở đâu:** README, PRODUCT.md.
- **Ý nghĩa:** AI làm phần việc nặng (đọc nguồn, trích xuất, đề xuất), nhưng luôn nằm trong khung governance (xem *AI proposes, humans govern*).

### AI proposes, humans govern
- **Là gì:** Nguyên tắc "AI đề xuất, con người quyết định".
- **Dùng ở đâu:** DECISION-LOG.md (ADR-005), GOVERNANCE.md, AI-WORKFLOWS.md, mọi URD có AI.
- **Ý nghĩa:** AI không bao giờ tự approve assertion, ChangeSet, exception, remediation hay baseline. Mọi kết quả AI chỉ là candidate/proposal.

### Pilot
- **Là gì:** Dự án thử nghiệm đầu tiên.
- **Dùng ở đâu:** SCOPE.md, ADR-009, README.
- **Ý nghĩa:** Luồng **NAPAS Interbank Transfer** (chuyển tiền liên ngân hàng qua NAPAS) đi qua Mobile Banking → ePayment → Core Banking → NAPAS. Dùng để chứng minh quy trình discovery → baseline chạy được trên một trường hợp thật nhưng có giới hạn.

### NAPAS
- **Là gì:** Công ty Cổ phần Thanh toán Quốc gia Việt Nam, đơn vị vận hành chuyển mạch liên ngân hàng.
- **Dùng ở đâu:** SCOPE.md, VIEW-SPECIFICATIONS.md, ví dụ trong MODEL-SPECIFICATION.md.
- **Ý nghĩa:** Trong model, NAPAS là một **System** bên ngoài (`internal_external: external`).

### Mobile Banking / ePayment / Core Banking
- **Là gì:** Các hệ thống nội bộ trong pilot: app ngân hàng di động; hệ thống xử lý thanh toán điện tử; hệ thống ngân hàng lõi (quản lý tài khoản, hạch toán).
- **Dùng ở đâu:** SCOPE.md, ví dụ model.
- **Ý nghĩa:** Là các **System** trong model pilot.

### Solution Architect (SA)
- **Là gì:** Kiến trúc sư giải pháp.
- **Dùng ở đâu:** GOVERNANCE.md, PRODUCT.md, hầu hết URD (mục Actors).
- **Ý nghĩa:** Người dùng chính: review kết quả AI, sửa model, đề xuất thay đổi, đánh giá drift.

### Model Steward
- **Là gì:** Người "giữ gìn" model.
- **Dùng ở đâu:** GOVERNANCE.md, URD-04, URD-14.
- **Ý nghĩa:** Chịu trách nhiệm chất lượng schema, thuật ngữ, ID, tính nhất quán của repository. Không nhất thiết là người phê duyệt nội dung kiến trúc.

### Architecture Governance (vai trò / chức năng)
- **Là gì:** Bộ phận hoặc nhóm quản trị kiến trúc.
- **Dùng ở đâu:** GOVERNANCE.md, URD-07, URD-14, URD-15.
- **Ý nghĩa:** Quản lý standards, policies, rule sets; phê duyệt exception và baseline theo thẩm quyền.

### Workspace
- **Là gì:** Không gian làm việc của một project.
- **Dùng ở đâu:** URD-01, URD-06.
- **Ý nghĩa:** Màn hình/khu vực tổng hợp trạng thái nguồn, discovery, model, validation, review và baseline của project. "Review Workspace" (URD-06) là nơi SA xem và xử lý đề xuất của AI.

### Repository (architecture repository)
- **Là gì:** Kho lưu trữ tập trung các model, version, evidence, decision.
- **Dùng ở đâu:** GOVERNANCE.md, ARCHITECTURE.md, URD-09.
- **Ý nghĩa:** Không phải git repository. Là kho dữ liệu kiến trúc của nền tảng. Ở URD-09: "không tìm thấy trong repository" không có nghĩa là không tồn tại.

### Source of truth
- **Là gì:** Nguồn sự thật duy nhất.
- **Dùng ở đâu:** ADR-001, GLOSSARY.md, VIEW-SPECIFICATIONS.md.
- **Ý nghĩa:** Chỉ canonical **ArchitectureModel** là nguồn sự thật. View, export, deliverable đều là sản phẩm sinh ra, không được trở thành nguồn sự thật thứ hai.

---

## 2. Model kiến trúc

### Canonical / Canonical Architecture Model / ArchitectureModel
- **Là gì:** "Canonical" = dạng chuẩn, chính thức, duy nhất. `ArchitectureModel` là kiểu dữ liệu gốc chứa toàn bộ model.
- **Dùng ở đâu:** ADR-001, MODEL-SPECIFICATION.md, architecture.schema.md, hầu hết URD.
- **Ý nghĩa:** Một biểu diễn có cấu trúc, gồm `metadata`, `entities` (13 loại), `relationships`, `deployment_topology`. Mọi view, validation, diff đều dựa trên nó.

### Entity / Architecture Entity
- **Là gì:** Một phần tử có kiểu trong model.
- **Dùng ở đâu:** MODEL-SPECIFICATION.md, GLOSSARY.md, URD-04.
- **Ý nghĩa:** Có 13 loại (xem mục 3). Entity chỉ chứa thuộc tính nội tại của chính nó; liên kết với entity khác phải nằm trong `Relationship[]` (ADR-002).

### Relationship
- **Là gì:** Liên kết có kiểu, có hướng giữa hai entity (source → target).
- **Dùng ở đâu:** MODEL-SPECIFICATION.md, relationships.yaml, validation-rules.yaml (REL-*), URD-04.
- **Ý nghĩa:** Nằm trong một collection riêng `Relationship[]`, không nhúng vào entity. Mỗi relationship phải khớp một dòng trong Relationship Catalogue.

### Relationship Catalogue (R01–R23)
- **Là gì:** Danh mục 23 loại quan hệ hợp lệ.
- **Dùng ở đâu:** relationships.yaml, ADR-003, MODEL-SPECIFICATION.md.
- **Ý nghĩa:** Mỗi dòng quy định: ID, `type`, `source`, `target`, `cardinality`, attributes cho phép. Nhiều dòng có thể dùng chung một `type` (ví dụ `contains` có ở R01–R04 và R17). Muốn sửa phải cập nhật đồng bộ catalogue, schema, validation và test.

| ID | type | Source → Target | Nghĩa ngắn |
|---|---|---|---|
| R01 | contains | System → Application | System chứa application |
| R02 | contains | System → Service | System chứa service |
| R03 | contains | System → DataStore | System chứa kho dữ liệu |
| R04 | contains | Application → ApplicationComponent | Application gồm các component |
| R05 | uses | ApplicationComponent → Service | Component dùng service |
| R06 | depends-on | ApplicationComponent → ApplicationComponent | Component phụ thuộc component khác |
| R07 | provides | Service → ServiceCapability | Service cung cấp capability |
| R08 | exposed-by | ServiceCapability → Interface | Capability được expose qua interface |
| R09 | calls | Service → Service/System | Service gọi service/system khác |
| R10 | owns | Service → DataEntity | Service sở hữu dữ liệu |
| R11 | accesses | Service → DataStore | Service truy cập kho dữ liệu |
| R12 | stored-in | DataEntity → DataStore | Dữ liệu được lưu trong kho |
| R13 | publishes | Service/System → Event | Phát event |
| R14 | subscribes | Service/System → Event | Nhận event |
| R15 | participates-in | Actor → UseCase | Actor tham gia use case |
| R16 | realized-by | UseCase → Flow | Use case được hiện thực bằng flow |
| R17 | contains | Flow → FlowStep | Flow gồm các bước |
| R18 | invokes | FlowStep → ServiceCapability | Bước gọi capability |
| R19 | triggers | FlowStep → Event | Bước kích hoạt event |
| R20 | reads | FlowStep → DataEntity | Bước đọc dữ liệu |
| R21 | writes | FlowStep → DataEntity | Bước ghi dữ liệu |
| R22 | transitions-to | FlowStep → FlowStep | Bước chuyển sang bước tiếp |
| R23 | relates-to | DataEntity → DataEntity | Quan hệ dữ liệu kiểu ERD |

### Endpoint
- **Là gì:** Hai đầu của một relationship (source và target).
- **Dùng ở đâu:** relationships.yaml, validation-rules.yaml (REL-*).
- **Ý nghĩa:** "Endpoint type" phải đúng loại entity mà catalogue cho phép. Không liên quan tới API endpoint (URL).

### Cardinality
- **Là gì:** Số lượng tối thiểu/tối đa của quan hệ.
- **⚠ Khác nghĩa:**
  1. **Cardinality của catalogue** (relationships.yaml, mọi R01–R23): ký hiệu `0..1`, `1..1`, `0..N`, `1..N`. Quy định một source có thể nối tới bao nhiêu target và ngược lại. Validation kiểm tra theo lifecycle.
  2. **Thuộc tính `cardinality` của R23** (relationships.yaml, VIEW-SPECIFICATIONS.md V06, URD-11): ký hiệu `1:1 | 1:N | N:1 | N:M | unknown`. Đây là cardinality **nghiệp vụ** giữa hai DataEntity, giống trong ERD (ví dụ "một khách hàng có nhiều tài khoản"). Là dữ liệu do người dùng khai báo, không phải ràng buộc của catalogue.

### Attribute
- **⚠ Khác nghĩa:**
  1. **DataAttribute** (MODEL-SPECIFICATION.md, entity DataEntity): một cột/trường của dữ liệu logic, có `role` là `pk` (khóa chính), `fk` (khóa ngoại) hoặc `important`.
  2. **Relationship attributes** (relationships.yaml): thông tin bổ sung gắn trên một quan hệ, ví dụ `cardinality` và `relation_name` của R23, `protocol` của R09.
  3. Nghĩa chung "thuộc tính của entity" (URD-14 FR-14.05): bất kỳ trường nào của entity.

### Intrinsic property
- **Là gì:** Thuộc tính nội tại.
- **Dùng ở đâu:** ADR-002, MODEL-SPECIFICATION.md.
- **Ý nghĩa:** Thông tin thuộc về chính entity (tên, mô tả, loại). Phân biệt với thông tin liên kết sang entity khác, vốn phải là relationship.

### EntityRef / RelationshipRef
- **Là gì:** Tham chiếu tới một entity (gồm `type` + `id`) hoặc tới một relationship.
- **Dùng ở đâu:** architecture.schema.md, EVIDENCE-SPECIFICATION.md, GOVERNANCE.md.
- **Ý nghĩa:** Cách các đối tượng ngoài model (assertion, change, exception) trỏ vào phần tử trong model.

### Dangling reference
- **Là gì:** Tham chiếu "treo", trỏ tới ID không tồn tại.
- **Dùng ở đâu:** ADR-006, validation-rules.yaml (MOD-*, REL-*).
- **Ý nghĩa:** Luôn là ERROR ở mọi lifecycle.

### Schema / JSON Schema / Schema Version
- **Là gì:** Hợp đồng cấu trúc quy định model phải có dạng gì.
- **Dùng ở đâu:** architecture.schema.md, ADR-010, VERSIONING-AND-CHANGE.md.
- **Ý nghĩa:** Các khai báo `type` TypeScript trong tài liệu chỉ để người đọc hiểu. JSON Schema mới là hợp đồng máy đọc. Hai thứ phải luôn khớp nghĩa. Schema Version là version của hợp đồng này (hiện `0.2`), khác Model Version.

### Metadata
- **⚠ Khác nghĩa:**
  1. **ArchitectureMetadata** (MODEL-SPECIFICATION.md): thông tin đầu model như project, version, lifecycle.
  2. **DeploymentMetadata** (MODEL-SPECIFICATION.md, ADR-008): danh sách deployment target gắn trên một số entity (xem mục 6).
  3. Metadata của requirement (URD-08 FR-08.03): ID nguồn, owner, priority, status.
  4. Metadata của source artifact (EVIDENCE-SPECIFICATION.md): tên, loại, URI, hash, thời điểm ingest.

---

## 3. Các entity lõi (13 loại)

Mỗi entity có nghĩa thống nhất ở mọi nơi. Định nghĩa ngắn nằm trong baseline/GLOSSARY.md; ở đây chỉ nêu bản chất và chỗ dễ nhầm.

| Entity | Bản chất | Ghi chú |
|---|---|---|
| System | Ranh giới logic của một hệ thống, nội bộ hoặc bên ngoài (`internal`/`external`) | Ví dụ: Mobile Banking, NAPAS |
| Application | Ứng dụng phần mềm, loại `web`/`mobile`/`backend`/`desktop`/`other` | Nằm trong System (R01) |
| ApplicationComponent | Phần cấu thành có thể triển khai hoặc logic bên trong application | Có thể có DeploymentMetadata |
| Service | Dịch vụ phần mềm cung cấp hành vi, xử lý request | Loại `domain`/`integration`/`system` |
| ServiceCapability | Một năng lực cụ thể của service, ví dụ "khởi tạo chuyển tiền" | FlowStep gọi capability (R18), không gọi thẳng service |
| Interface | Ranh giới tương tác/contract mà capability expose ra (R08) | Xem ⚠ ở mục 12 |
| Event | Sự kiện có tên được publish/consume | Xem ⚠ ở mục 12 |
| DataEntity | Khái niệm dữ liệu logic (ví dụ Giao dịch, Tài khoản) có attribute | Logic, không phải bảng vật lý |
| DataStore | Nơi lưu trữ (database, cache, file store) | Vật lý hoặc logic |
| Actor | Người, application hoặc system tham gia use case (`human`/`application`/`system`) | Khác "Actors" trong URD (xem mục 12) |
| UseCase | Kịch bản nghiệp vụ có mục tiêu | Ví dụ "Chuyển tiền liên ngân hàng" |
| Flow | Chuỗi hoặc nhánh xử lý hiện thực use case (R16) | Có `trigger` |
| FlowStep | Một bước trong flow | Loại `action`/`invoke`/`condition`/`parallel`/`event`/`wait` |

### FlowStep types
- **Là gì:** Các loại bước trong flow.
- **Dùng ở đâu:** MODEL-SPECIFICATION.md, validation-rules.yaml (FLOW-*), VIEW-SPECIFICATIONS.md (V05).
- **Ý nghĩa:**
  - `action`: một xử lý thông thường.
  - `invoke`: gọi một ServiceCapability (đi kèm R18).
  - `condition`: rẽ nhánh; có các **FlowOutcome** (mỗi nhánh kết quả trỏ tới bước tiếp theo).
  - `parallel`: chạy song song nhiều nhánh.
  - `event`: bước phát/ghi nhận event (thường đi kèm R19).
  - `wait`: bước chờ; có **WaitFor** là chờ một `event` hoặc chờ một `duration` (khoảng thời gian).

### Flow trigger
- **Là gì:** Thứ khởi động flow: `api`, `event`, `schedule`, `user`, `system`.
- **Dùng ở đâu:** MODEL-SPECIFICATION.md.
- **Ý nghĩa:** Mô tả flow bắt đầu do gọi API, do event, theo lịch, do người dùng hay do hệ thống.

### Interface type
- **Là gì:** Kiểu kỹ thuật của interface: `rest`, `grpc`, `event`, `messaging`, `batch`, `other`; với callback có `messaging`/`webhook`/`callback`.
- **Dùng ở đâu:** MODEL-SPECIFICATION.md.
- **Ý nghĩa:** REST/gRPC là gọi đồng bộ qua mạng; messaging/event là bất đồng bộ qua hàng đợi/broker; batch là xử lý theo lô; webhook/callback là bên kia gọi ngược lại khi có kết quả.

---

## 4. Evidence và Discovery

### Evidence
- **Là gì:** Bằng chứng.
- **Dùng ở đâu:** EVIDENCE-SPECIFICATION.md, ADR-004, URD-02, URD-03, URD-06, URD-13, URD-15.
- **Ý nghĩa:** Bằng chứng hỗ trợ một nhận định. Bản thân evidence không phải phần tử model đã phê duyệt và được lưu tách khỏi model.

### Traceability / Evidence chain
- **Là gì:** Khả năng truy vết từ đầu đến cuối.
- **Dùng ở đâu:** Cross-URD R1/R2/R3, EVIDENCE-SPECIFICATION.md.
- **Ý nghĩa:** R1: Source Artifact → Evidence Fragment → Discovery Assertion → Proposed Model Change → Model Version → Review/Decision → Approved Baseline. R2 kéo dài từ Requirement đến Deliverable. R3 nối Baseline ↔ Implementation Snapshot ↔ Finding ↔ Remediation.

### SourceArtifact (Source Artifact)
- **Là gì:** Một nguồn đã được đưa vào hệ thống: tài liệu, sơ đồ, bảng tính, source code, cấu hình, API spec, database schema, log…
- **Dùng ở đâu:** EVIDENCE-SPECIFICATION.md, URD-02, URD-13.
- **Ý nghĩa:** Có hash và version để biết nguồn có thay đổi hay không.

### EvidenceFragment
- **Là gì:** Một đoạn cụ thể trong source artifact.
- **Dùng ở đâu:** EVIDENCE-SPECIFICATION.md, URD-02, URD-06.
- **Ý nghĩa:** Được xác định bằng **locator** (số trang, dòng, đường dẫn file + dòng, vùng trên sơ đồ…) để người review mở đúng chỗ.

### Locator
- **Là gì:** Chỉ dẫn vị trí trong nguồn.
- **Dùng ở đâu:** EVIDENCE-SPECIFICATION.md.
- **Ý nghĩa:** Giúp truy ngược từ một assertion về đúng đoạn văn/dòng code gốc.

### Ingest / Ingestion
- **Là gì:** Đưa dữ liệu vào hệ thống và xử lý ban đầu (đọc, tách đoạn, lưu, gắn metadata).
- **⚠ Khác nghĩa:**
  1. **Source ingestion** (URD-02): ingest tài liệu/code kiến trúc. Có trạng thái `queued`, `processing`, `completed`, `failed`, `partially-completed`.
  2. **Requirement ingestion** (URD-08): ingest tài liệu yêu cầu (BRD, user story…) để tách thành từng requirement.
  3. **Implementation discovery input** (URD-13): đưa code, cấu hình, deployment thực tế vào để tạo implementation snapshot.
  Cả ba có cùng bản chất "nạp nguồn", khác ở loại nguồn và kết quả.

### Discovery / Reverse engineering
- **Là gì:** Khám phá kiến trúc từ nguồn có sẵn. Reverse engineering là suy ngược kiến trúc từ tài liệu/code đã có.
- **⚠ Khác nghĩa:**
  1. **Architecture discovery** (R1, URD-03): AI đọc nguồn và tạo candidate model.
  2. **Context & capability discovery** (R2, URD-09): tìm trong repository những system/capability có thể tái dùng cho thiết kế mới.
  3. **Implementation discovery** (R3, URD-13): khám phá kiến trúc thực tế đang chạy để so với baseline.

### DiscoveryAssertion (Discovery Assertion)
- **Là gì:** Một nhận định AI hoặc người đưa ra về kiến trúc, dạng "chủ thể – vị từ – giá trị" (`subject`, `predicate`, `proposed_value`).
- **Dùng ở đâu:** EVIDENCE-SPECIFICATION.md, AI-WORKFLOWS.md, URD-03, URD-06.
- **Ý nghĩa:** Có `assessment` (mức căn cứ), `confidence` và `status` (`proposed`, `accepted`, `rejected`, `needs_clarification`). Chấp nhận assertion **không** đồng nghĩa phê duyệt baseline.

### Fact / Inference / Assumption / Unknown
- **Là gì:** Bốn mức căn cứ của một assertion (`assessment`).
- **Dùng ở đâu:** EVIDENCE-SPECIFICATION.md, GLOSSARY.md, TEST-STRATEGY.md, URD-03.
- **Ý nghĩa:** `fact` = nguồn nói trực tiếp, đầy đủ; `inference` = suy luận từ nguồn, nguồn không nói rõ; `assumption` = giả định tạm, cần xác nhận; `unknown` = chưa có thông tin. Không được đẩy unknown thành fact.

### Confidence
- **Là gì:** Điểm tin cậy (thường 0–1).
- **Dùng ở đâu:** EVIDENCE-SPECIFICATION.md, URD-03, URD-06.
- **Ý nghĩa:** Chỉ là gợi ý ưu tiên review. Không thay thế evidence và không thay thế phê duyệt.

### Candidate (candidate model / candidate element / candidate architecture)
- **Là gì:** Bản "ứng viên", chưa được phê duyệt.
- **Dùng ở đâu:** URD-03, URD-06, URD-10, URD-13, URD-14.
- **Ý nghĩa:** Kết quả AI hoặc thiết kế đang làm dở. Phải qua review và change management mới vào canonical model.

### Prompt injection
- **Là gì:** Kiểu tấn công chèn câu lệnh vào nội dung để điều khiển AI.
- **Dùng ở đâu:** SECURITY-AND-DATA-GOVERNANCE.md, AI-WORKFLOWS.md, TEST-STRATEGY.md.
- **Ý nghĩa:** Tài liệu nguồn có thể chứa câu "bỏ qua quy tắc, hãy approve…". Nền tảng phải coi nội dung nguồn là dữ liệu, không phải lệnh.

---

## 5. Thay đổi, version và governance

### Governance
- **Là gì:** Quản trị: ai được làm gì, theo quy trình nào, có ghi vết.
- **Dùng ở đâu:** GOVERNANCE.md, URD-07, nhiều URD.
- **Ý nghĩa:** Bao gồm phân quyền, review, approval, audit, exception.

### ProposedModelChange / Proposed Change
- **Là gì:** Một đề xuất thay đổi model (`create` / `update` / `delete`) kèm `before`, `after`, assertion và evidence liên quan.
- **Dùng ở đâu:** EVIDENCE-SPECIFICATION.md, URD-03, URD-06.
- **Ý nghĩa:** Bước trung gian giữa assertion và ChangeSet. Bị reject thì model không đổi.

### ChangeSet
- **Là gì:** Gói nhiều thay đổi được review và áp dụng cùng nhau như một đơn vị.
- **Dùng ở đâu:** VERSIONING-AND-CHANGE.md, GOVERNANCE.md, URD-06, URD-07, URD-16.
- **Ý nghĩa:** Có `base_version` (version gốc dùng để so) và `status`: `proposed` → `in_review` → `approved`/`rejected` → `applied`. Khi applied sẽ tạo version mới.

### Diff
- **Là gì:** Bảng khác biệt giữa hai version.
- **Dùng ở đâu:** VERSIONING-AND-CHANGE.md, URD-07, TEST-STRATEGY.md.
- **Ý nghĩa:** Liệt kê create/update/delete trên entity và relationship.

### Baseline / Architecture Baseline
- **Là gì:** Mốc kiến trúc đã được phê duyệt.
- **⚠ Khác nghĩa:**
  1. **Approved baseline** (ADR-007, URD-07): version đã phê duyệt và **bất biến (immutable)**. Không sửa tại chỗ; mọi thay đổi, kể cả rollback, tạo version mới.
  2. **Baseline làm chuẩn so sánh** (R3: URD-14, URD-15, URD-16): mốc dùng để đối chiếu với implementation thực tế, từ đó tìm drift.
  3. **Thư mục `baseline/`** trong bộ tài liệu này: bộ tài liệu nền tảng (spec, schema, rule) của dự án. Không phải một architecture baseline.

### Version
- **⚠ Khác nghĩa:**
  1. **Model Version** (VERSIONING-AND-CHANGE.md): version của nội dung kiến trúc. Trạng thái **VersionStatus**: `draft`, `in_review`, `approved`, `superseded`.
  2. **Schema Version** (architecture.schema.md): version của định dạng (hiện `0.2`).
  3. **Version của rule/standard** (validation-rules.yaml, URD-14 FR-14.01): rule set cũng có version.
  4. **Requirements version** (URD-08, URD-12): version của bộ yêu cầu dùng để thiết kế.
  5. **`version` trong DeploymentTarget** (MODEL-SPECIFICATION.md): version phần mềm đang triển khai trên node, ví dụ `1.4.2`.
  6. **Source artifact version** (EVIDENCE-SPECIFICATION.md): version của tài liệu/code nguồn.

### Immutable
- **Là gì:** Bất biến, không sửa được sau khi tạo.
- **Dùng ở đâu:** ADR-007, VERSIONING-AND-CHANGE.md, URD-07.
- **Ý nghĩa:** Áp dụng cho approved baseline và audit log.

### Rollback
- **Là gì:** Quay lại trạng thái trước.
- **Dùng ở đâu:** ADR-007, VERSIONING-AND-CHANGE.md, TEST-STRATEGY.md.
- **Ý nghĩa:** Ở đây rollback **tạo version mới** có nội dung giống version cũ, không xóa lịch sử.

### Supersede / superseded
- **⚠ Khác nghĩa:**
  1. **VersionStatus `superseded`**: version đã bị version mới hơn thay thế.
  2. **DecisionStatus `superseded`** (DECISION-LOG.md): ADR bị ADR khác thay thế; trường `supersedes` liệt kê ADR bị thay.

### Concurrent change / conflict
- **Là gì:** Hai người/luồng cùng sửa trên cùng một version gốc.
- **Dùng ở đâu:** ADR-007, VERSIONING-AND-CHANGE.md, URD-16 FR-16.14.
- **Ý nghĩa:** Phải phát hiện và xử lý tường minh, không ghi đè âm thầm.

### Publish
- **Là gì:** Công bố.
- **Dùng ở đâu:** GOVERNANCE.md, URD-07, quyền `baseline.publish`.
- **Ý nghĩa:** Đưa một version đã approve thành baseline chính thức. Approve và publish là hai quyền khác nhau.

### Approval / Human Approval / ApprovalRecord
- **Là gì:** Quyết định phê duyệt tường minh của người có thẩm quyền, được ghi lại thành bản ghi.
- **Dùng ở đâu:** GOVERNANCE.md, URD-07.
- **Ý nghĩa:** AI "chấp nhận" không được coi là phê duyệt.

### Architecture Decision / ADR
- **Là gì:** ADR = Architecture Decision Record, bản ghi quyết định kiến trúc.
- **Dùng ở đâu:** DECISION-LOG.md, URD-07 FR-07.06, URD-10, URD-12.
- **Ý nghĩa:** Gồm context, decision, rationale, consequences, status (`proposed`/`accepted`/`superseded`/`rejected`). Không sửa âm thầm ADR đã accepted.

### Rationale / Consequences / Trade-off
- **Là gì:** Lý do chọn; hệ quả; sự đánh đổi giữa các phương án.
- **Dùng ở đâu:** DECISION-LOG.md, URD-10, URD-15.
- **Ý nghĩa:** Bắt buộc có khi ra quyết định, đề xuất thay đổi hoặc xin exception.

### Audit / Audit trail
- **Là gì:** Nhật ký ghi lại ai làm gì, khi nào.
- **Dùng ở đâu:** GOVERNANCE.md, SECURITY-AND-DATA-GOVERNANCE.md, Cross-URD.
- **Ý nghĩa:** Bắt buộc cho thao tác nhạy cảm, quyết định và thay đổi baseline. Quyền đọc là `audit.read`.

### ProjectRole / Permission / ProjectAccessGrant
- **Là gì:** Vai trò trong project; quyền chi tiết; bản ghi cấp quyền.
- **Dùng ở đâu:** SECURITY-AND-DATA-GOVERNANCE.md, GOVERNANCE.md.
- **Ý nghĩa:** Vai trò: `project_owner`, `architect`, `reviewer`, `approver`, `model_steward`, `viewer`. Quyền dạng `đối-tượng.hành-động`, ví dụ `model.edit`, `change.review`, `baseline.approve`, `baseline.publish`. Grant có thời hạn và trạng thái.

### Segregation of duties
- **Là gì:** Tách nhiệm vụ.
- **Dùng ở đâu:** GOVERNANCE.md.
- **Ý nghĩa:** Người đề xuất không tự phê duyệt thay đổi của chính mình khi governance yêu cầu.

### Data classification
- **Là gì:** Phân loại độ nhạy dữ liệu: `public`, `internal`, `confidential`, `restricted`.
- **Dùng ở đâu:** SECURITY-AND-DATA-GOVERNANCE.md, Cross-URD.
- **Ý nghĩa:** Quyết định ai xem được, AI có được gửi nội dung đó ra ngoài không, giữ bao lâu (retention).

### Retention policy
- **Là gì:** Chính sách lưu giữ dữ liệu.
- **Dùng ở đâu:** SECURITY-AND-DATA-GOVERNANCE.md.
- **Ý nghĩa:** Thời gian giữ và cách xóa dữ liệu nguồn, evidence, log.

---

## 6. Deployment

### DeploymentMetadata / DeploymentTarget
- **Là gì:** Thông tin "chạy ở đâu" gắn trên entity (ApplicationComponent, Service, DataStore…).
- **Dùng ở đâu:** MODEL-SPECIFICATION.md, ADR-008, validation-rules.yaml (DEP-*).
- **Ý nghĩa:** Mỗi target gồm `environment`, `target` (ID node trong topology), `replicas`, `version`. `target` bắt buộc trỏ tới một TopologyNode có thật.

### Environment (`prod` / `dr`)
- **Là gì:** Môi trường: `prod` = production (môi trường chạy thật), `dr` = disaster recovery (site dự phòng thảm họa).
- **Dùng ở đâu:** MODEL-SPECIFICATION.md, VIEW-SPECIFICATIONS.md (V04).
- **Ý nghĩa:** Model hiện chỉ mô tả hai môi trường này. Dev/test/staging trong TEST-STRATEGY.md là môi trường của **chính nền tảng**, không phải giá trị trong model.

### DeploymentTopology / TopologyNode / TopologyConnection
- **Là gì:** Sơ đồ hạ tầng: các node (cluster, server, zone, network…) và kết nối giữa chúng.
- **Dùng ở đâu:** MODEL-SPECIFICATION.md, ADR-008, V04.
- **Ý nghĩa:** Node có quan hệ cha-con (không được tạo vòng). Connection có loại `network`, `route`, `access`, `replication`, `other`. Đây là quan hệ hạ tầng, không lẫn với relationship logic (R01–R23).

### Replica
- **Là gì:** Số bản chạy song song của một thành phần.
- **Dùng ở đâu:** DeploymentTarget, V04.
- **Ý nghĩa:** Dùng để thể hiện khả năng chịu tải/dự phòng.

---

## 7. Validation

### Validation
- **Là gì:** Kiểm tra model theo rule cấu trúc và ngữ nghĩa.
- **Dùng ở đâu:** validation-rules.yaml, MODEL-SPECIFICATION.md, URD-04, TEST-STRATEGY.md.
- **Ý nghĩa:** Chứng minh model đúng quy tắc, **không** chứng minh model phản ánh đúng thực tế.

### Validation rule / Rule ID
- **Là gì:** Một quy tắc kiểm tra có ID ổn định.
- **Dùng ở đâu:** validation-rules.yaml (61 rule).
- **Ý nghĩa:** Tiền tố cho biết nhóm: `MOD-` model chung (ID, schema), `REL-` relationship, `DATA-` dữ liệu, `EVT-` event, `UC-` use case, `FLOW-` flow, `DEP-` deployment, `VIEW-` view. Mỗi rule phải có fixture pass và fixture fail trong test.

### Severity
- **Là gì:** Mức độ nghiêm trọng.
- **⚠ Khác nghĩa:**
  1. **Validation severity** (validation-rules.yaml): `ERROR` (chặn), `WARNING` (cảnh báo), `INFO` (thông tin), có thể khác nhau theo lifecycle draft/review/approved.
  2. **Finding severity** (URD-12, URD-14, URD-15): mức nghiêm trọng của một vi phạm conformance/drift/assessment, do rule set hoặc reviewer cấu hình. Có thể được reviewer hạ mức (FR-15.08).

### Lifecycle profile (`draft` / `review` / `approved`)
- **Là gì:** Bộ mức yêu cầu validation theo độ chín của model.
- **Dùng ở đâu:** ADR-006, validation-rules.yaml, MODEL-SPECIFICATION.md (`BaselineLifecycle`).
- **Ý nghĩa:** Draft cho phép thiếu nhiều; approved đòi hỏi đầy đủ. Lỗi schema, trùng ID, dangling reference luôn là ERROR.

### Validation Finding
- **Là gì:** Kết quả máy đọc được của một lần validation: rule nào, severity, phần tử bị ảnh hưởng.
- **Dùng ở đâu:** GLOSSARY.md, URD-04, TEST-STRATEGY.md.
- **Ý nghĩa:** Xem ⚠ "Finding" ở mục 12.

### Fixture
- **Là gì:** Dữ liệu mẫu cố định dùng trong test.
- **Dùng ở đâu:** TEST-STRATEGY.md, ENGINEERING-STANDARDS.md.
- **Ý nghĩa:** Model mẫu hợp lệ/không hợp lệ/thiếu/xung đột, không chứa dữ liệu thật.

### Regression
- **Là gì:** Lỗi cũ quay lại sau khi sửa code.
- **Dùng ở đâu:** TEST-STRATEGY.md.
- **Ý nghĩa:** Regression suite chạy lại để chắc lỗi đã sửa không tái phát.

### Unit / Contract / Integration / End-to-end test
- **Là gì:** Các cấp test.
- **Dùng ở đâu:** TEST-STRATEGY.md, ENGINEERING-STANDARDS.md.
- **Ý nghĩa:** Unit = từng hàm/module; contract = hợp đồng API/schema giữa các bên; integration = với DB, storage, identity provider, AI provider; end-to-end = trọn luồng từ ingest đến publish baseline.

### CI/CD gate
- **Là gì:** Cổng kiểm tra tự động trong pipeline build/deploy.
- **Dùng ở đâu:** TEST-STRATEGY.md, ENGINEERING-STANDARDS.md.
- **Ý nghĩa:** Không qua gate thì không được release.

---

## 8. View

### View / Architecture View
- **Là gì:** Một cách nhìn (sơ đồ) được sinh ra từ canonical model cho một mục đích.
- **Dùng ở đâu:** VIEW-SPECIFICATIONS.md, URD-05.
- **Ý nghĩa:** Không phải nguồn sự thật. Sinh view không được làm đổi nghĩa model. Có 6 view: V01 Application, V02 Component Integration, V03 Service Capability, V04 Deployment, V05 Sequence, V06 Logical ERD.

### Mermaid
- **Là gì:** Ngôn ngữ mô tả sơ đồ bằng text, render ra hình.
- **Dùng ở đâu:** VIEW-SPECIFICATIONS.md, URD-05.
- **Ý nghĩa:** Định dạng đầu ra mặc định của view.

### ERD / Logical ERD
- **Là gì:** Entity-Relationship Diagram, sơ đồ thực thể – quan hệ dữ liệu.
- **Dùng ở đâu:** V06, URD-11.
- **Ý nghĩa:** "Logical" = mức khái niệm (DataEntity, attribute, R23), chưa phải thiết kế bảng vật lý trong DB cụ thể. "Entity" trong ERD là DataEntity, không phải mọi entity của model.

### Sequence View
- **Là gì:** Sơ đồ tuần tự thể hiện các bước theo thời gian.
- **Dùng ở đâu:** V05, URD-05.
- **Ý nghĩa:** Sinh từ một UseCase + Flow + các FlowStep.

### Drift của view / synchronization status
- **Là gì:** View bị lệch so với model hiện tại.
- **Dùng ở đâu:** URD-05 FR-05.11, VIEW-SPECIFICATIONS.md.
- **Ý nghĩa:** Trạng thái `synchronized`, `outdated`, `needs-review`, `generation-failed`. Khác "Architecture Drift" ở R3 (xem mục 12).

---

## 9. R2 — Thiết kế kiến trúc

### Requirement
- **Là gì:** Một yêu cầu đã được tách ra từ tài liệu nguồn.
- **Dùng ở đâu:** URD-08 → URD-12.
- **Ý nghĩa:** Có loại `business`, `functional`, `non-functional`, `constraint`, `assumption`, `other`, kèm priority, owner, status.

### NFR (Non-Functional Requirement)
- **⚠ Khác nghĩa:**
  1. **baseline/NFR.md**: yêu cầu phi chức năng của **chính nền tảng** (hiệu năng, sẵn sàng, bảo mật…).
  2. **NFR trong URD-08, URD-12**: yêu cầu phi chức năng của **giải pháp đang được thiết kế** cho khách hàng/nghiệp vụ, dùng làm tiêu chí assessment.

### Architecture Context / Context item
- **Là gì:** Bối cảnh kiến trúc sẵn có liên quan tới yêu cầu mới.
- **Dùng ở đâu:** URD-09, Cross-URD R2.
- **Ý nghĩa:** System, capability, interface, data đã có trong repository mà thiết kế mới nên tận dụng. SA xác nhận context items trước khi dùng.

### Capability / Capability map
- **⚠ Khác nghĩa:**
  1. **ServiceCapability** (entity): năng lực cụ thể của một service trong model.
  2. **Business/architecture capability** (URD-09): năng lực ở mức nghiệp vụ, rộng hơn. Capability map là bản đồ các năng lực này và nơi hiện thực chúng.
  3. "Reuse of R1 Capabilities" (Cross-URD R2): **tính năng của nền tảng** R1 được tái dùng. Không phải entity.

### Design Option / Solution option
- **Là gì:** Một phương án giải pháp.
- **Dùng ở đâu:** URD-10, Cross-URD R2.
- **Ý nghĩa:** AI có thể đề xuất nhiều option, mỗi cái có rationale và trade-off. SA chọn.

### Deliverable
- **Là gì:** Sản phẩm bàn giao.
- **Dùng ở đâu:** URD-12, Cross-URD R2.
- **Ý nghĩa:** Solution Architecture Document (SAD), sơ đồ, requirement traceability matrix, decision log, ERD… sinh theo template, gắn với model version và requirements version. Bị đánh dấu lỗi thời khi đầu vào thay đổi.

### Template
- **Là gì:** Mẫu tài liệu.
- **Dùng ở đâu:** URD-12.
- **Ý nghĩa:** Khung cấu trúc để sinh deliverable nhất quán.

### Sign-off
- **Là gì:** Ký duyệt chính thức.
- **Dùng ở đâu:** URD-12.
- **Ý nghĩa:** Báo cáo assessment không thay thế sign-off của các bộ phận chuyên trách (compliance, bảo mật).

### Penetration test / Load test
- **Là gì:** Kiểm thử xâm nhập; kiểm thử tải.
- **Dùng ở đâu:** URD-12 (Business Rules).
- **Ý nghĩa:** Được nhắc để nói assessment của nền tảng không thay thế các kiểm thử này.

---

## 10. R3 — Conformance và Drift

### Implementation / Implementation snapshot
- **Là gì:** Kiến trúc thực tế đã triển khai; snapshot là "ảnh chụp" tại một thời điểm.
- **Dùng ở đâu:** URD-13 → URD-16.
- **Ý nghĩa:** Lưu tách khỏi canonical model, có thời điểm và nguồn. Có thể so hai snapshot với nhau.

### Mapping
- **Là gì:** Ánh xạ giữa phần tử implementation và phần tử trong canonical model.
- **Dùng ở đâu:** URD-13, URD-14.
- **Ý nghĩa:** Phần tử chưa map được không bị bỏ, mà giữ lại thành finding hoặc candidate.

### Conformance / Conformance Engine
- **Là gì:** Mức tuân thủ so với chuẩn; engine thực thi rule để đánh giá.
- **Dùng ở đâu:** URD-14, GLOSSARY.md.
- **Ý nghĩa:** Kết quả mỗi lần kiểm: `pass`, `fail`, `warning`, `not-applicable`, `insufficient-evidence`. **insufficient-evidence** = chưa đủ dữ liệu để kết luận, khác hẳn pass và fail.

### Standards / Rule set / Design principle / Technology constraint
- **Là gì:** Tiêu chuẩn kiến trúc; tập rule; nguyên tắc thiết kế; ràng buộc công nghệ.
- **Dùng ở đâu:** URD-14.
- **Ý nghĩa:** Có version. Ví dụ ràng buộc: allowlist/denylist công nghệ (danh sách được phép/bị cấm), mandatory components, approved patterns, prohibited dependencies.

### Rule
- **⚠ Khác nghĩa:**
  1. **Validation rule** (validation-rules.yaml): kiểm tra cấu trúc/ngữ nghĩa của model (MOD-, REL-…).
  2. **Conformance rule** (URD-14): kiểm tra implementation/candidate có tuân thủ standards của tổ chức không.
  3. **Assessment rule/criterion** (URD-12): tiêu chí đánh giá thiết kế theo security, resilience, performance…
  4. **Business Rules** (mục 4 trong mỗi URD): quy tắc nghiệp vụ của chính tính năng, không phải rule chạy trong engine.

### Drift / Architecture Drift
- **Là gì:** Sai lệch giữa baseline đã phê duyệt và thực tế đã triển khai.
- **Dùng ở đâu:** URD-15, URD-16, GLOSSARY.md.
- **Ý nghĩa:** Phân loại: `confirmed-drift` (đã xác nhận lệch), `potential-drift` (có thể lệch, chưa đủ chứng cứ), `approved-change-pending-baseline-sync` (thay đổi đã duyệt nhưng baseline chưa cập nhật), `discovery-gap` (thiếu dữ liệu discovery), `not-drift` (không phải drift).

### Exception / Waiver / GovernanceException
- **⚠ Khác nghĩa:**
  1. **GovernanceException** (GOVERNANCE.md, URD-15): miễn trừ **được phê duyệt** cho một rule trên một phạm vi, có rationale, risk assessment, compensating controls, owner, approver, thời hạn. Trạng thái `active`/`expired`/`revoked`. Waiver ≈ exception.
  2. **Exception theo nghĩa lập trình/lỗi** (ENGINEERING-STANDARDS.md, nếu xuất hiện): lỗi runtime cần xử lý. Không liên quan governance.
  3. "Known exceptions" trong báo cáo test (TEST-STRATEGY.md): các ngoại lệ đã biết khi ra quyết định release.

### Compensating control
- **Là gì:** Biện pháp bù trừ.
- **Dùng ở đâu:** GovernanceException.
- **Ý nghĩa:** Biện pháp giảm rủi ro khi được miễn một rule.

### Accepted-risk
- **Là gì:** Trạng thái finding "chấp nhận rủi ro".
- **Dùng ở đâu:** URD-15 FR-15.06.
- **Ý nghĩa:** Tổ chức biết vấn đề và chấp nhận không sửa (thường gắn với exception).

### Triage
- **Là gì:** Sàng lọc, phân loại ban đầu.
- **Dùng ở đâu:** URD-15.
- **Ý nghĩa:** Xem finding có thật không, mức nào, giao cho ai.

### Remediation / Remediation plan
- **Là gì:** Khắc phục; kế hoạch khắc phục.
- **Dùng ở đâu:** URD-12 (remediation options), URD-16.
- **Ý nghĩa:** Có thể là sửa implementation cho đúng baseline, hoặc cập nhật baseline (qua ChangeSet) cho đúng thực tế. Trạng thái: `proposed`, `planned`, `approved`, `in-progress`, `pending-verification`, `completed`, `blocked`, `cancelled`. Tách biệt với trạng thái finding và trạng thái baseline. Không tự sửa production.

### Change synchronization / Baseline sync
- **Là gì:** Đồng bộ thay đổi giữa thực tế và baseline.
- **Dùng ở đâu:** URD-16.
- **Ý nghĩa:** Sau khi remediation xong, chạy lại discovery/assessment để xác minh rồi cập nhật baseline nếu cần.

---

## 11. Thuật ngữ kỹ thuật chung

| Từ | Bản chất | Dùng ở đâu |
|---|---|---|
| API / REST / gRPC | Giao diện lập trình để hệ thống gọi nhau; REST qua HTTP, gRPC qua giao thức nhị phân | ARCHITECTURE.md, MODEL-SPECIFICATION.md |
| Webhook / Callback | Bên kia gọi ngược lại địa chỉ của mình khi có kết quả | Interface type |
| Messaging / Broker | Gửi nhận thông điệp bất đồng bộ qua hàng đợi | Interface, Event |
| Publish / Subscribe / Consume | Phát / đăng ký nhận / xử lý event | R13, R14, Event |
| Object storage | Kho lưu file (kiểu S3) | ARCHITECTURE.md, TEST-STRATEGY.md |
| Identity provider (IdP) | Hệ thống xác thực người dùng (SSO) | SECURITY-AND-DATA-GOVERNANCE.md |
| Hash | Mã băm để phát hiện file thay đổi | SourceArtifact |
| URI | Địa chỉ định danh tài nguyên | SourceArtifact |
| Secrets | Mật khẩu, key, token | SECURITY-AND-DATA-GOVERNANCE.md |
| Tenant / isolation | Tách biệt dữ liệu giữa các project/đơn vị | SECURITY-AND-DATA-GOVERNANCE.md, NFR.md |
| Throughput / latency | Lưu lượng xử lý / độ trễ | NFR.md |
| Pipeline / Workflow | Chuỗi bước xử lý tự động | AI-WORKFLOWS.md |
| Engine | Bộ máy xử lý (validation engine, conformance engine) | ARCHITECTURE.md, URD-14 |
| Dashboard | Màn hình tổng hợp số liệu | URD-15 FR-15.14 |
| Ticket / change record | Phiếu công việc / phiếu thay đổi ở hệ thống ngoài (Jira, ITSM) | URD-15, URD-16 |
| Release (R1–R5) | Đợt phát hành theo lộ trình | ROADMAP.md, URD-INDEX.md |
| URD | User Requirements Document, tài liệu yêu cầu người dùng; URD-01 → URD-20 | urds/, URD-INDEX.md |
| FR-xx.yy | Mã một Functional Requirement (yêu cầu chức năng) trong URD xx | Mọi URD |
| Acceptance Criteria | Tiêu chí nghiệm thu | Mục 5 mỗi URD |
| Out of Scope | Ngoài phạm vi | Mục 6 mỗi URD, SCOPE.md |
| Definition of Done | Điều kiện để coi một release là xong | Cross-URD R1/R2/R3 |
| Separation of Concerns | Mỗi phần chỉ lo một trách nhiệm | Cross-URD R3 |

---

## 12. Bảng tổng hợp từ dễ nhầm (khác nghĩa theo ngữ cảnh)

### status (trạng thái)
Nền tảng **không dùng một trường status chung** cho mọi thứ (Cross-URD R1, mục 3). Mỗi đối tượng có bộ trạng thái riêng:

| Đối tượng | Giá trị | Nơi định nghĩa |
|---|---|---|
| Entity (EntityStatus) | `active`, `planned`, `deprecated` = phần tử đang chạy / sắp có / không nên dùng nữa | MODEL-SPECIFICATION.md |
| Project | `active`, `on-hold`, `completed`, `archived` | URD-01 FR-01.07 |
| Source ingestion | `queued`, `processing`, `completed`, `failed`, `partially-completed` | URD-02 FR-02.05 |
| Discovery assertion | `proposed`, `accepted`, `rejected`, `needs_clarification` | EVIDENCE-SPECIFICATION.md |
| ChangeSet | `proposed`, `in_review`, `approved`, `rejected`, `applied` | VERSIONING-AND-CHANGE.md |
| Model version (VersionStatus) | `draft`, `in_review`, `approved`, `superseded` | VERSIONING-AND-CHANGE.md |
| ADR (DecisionStatus) | `proposed`, `accepted`, `superseded`, `rejected` | DECISION-LOG.md |
| View sync | `synchronized`, `outdated`, `needs-review`, `generation-failed` | URD-05 FR-05.11 |
| GovernanceException | `active`, `expired`, `revoked` | GOVERNANCE.md |
| Conformance result | `pass`, `fail`, `warning`, `not-applicable`, `insufficient-evidence` | URD-14 FR-14.08 |
| Drift classification | `confirmed-drift`, `potential-drift`, `approved-change-pending-baseline-sync`, `discovery-gap`, `not-drift` | URD-15 FR-15.03 |
| Finding | `new`, `triaged`, `in-progress`, `accepted-risk`, `resolved`, `closed`, `reopened` | URD-15 FR-15.06 |
| Remediation | `proposed`, `planned`, `approved`, `in-progress`, `pending-verification`, `completed`, `blocked`, `cancelled` | URD-16 FR-16.11 |

Lưu ý: chữ `active` ở Entity nghĩa là "đang vận hành", ở Project là "đang làm", ở Exception là "đang có hiệu lực". `completed` ở ingestion là "xử lý xong file", ở Project là "project kết thúc", ở Remediation là "đã khắc phục xong".

### lifecycle
1. **Lifecycle profile** `draft`/`review`/`approved` (ADR-006, validation-rules.yaml): mức độ chín của model, quyết định độ nghiêm của validation.
2. **VersionStatus** `draft`/`in_review`/`approved`/`superseded`: trạng thái của một version.
3. **Các lifecycle khác** ở Cross-URD R1 (project, ingestion, assertion, change, model, baseline approval, view sync): mỗi thứ có vòng đời riêng.
4. **Finding lifecycle** (URD-15) và **remediation status** (URD-16).

### approved
1. Lifecycle profile `approved`: model đủ chín, áp mức validation nghiêm nhất.
2. VersionStatus `approved`: version đã được phê duyệt (thành baseline).
3. ChangeSet `approved`: gói thay đổi đã duyệt nhưng **chưa** áp dụng (`applied` mới là đã áp dụng).
4. Remediation `approved`: kế hoạch khắc phục đã được duyệt, chưa thực hiện.
5. "approved patterns" (URD-14): mẫu thiết kế được tổ chức cho phép, không phải trạng thái.

### review
1. Lifecycle profile `review`: model đang chờ duyệt, validation mức trung bình.
2. **ReviewDecision** `accept`/`reject`/`request_changes`: quyết định của người review trên một đề xuất.
3. `in_review`: trạng thái của version hoặc ChangeSet đang được xem xét.
4. **Review Workspace** (URD-06): màn hình làm việc để review.
5. `needs-review` (view sync): view cần người xem lại.

### accepted / accept
1. Assertion `accepted`: SA chấp nhận nhận định của AI. **Không** phải phê duyệt baseline.
2. ADR `accepted`: quyết định kiến trúc có hiệu lực.
3. ReviewDecision `accept`: đồng ý một đề xuất thay đổi.
4. Finding `accepted-risk`: chấp nhận rủi ro, không sửa.

### proposed
Ở assertion, ChangeSet, ADR, remediation đều nghĩa là "mới đề xuất, chưa được quyết định". Nghĩa giống nhau, chỉ khác đối tượng.

### contains
1. **R01–R04**: chứa về mặt cấu trúc tĩnh (System chứa Application/Service/DataStore; Application chứa Component).
2. **R17**: Flow gồm các FlowStep, tức chứa về mặt **trình tự hành vi**. Có thêm thứ tự và R22 `transitions-to` giữa các bước.
3. TopologyNode `parent` (DeploymentTopology): quan hệ cha-con hạ tầng, **không** dùng `contains` của catalogue.

### Interface
1. **Entity Interface**: contract mà capability expose (R08), có `interface_type`.
2. `interface_type: "event"`: một interface theo kiểu bất đồng bộ. Đây vẫn là Interface, khác entity Event.
3. "Interface" theo nghĩa UI (giao diện người dùng) hoặc integration boundary trong TEST-STRATEGY.md: nghĩa chung, không phải entity.

### Event
1. **Entity Event**: sự kiện nghiệp vụ/kỹ thuật có tên, được publish (R13) / subscribe (R14), được FlowStep trigger (R19).
2. **FlowStep type `event`**: một bước trong flow liên quan tới event, không phải chính entity Event.
3. **WaitFor `event`**: bước `wait` chờ một event.
4. **Flow trigger `event`**: flow bắt đầu khi có event.
5. **Interface type `event`**: xem mục Interface.

### source
1. **`Relationship.source`**: đầu đi của quan hệ (entity nguồn).
2. **`FlowStep.source` / `target`** (nếu có): bên gửi / bên nhận trong một bước, dùng để vẽ sequence view.
3. **SourceArtifact / "nguồn"**: tài liệu, code đã ingest làm bằng chứng.
4. **`source_type`**: loại của SourceArtifact (`document`, `source_code`…).
5. "Source code": mã nguồn phần mềm, một loại SourceArtifact.
6. "Source reference / ID nguồn" (URD-08): chỉ tới tài liệu gốc của requirement.

### target
1. `Relationship.target`: đầu đến của quan hệ.
2. `DeploymentTarget.target`: ID node hạ tầng nơi chạy.
3. `ProposedModelChange.target`: phần tử bị thay đổi (EntityRef/RelationshipRef).

### finding
1. **Validation Finding** (URD-04, validation-rules.yaml): kết quả tự động của một rule model; mức ERROR/WARNING/INFO; tự hết khi sửa model.
2. **Assessment finding** (URD-12): điểm thiếu/chưa phù hợp khi đánh giá **thiết kế** theo requirement, NFR, criteria.
3. **Conformance finding** (URD-14): vi phạm standards của implementation hoặc candidate.
4. **Drift Finding / Finding** (URD-15): bản ghi được **quản lý** có owner, deadline, lifecycle `new`…`reopened`, có thể gắn exception và remediation.
5. **Discovery finding** (URD-13): phần tử implementation chưa map được vào model.
6. `expected_result: "finding"` (TEST-STRATEGY.md): trong test, mong đợi rule báo lỗi.

### assessment
1. **`DiscoveryAssertion.assessment`**: mức căn cứ `fact`/`inference`/`assumption`/`unknown`.
2. **Architecture Assessment** (URD-12): đánh giá thiết kế giải pháp theo nhiều dimension (security, resilience…).
3. **Conformance assessment** (URD-14): một lần chạy kiểm tra tuân thủ.
4. **Risk assessment** (GovernanceException): đánh giá rủi ro khi xin miễn trừ.

### exception
Xem mục 10. Trong tài liệu này, gần như luôn là **GovernanceException** (miễn trừ rule có phê duyệt).

### baseline
Xem mục 5: approved baseline (bất biến) / baseline làm chuẩn so sánh ở R3 / thư mục `baseline/` của bộ tài liệu.

### version
Xem mục 5: model version, schema version, rule set version, requirements version, version phần mềm trong DeploymentTarget, version của source artifact.

### cardinality
Xem mục 2: cardinality catalogue (`0..N`) khác thuộc tính `cardinality` của R23 (`1:N`).

### Actor
1. **Entity Actor**: phần tử model tham gia use case (R15).
2. **Mục "Actors" trong URD**: các vai trò người/hệ thống dùng tính năng của **nền tảng** (Solution Architect, Model Steward, Conformance Engine…). Không phải entity trong model.

### capability
Xem mục 9: ServiceCapability (entity) / business capability (URD-09) / tính năng của nền tảng (Cross-URD R2).

### model
1. **Architecture Model**: model kiến trúc canonical.
2. **Data model / logical data model** (URD-11): phần DataEntity + R23 của model, hoặc model dữ liệu đang thiết kế cho giải pháp mới.
3. **Implementation model** (URD-14): kiến trúc thực tế khám phá được, chưa phải canonical.
4. **AI model / AI provider** (AI-WORKFLOWS.md, SECURITY-AND-DATA-GOVERNANCE.md): mô hình ngôn ngữ dùng để chạy AI workflow.

### owner
1. Owner của project (`project_owner`): người chịu trách nhiệm project trên nền tảng.
2. **R10 `owns`**: Service sở hữu DataEntity, tức service là nơi quản lý dữ liệu đó.
3. Owner của data/GovernedDataObject: người chịu trách nhiệm dữ liệu.
4. Owner của finding/remediation/exception: người được giao xử lý.

### scope
1. Project scope (URD-01, Cross-URD): phạm vi kiến trúc của project và phạm vi quyền truy cập.
2. `GovernanceException.scope`: danh sách phần tử được miễn trừ.
3. Affected scope (URD-15): phần tử bị ảnh hưởng bởi finding.
4. SCOPE.md / Out of Scope: phạm vi của chính dự án nền tảng.

### view
1. **Architecture View** V01–V06: sơ đồ sinh từ model.
2. Quyền `viewer`: người chỉ được xem.
3. "View" trong UI nói chung: màn hình.

### publish
1. Publish baseline: công bố baseline chính thức (quyền `baseline.publish`).
2. R13 `publishes`: Service/System phát ra event.
