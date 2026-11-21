# ADR đề xuất (chờ chốt)

Bản nháp các quyết định kiến trúc rút ra từ [R1-CHI-TIET.md §10](R1-CHI-TIET.md), [R1-IO/README.md](R1-IO/README.md) và demo [DEMO-KBM/07-findings.md](DEMO-KBM/07-findings.md) mục B.

- Mọi ADR ở đây có trạng thái **Proposed**. Chưa ADR nào được chấp nhận.
- 2026-11-21: user/SA lead **tạm duyệt** cả bộ ADR-011..025 để làm tiếp Hướng 2 (bắt đầu từ ADR-023). Trạng thái chính thức vẫn là Proposed; chưa chép sang `baseline/DECISION-LOG.md` cho tới khi có `decision_maker` chốt.
- Format theo [baseline/DECISION-LOG.md](baseline/DECISION-LOG.md) (`ArchitectureDecision`). Có thêm mục "Phương án" để người quyết định so sánh.
- Khi một ADR được chốt: chép sang `baseline/DECISION-LOG.md` với trạng thái `accepted` hoặc `rejected`, ghi `date` và `decision_maker`, rồi sửa spec bị ảnh hưởng (cột "Sửa gì khi accept"). Không sửa thẳng spec trước khi ADR được chốt.
- Không ADR nào ở đây thay thế ADR-001..ADR-010.
- Đánh số tiếp theo ADR-010.

## Bảng tổng hợp

| ADR | Chủ đề | Nguồn | Ưu tiên | Chặn bước Hướng 2 | Người quyết định |
|---|---|---|---|---|---|
| [ADR-011](#adr-011--tách-status-của-changeset-và-proposedmodelchange) | Status ChangeSet và ProposedModelChange | §10.2, 4.3a-1 | Cao | 1 (schema) | Model Steward |
| [ADR-012](#adr-012--quan-hệ-giữa-baselinelifecycle-và-versionstatus) | BaselineLifecycle và VersionStatus | §10.3, 4.3a-2 | Cao | 1 (schema) | Model Steward |
| [ADR-013](#adr-013--danh-mục-view-chuẩn-là-v01v06) | Danh mục view V01–V06 và FR-05.02 | §10.1, 4.3a-3 | Trung bình | 5 (view) | Product owner + Model Steward |
| [ADR-014](#adr-014--định-nghĩa-relationshipref-và-validationfinding) | Kiểu RelationshipRef, ValidationFinding | 4.3a-4, 4.3a-5 | Cao | 1, 2 (validator) | Model Steward |
| [ADR-015](#adr-015--đưa-6-type-vận-hành-của-r1-vào-baseline) | 6 type vận hành của R1 | 4.3a-6 | Trung bình | 3–8 | Model Steward |
| [ADR-016](#adr-016--truy-vết-phần-tử-model-về-evidence-và-assertion) | Truy vết model → evidence/assertion | Gap B5 (4.3b-4) | **Cao nhất** | 1, 7 (AI discovery) | Model Steward |
| [ADR-017](#adr-017--cho-application-subscribe-event-r14) | Application subscribe Event (R14) | Gap B2 | Trung bình | Không | Model Steward |
| [ADR-018](#adr-018--dữ-liệu-do-system-bên-ngoài-sở-hữu-r10) | System làm owner DataEntity (R10) | Gap B3 | Trung bình | Không (chặn approved) | Model Steward |
| [ADR-019](#adr-019--mở-rộng-environment) | Mở rộng Environment | Gap B4 | Thấp | Không | Model Steward + DevOps |
| [ADR-020](#adr-020--một-nguồn-duy-nhất-cho-transition-sau-condition) | Transition sau condition: outcomes hay R22 | Gap B1 | Trung bình | 2 (rule mới) | Model Steward |
| [ADR-021](#adr-021--mô-hình-hoá-database-dùng-chung) | Mô hình hoá DB dùng chung | Gap B6 | Thấp | Không | Model Steward |
| [ADR-022](#adr-022--mô-hình-hoá-luồng-lỗi-chung) | Luồng lỗi chung | Gap B7 | Thấp | Không | Model Steward |
| [ADR-023](#adr-023--stack-và-vị-trí-code-engine-hướng-2) | Stack, nơi đặt code, nơi chạy | TOM-TAT §4.4 | Cao | 0 | Tech lead |
| [ADR-024](#adr-024--dữ-liệu-nào-được-gửi-cho-ai) | Dữ liệu nào được gửi cho AI | TOM-TAT §4.4 | Cao | 7 | Security + Data owner |
| [ADR-025](#adr-025--người-review-và-phê-duyệt-baseline) | Người review/approve thật | TOM-TAT §4.4 | Trung bình | 6, 8 | SA lead |

Thứ tự chốt đề xuất: ADR-016, 011, 012, 014, 023, 024 trước bước 1 (JSON Schema). Các ADR còn lại chốt dần trước khi một model lên profile approved.

---

## A. Điểm mở trong bộ tài liệu

### ADR-011 — Tách status của ChangeSet và ProposedModelChange

**Trạng thái:** Proposed

**Bối cảnh:** VERSIONING-AND-CHANGE định nghĩa ChangeSet status là `proposed, in_review, approved, rejected, applied`. FR-07.05 liệt kê `proposed, in_review, accepted, rejected, applied, superseded`, trùng nguyên văn với `ProposedModelChange.status` trong AI-WORKFLOWS. Nếu không tách, schema có hai enum cho cùng một khái niệm, và validator không biết kiểm cái nào.

**Phương án:**
1. Tách hai tầng: `ProposedModelChange.status` theo AI-WORKFLOWS (có `accepted`, `superseded`); `ChangeSet.status` theo VERSIONING-AND-CHANGE (có `approved`). FR-07.05 được hiểu là nói về từng change.
2. Gộp một enum chung cho cả hai.
3. Sửa VERSIONING-AND-CHANGE theo FR-07.05.

**Đề xuất:** Phương án 1. R1-IO đã dùng cách này.

**Lý do:**
- Từng change được reviewer chấp nhận (`accepted`). Cả ChangeSet được approver phê duyệt (`approved`). Hai hành động khác người, khác quyền (`change.review` và `baseline.approve`).
- Không phải sửa type đã có trong baseline.

**Hệ quả:**
- Sửa FR-07.05 trong URD-07 để ghi rõ đó là status của ProposedModelChange.
- Thêm rule: ChangeSet chỉ sang `approved` khi mọi change trong đó là `accepted` hoặc `rejected`, không còn `proposed`/`in_review`.
- `superseded` chỉ dùng cho change; ChangeSet bị thay thì là `rejected` kèm lý do.

### ADR-012 — Quan hệ giữa BaselineLifecycle và VersionStatus

**Trạng thái:** Proposed

**Bối cảnh:** GOVERNANCE có `BaselineLifecycle = draft | review | approved`. VERSIONING-AND-CHANGE có `VersionStatus = draft | in_review | approved | superseded`. Tài liệu không nói hai cái khác nhau ở đâu.

**Phương án:**
1. Giữ cả hai với nghĩa khác nhau: `BaselineLifecycle` là profile validation áp cho nội dung model; `VersionStatus` là trạng thái của bản ghi version. Thêm ánh xạ cố định.
2. Bỏ `BaselineLifecycle`, dùng `VersionStatus` cho cả hai việc.

**Đề xuất:** Phương án 1, kèm bảng ánh xạ:

| VersionStatus | Profile validation phải pass |
|---|---|
| `draft` | `draft` |
| `in_review` | `review` |
| `approved` | `approved` |
| `superseded` | Không chạy lại; giữ report lúc approve |

**Lý do:** validation-rules.yaml đã dùng ba profile `draft/review/approved` làm khoá severity cho 61 rule. Bỏ đi thì phải sửa toàn bộ file rule.

**Hệ quả:**
- Ghi bảng ánh xạ vào GOVERNANCE và VERSIONING-AND-CHANGE.
- Gate chuyển version: không được chuyển `VersionStatus` lên mức kế tiếp nếu report ở profile tương ứng còn ERROR chưa có exception active.
- Đổi tên `BaselineLifecycle` thành `LifecycleProfile` cho đỡ nhầm (R1-IO đã dùng tên này). Đổi tên là tuỳ chọn.

### ADR-013 — Danh mục view chuẩn là V01–V06

**Trạng thái:** Proposed

**Bối cảnh:** FR-05.02 liệt kê System Context, Application/Component, Service Interaction, Data, Business Flow, Deployment Topology. VIEW-SPECIFICATIONS định nghĩa V01–V06 với tên khác và không có System Context view.

**Phương án:**
1. V01–V06 là chuẩn. Sửa FR-05.02 theo. System Context để sau R1.
2. Thêm V07 System Context vào VIEW-SPECIFICATIONS.
3. Sửa VIEW-SPECIFICATIONS theo FR-05.02.

**Đề xuất:** Phương án 1. Nếu người dùng nghiệp vụ cần System Context ngay trong R1 thì chọn phương án 2.

**Lý do:**
- V01–V06 đã có rule VIEW-001..005 và đã dùng được trong demo KBM.
- V01 Application View đã thể hiện ranh giới system và external system; System Context chủ yếu là V01 ở mức gộp.

**Hệ quả:** Sửa FR-05.02 trong URD-05, kèm bảng ánh xạ tên cũ → V0x. Nếu chọn phương án 2: thêm V07 vào VIEW-SPECIFICATIONS và thêm rule tương ứng.

### ADR-014 — Định nghĩa RelationshipRef và ValidationFinding

**Trạng thái:** Proposed

**Bối cảnh:** VERSIONING-AND-CHANGE và AI-WORKFLOWS dùng `RelationshipRef` và nói nó "được định nghĩa trong model specification", nhưng MODEL-SPECIFICATION không có. `ValidationFinding` chỉ có danh sách field trong validation-rules.yaml, chưa có kiểu.

**Phương án:** Đưa hai kiểu đang ở [R1-IO/00-COMMON-TYPES.md](R1-IO/00-COMMON-TYPES.md) vào baseline:

```typescript
type RelationshipRef = {
  id: RelationshipId;
  catalogue_id?: string; // "R01" … "R23"
};

type ValidationFinding = {
  id: string;
  rule_id: string;
  severity: Severity;
  message: string;
  affected_refs: (EntityRef | RelationshipRef)[];
  lifecycle: LifecycleProfile;
  exception_id?: string;
  evidence_ids?: string[];
};
```

**Đề xuất:** Chấp nhận như trên. `catalogue_id` để optional vì có thể suy ra từ relationship.

**Lý do:** Field của ValidationFinding giữ đúng danh sách `validation_output.fields`; chỉ thêm kiểu cho từng field.

**Hệ quả:** Thêm hai kiểu vào MODEL-SPECIFICATION (RelationshipRef) và một tài liệu validation (ValidationFinding). JSON Schema bước 1 sinh từ đây.

### ADR-015 — Đưa 6 type vận hành của R1 vào baseline

**Trạng thái:** Proposed

**Bối cảnh:** `Project`, `IngestionJob`, `DiscoveryRun`, `ViewArtifact`, `AuditRecord`, `ReviewItemDecision` cần cho URD-01..07 nhưng chưa có trong baseline. R1-IO đang dựng chúng với nhãn `[từ FR]` hoặc `[đề xuất]`.

**Phương án:**
1. Đưa vào baseline nguyên như R1-IO, sau khi Model Steward rà từng field.
2. Coi đây là type nội bộ của ứng dụng, không thuộc architecture model, ghi ở tài liệu thiết kế ứng dụng.

**Đề xuất:** Phương án 2 cho `IngestionJob`, `DiscoveryRun`, `ViewArtifact` (trạng thái xử lý của tool). Phương án 1 cho `Project`, `AuditRecord`, `ReviewItemDecision` (gắn với quyền và audit, cần ổn định).

**Lý do:** ADR-001 chỉ yêu cầu `ArchitectureModel` là canonical. Job và run là dữ liệu vận hành, có thể đổi theo implementation mà không cần ADR.

**Hệ quả:** Ba type phương án 1 vào SECURITY-AND-DATA-GOVERNANCE / GOVERNANCE. Ba type phương án 2 chuyển sang tài liệu thiết kế của engine (bước 0 Hướng 2). R1-IO đổi nhãn tương ứng.

---

## B. Gap của baseline v0.2 phát hiện qua demo KBM

### ADR-016 — Truy vết phần tử model về evidence và assertion

**Trạng thái:** Proposed. **Ưu tiên cao nhất.**

**Bối cảnh:** Chỉ `DiscoveryAssertion` có `assessment` (fact/inference/assumption/unknown). Entity và relationship trong `ArchitectureModel` không có field nào trỏ về evidence hay assertion. Trong demo KBM, Gateway, Web frontend, 3 engine và deployment topology đều là suy luận, nhưng trong model trông như fact. Chỉ comment `# ev:` / `# as:` trong YAML ghi lại được, và comment mất khi chuyển sang JSON. Model vẫn pass draft mà không phản ánh độ tin cậy.

`ArchitectureChange` và `ProposedModelChange` đã có `assertion_ids`, `evidence_ids`, nhưng thông tin này chỉ nằm trong ChangeSet, không đi theo phần tử sau khi apply.

**Phương án:**
1. Thêm field optional trên mọi entity và relationship:
   ```typescript
   type Provenance = {
     evidence_ids: string[];
     assertion_ids: string[];
     assessment: "fact" | "inference" | "assumption" | "unknown";
   };
   // trên mỗi entity / relationship:
   provenance?: Provenance;
   ```
2. Bảng traceability riêng trong `ArchitectureModel`: `trace: { ref: EntityRef | RelationshipRef; evidence_ids; assertion_ids }[]`.
3. Không thêm gì vào model; suy ra từ lịch sử ChangeSet.

**Đề xuất:** Phương án 1.

**Lý do:**
- Phương án 1 giữ truy vết ngay trên phần tử, view và validator đọc được trực tiếp.
- Phương án 2 tránh làm nặng entity nhưng phải thêm rule kiểm ref trong bảng có tồn tại.
- Phương án 3 bắt phải dựng lại cả lịch sử để biết một phần tử từ đâu ra; với model import tay (như demo KBM) thì không có ChangeSet nào.
- `provenance` là metadata, không phải quan hệ giữa entity, nên không trái ADR-002.

**Hệ quả:**
- Thêm `Provenance` vào MODEL-SPECIFICATION và JSON Schema bước 1.
- Thêm rule đề xuất (ID chờ Model Steward cấp), severity draft/review/approved:
  - ID trong `provenance` phải tồn tại: ERROR/ERROR/ERROR.
  - Phần tử không có `provenance`: INFO/WARNING/WARNING.
  - Phần tử `assessment` là `assumption` hoặc `unknown`: INFO/WARNING/ERROR (cần exception để approve).
- AI discovery (bước 7) ghi `provenance` khi apply ProposedModelChange đã accepted.
- View có thể tô khác phần tử inference/assumption.
- Demo KBM: chuyển comment `# ev:` / `# as:` trong 04-model.yaml thành `provenance`.

### ADR-017 — Cho Application subscribe Event (R14)

**Trạng thái:** Proposed

**Bối cảnh:** R14 chỉ cho `Service` hoặc `System` làm subscriber. Web frontend KBM nhận push qua STOMP/WebSocket (`EVT-UPLOAD-STATUS`, `EVT-REVIEW-QUALITY`), nên không mô hình được ai nhận event. Hiện ghi trong `Event.description`.

**Phương án:**
1. Thêm `Application` (và có thể `ApplicationComponent`) vào `source` của R14.
2. Giữ R14, quy ước ghi subscriber client trong `Event.description`.

**Đề xuất:** Phương án 1, chỉ thêm `Application`.

**Lý do:** Push tới client là pattern phổ biến (WebSocket, SSE, push notification). Ghi trong description thì validator và view không thấy.

**Hệ quả:** Sửa R14 trong relationships.yaml. Kiểm lại EVT-001..: rule đếm subscriber phải tính cả Application. Demo KBM: thêm 2 relationship R14 từ web frontend.

### ADR-018 — Dữ liệu do System bên ngoài sở hữu (R10)

**Trạng thái:** Proposed

**Bối cảnh:** R10 chỉ cho `Service` sở hữu `DataEntity`. Chunk của KBM nằm ở Retrieval engine (System), nên `DE-CHUNK` không có owner. Rule REL-OWN-006 sẽ thành ERROR ở profile approved.

**Phương án:**
1. Thêm `System` vào `source` của R10, giữ ràng buộc "tối đa một owner".
2. Giữ R10, dùng `GovernanceException` có lý do cho dữ liệu ngoài phạm vi.
3. Bỏ DataEntity ngoài phạm vi khỏi model.

**Đề xuất:** Phương án 1.

**Lý do:** Phương án 2 biến một trường hợp bình thường thành ngoại lệ lặp lại ở mọi project có hệ thống ngoài. Phương án 3 làm mất thông tin data flow (FlowStep đọc/ghi chunk).

**Hệ quả:** Sửa R10 và constraint trong relationships.yaml; rà rule DATA-xxx có giả định owner là Service. Demo KBM: thêm `SYS-RETRIEVAL-ENGINE owns DE-CHUNK` sau khi AS-027 được xác nhận.

### ADR-019 — Mở rộng Environment

**Trạng thái:** Proposed

**Bối cảnh:** `Environment = "prod" | "dr"`. Script deploy KBM có thể là dev, nhưng phải ghi `prod` với confidence 0.3 (AS-022).

**Phương án:**
1. Thêm `dev`, `test`, `uat` vào enum.
2. Cho mỗi project tự khai danh sách environment.
3. Giữ nguyên; baseline kiến trúc chỉ mô hình prod/DR, môi trường khác để ngoài model.

**Đề xuất:** Phương án 3 cho R1, ghi rõ trong MODEL-SPECIFICATION. Xét lại phương án 1 khi có nhu cầu so sánh topology giữa các môi trường.

**Lý do:** Mục tiêu baseline là kiến trúc được phê duyệt cho vận hành thật. Thêm môi trường làm tăng số topology phải validate mà không thêm giá trị cho quyết định kiến trúc.

**Hệ quả:** Ghi quy ước "evidence từ môi trường không phải prod/DR không dùng làm nguồn cho DeploymentTopology; ghi assertion `unknown`". Demo KBM: AS-022 chờ DevOps; nếu là dev thì bỏ topology đó khỏi model.

### ADR-020 — Một nguồn duy nhất cho transition sau condition

**Trạng thái:** Proposed

**Bối cảnh:** FlowStep kiểu condition có `outcomes[].transition_to` (intrinsic). R22 `transitions-to` cũng diễn tả chuyển bước. MODEL-SPECIFICATION nói transitions-to lưu dạng relationship, nhưng lại giữ `outcomes` trên bước. Cùng một chuyển bước có thể ghi hai lần và lệch nhau.

**Phương án:**
1. `outcomes[].transition_to` là nguồn cho bước condition; R22 chỉ cho bước tuần tự. Rule cấm R22 xuất phát từ bước condition.
2. Mọi chuyển bước dùng R22; thêm attribute `outcome` vào R22; bỏ `transition_to` khỏi `FlowOutcome`.
3. Cho ghi cả hai, rule kiểm hai bên khớp nhau.

**Đề xuất:** Phương án 2.

**Lý do:** Khớp nguyên tắc ADR-002 (liên kết giữa entity lưu ở `Relationship[]`). Validator chỉ đi một đồ thị. Phương án 1 là cách demo KBM đang làm, chạy được nhưng để lại hai cơ chế.

**Hệ quả:** Sửa `FlowOutcome` trong MODEL-SPECIFICATION, thêm attribute `outcome` (bắt buộc khi source là condition) vào R22, rà FLOW-xxx. Demo KBM: chuyển outcomes thành R22. Nếu chọn phương án 1 thì chỉ cần thêm rule chống trùng.

### ADR-021 — Mô hình hoá database dùng chung

**Trạng thái:** Proposed

**Bối cảnh:** Baseline không có cách phân biệt "nhiều service dùng chung một DataStore vật lý" với "mỗi service một schema". KBM gộp thành một `DS-KBM-POSTGRES` chờ AS-018. Có bảng trùng tên giữa 3 service và 3 service để `ddl-auto=update`.

**Phương án:**
1. Một DataStore cho mỗi database/schema logic mà service sở hữu; nhiều DataStore có thể nằm trên cùng một node trong `DeploymentTopology`.
2. Một DataStore chung, nhiều R11; thêm rule cảnh báo khi một DataStore có R11 `write` từ hơn một Service.

**Đề xuất:** Phương án 1 làm cách mô hình chuẩn, cộng rule của phương án 2 (WARNING ở review, ERROR ở approved nếu không có exception).

**Lý do:** Tách DataStore logic khỏi hạ tầng vật lý cho thấy được ranh giới sở hữu dữ liệu, còn rule bắt được coupling như KBM đang có.

**Hệ quả:** Thêm hướng dẫn vào MODEL-SPECIFICATION và rule mới (ID chờ cấp). Demo KBM: sau AS-018, tách theo service hoặc giữ chung kèm finding.

### ADR-022 — Mô hình hoá luồng lỗi chung

**Trạng thái:** Proposed

**Bối cảnh:** Không có cách nói "mọi lỗi ở bất kỳ bước nào cũng → FAILED". FL-01 của KBM chỉ ghi trong description.

**Phương án:**
1. Dùng một Flow riêng gắn vào UseCase qua R16 `role: exception`, mô tả bước xử lý lỗi một lần.
2. Thêm field `on_error` trên Flow.

**Đề xuất:** Phương án 1, chỉ cần hướng dẫn, không đổi schema.

**Lý do:** R16 đã có `role: exception`.

**Hệ quả:** Thêm ví dụ vào MODEL-SPECIFICATION. Demo KBM: thêm flow exception cho UC upload.

---

## C. Quyết định trước khi bắt đầu Hướng 2

### ADR-023 — Stack và vị trí code engine (Hướng 2)

**Trạng thái:** Proposed

**Bối cảnh:** ENGINEERING-STANDARDS chưa chốt ngôn ngữ. Các thư mục `model/`, `engine/`, `tests/` trong bản gốc đều rỗng. ADR-010 yêu cầu JSON Schema là structural contract.

**Phương án:**

| | TypeScript | Python |
|---|---|---|
| JSON Schema | `ajv`; sinh type từ schema được | `jsonschema`, `pydantic` |
| Khớp ký pháp tài liệu (ADR-010 dùng type TS) | Trực tiếp | Phải dịch |
| Sinh view Mermaid, UI sau này | Cùng hệ sinh thái | Cần thêm lớp frontend |
| Gọi AI, xử lý tài liệu (bước 7) | Đủ dùng | Thư viện nhiều hơn |

Nơi đặt code: folder `engine/` trong repo này (gần spec, dễ giữ khớp) hoặc repo riêng.
Nơi chạy: CLI local trước, CI chạy validator trên fixture sau.

**Đề xuất:** TypeScript, folder `engine/` trong repo này, CLI local + CI.

**Lý do:** Tài liệu đã viết type TypeScript; giảm sai lệch giữa spec và code. Có thể tách repo sau khi schema ổn định.

**Hệ quả:** Ghi stack vào ENGINEERING-STANDARDS. Bước 1: `engine/schema/` (JSON Schema v0.2), bước 2: validator đọc relationships.yaml và validation-rules.yaml, fixture đầu là `DEMO-KBM/04-model.yaml`.

### ADR-024 — Dữ liệu nào được gửi cho AI

**Trạng thái:** Proposed

**Bối cảnh:** SECURITY-AND-DATA-GOVERNANCE chia `DataClassification` thành nhiều mức, có `confidential` và `restricted`, và cấm gửi `restricted` tới model hoặc dịch vụ ngoài chưa được phê duyệt. Chưa nói gì về `confidential`. Nguồn thật như `application.properties` của KBM chứa tên host và secret.

**Phương án:**
1. Chỉ gửi `public`/`internal`; `confidential` phải qua bước lọc secret và che host trước.
2. Gửi tới `confidential` nếu model chạy trong hạ tầng đã được duyệt (ví dụ AI gateway internal).
3. Không gửi nguồn gốc; chỉ gửi EvidenceFragment đã trích và che.

**Đề xuất:** Phương án 3 làm mặc định, cộng phương án 2 khi AI gateway internal được duyệt.

**Lý do:** Demo KBM cho thấy evidence chỉ cần tên key, không cần giá trị. Giảm rủi ro lộ secret mà vẫn đủ cho discovery.

**Hệ quả:** Bước ingestion (URD-02) phải có bước che secret trước khi tạo EvidenceFragment, kèm test. Ghi chính sách vào SECURITY-AND-DATA-GOVERNANCE. Cần Security và Data owner ký.

### ADR-025 — Người review và phê duyệt baseline

**Trạng thái:** Proposed

**Bối cảnh:** URD-06/07 cần người có quyền `change.review`, `baseline.approve`, `baseline.publish`. ADR-005 cấm AI phê duyệt. Chưa có tên người thật cho pilot.

**Đề xuất:**
- Reviewer: SA phụ trách domain của project (với KBM: SA nắm KBM).
- Approver: SA lead. Không được trùng với người tạo ChangeSet.
- Publisher: SA lead hoặc Model Steward.

**Hệ quả:** Ghi vào `ProjectAccessGrant` của từng project. Thêm rule: `approved_by` khác `created_by` của ChangeSet.
