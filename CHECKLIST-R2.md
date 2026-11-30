# Checklist hoàn thiện R2 (engine SA Agent)

File này là danh sách việc phải làm để engine đáp ứng đủ URD của R2. Đọc file này **trước khi bắt đầu mỗi việc** và **sau mỗi lần compact**. Làm xong mục nào thì đánh dấu `[x]` ngay, ghi ngắn kết quả (số test, file). Không làm việc ngoài checklist; muốn thêm việc thì thêm dòng vào đây trước.

Nguồn yêu cầu duy nhất: [architecture_ai_vi/urds/R2/](architecture_ai_vi/urds/R2/) (URD-08..12 và Cross-URD Requirements). Kiểu dữ liệu theo [R2-IO/](architecture_ai_vi/R2-IO/), [R1-IO/](architecture_ai_vi/R1-IO/) và [baseline/](architecture_ai_vi/baseline/).

Cách làm đã chốt với user (2026-11-23): làm như R1 (viết tài liệu I/O trước rồi mới code), code theo thứ tự URD-08 → 09 → 10 → 11 → 12 → Cross-URD. Dữ liệu thử: tự soạn bộ requirement mẫu cho KBM.

## 0. Ràng buộc luôn áp dụng

- [ ] Không commit, không push, không đề xuất commit.
- [ ] Không sửa repo KBM; lỗi code KBM bỏ qua. KBM chỉ là fixture test.
- [ ] Không in giá trị secret, host, đường dẫn SSH key; config chỉ ghi theo tên key.
- [ ] Sơ đồ (nếu có) theo 3 skill `msb-*-diagrams` và rule trong memory `view-generation-rules`.
- [ ] Sau mỗi URD: cập nhật [NHAT-KY-CONG-VIEC.md](NHAT-KY-CONG-VIEC.md) (§1, §2, §3).
- [ ] Tên type, field, enum, rule ID giữ tiếng Anh, khớp baseline. Baseline chưa có type nào cho R2 (chỉ có `UseCase.requirement_refs`, `DataEntity`, `DataAttribute`, R23, `ArchitectureDecision`), nên type mới gắn `[từ FR]` hoặc `[đề xuất]` và ghi vào §3 nhật ký để Model Steward chốt.
- [ ] Dùng lại R1, không tạo cơ chế song song (Cross-URD R2 §2): quyền qua `baseline-ops.ts`, thay đổi model qua `ProposedModelChange`/`ChangeSet` của `review-ops.ts`, phê duyệt và publish qua `baseline-ops.ts`, view qua `views.ts`, validation qua `report.ts`.
- [ ] AI workflow không approve, publish, xác nhận finding hay tự đổi priority requirement (kiểm `Actor.kind`).

## 1. Quy trình cho mỗi URD

1. Đọc lại file URD và `R2-IO/URD-xx-IO.md`.
2. Đọc lại API R1 để dùng lại.
3. Viết `engine/src/<tên>-ops.ts` → `engine/tests/<tên>-ops.test.ts` (mỗi FR và mỗi business rule ít nhất 1 test, tên test tiếng Việt) → `engine/src/<tên>-cli.ts` (exit 0/1/2, không ghi đè input).
4. Thêm script vào `engine/package.json`.
5. `npm test` và `npm run typecheck` sạch; smoke test CLI trong thư mục tạm.
6. Cập nhật `engine/README.md` và `R2-IO/URD-xx-IO.md` nếu type đổi.
7. Cập nhật nhật ký, đánh dấu checklist này.
8. Báo cáo ngắn tiếng Việt.

## 2. Tài liệu (làm trước khi code)

- [x] `architecture_ai_vi/R2-IO/README.md` (khung đọc, nhãn, dòng chảy dữ liệu, khóa truy vết, điểm cần chốt)
- [x] `R2-IO/00-COMMON-TYPES.md` (type dùng chung R2, tham chiếu R1-IO/00-COMMON-TYPES)
- [x] `R2-IO/URD-08-IO.md` … `URD-12-IO.md`
- [x] Fixture: `architecture_ai_vi/DEMO-KBM/r2/` bộ requirement mẫu cho KBM (tài liệu + CSV) — xong: requirements.md + requirements.csv (REQ-KBM-001..005)

## 3. Trạng thái theo URD

### URD-08 Requirement Ingestion & Analysis
- [x] FR-08.01 ingest từ tài liệu, spreadsheet, backlog export, API
- [x] FR-08.02 Requirement Set theo project, initiative, domain, version
- [x] FR-08.03 trích metadata (ID nguồn, nội dung, owner, priority, status, source ref)
- [x] FR-08.04 phân loại business/functional/non-functional/constraint/assumption/other
- [x] FR-08.05 AI phân rã, giữ nghĩa nguồn, phân biệt requirement gốc và phân rã
- [x] FR-08.06 phát hiện mơ hồ, thiếu, mâu thuẫn, trùng, khó kiểm chứng
- [x] FR-08.07 trích NFR khi có căn cứ; không định lượng thì không thành cam kết
- [x] FR-08.08 quan hệ dependency/conflict/refinement/traceability
- [x] FR-08.09 câu hỏi làm rõ
- [x] FR-08.10 hiệu chỉnh, chấp nhận, từ chối, cần làm rõ
- [x] FR-08.11 liên kết evidence, use case, element, decision, validation criteria
- [x] FR-08.12 lịch sử thay đổi + artifact bị ảnh hưởng
- [x] FR-08.13 truy vấn theo loại, priority, domain, status, mức đầy đủ
- [x] FR-08.14 xuất Requirement Catalogue + traceability matrix
- Kết quả URD-08: `engine/src/requirement-ops.ts`, `requirement-cli.ts` (`sa-requirement`), `tests/requirement-ops.test.ts` 23 test; toàn engine 199 test pass, typecheck sạch; smoke CLI trong tmp đạt.

### URD-09 Architecture Context & Capability Discovery
- [x] FR-09.01 design scope
- [x] FR-09.02 tìm entity/relationship/view trong project được phép
- [x] FR-09.03 capability, service, interface, data entity, integration liên quan
- [x] FR-09.04 reusable assets (giữ id + nguồn gốc)
- [x] FR-09.05 trùng chức năng, dependency, integration point
- [x] FR-09.06 standards, constraints, security requirements, decisions (phân biệt bắt buộc và gợi ý)
- [x] FR-09.07 khoảng trống (không coi "không tìm thấy" là "không tồn tại")
- [x] FR-09.08 Architecture Context Package (ghi version/nguồn)
- [x] FR-09.09 nguồn, model version, độ tin cậy, hạn chế
- [x] FR-09.10 SA thêm, bỏ, xác nhận context item
- [x] FR-09.11 element/project chịu tác động
- [x] FR-09.12 chạy lại khi requirement hoặc baseline đổi
- Kết quả URD-09: `engine/src/context-ops.ts`, `context-cli.ts` (`sa-context`), `tests/context-ops.test.ts` 18 test; toàn engine 217 test pass, typecheck sạch; smoke CLI trong tmp đạt.

### URD-10 AI-assisted Solution Architecture Design
- [x] FR-10.01 design workspace từ Requirement Set + Context Package
- [x] FR-10.02 concerns, drivers, constraints, câu hỏi cần quyết định
- [x] FR-10.03 một hoặc nhiều solution options
- [x] FR-10.04 mô tả element và quan hệ của mỗi option
- [x] FR-10.05 UseCase, Flow, FlowStep
- [x] FR-10.06 reuse / extend / create
- [x] FR-10.07 assumptions, unresolved, dependencies, constraints
- [x] FR-10.08 chấm điểm theo criteria + weights có rationale
- [x] FR-10.09 trade-offs, ưu, hạn chế, rủi ro
- [x] FR-10.10 ghi Architecture Decision (dùng `addDecision` R1)
- [x] FR-10.11 candidate model / ProposedModelChange
- [x] FR-10.12 sinh view từ candidate
- [x] FR-10.13 kiểm nhất quán với requirement, reusable asset, standard, baseline
- [x] FR-10.14 sửa theo feedback, so sánh phiên bản option
- [x] FR-10.15 validation
- [x] FR-10.16 chuyển sang review/approval R1
- Kết quả URD-10: `engine/src/design-ops.ts`, `design-cli.ts` (`sa-design`), `tests/design-ops.test.ts` 28 test; toàn engine 245 test pass, typecheck sạch; smoke CLI trong tmp đạt.

### URD-11 Architecture Data Modeling & ERD Design
- [x] FR-11.01 data modeling workspace
- [x] FR-11.02 DataEntity/DataStore tái sử dụng
- [x] FR-11.03 đề xuất entity + attribute
- [x] FR-11.04 pk, fk, important, quan hệ
- [x] FR-11.05 cardinality + relation_name (R23)
- [x] FR-11.06 phát hiện trùng tên, quan hệ thiếu, khóa chưa xác định
- [x] FR-11.07 ERD (V06) + lọc
- [x] FR-11.08 sửa entity/attribute/relationship + bố cục ERD
- [x] FR-11.09 nhất quán ERD với canonical model
- [x] FR-11.10 tách logical / physical
- [x] FR-11.11 mapping logical → DataStore khi scope cho phép
- [x] FR-11.12 source, rationale, assumptions, quyết định
- [x] FR-11.13 diff data model
- [x] FR-11.14 xuất data model + ERD
- [x] FR-11.15 candidate model changes vào governance
- Kết quả URD-11: `engine/src/datamodel-ops.ts`, `datamodel-cli.ts` (`sa-datamodel`), `tests/datamodel-ops.test.ts` 28 test; toàn engine 273 test pass, typecheck sạch; smoke CLI trong tmp đạt.

### URD-12 Architecture Assessment & Deliverable Generation
- [x] FR-12.01 assessment trên candidate hoặc model version
- [x] FR-12.02 traceability requirement ↔ element/decision
- [x] FR-12.03 functional coverage, NFR coverage, constraints, assumptions
- [x] FR-12.04 standards + rules đã cấu hình
- [x] FR-12.05 thiếu, dependency chưa rõ, interface chưa xác định, mâu thuẫn
- [x] FR-12.06 assessment dimensions có checklist
- [x] FR-12.07 finding có rule/criterion, severity, rationale, đối tượng
- [x] FR-12.08 remediation + liên kết ProposedModelChange
- [x] FR-12.09 reviewer xác nhận/điều chỉnh/từ chối/cần chuyên gia
- [x] FR-12.10 deliverables theo template (SAD, diagrams, RTM, decision log, ERD)
- [x] FR-12.11 các phần scope, context, options, components, interactions, data, deployment, NFR
- [x] FR-12.12 liên kết model version, requirements version, assessment, decisions
- [x] FR-12.13 phát hiện deliverable lỗi thời
- [x] FR-12.14 xuất theo định dạng hỗ trợ
- [x] FR-12.15 phân biệt nội dung sinh và nội dung thủ công
- [x] FR-12.16 chạy lại assessment / tái sinh, cảnh báo nội dung thủ công
- Kết quả URD-12: `engine/src/assessment-ops.ts`, `assessment-cli.ts` (`sa-assessment`), `tests/assessment-ops.test.ts` 26 test; toàn engine 299 test pass, typecheck sạch; smoke CLI trong tmp đạt.

### Cross-URD R2
- [ ] Chuỗi truy vết Requirement → Context → Design Option → Model/Data Model → Assessment Finding → Decision → Deliverable, lưu dạng dữ liệu (mở rộng `trace-ops.ts`)
- [ ] Không có cơ chế phê duyệt riêng cho R2
- [ ] AI phân biệt fact/inference/assumption/unknown ở mọi output AI của R2
- [ ] Test end-to-end `tests/e2e-r2.test.ts` theo Definition of Done R2
- [ ] README engine: mục luồng R2 đầu-cuối

## 4. Điểm đang chờ chốt

Xem §3 của [NHAT-KY-CONG-VIEC.md](NHAT-KY-CONG-VIEC.md).
