# Tóm tắt phiên làm việc (2026-10-27)

Bản nén cuộc trao đổi về bộ tài liệu Architecture Operating Platform: đã làm gì, kết luận nào đã chốt, việc gì còn mở.

## 1. Sản phẩm đã tạo

| File / folder | Nội dung |
|---|---|
| [architecture_ai_vi/](.) | Bản dịch tiếng Việt của `architecture_ai/` (README, baseline, urds). Key, id, enum giữ nguyên tiếng Anh |
| [THUAT-NGU.md](THUAT-NGU.md) | Bảng thuật ngữ |
| [R1-CHI-TIET.md](R1-CHI-TIET.md) | Mô tả chi tiết R1: phạm vi, quy trình, URD-01..07, lifecycle, vai trò, DoD, mâu thuẫn cần chốt (§10), thứ tự xây (§11) |
| [R1-IO/](R1-IO/) | Input/Output cho từng URD của R1: README, `00-COMMON-TYPES.md`, `URD-01-IO.md` … `URD-07-IO.md`. Type gắn nhãn `[baseline]` / `[từ FR]` / `[đề xuất]` |
| [DEMO-KBM/](DEMO-KBM/) | Chạy thử Hướng 1 (thủ công) trên 4 microservice KBM |

## 2. Hỏi đáp chính

**Bộ tài liệu dựa trên chuẩn nào?** Không trích dẫn chuẩn nào (chỉ nhắc JSON Schema, semver). Nội dung lấy ý tưởng từ ArchiMate/C4 (model), TOGAF (governance, baseline), ISO/IEC/IEEE 42010 (view), ADR (decision log), UML (use case, sequence), W3C PROV (evidence). Đây là mô hình tự thiết kế, không tuân thủ trọn chuẩn nào.

**Vì sao `kubernetes` nằm trong TopologyNode?** Mọi `TopologyNode.type` đều là hạ tầng (chạy ở đâu), không phải phần tử logic (cái gì, làm gì). Nhiều khái niệm có hai bản: DataStore (logic) vs node `database` (hạ tầng); System Kafka vs node `messaging`. Hai lớp nối qua `DeploymentTarget.target` (ADR-008). Điểm yếu: `kubernetes` chồng nghĩa với `cluster` và là tên công nghệ; chưa có namespace/node pool. Muốn sửa thì viết ADR mới.

**"Artifact" nghĩa là gì?** Hai nghĩa: (1) sản phẩm chung như tài liệu, sơ đồ (PRODUCT.md); (2) `SourceArtifact`, nguồn đã ingest làm bằng chứng (EVIDENCE-SPECIFICATION). THUAT-NGU mới giải thích nghĩa 2.

**Đưa source code vào thì nhận được gì?** Một candidate model ở lifecycle `draft`, không phải kiến trúc chính thức. Chuỗi output: SourceArtifact → EvidenceFragment → DiscoveryAssertion (fact/inference/assumption/unknown) → ProposedModelChange → ValidationFinding → View V01–V06 → (sau review) ChangeSet → baseline bất biến. Từ code đọc tốt service, interface, lời gọi, event, data entity; system boundary, use case, owner, topology thật thường chỉ là inference/unknown. Chỉ người có quyền mới phê duyệt (ADR-005).

**Bắt đầu xây từ đâu?** Từ lõi tất định, chưa động đến AI:
0. Chốt điểm mở bằng ADR (ChangeSet status vs FR-07.05, `BaselineLifecycle` vs `VersionStatus`, tên view FR-05.02 vs V01–V06, các type `[đề xuất]`).
1. JSON Schema v0.2.
2. Validator 61 rule, mỗi rule có fixture pass và fail.
3. Model viết tay để thử schema.
4. Sinh view (Mermaid) + rule VIEW-*.
5. Diff, ChangeSet, version, gate publish.
6. Ingest + evidence (URD-02).
7. AI discovery (URD-03), so với model viết tay để đo độ tin cậy.
8. Review/approve/publish qua CLI, kèm audit.

**NAPAS có dùng chung được không?** Không. Tách hai lớp: engine (schema, validator, catalogue, projection, diff, ingest, AI) dùng chung cho mọi project; nội dung model thì riêng từng project. NAPAS chỉ là dữ liệu pilot. Nên có thêm fixture tổng quát (event-driven, batch, condition/parallel, k8s + VM prod/DR, composite key) để engine không bị khớp với một hình dạng luồng.

**Có cần frontend không?** Không bắt buộc. R1 chạy bằng CLI, skill, workflow; mọi thứ là file trong Git (SCOPE, ARCHITECTURE). UI chỉ đáng làm cho bước review và xem sơ đồ, có thể tận dụng PR review của GitLab/GitHub.

**Đủ nguyên liệu là chạy ra kết quả?** Chưa. Hiện chỉ có đặc tả, chưa có engine. Hai hướng:
- Hướng 1: làm tay (đọc nguồn, viết model, view theo spec). Nhanh, để hình dung output; không tái lập được.
- Hướng 2: xây engine theo bước 0–8. Cần chốt stack, nơi chạy, các điểm mở, và có SA đóng vai reviewer.
Với cả hai: chú ý classification dữ liệu trước khi đưa cho AI.

## 3. Kết quả Hướng 1 trên KBM

Input: 4 repo trong `kbm-file-service` (FILE-SERVICE `e709b8a`, IAM-SERVICE `ae0b062`, RETRIEVAL-SERVICE `4cfa244`, KNOWLEDGE-SERVICE `c3e03d0`). Không sửa repo, không chép secret (config chỉ ghi tên key).

Output trong [DEMO-KBM/](DEMO-KBM/): project, ~50 evidence, 29 assertion (8 cái `needs_clarification`), model 121 entity / 204 relationship / 4 flow, validation 61 rule, view V01–V06, findings.

Validation: draft pass (0 ERROR, 3 WARNING, 7 INFO). Review dự báo fail vì FLOW-002 ở FS-02-03: knowledge-service gọi `/api/v1/internal/*` của file-service nhưng file-service không có endpoint đó.

Phát hiện trong code:
- Lệch path ingestion: `/api/v1/ingestion/upload` (client) vs `/api/v1/retrieval/ingestion/upload` (server).
- IAM để `anyRequest().permitAll()`: bỏ qua Gateway là gọi thẳng được.
- Bảng trùng tên giữa 3 service; chưa rõ dùng chung một DB hay không.
- Share email chưa gửi mail thật; cập nhật status knowledge trong callback bị comment; client embedding/preprocessing không dùng.

Gap của baseline v0.2:
- R14 không cho Application làm subscriber (frontend nhận WebSocket).
- R10 không cho System làm owner dữ liệu (chunk phía engine).
- Environment chỉ có `prod | dr`, không có dev/test.
- Model không có field đánh dấu phần tử là inference/assumption.
- R22 và `outcomes` có thể ghi trùng transition.

Bài học: validation chỉ kiểm cấu trúc, không kiểm độ tin cậy. Model qua được draft dù nhiều phần tử là suy luận, nên bước SA review assertion là bắt buộc.

## 4. Việc còn mở

Có 4 nhóm việc. Nhóm 4.1 và 4.2 cần người nắm hệ thống KBM. Nhóm 4.3 và 4.4 là việc của nhóm xây nền tảng. Thứ tự đề xuất ở mục 4.5.

### 4.1 SA chốt assertion `needs_clarification` (DEMO-KBM)

Kiểm lại ngày 2026-11-21 (chỉ đọc, mọi branch): AS-005 và AS-024 đã giải; AS-008, AS-009, AS-023 có thêm bằng chứng (EV-061..EV-066). Còn 6 assertion chờ SA: AS-008, 009, 018, 022, 023, 027.

Chi tiết từng assertion ở [03-assertions.yaml](DEMO-KBM/03-assertions.yaml). Chốt xong, ghi `status` thành `accepted` hoặc `rejected` và sửa [04-model.yaml](DEMO-KBM/04-model.yaml) theo.

| ID | Câu hỏi | Model đang làm gì | Ai trả lời / cách kiểm | Chốt xong thì đổi gì |
|---|---|---|---|---|
| AS-005 | ~~Topic `/topic/documents/review-quality` có ai publish?~~ **Đã giải 2026-11-21** | Đã thêm `EVT-REVIEW-QUALITY` + REL-205 (SVC-FILE publishes) | EV-061, EV-062: `FileService` và `FileProcessingAsyncService` gọi `sendStatus` với topic này; subscriber là web frontend | Status `proposed`, chờ SA accept. Subscriber không mô hình được (gap 4.3b-1) |
| AS-008 | File-service có endpoint `/api/v1/internal/*` cho knowledge-service không? | FS-02-03 là invoke nhưng không có R18. Đây là nguyên nhân duy nhất làm review fail (FLOW-002) | **EV-063: không branch nào của file-service có path này.** Endpoint chưa từng được viết | SA chọn: yêu cầu dev viết endpoint (thêm capability + interface + R18), hoặc xin `GovernanceException` cho FLOW-002 có hạn |
| AS-009 | Path ingestion đúng là `/api/v1/ingestion/upload` hay `/api/v1/retrieval/ingestion/upload`? | Vẫn nối FS-02-05 → CAP-INT-INGEST theo ý đồ | **EV-064: integration-service dùng `api/v1/retrieval` + `/ingestion/upload` trên mọi branch.** Gần chắc là bug ở client của knowledge-service | Báo dev knowledge-service sửa path; model giữ nguyên. Feign name vẫn cần DevOps xác nhận |
| AS-018 | 4 service dùng chung 1 PostgreSQL hay mỗi service 1 DB? | Gộp thành 1 DataStore logic `DS-KBM-POSTGRES` | DevOps/DBA; so giá trị `spring.datasource.url` của 4 service (không chép vào tài liệu) | Tách DB: tách thành nhiều DataStore và sửa R11/R12. Dùng chung: ghi rủi ro coupling dữ liệu |
| AS-022 | Môi trường của script deploy là prod hay dev? | Gán `prod`, confidence 0.3, vì baseline chỉ có `prod \| dr` | DevOps | Nếu là dev thì phụ thuộc ADR về environment (mục 4.3b) |
| AS-023 | Share qua email có gửi mail thật không? | Capability có, nhưng không có lời gọi tới hệ thống mail | **EV-065: 5 repo không có code mail/SMTP.** Cần BA xác nhận có hệ thống khác gửi không | Không có: ghi là tính năng dở, hạ capability. Có: thêm System mail + R09 |
| AS-024 | ~~2 client embedding/preprocessing còn dùng không?~~ **Đã giải 2026-11-21** | Không đưa vào model | EV-065: chỉ xuất hiện trong Javadoc, không có lời gọi | Status `proposed` (`in_use: false`); báo dev xoá code thừa |
| AS-027 | Chunk lưu ở đâu, ai sở hữu? | `DE-CHUNK` không có owner (REL-OWN-006, sẽ thành ERROR ở approved) | Đội Retrieval engine | Phụ thuộc ADR "System làm owner" (mục 4.3b) |

Ngoài các assertion trên, có 2 inference độ tin cậy thấp nên SA xem lại:
- AS-011 (0.6): 3 engine là System nội bộ.
- AS-021 (0.6): FILE, IAM, INT chạy docker compose trên VM; chưa biết KN chạy ở đâu.

### 4.2 Vấn đề trong code KBM cần báo team dev

Đây là những điểm không chặn validation nhưng là rủi ro thật. Chi tiết ở [07-findings.md](DEMO-KBM/07-findings.md) mục A.

| Ưu tiên | Vấn đề | Vì sao quan trọng |
|---|---|---|
| Cao | IAM để `anyRequest().permitAll()`, kể cả endpoint users và api-keys | Ai vào được mạng nội bộ là gọi thẳng, bỏ qua Gateway |
| Cao | Knowledge-service gọi `/api/v1/internal/*` nhưng file-service không có (AS-008) | Luồng thêm file vào KB có thể lỗi khi chạy |
| Cao | Lệch path ingestion (AS-009) | Ingestion từ knowledge-service có thể trả 404 |
| Trung bình | Bảng trùng tên giữa 3 service; file, knowledge, integration để `ddl-auto=update`, chỉ IAM để `validate` (EV-066) | Ba service cùng có thể tự sửa schema; nếu dùng chung DB (AS-018) thì sửa lẫn bảng của nhau |
| Trung bình | Domain knowledge còn nằm trong file-service (đã có migration plan) | Hai nơi cùng ghi một dữ liệu |
| Trung bình | Callback ingestion không cập nhật status knowledge (dòng bị comment) | Trạng thái KB có thể không đổi sau khi ingest xong |
| Thấp | 2 client cùng gọi `/v1/ingestion/upload` (AS-029); client embedding/preprocessing không dùng (đã xác nhận, AS-024); nhánh `isDuplicated` chết trong `else` | Code thừa, gây nhầm khi đọc |
| Thấp | Package integration-service tên `iamservice`, artifactId `retrieval-service` | Tên không khớp chức năng |

### 4.3 Viết ADR

Ghi vào `baseline/DECISION-LOG.md` theo format sẵn có (context / decision / consequences). Không sửa thẳng spec.

**Cập nhật 2026-11-21:** đã soạn bản nháp ADR-011..ADR-025 (status `proposed`) ở [ADR-DE-XUAT.md](ADR-DE-XUAT.md), phủ toàn bộ 4.3a, 4.3b và các quyết định Hướng 2 ở 4.4. Chưa chép vào `baseline/DECISION-LOG.md`; chỉ chép khi Model Steward/SA đã duyệt.

**a. Điểm mở trước khi viết schema (bước 0).** Lấy từ [R1-IO/README.md](R1-IO/README.md) và R1-CHI-TIET §10.

| # | Điểm cần chốt | Cách R1-IO đang tạm xử lý |
|---|---|---|
| 1 | Status ChangeSet: VERSIONING-AND-CHANGE (`approved`) khác FR-07.05 (`accepted`, `superseded`) | FR-07.05 áp cho `ProposedModelChange.status`; ChangeSet dùng type của VERSIONING-AND-CHANGE |
| 2 | `BaselineLifecycle` (draft/review/approved) chồng với `VersionStatus` (draft/in_review/approved/superseded) | Giữ cả hai: cái đầu là mức validation của nội dung, cái sau là trạng thái bản ghi version |
| 3 | Tên view FR-05.02 khác V01–V06 (FR-05.02 có System Context view) | Dùng V01–V06 |
| 4 | `RelationshipRef` được nhắc nhưng MODEL-SPECIFICATION không định nghĩa | Đề xuất ở `00-COMMON-TYPES.md` |
| 5 | `ValidationFinding` chỉ có danh sách field, chưa có kiểu | Dựng kiểu ở `00-COMMON-TYPES.md` |
| 6 | `Project`, `IngestionJob`, `DiscoveryRun`, `ViewArtifact`, `AuditRecord`, `ReviewItemDecision` chưa có trong baseline | Gắn nhãn `[từ FR]` / `[đề xuất]`, chờ Model Steward chốt |

**b. Gap baseline phát hiện qua KBM.** Chi tiết ở [07-findings.md](DEMO-KBM/07-findings.md) mục B.

| # | Gap | Hệ quả trên KBM | Phương án để cân nhắc |
|---|---|---|---|
| 1 | R14 chỉ nhận Service/System làm subscriber | Không mô hình được web frontend nhận WebSocket `EVT-UPLOAD-STATUS` | Mở R14 cho ApplicationComponent, hoặc quy ước ghi vào `Event.description` |
| 2 | R10 chỉ cho Service làm owner | `DE-CHUNK` (phía engine) không có owner; approved sẽ ERROR | Cho System làm owner, hoặc cho phép exception có lý do |
| 3 | Environment chỉ có `prod \| dr` | Script deploy có thể là dev nhưng phải ghi `prod` (AS-022) | Thêm `dev`, `test`, `uat`, hoặc để danh sách environment cấu hình theo project |
| 4 | Không có field đánh dấu phần tử là inference/assumption | Model qua draft dù Gateway, Web, engine, topology đều là suy luận; chỉ comment YAML ghi lại được, và comment mất khi chuyển sang JSON | Thêm `evidence_ids` / `assertion_ids` vào entity và relationship, hoặc một bảng traceability riêng |
| 5 | Condition step có `outcomes[].transition_to`, nhưng R22 cũng diễn tả transition | Cùng một chuyển bước ghi được hai lần; demo tự quy ước R22 chỉ cho bước tuần tự | Chốt một nguồn duy nhất cho transition sau condition, thêm rule chống trùng |
| 6 | Không diễn tả được dùng chung hay tách DB | Phải gộp thành 1 DataStore logic chờ xác nhận (AS-018) | Hướng dẫn mô hình hóa DB dùng chung (1 DataStore, nhiều R11) kèm rule cảnh báo |

Gap 4 nên ưu tiên nhất, vì nó ảnh hưởng tới schema ở bước 1 và tới cách AI discovery ghi output ở bước 7.

### 4.4 Bắt đầu Hướng 2

**Quyết định cần có trước khi code:**
- Ngôn ngữ/stack (TypeScript hay Python). Kiểm ENGINEERING-STANDARDS xem đã chốt chưa; chưa có thì viết ADR.
- Nơi chạy: máy local, CI, hay cả hai.
- Nơi đặt code engine: folder `engine/` trong repo hiện tại hay repo riêng.
- Chính sách dữ liệu: nguồn `confidential` (như `application.properties` của KBM) có được gửi cho AI không (SECURITY-AND-DATA-GOVERNANCE).
- Người đóng vai SA reviewer/approver thật cho URD-06/07.

**Việc đầu tiên (bước 1–2):**
1. JSON Schema v0.2 cho 13 entity, `Relationship`, `DeploymentTopology`, cộng các type đã chốt ở 4.3a.
2. Validator đọc `relationships.yaml` và `validation-rules.yaml`, xuất `ValidationReport` theo profile.
3. Fixture pass/fail cho từng rule trong `tests/validation/`.

**Dùng lại DEMO-KBM:**
- `04-model.yaml` là fixture thật đầu tiên. Validator phải ra đúng kết quả trong `05-validation-report.md`: draft 0 ERROR / 3 WARNING / 7 INFO, review có FLOW-002 ERROR. Nếu khác thì một trong hai bên sai.
- Cần thêm fixture có hình dạng khác KBM và NAPAS: event-driven, batch, parallel/wait, k8s + VM prod/DR, composite key.

**Xong bước 1–2 khi:** load được `04-model.yaml` qua schema, chạy validator ra report khớp bản tự kiểm, và mọi rule đang bật có fixture pass và fail.

### 4.5 Thứ tự đề xuất

1. Gửi bảng 4.1 và 4.2 cho team KBM (song song, không chặn việc khác).
2. Viết ADR cho 4.3a và gap 4 của 4.3b.
3. Chốt các quyết định ở 4.4, rồi làm JSON Schema và validator.
4. Khi team KBM trả lời 4.1: cập nhật DEMO-KBM, chạy lại validator, dùng làm regression fixture.
5. Các gap còn lại của 4.3b chốt dần trước khi lên profile approved.
