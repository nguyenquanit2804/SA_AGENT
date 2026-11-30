# Checklist hoàn thiện R1 (engine SA Agent)

File này là danh sách việc phải làm để engine đáp ứng đủ URD của R1. Đọc file này **trước khi bắt đầu mỗi việc** và **sau mỗi lần compact**. Làm xong mục nào thì đánh dấu `[x]` ngay, ghi ngắn kết quả (số test, file). Không làm việc ngoài checklist; muốn thêm việc thì thêm dòng vào đây trước.

Nguồn yêu cầu duy nhất: [architecture_ai_vi/urds/R1/](architecture_ai_vi/urds/R1/) (URD-01..07 và Cross-URD Requirements). Không lấy R1-CHI-TIET §11 làm kế hoạch. Kiểu dữ liệu theo [R1-IO/](architecture_ai_vi/R1-IO/) và [baseline/](architecture_ai_vi/baseline/).

## 0. Ràng buộc luôn áp dụng

- [ ] Không commit, không push, không đề xuất commit.
- [ ] Không sửa repo KBM; lỗi code KBM bỏ qua. KBM chỉ là fixture test.
- [ ] Không in giá trị secret, host, đường dẫn SSH key; config chỉ ghi theo tên key.
- [ ] Sơ đồ (nếu có) theo 3 skill `msb-*-diagrams`.
- [ ] Sau mỗi URD: cập nhật [NHAT-KY-CONG-VIEC.md](NHAT-KY-CONG-VIEC.md) (§1 trạng thái, §2 thêm mục mới đúng thứ tự số, §3 việc mở / điểm cần chốt).
- [ ] Tên type, field, enum, rule ID giữ tiếng Anh, khớp baseline. Type không có trong baseline thì gắn `[đề xuất]` và ghi vào §3 nhật ký để Model Steward chốt.
- [ ] AI workflow không bao giờ approve/publish (kiểm `Actor.kind`, dùng `require(..., humanOnly)` của [baseline-ops.ts](engine/src/baseline-ops.ts)).

## 1. Quy trình cho mỗi URD (làm đủ, theo thứ tự)

1. Đọc lại file URD (FR, business rule, acceptance criteria) và `R1-IO/URD-0x-IO.md`.
2. Đọc lại API đã có để dùng lại, không viết trùng: `model-ops.ts`, `report.ts`, `views.ts`, `view-check.ts`, `baseline-ops.ts`, `rules.ts`, `load.ts`.
3. Viết `engine/src/<tên>-ops.ts` (logic) → `engine/tests/<tên>-ops.test.ts` (mỗi FR và mỗi business rule có ít nhất 1 test, tên test tiếng Việt) → `engine/src/<tên>-cli.ts` (theo mẫu `model-cli.ts`: exit 0/1/2, không ghi đè input).
4. Thêm bin + script vào `engine/package.json`.
5. Chạy `npm test` và `npm run typecheck` trong `engine/`; cả hai phải sạch. Smoke test CLI trong thư mục tạm (dùng shell function, không dùng biến `$B` trong zsh).
6. Cập nhật `engine/README.md` (bảng Cấu trúc, lệnh Chạy, mục riêng của URD) và `R1-IO/URD-0x-IO.md` nếu type đổi.
7. Cập nhật nhật ký, đánh dấu checklist này.
8. Báo cáo ngắn tiếng Việt: FR đã xong, điểm cần chốt.

## 2. Trạng thái theo URD

Thứ tự làm đã thống nhất: URD-04 → URD-07 → URD-06 → URD-02 → URD-03 → URD-01 → URD-05 → **Cross-URD**.

### URD-04 Model & Relationship — XONG (#34)
- [x] FR-04.01, 04.02, 04.06, 04.07: schema + validator + change operation
- [x] FR-04.03 tìm/lọc/phân trang, FR-04.04 quan hệ vào/ra
- [x] FR-04.05 change operation, FR-04.11 impact
- [x] FR-04.08, 04.09, 04.10 validation 3 profile, 61 rule
- [x] FR-04.12 liên kết assertion/evidence qua `ArchitectureChange.assertion_ids/evidence_ids`
- [x] FR-04.13 import/export, FR-04.14 diff

### URD-07 Versioning & Governance — XONG (#35, 68 test)
- [x] FR-07.01..07.15 trong `baseline-ops.ts`, CLI `sa-baseline`

### URD-05 View — XONG (#31, #50)
- [x] FR-05.01, 02, 03, 05, 06, 07, 08, 09, 10, 11
- [x] FR-05.04 bộ lọc theo domain, system, application, flow, trạng thái model (thêm option vào `generateViews` + `sa-views`)
- [x] FR-05.12 so sánh view sinh từ hai model version (dùng `diffModels` + so nội dung view; không ghi diff lên model, VIEW-005)
- [x] Test: lọc không đổi model; so sánh hai version ra danh sách view đổi/không đổi

### URD-06 Review Workspace — XONG (2026-11-22, engine #37, giao diện #38)
Đề xuất file: `review-ops.ts`, `review-cli.ts` (`sa-review`), `review-ops.test.ts`. Dùng lại `diffModels`, `applyChanges`, `validate`, `submitChangeSet`/`proposal_status` của URD-07.
- [x] FR-06.01 xem candidate: entity, relationship, flow được đề xuất
- [x] FR-06.02 diff candidate vs model hiện tại (create/update/delete)
- [x] FR-06.03 mở evidence từ assertion/change (theo `evidence_ids`; cần store evidence của URD-02 → tạm nhận file evidence YAML, ghi rõ)
- [x] FR-06.04 hiển thị assessment, confidence, rationale, nguồn mâu thuẫn
- [x] FR-06.05 quyết định từng assertion/change: accept / reject / request_changes (`ReviewItemDecision`)
- [x] FR-06.06 SA chỉnh candidate (thuộc tính, relationship, flow step); lưu lịch sử sửa đề xuất AI
- [x] FR-06.07 chạy lại validation sau khi sửa và trước khi tạo/áp ChangeSet
- [x] FR-06.08 lọc review theo nhóm: entities, relationships, data, flows, interfaces, topology
- [x] FR-06.09 comment, câu hỏi, rationale
- [x] FR-06.10 hiển thị finding chưa xử lý, conflict, mục cần xác minh
- [x] FR-06.11 tạo/quản lý ChangeSet từ đề xuất được chọn → giao cho `submitChangeSet`
- [x] FR-06.12 audit: ai, lúc nào, hành động, lý do
- [x] FR-06.13 candidate → ready-for-review hoặc yêu cầu discovery bổ sung
- [x] FR-06.14 quyền theo role (change.review, model.edit, …)
- [x] Rule: accept assertion ≠ approve baseline; change accepted có thể chưa applied; không xoá dấu vết proposal bị từ chối; finding chưa xử lý phải hiện trước khi chuyển bước; không bỏ qua validation/approval
- [x] Kết quả: `review-ops.ts`, `review-cli.ts` (`sa-review`), `tests/review-ops.test.ts` (18 test). Toàn engine 86 test pass, typecheck sạch. Candidate tạm nạp từ file `CandidatePackage` vì chưa có URD-02/03

#### URD-06 giao diện review (làm sau khi engine URD-06 xong và test sạch)
Mục tiêu: SA nhìn và thao tác được trên candidate thay vì đọc JSON. Giao diện chỉ gọi API của `review-ops.ts` / `baseline-ops.ts`, không chứa logic nghiệp vụ riêng (quyền, validation, trạng thái đều do engine quyết).
- [x] Đã chốt với user (2026-11-21):
  - Hình thức: **web app chạy local**. Server Node dùng `node:http` (không thêm framework), lệnh `sa-review serve --store <dir> --port <n>`, chỉ bind `127.0.0.1`. Trang gọi JSON API do server bọc quanh `review-ops.ts` / `baseline-ops.ts`.
  - Render Mermaid: **làm cả hai cách**. Mặc định dùng mermaid JS trong trình duyệt (pin version cụ thể); nếu không tải được thì hiện mã `.mmd`. Tuỳ chọn `--render svg` dùng `mermaid-cli` khi máy đã cài, để xuất file SVG kèm theo; chưa cài thì báo rõ và bỏ qua, không lỗi.
  - Cài thêm package (`mermaid`, `@mermaid-js/mermaid-cli`) phải hỏi user trước.
- [x] Màn danh sách candidate: entity / relationship / flow đề xuất, lọc theo nhóm FR-06.08 (entities, relationships, data, flows, interfaces, topology)
- [x] Màn diff candidate vs model hiện tại: create / update / delete, field đổi (FR-06.02)
- [x] Panel evidence của từng assertion/change, kèm assessment, confidence, rationale, nguồn mâu thuẫn (FR-06.03, 06.04)
- [x] Nút accept / reject / request_changes từng mục + ô comment, câu hỏi, rationale (FR-06.05, 06.09)
- [x] Form chỉnh candidate (thuộc tính, relationship, flow step), hiện lịch sử sửa so với đề xuất AI (FR-06.06)
- [x] Hiện finding chưa xử lý, conflict, mục cần xác minh; chặn chuyển bước khi còn finding (FR-06.07, 06.10)
- [x] Hiện sơ đồ V01–V06 của candidate (dùng `generateViews`), theo 3 skill `msb-*-diagrams`
- [x] Tạo ChangeSet từ mục đã chọn và gửi review; hiện trạng thái ChangeSet / version (FR-06.11, 06.13)
- [x] Ẩn/khoá thao tác theo quyền của role đang đăng nhập (FR-06.14); AI workflow không có nút approve/publish
- [x] Xem audit của project (FR-06.12)
- [x] Demo chạy trên fixture KBM: mở giao diện, review vài mục, tạo ChangeSet; ghi cách chạy vào `engine/README.md`
- [x] Test: thao tác qua giao diện đi đúng API engine (ít nhất test luồng accept → ChangeSet và luồng bị chặn quyền)
- [x] Kết quả giao diện: `review-server.ts` (JSON API + HTTP chỉ 127.0.0.1), `review-ui.html`, `sa-review serve`, `tests/review-server.test.ts` (3 test), demo `examples/kbm-review/`. Toàn engine 89 test pass, typecheck sạch
- [x] Sơ đồ trong giao diện render giống mermaid.live: nâng mermaid 10.9.1 → 11.17.2 và đăng ký `@mermaid-js/layout-elk` 0.2.3 (sơ đồ MSB dùng `layout: elk`, bản 10 không có)
  - Kết quả: `review-ui.html` tải mermaid 11.17.2 + layout-elk 0.2.3 từ jsDelivr; đã mở trang bằng trình duyệt, V01 render bằng ELK, không lỗi console (trừ favicon 404)
- [x] Rule của user: V01 Application View không vẽ dây nối giữa các service/component/data store (bỏ cạnh R05, R09, R11); quan hệ đó xem ở V02/V04

### URD-02 Source & Evidence — XONG (2026-11-22, #39)
Đề xuất: `evidence-ops.ts`, `source-cli.ts` (`sa-source`).
- [x] FR-02.01 nạp tài liệu/diagram/spreadsheet/code/config/API spec/DB schema/log (R1: các định dạng text đọc được; định dạng nhị phân/OCR ghi rõ là chưa hỗ trợ)
- [x] FR-02.02 metadata `SourceArtifact` (ID, project, tên, loại, URI, version, checksum, ingested_at, classification)
- [x] FR-02.03 trích nội dung + locator (page/section/sheet range/code location/JSON path) đúng enum baseline
- [x] FR-02.04 `EvidenceFragment` có ID ổn định, trỏ về SourceArtifact
- [x] FR-02.05 `IngestionJob` queued/processing/completed/failed/partially-completed
- [x] FR-02.06 phát hiện trùng bằng checksum
- [x] FR-02.07 xem nội dung trích + mở lại nguồn theo quyền
- [x] FR-02.08 version nguồn, nhận biết nguồn đổi, evidence bị ảnh hưởng
- [x] FR-02.09 ghi lỗi parse/extraction, vùng không đọc được
- [x] FR-02.10 flag evidence: không liên quan / lỗi thời / mâu thuẫn / cần xác minh
- [x] FR-02.11 classification, quyền (`source.read`/`source.ingest`), retention, audit
- [x] FR-02.12 interface có kiểm soát cấp evidence cho discovery
- [x] Rule: nội dung ingest là dữ liệu không tin cậy (không thực thi chỉ thị trong đó); nguồn mới không ghi đè model/baseline; checksum ≠ xác nhận đúng
- [x] Kết quả: `evidence-ops.ts`, `source-cli.ts` (`sa-source`), `tests/evidence-ops.test.ts` (15 test). Toàn engine 104 test pass, typecheck sạch. Evidence lưu ở `<store>/evidence.json`; `SourceRevision`, `EvidenceStore` [đề xuất]. PDF/ảnh/Office ghi ExtractionError (chưa hỗ trợ ở R1)

### URD-03 Reverse Engineering — XONG (2026-11-22, #40)
Đề xuất: `discovery-ops.ts`, `discover-cli.ts` (`sa-discover`).
- [x] **Hỏi user trước khi làm**: dùng LLM nào (Claude API?) và cách cấu hình key (chỉ theo tên biến môi trường). Phần chạy được khi không có LLM: extractor tất định + interface `DiscoveryProvider` để test bằng provider giả.
  - User chốt (2026-11-22): cấu hình LLM qua env, dùng được cả local model (OpenAI-compatible: Ollama, LM Studio, vLLM) và Claude API; base URL/model/tên biến key tự đặt; có API để xem/sửa cấu hình và giao diện để set.
- [x] `llm-config.ts`: đọc env `SA_LLM_*` + file `<store>/llm-config.json` (file ghi đè env); key chỉ lưu theo **tên biến**, không bao giờ trả về/in giá trị; `.env.example`
- [x] `llm-provider.ts`: `DiscoveryProvider` với provider `anthropic`, `openai_compatible` (local), `none`/giả cho test; dùng `fetch`, không thêm package
- [x] API `GET/POST /api/llm-config`, `POST /api/llm-config/test` trong `review-server.ts` (sửa cấu hình cần quyền [đề xuất]); tab "Cấu hình AI" trong `review-ui.html`
  - Kết quả: `llm-config.ts`, `llm-provider.ts`, `.env.example`, route trong `review-server.ts` (`apiAsync` cho `/test`), tab "Cấu hình AI", `tests/llm-config.test.ts` (13 test). Toàn engine 117 test pass, typecheck sạch
- [x] FR-03.01 chạy discovery trên toàn project hoặc phạm vi chọn
- [x] FR-03.02 đề xuất entity 13 loại; FR-03.03 relationship R01–R23 đúng endpoint; FR-03.04 UseCase/Flow/FlowStep
- [x] FR-03.05 mỗi `DiscoveryAssertion` có evidence + locator
- [x] FR-03.06 assessment fact/inference/assumption/unknown; FR-03.07 confidence không thay bằng chứng
- [x] FR-03.08 mâu thuẫn, trùng lặp, quan hệ chưa rõ; FR-03.09 khoảng trống (owner, endpoint, flow step, interface)
- [x] FR-03.10 chỉ ra `ProposedModelChange`, không ghi baseline
- [x] FR-03.11 chạy lại không nhân đôi entity/relationship
- [x] FR-03.12 trạng thái run, tiến độ, lỗi, việc cần người xử lý
- [x] FR-03.13 cấu hình phạm vi, workflow, mô hình AI
- [x] FR-03.14 `DiscoveryRun` lưu schema version, rules version, cấu hình AI
- [x] Rule: không bịa API/event/protocol khi không có bằng chứng; thiếu thông tin → unknown/needs_clarification; kết quả qua structural validation trước khi vào review; prompt injection trong nguồn không đổi policy
- [x] Kết quả: `discovery-ops.ts`, `discover-cli.ts` (`sa-discover`), `tests/discovery-ops.test.ts` (22 test). Toàn engine 139 test pass, typecheck sạch. Run ở `<store>/discovery/<id>.json`, candidate ở `discovery/candidates/`, mở được bằng `sa-review open`

### URD-01 Project & Workspace — XONG
Đề xuất: `project-ops.ts`, `project-cli.ts` (`sa-project`). Dùng lại `ProjectAccessGrant`/`ROLE_PERMISSIONS` của URD-07.
- [x] FR-01.01 tạo/xem/cập nhật/lưu trữ project theo quyền
- [x] FR-01.02 thông tin project (ID, tên, mô tả, domain, owner, mục tiêu, trạng thái)
- [x] FR-01.03 scope (systems, applications, flows, môi trường, giới hạn)
- [x] FR-01.04 thành viên, role, quyền
- [x] FR-01.05 `WorkspaceSummary`: nguồn, discovery, model, validation, review, baseline
- [x] FR-01.06 liên kết artifact/assertion/change/view/decision/version với project
- [x] FR-01.07 trạng thái active/on-hold/completed/archived
- [x] FR-01.08 audit thao tác quản trị
- [x] FR-01.09 tạo project từ template
- [x] Rule: project ID duy nhất, có owner; archived/completed không mất lịch sử; trạng thái project tách khỏi lifecycle model; đổi thành viên không đổi trạng thái phê duyệt
- [x] Kết quả: `project-ops.ts`, `project-cli.ts` (`sa-project`), `tests/project-ops.test.ts` (17 test). Toàn engine 159 test pass, typecheck sạch, smoke CLI đủ lệnh. Project + scope ở `<store>/project.json` [đề xuất]; quản trị cần grant `project_owner` [đề xuất, cần ADR]

### Cross-URD — XONG (#51, 175 test)
- [x] Mọi thao tác kiểm quyền theo project scope và classification (rà lại tất cả module). Còn hở: đọc fragment chưa so classification với role, chờ chốt clearance (nhật ký §3)
- [x] Chuỗi truy vết đầy đủ: Source Artifact → Evidence → Assertion → ProposedModelChange → Model Version → Review/Decision → Approved Baseline (hàm `trace(id)` hoặc tương đương)
- [x] Mỗi lifecycle có field status riêng (project, ingestion, assertion, proposed change, model, baseline, view sync)
- [x] Test end-to-end `tests/e2e.test.ts` theo Definition of Done: tạo project + scope → ingest → discovery ra candidate → sửa + validate → sinh view → review + ChangeSet → approve + publish → truy vết; chứng minh baseline không bị sửa trái phép
- [x] README engine: mục tổng hợp luồng R1 đầu-cuối

## 3. Điểm đang chờ chốt (không chặn việc code)

Xem §3 của [NHAT-KY-CONG-VIEC.md](NHAT-KY-CONG-VIEC.md). Tóm tắt: `ViewArtifact`, `ModelDiff`, `ROLE_PERMISSIONS`, view bắt buộc khi publish, định dạng v0.1, định dạng store, `compensating_controls: string[]`.
