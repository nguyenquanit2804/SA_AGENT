# Nhật ký công việc (Claude làm trong repo SA_AGENT)

Mục đích: ghi lại từng việc đã làm, ở đâu, kết quả ra sao, để phiên sau không làm lại và không mất ngữ cảnh.

Cách dùng:
- Đầu phiên: đọc file này và [CHECKLIST-R1.md](CHECKLIST-R1.md) (danh sách việc phải làm cho R1, tick khi xong) trước, rồi đến [architecture_ai_vi/TOM-TAT-PHIEN.md](architecture_ai_vi/TOM-TAT-PHIEN.md) nếu cần chi tiết hỏi đáp.
- Sau mỗi việc: thêm một dòng vào mục 2, cập nhật mục 3 (việc còn mở) và mục 4 (quy ước).
- Việc mới ghi ở cuối mục 2, theo thứ tự thời gian.

---

## 1. Trạng thái hiện tại (cập nhật 2026-11-23)

| Hạng mục | Vị trí | Trạng thái |
|---|---|---|
| Bộ tài liệu gốc (tiếng Anh) | [architecture_ai/](architecture_ai/) | Có sẵn, không sửa |
| Bản dịch tiếng Việt + thuật ngữ | [architecture_ai_vi/](architecture_ai_vi/), [THUAT-NGU.md](architecture_ai_vi/THUAT-NGU.md) | Xong |
| Đặc tả chi tiết R1 | [R1-CHI-TIET.md](architecture_ai_vi/R1-CHI-TIET.md) | Xong |
| Input/Output từng URD của R1 | [R1-IO/](architecture_ai_vi/R1-IO/) (README, 00-COMMON-TYPES, URD-01..07) | Xong |
| Demo Hướng 1 (thủ công) trên KBM | [DEMO-KBM/](architecture_ai_vi/DEMO-KBM/) (01..07 + README) | Xong, đã tự kiểm |
| Tóm tắt phiên + việc còn mở | [TOM-TAT-PHIEN.md](architecture_ai_vi/TOM-TAT-PHIEN.md) | Xong |
| 3 skill style sơ đồ MSB | [.claude/skills/](.claude/skills/), bản gốc ở [a_skill/](a_skill/) | Xong |
| Nhật ký này | `NHAT-KY-CONG-VIEC.md` | Đang dùng |
| ADR đề xuất ADR-011..025 | [ADR-DE-XUAT.md](architecture_ai_vi/ADR-DE-XUAT.md) | `proposed`, user/SA lead tạm duyệt 2026-11-21; chưa chép vào DECISION-LOG |
| Kiểm lại assertion KBM (2026-11-21) | DEMO-KBM 02/03/04/05/07, TOM-TAT §4 | Xong |
| Hướng 2 bước 1–2: JSON Schema v0.2 + validator TypeScript | [engine/](engine/) ([README](engine/README.md)) | Xong: 61/61 rule (VIEW-001..004 chạy khi có `--views`; MOD-ID-003 khi có `--previous`), khớp tay report KBM |
| Hướng 2 bước 4: view generator V01–V06 (Mermaid, style MSB) + kiểm VIEW-001..005 | [engine/src/views.ts](engine/src/views.ts), [view-check.ts](engine/src/view-check.ts), CLI `sa-views` | Xong. Chưa render thử (máy chưa có mermaid-cli) |
| URD-04 đủ FR: diff, change operation, impact, import/export, tìm entity, quan hệ vào/ra | [engine/src/model-ops.ts](engine/src/model-ops.ts), CLI `sa-model` | Xong |
| URD-07 đủ FR-07.01..07.15: version, ChangeSet, phê duyệt, cổng publish, exception, ADR, rollback, audit, migration | [engine/src/baseline-ops.ts](engine/src/baseline-ops.ts), CLI `sa-baseline` | Xong: 68 test pass toàn engine, typecheck sạch |
| URD-06 engine đủ FR-06.01..06.14: danh sách/lọc, diff, evidence, quyết định, comment, sửa đề xuất, validation lại, mục mở, ChangeSet nháp, gửi review, yêu cầu discovery | [engine/src/review-ops.ts](engine/src/review-ops.ts), CLI `sa-review` | Xong: 86 test pass, typecheck sạch |
| URD-06 giao diện review: web app local `sa-review serve`, đủ các màn của checklist, khoá nút theo quyền | [engine/src/review-server.ts](engine/src/review-server.ts), [engine/src/review-ui.html](engine/src/review-ui.html) | Xong: 89 test pass, typecheck sạch, demo KBM chạy được |
| URD-02 đủ FR-02.01..02.12: nạp nguồn text, locator, IngestionJob, trùng checksum, version nguồn và evidence bị ảnh hưởng, cờ evidence, classification/quyền/audit, cấp evidence cho discovery | [engine/src/evidence-ops.ts](engine/src/evidence-ops.ts), CLI `sa-source` | Xong: 104 test pass, typecheck sạch |
| URD-03 đủ FR-03.01..03.14: cấu hình LLM (Claude API / model local OpenAI-compatible, tab "Cấu hình AI"), extractor tất định compose/SQL/OpenAPI, LLM tuỳ chọn có kiểm output, candidate cho review | [engine/src/discovery-ops.ts](engine/src/discovery-ops.ts), [llm-config.ts](engine/src/llm-config.ts), [llm-provider.ts](engine/src/llm-provider.ts), CLI `sa-discover` | Xong: 139 test pass, typecheck sạch |
| URD-01 đủ FR-01.01..01.09: project, scope, thành viên, trạng thái, audit, template, workspace summary, kiểm liên kết | [engine/src/project-ops.ts](engine/src/project-ops.ts), CLI `sa-project` | Xong: 159 test pass, typecheck sạch |
| URD-05 phần còn lại: FR-05.04 lọc view, FR-05.12 so sánh view hai version | [engine/src/view-filter.ts](engine/src/view-filter.ts), [view-compare.ts](engine/src/view-compare.ts), CLI `sa-views` | Xong: 168 test pass, typecheck sạch |
| Cross-URD: rà quyền, `trace(id)`, lifecycle tách riêng, e2e test theo DoD, README luồng đầu-cuối | [engine/src/trace-ops.ts](engine/src/trace-ops.ts), [trace-cli.ts](engine/src/trace-cli.ts), [tests/e2e.test.ts](engine/tests/e2e.test.ts) | Xong: 175 test pass, typecheck sạch |
| Input/Output từng URD của R2 | [R2-IO/](architecture_ai_vi/R2-IO/) (README, 00-COMMON-TYPES, URD-08..12), [CHECKLIST-R2.md](CHECKLIST-R2.md) | Xong tài liệu |
| URD-08 đủ FR-08.01..08.14: ingest md/csv/json, set + version, phân loại, NFR, issue, câu hỏi, AI phân rã có kiểm, review, liên kết, diff, truy vấn, catalogue + RTM | [engine/src/requirement-ops.ts](engine/src/requirement-ops.ts), CLI `sa-requirement` | Xong: 199 test pass, typecheck sạch |
| URD-09 đủ FR-09.01..09.12: scope, tìm kiếm, khớp confirmed/inferred/search_hit, reusable, trùng chức năng, constraint, gap, package có nguồn/version, review, element chịu tác động, stale/rerun | [engine/src/context-ops.ts](engine/src/context-ops.ts), CLI `sa-context` | Xong: 217 test pass, typecheck sạch |
| URD-10 đủ FR-10.01..10.16, BR1..9: workspace, driver, option reuse/extend/create, AI đề xuất có kiểm, chấm điểm có trọng số, khả thi, chọn/loại, ADR, kiểm `DES-*`, validate, view, diff revision, submit thành ReviewCandidate, stale | [engine/src/design-ops.ts](engine/src/design-ops.ts), CLI `sa-design` | Xong |
| URD-11 đủ FR-11.01..11.15, BR1..8: workspace, DataEntity reuse/extend/new, attribute + quan hệ R23, issue, ERD V06 + bố cục + kiểm đồng bộ, mapping vật lý tuỳ chọn, ADR, diff, export, AI đề xuất có kiểm, validate, submit thành ReviewCandidate, stale | [engine/src/datamodel-ops.ts](engine/src/datamodel-ops.ts), CLI `sa-datamodel` | Xong: 273 test pass, typecheck sạch |
| URD-12 đủ FR-12.01..12.16, BR1..10: assessment trên version/candidate, coverage requirement, finding rule `ASM-*` + rule R1, dimension có checklist (bỏ qua dimension chưa có tiêu chí), AI finding proposed, review finding, remediation gắn ProposedModelChange, report, deliverable SAD/diagrams/RTM/decision log/ERD theo template, section manual giữ khi tái sinh, submit/approve bởi human, export md/mmd/csv, stale | [engine/src/assessment-ops.ts](engine/src/assessment-ops.ts), CLI `sa-assessment` | Xong: 299 test pass, typecheck sạch |

Git: nhánh `main`. Commit gần nhất `a27b1da` (engine), trước đó `daf1ec2`. View generator (#31), URD-04 (#34), URD-07 (#35) URD-06 (#37, #38), URD-02 (#39) và URD-03 (#40) chưa commit; user tự commit.

---

## 2. Nhật ký theo thời gian

### Phiên 1 (khoảng 2026-10-27)

| # | Việc | Kết quả / file | Ghi chú để không làm lại |
|---|---|---|---|
| 1 | Giải thích bộ `architecture_ai/` | Trả lời trong chat | Nội dung chính đã ghi vào TOM-TAT-PHIEN §2 |
| 2 | Dịch `architecture_ai/` sang tiếng Việt | `architecture_ai_vi/` (baseline/, urds/, README) | Tên type, field, enum, rule ID giữ tiếng Anh |
| 3 | Viết bảng thuật ngữ | `THUAT-NGU.md` | Dùng đúng thuật ngữ này khi viết tài liệu mới |
| 4 | Hỏi đáp: chuẩn kiến trúc, k8s, bắt đầu từ đâu, NAPAS không tái dùng được, frontend hay CLI, input đã đủ chưa | TOM-TAT-PHIEN §2 | Không trả lời lại từ đầu, đọc §2 |
| 5 | Viết đặc tả chi tiết R1 | `R1-CHI-TIET.md` (phạm vi, quy trình, URD-01..07, lifecycle, vai trò, DoD, §10 mâu thuẫn cần chốt, §11 thứ tự xây) | §10 là danh sách mâu thuẫn chưa chốt, đừng tự quyết |
| 6 | Lập kế hoạch và viết folder R1-IO | `R1-IO/` 9 file | Nhãn `[baseline]` / `[từ FR]` / `[đề xuất]`; ChangeSet status theo VERSIONING-AND-CHANGE, FR-07.05 áp cho ProposedModelChange. Kế hoạch: `~/.claude/plans/virtual-gliding-muffin.md` (đã hoàn tất) |
| 7 | Chạy Hướng 1 (thủ công) trên 4 microservice KBM | `DEMO-KBM/01-project.yaml` … `07-findings.md` + README | Repo KBM (`/Users/apple/Desktop/Work/msb/kbm-file-service` và các repo cùng bộ) chỉ đọc, **không sửa** |
| 8 | Tự kiểm demo | Link README đúng; mọi EV/AS tham chiếu tồn tại; ID trong view khớp model | Ngoại lệ có chủ ý: participant `SYS_ENGINE` trong V05 gộp SYS-RETRIEVAL-ENGINE + SYS-INGESTION-ENGINE (AS-029) |

Kết quả validation demo (05-validation-report.md): draft 0 ERROR / 3 WARNING / 7 INFO (pass); dự báo review 1/6/3 (fail); approved 3/4/3 (fail). Findings VF-001..VF-010.

### Phiên 2 (2026-11-21)

| # | Việc | Kết quả / file | Ghi chú |
|---|---|---|---|
| 9 | Nén đoạn chat thành 1 file trong repo | `architecture_ai_vi/TOM-TAT-PHIEN.md` | |
| 10 | Viết chi tiết mục 4 "Việc còn mở" | TOM-TAT-PHIEN §4.1–§4.5 | §4.1 bảng 8 assertion cần SA chốt; §4.2 lỗi code KBM; §4.3 ADR; §4.4 Hướng 2; §4.5 thứ tự |
| 11 | Đề xuất message và commit | Commit `5166315` trên `main` | Gồm R1-CHI-TIET, R1-IO, DEMO-KBM, TOM-TAT-PHIEN. Chưa push |
| 12 | Lưu 3 file style sơ đồ thành skill | `.claude/skills/msb-architecture-diagrams`, `msb-integration-diagrams`, `msb-sequence-diagrams` (`SKILL.md`, chép nguyên văn từ `a_skill/`) | Memory đã ghi: mọi sơ đồ MSB phải theo 3 skill này |
| 13 | Tạo nhật ký công việc | `NHAT-KY-CONG-VIEC.md` (file này) | Memory đã ghi: cập nhật file này sau mỗi việc |
| 14 | Chốt quy ước ghi nhật ký | Thêm quy ước vào mục 4 của file này; memory `work-log-file` | Mọi việc đã làm và mọi thay đổi file đều phải ghi vào đây |
| 15 | Đọc lại nhật ký + TOM-TAT §4, đề xuất bước tiếp theo | Trả lời trong chat, không sửa file nào khác | Đề xuất: (1) dọn việc treo: commit `.claude/`, `a_skill/`, nhật ký, chốt `ddl-auto`; (2) gửi TOM-TAT §4.1 + §4.2 cho team KBM; (3) viết ADR §4.3a + gap 4; (4) chốt quyết định §4.4 rồi làm JSON Schema + validator |
| 16 | Kiểm lại assertion `needs_clarification` trong code KBM (chỉ đọc, `git grep` mọi branch, không checkout) | `DEMO-KBM/02-sources-evidence.yaml`: thêm EV-061..EV-066 | Đã cắt một khối EV trùng; kiểm trùng ID sạch |
| 17 | Cập nhật assertion theo bằng chứng mới | `DEMO-KBM/03-assertions.yaml`: AS-005, AS-024 → `proposed` (đã giải); AS-008, 009, 023 thêm evidence, vẫn `needs_clarification` | Còn 6 chờ SA: AS-008, 009, 018, 022, 023, 027 |
| 18 | Thêm event review-quality vào model | `DEMO-KBM/04-model.yaml`: `EVT-REVIEW-QUALITY` + `REL-205` (SVC-FILE publishes). Nay 122 entity / 205 relationship | Subscriber là web frontend, chưa mô hình được (ADR-017) |
| 19 | Cập nhật report và findings | `05-validation-report.md` (quy mô, MOD-ID-001, danh sách needs_clarification; số finding không đổi 0/3/7); `07-findings.md` (A8, A10 đã giải, A11, A13 nâng lên TB) | Đã thống nhất `ddl-auto`: Trung bình ở cả hai nơi (file, knowledge, integration = update; IAM = validate) |
| 20 | Cập nhật tóm tắt phiên | `TOM-TAT-PHIEN.md` §4.1 (đã giải AS-005, AS-024; 6 assertion còn lại), §4.2 (ddl-auto 3 service), §4.3 (trỏ sang ADR-DE-XUAT) | |
| 21 | Soạn ADR đề xuất | `architecture_ai_vi/ADR-DE-XUAT.md`: ADR-011..016 (6 điểm mở), ADR-017..022 (gap B1–B7), ADR-023..025 (quyết định Hướng 2), đều `proposed` | Không sửa `baseline/DECISION-LOG.md`. ADR-016 (truy vết) ưu tiên nhất. Đã đối chiếu rule ID, entity type, enum với baseline |
| 22 | Commit kiểm lại assertion, ADR, skill, nhật ký | Commit `daf1ec2` trên `main` | |
| 23 | User tạm duyệt ADR-011..025 | `ADR-DE-XUAT.md`: thêm dòng ghi chú tạm duyệt; trạng thái vẫn `proposed` | Không chép vào `baseline/DECISION-LOG.md` |
| 24 | Hướng 2 bước 1: JSON Schema v0.2 | `engine/scripts/gen-schema.ts` sinh `engine/schema/architecture-model.schema.json` (draft 2020-12, `additionalProperties: false`, đủ 13 collection) | Sửa schema thì sửa script rồi chạy lại, không sửa tay file JSON |
| 25 | Hướng 2 bước 2: validator TypeScript | `engine/src/` (types, load, schema, rules, report, cli). Đọc rule/catalogue từ `architecture_ai_vi/baseline/` | Chạy trên `DEMO-KBM/04-model.yaml` ra đúng 0/3/7 (draft), 1/6/3 (review), 3/4/3 (approved) như báo cáo tay. Heuristic DATA-004/005, FLOW-011 ghi ở engine/README |
| 26 | Test engine | `engine/tests/validate.test.ts`, `engine/tests/fixtures/minimal.yaml` (dữ liệu tổng hợp, không secret). 21 test pass, `tsc --noEmit` sạch | Regression KBM + từng rule chính + exception |
| 27 | README engine | `engine/README.md` | |
| 28 | Commit engine + ADR note + nhật ký | Commit `a27b1da` trên `main` | |
| 29 | User nhắc: nhật ký chỉ ghi việc làm và thay đổi, không ghi lỗi vận hành (vd push lỗi); phải ghi mỗi lần user nhắc sai hoặc bảo làm lại | `NHAT-KY-CONG-VIEC.md`: bỏ ghi chú push lỗi ở §1, #28, §3; thêm mục 2b và quy ước ở §4; cập nhật memory `work-log-file` | |
| 30 | User chốt trọng tâm: chỉ xây agent SA, bỏ qua lỗi code KBM | `NHAT-KY-CONG-VIEC.md`: bỏ việc "Báo team dev lỗi KBM" ở §3, thêm quy ước §4, ghi mục 2b; sửa số rule engine ở §1 | |
| 31 | View generator V01–V06 | Mới: `engine/src/views.ts` (sinh Mermaid tất định + `ViewArtifact`, bảng ánh xạ `%% @view/@ref/@aux` cuối file), `engine/src/view-check.ts` (VIEW-001..005), `engine/src/views-cli.ts` (CLI `sa-views`), `engine/tests/views.test.ts`. Sửa: `report.ts` (option `views`, VIEW-005 phần model luôn chạy), `cli.ts` (`--views`), `rules.ts` (`NOT_EVALUATED_MODEL_ONLY` còn VIEW-001..004), `package.json` (script `views`, bin `sa-views`), `engine/README.md` | Trên KBM sinh 9 view (V05 có 4 flow), chỉ V05-FL-02 có 1 VIEW-004 (FS-02-03 invoke thiếu R18). 36 test pass. ERD (V06) chưa có skill riêng, tạm dùng màu của msb-architecture-diagrams |
| 32 | User nhắc: commit không phải việc của mình | Ghi mục 2b, sửa quy ước §4, memory `no-commit-sa-agent` | |
| 33 | User nhắc: lập kế hoạch theo URD trong `architecture_ai_vi/urds/`, không theo R1-CHI-TIET §11 | Ghi mục 2b | |
| 34 | Làm nốt URD-04 (FR-04.03, 04.04, 04.05, 04.11, 04.13, 04.14) | Mới: `engine/src/model-ops.ts`, `engine/src/model-cli.ts` (CLI `sa-model`), `engine/tests/model-ops.test.ts`. Sửa: `schema.ts` (thêm `schemaErrors`), `views.ts` (export `stable`), `package.json` (script `model`, bin `sa-model`), `engine/README.md`, `R1-IO/URD-04-IO.md` (`ModelDiff.summary`, target `TopologyNode`) | 50 test pass, typecheck sạch. `update` hiểu `after` là bản đầy đủ, không phải patch. `ModelDiff` vẫn [đề xuất] |
| 35 | URD-07 (FR-07.01..07.15) | Mới: `engine/src/baseline-ops.ts`, `engine/src/baseline-cli.ts` (CLI `sa-baseline`), `engine/tests/baseline-ops.test.ts`. Sửa: `types.ts` (`compensating_controls?: string[]`), `package.json` (script `baseline`, bin `sa-baseline`, description), `engine/README.md`, `R1-IO/URD-07-IO.md` (`ProposalStatus`, `ActorKind`) | 68 test pass, typecheck sạch, smoke test CLI trên MIN. AI workflow bị chặn approve/publish kể cả khi có grant |
| 36 | User yêu cầu lập checklist trước khi làm tiếp, để không quên yêu cầu sau khi compact | Mới: `CHECKLIST-R1.md`. Sửa: phần "Cách dùng" đầu nhật ký trỏ tới checklist | Từ giờ làm theo checklist, tick từng mục khi xong |
| 37 | URD-06 engine (FR-06.01..06.14) | Mới: `engine/src/review-ops.ts`, `engine/src/review-cli.ts` (CLI `sa-review`), `engine/tests/review-ops.test.ts`. Sửa: `package.json` (script `review`, bin `sa-review`), `engine/README.md` (mục Review workspace), `R1-IO/URD-06-IO.md` (type [đề xuất], `CandidateStatus`, input từ file package) | 86 test pass, typecheck sạch, smoke test CLI từ open đến ready. Chưa có URD-02/03 nên candidate nạp từ file `CandidatePackage` YAML/JSON |
| 38 | URD-06 giao diện review (web app local) | Mới: `engine/src/review-server.ts` (JSON API bọc review-ops/baseline-ops, `node:http`, bind 127.0.0.1, kiểm Host, POST chỉ JSON, body ≤ 1 MB), `engine/src/review-ui.html` (mermaid 10.9.1 trong trình duyệt, fallback mã .mmd), `engine/tests/review-server.test.ts`, `engine/examples/kbm-review/` (grants, candidate, setup.sh). Sửa: `review-cli.ts` (lệnh `serve --port --render svg`), `engine/README.md` | 89 test pass, typecheck sạch. Demo trên store KBM: accept → validate → ChangeSet → ready ra version 2 `in_review`; AI workflow và viewer bị chặn 403; Host lạ 403 |
| 39 | URD-02 (FR-02.01..02.12) | Mới: `engine/src/evidence-ops.ts` (ingest file/thư mục, trích section/json_path/sheet_range/code_location/text_span, IngestionJob, trùng checksum, revision + evidence bị ảnh hưởng, cờ evidence, che secret, gắn cờ câu giống chỉ thị AI, `provideEvidence` cho discovery), `engine/src/source-cli.ts` (CLI `sa-source`), `engine/tests/evidence-ops.test.ts`. Sửa: `package.json` (script `source`, bin `sa-source`), `engine/README.md` (mục Nguồn và evidence), `R1-IO/URD-02-IO.md` (`SourceRevision`, `EvidenceStore` [đề xuất]) | 104 test pass, typecheck sạch, smoke test CLI đủ lệnh. Evidence lưu ở `<store>/evidence.json`, không đụng model/baseline. PDF/ảnh/Office ghi ExtractionError (R1 chưa hỗ trợ) |
| 40 | URD-03 (FR-03.01..03.14) | Mới: `engine/src/llm-config.ts`, `engine/src/llm-provider.ts`, `engine/.env.example`, `engine/src/discovery-ops.ts` (extractor compose/SQL/OpenAPI, LLM tuỳ chọn, kiểm output, structural validation, issue mâu thuẫn/trùng/khoảng trống, chạy lại không nhân đôi, supersede), `engine/src/discover-cli.ts` (CLI `sa-discover`), `tests/llm-config.test.ts` (13), `tests/discovery-ops.test.ts` (22). Sửa: `evidence-ops.ts` (export `INJECTION`), `review-server.ts` + `review-ui.html` (API/tab cấu hình AI), `package.json` (bin/script `discover`), `engine/README.md`, `R1-IO/URD-03-IO.md` | 139 test pass, typecheck sạch; smoke CLI: run → list/show → chạy lại 0 change → `sa-review open` mở được candidate. Model Fable gửi beta header `server-side-fallback-2026-07-01` |
| 41 | User thấy sơ đồ trong giao diện review chưa đẹp như mermaid.live | Sửa: `engine/src/review-ui.html` (mermaid 10.9.1 → 11.17.2, đăng ký `@mermaid-js/layout-elk` 0.2.3), `CHECKLIST-R1.md` (thêm + tick dòng) | Sơ đồ MSB khai báo `layout: elk`; bản 10 không có ELK nên vẽ bằng dagre. Đã kiểm bằng trình duyệt |
| 42 | V01 theo rule của user: không nối service/component/data store; chỉ cạnh nét đứt từ Actor (suy từ R15/R16); bỏ node Actor có `reference`; bố cục tầng Người dùng → Frontend → cụm theo `domain` → Data | Sửa: `engine/src/views.ts` (`emitLayers`, `flowStart`, `stepSource`, cạnh actor; đếm index link bỏ dòng `---` của header YAML để `linkStyle` trỏ đúng cạnh thật), `engine/tests/views.test.ts` (2 test mới), `architecture_ai_vi/DEMO-KBM/04-model.yaml` (field `domain`: access-control, document-processing, knowledge) | 142 test pass, typecheck sạch, đã kiểm trên review server. Còn lệch sketch: cụm ≤ 3 phần tử xếp dọc, Document Processing dồn 5 ô một hàng, cạnh actor đè nhãn zone |
| 43 | User yêu cầu nhớ các rule vẽ hình từ source code và trả lời bằng tiếng Việt | Mới: memory `view-generation-rules`, `reply-vietnamese`; sửa `MEMORY.md`; ghi mục 2b | |
| 44 | Thử V01 bằng `block-beta` (chưa đụng `views.ts`) | Mới (tạm): `/tmp` prototype `v01-block.mmd`, ảnh `SA/v01-block-prototype.png` | Lưới đúng nhưng ô actor phình to, Knowledge tràn khung, mất nét đứt/màu MSB. Không đề xuất dùng |
| 45 | User thêm rule: số view integration (V02) phải bằng số view sequence (V05), vì sequence là chi tiết của integration | Sửa memory `view-generation-rules` | Chưa sửa generator. Hiện có 1 V02 tổng, 4 V05 |
| 46 | User yêu cầu cô đọng nhật ký thành skill trong `a_skill/` | Mới: `a_skill/sa-agent-work-log.md` (đầu phiên, quy ước, rule sơ đồ V01/V02–V05, cách ghi nhật ký, trạng thái, lưu ý kỹ thuật) | Đã chép vào `.claude/skills/` ở #47. Khi thêm quy ước hoặc rule hình thì cập nhật cả skill này |
| 47 | Chép skill nhật ký vào `.claude/skills/` theo yêu cầu user | Mới: `.claude/skills/sa-agent-work-log/SKILL.md` (bản nguyên văn của `a_skill/sa-agent-work-log.md`); sửa `CHECKLIST-R1.md` (tick rule V01 không nối service, đã làm ở #42) | Sửa skill thì sửa ở `a_skill/` rồi chép lại sang `.claude/skills/` |
| 48 | Thêm tab "Hướng dẫn" trong giao diện review | Sửa: `engine/src/review-ui.html` (thêm `["guide","Hướng dẫn"]` vào `TABS`, nội dung hướng dẫn tĩnh, không gọi API) | Test pass (fail 0), typecheck sạch |
| 49 | URD-01 (FR-01.01..01.09) | Mới: `engine/src/project-ops.ts`, `engine/src/project-cli.ts` (CLI `sa-project`), `tests/project-ops.test.ts` (17). Sửa: `package.json` (bin/script `project`), `engine/README.md`, `R1-IO/URD-01-IO.md`, `CHECKLIST-R1.md` | 159 test pass, typecheck sạch; smoke CLI: create, chặn ghi đè store, show, scope, chặn non-owner, chặn AI nhận approve, members, status, template-export/create từ template, summary, links |
| 50 | URD-05 phần còn lại (FR-05.04, FR-05.12) | Mới: `engine/src/view-filter.ts`, `engine/src/view-compare.ts`, `tests/view-filter-compare.test.ts` (9). Sửa: `views.ts` (option `filters`, `@filter`, `artifact.filters`), `view-check.ts` (sinh lại theo `@filter`, export `canonical`), `views-cli.ts` (option lọc, `--compare`, `--store --from --to`), `engine/README.md`, `R1-IO/URD-05-IO.md`, `CHECKLIST-R1.md` | 168 test pass, typecheck sạch; smoke CLI trên KBM: lọc domain + `--check` PASS, so sánh hai model ra 5 view đổi / 4 không đổi, domain sai exit 2. Cách chiếu khi lọc là [đề xuất], cần Model Steward chốt |
| 51 | Cross-URD | Mới: `engine/src/trace-ops.ts` (`trace(id)`, `loadTraceSources`), `engine/src/trace-cli.ts` (CLI `sa-trace`), `tests/e2e.test.ts` (7). Sửa: `package.json` (script `trace`), `engine/README.md` (mục "Luồng R1 đầu-cuối"), `CHECKLIST-R1.md` | 175 test pass, typecheck sạch. Rà quyền: mọi thao tác ghi gọi `requirePermission`, AI bị chặn ở review/approve/publish, id project lệch bị từ chối. Còn hở: đọc fragment chưa so classification với người đọc (xem §3) |
| 52 | Generator theo rule V02 ↔ V05 (#45) và thử render Mermaid | Sửa: `engine/src/views.ts` (`flowParticipants`, `v02(c, flowId)` sinh `V02-<FlowID>` cho mỗi Flow, `generateOne` nhận scope Flow), `engine/tests/views.test.ts` (key view mới), memory `view-generation-rules`, `a_skill/sa-agent-work-log.md` + `.claude/skills/sa-agent-work-log/SKILL.md`, `engine/README.md`. Cài mermaid-cli 11.4.2 ở `/tmp/sa-mmdc` (ngoài engine, user đồng ý) | 176 test pass, typecheck sạch. 13 view (V01, V02, V02-FL-01..04, V03, V04, V05-FL-01..04, V06) render SVG không lỗi. V02-FL-03 có 0 cạnh vì model không có R09 Gateway → IAM. Vẫn giữ V02 tổng, chờ user chốt. Review UI dùng mermaid 11.17.2, CLI là 11.4.2 |
| 53 | R2 bước tài liệu (user chọn: làm như R1, thứ tự 08→09→10→11→12, mình tự soạn fixture requirement KBM) | Mới: `CHECKLIST-R2.md`, `architecture_ai_vi/R2-IO/README.md`, `00-COMMON-TYPES.md`, `URD-08-IO.md` … `URD-12-IO.md` | Mọi FR-08.01..12.16 có trong R2-IO. Requirement lưu ngoài canonical model, không thêm entity type thứ 14. Type mới gắn `[từ FR]`/`[đề xuất]` (xem §3). `requirement_set.version` thống nhất là `number` |
| 54 | URD-08 (FR-08.01..08.14) + fixture requirement KBM | Mới: `architecture_ai_vi/DEMO-KBM/r2/requirements.md`, `requirements.csv`, `engine/src/requirement-ops.ts`, `engine/src/requirement-cli.ts` (CLI `sa-requirement`), `tests/requirement-ops.test.ts` (23). Sửa: `package.json` (bin/script `requirement`), `engine/README.md`, `CHECKLIST-R2.md` | 199 test pass, typecheck sạch; smoke CLI: ingest v1, chặn AI review (not_human), chặn commitment cho NFR chưa định lượng, link, commit, ingest CSV lên v3 có diff + liên kết bị ảnh hưởng, query, export catalogue/RTM, chặn ghi đè file xuất |
| 55 | URD-09 (FR-09.01..09.12) | Mới: `engine/src/context-ops.ts`, `engine/src/context-cli.ts` (CLI `sa-context`), `tests/context-ops.test.ts` (18). Sửa: `package.json` (bin/script `context`), `engine/README.md`, `CHECKLIST-R2.md` | 217 test pass, typecheck sạch; smoke CLI: search, build theo req/system, chặn system không có, chặn AI confirm (not_human), chặn architect review (forbidden), review, add tay, chặn add project không đọc được và item trùng, stale khi requirement đổi, rerun giữ item tay + reject, `--source` không có quyền không hiện trong kết quả |
| 56 | URD-10 (FR-10.01..10.16, BR1..9) | Mới: `engine/src/design-ops.ts`, `engine/src/design-cli.ts` (CLI `sa-design`), `tests/design-ops.test.ts` (28). Sửa: `package.json` (bin/script `design`), `engine/README.md`, `R2-IO/URD-10-IO.md` (ghi chú triển khai, sửa ví dụ SVC-RETRIEVAL → SVC-INT), `CHECKLIST-R2.md` | 245 test pass, typecheck sạch; smoke CLI: create, chặn ghi đè id, propose tất định + hạn chế BR9, add option tay, chặn AI confirm-score/select/submit (not_human), score + confirm-score, feasibility, driver tay, select, reject, ADR proposed, validate (0 ERROR, DES-REUSE-001, DES-BASE-001), views không ghi đè, diff, submit ra RC-DW-001-OPT-02-R1, chặn edit sau submit, check |
| 57 | URD-11 (FR-11.01..11.15, BR1..8) | Mới: `engine/src/datamodel-ops.ts`, `engine/src/datamodel-cli.ts` (CLI `sa-datamodel`), `tests/datamodel-ops.test.ts` (28). Sửa: `package.json` (bin/script `datamodel`), `engine/README.md`, `R2-IO/URD-11-IO.md` (§7 ghi chú triển khai, ví dụ KBM dùng DE-VERSION-NOTE), `CHECKLIST-R2.md` | 273 test pass, typecheck sạch; smoke CLI: create (5 entity reuse), chặn trùng id, chặn option rejected, entity/relation add, chặn AI edit (not_human), edit, propose tất định, issues, layout, chặn mapping khi chưa bật, physical on + mapping, erd không ghi đè, sync, start-review, review bởi reviewer, chặn reject thiếu note, ADR, diff, export, validate, submit ra RC-DM-002-R3, check, not_found, thiếu tham số exit 2 |
| 58 | URD-12 (FR-12.01..12.16, BR1..10) | Mới: `engine/src/assessment-ops.ts`, `engine/src/assessment-cli.ts` (CLI `sa-assessment`), `tests/assessment-ops.test.ts` (26). Sửa: `package.json` (bin/script `assessment`), `engine/README.md` (mục Assessment & Deliverable, bỏ đoạn URD-11 lặp), `R2-IO/URD-11-IO.md` (bỏ §7 lặp), `R2-IO/URD-12-IO.md` (§7 ghi chú triển khai), `CHECKLIST-R2.md` | 299 test pass, typecheck sạch; smoke CLI: criteria show, chặn viewer run (forbidden), run trên version 1 và candidate RC-DW-001-OPT-02-R1 (REQ-KBM-004 not_covered → covered), report không ghi đè, finding add + chặn dimension ngoài phạm vi, chặn AI review (not_human), confirm, chặn reject thiếu note, remediation + chặn change không có, 5 loại deliverable, chặn run khác target, section manual + chặn AI, regenerate cảnh báo, submit, approve bởi approver, chặn AI approve, export md/mmd/csv, chặn csv cho decision_log, check, rerun, not_found, thiếu tham số exit 2. Store smoke thêm grant `appr` (approver) |

### 2b. Lần user nhắc sai hoặc bảo làm lại

Đọc mục này đầu phiên để không lặp lại lỗi cũ.

| Ngày | User nhắc | Mình đã sai ở đâu | Làm khác từ nay |
|---|---|---|---|
| 2026-11-21 | "đây 3 file trong này mà" (`a_skill/`) | Tìm file style sơ đồ sai chỗ | Đọc đúng đường dẫn user chỉ trước khi tìm nơi khác |
| 2026-11-21 | "làm cho đến khi hoàn tất chứ" | Dừng giữa chừng sau một tool call bị từ chối | Bị từ chối thì đổi cách và làm tiếp đến khi xong việc |
| 2026-11-21 | "nhớ nhé những gì đã làm, những thay đổi thì ghi vào đó" | Chưa ghi nhật ký đều sau mỗi việc | Ghi nhật ký ngay khi xong mỗi việc |
| 2026-11-21 | Nhật ký chỉ ghi việc làm và thay đổi, không ghi push lỗi | Ghi lỗi push và thêm một dòng chỉ để sửa trạng thái push | Không ghi lỗi vận hành (push, mạng, xác thực); ghi lần user nhắc vào mục này |
| 2026-11-21 | "lỗi KBM bỏ qua đi, sản phẩm của tôi tập trung vào xây agent cho SA" | Đề xuất gửi danh sách lỗi code KBM cho team dev như một outcome | KBM chỉ là fixture để thử agent. Không đề xuất việc sửa/báo lỗi KBM; mọi đề xuất tập trung vào xây agent SA |
| 2026-11-21 | "Commit không phải việc của bạn" | Coi commit là một bước của việc và đề xuất commit | Không commit, push, hay đề xuất commit. User tự làm |
| 2026-11-21 | "không phải làm theo cái URD ở trong SA_AGENT chứ" | Đề xuất việc tiếp theo theo thứ tự bước ở R1-CHI-TIET §11, không bám URD | Lập kế hoạch và báo tiến độ theo URD/FR trong `architecture_ai_vi/urds/` (R1 = URD-01..07); R1-CHI-TIET chỉ là gợi ý thứ tự |
| 2026-11-22 | "trả lời bằng tiếng Việt" | Trả lời user bằng tiếng Anh | Mọi tin nhắn gửi user viết tiếng Việt; tên code, lệnh, ID giữ nguyên |
| 2026-11-22 | "những cái tôi bảo bạn là một phần của việc tạo ra các hình từ source code, phải nhớ" | Coi rule vẽ hình là sửa riêng cho KBM, không lưu lại | Rule về hình là rule của generator `views.ts`; ghi vào memory `view-generation-rules` và đọc lại trước khi sửa view |

---

## 3. Việc còn mở

- URD-08 [đề xuất], cần Model Steward chốt: nơi lưu `<store>/requirements/<set-id>.json`; luật tính `completeness`; cách đặt id `RI-`/`CQ-`; heuristic phân loại và trích NFR (từ khoá tiếng Việt/Anh) trong `classify`/`extractNfr`.
- URD-09 [đề xuất], cần Model Steward chốt: nơi lưu `<store>/context/<id>.json`; heuristic khớp tên (ngưỡng điểm inferred ≥3, search_hit ≥1, danh sách từ dừng); field thêm `via`, `rerun_of`, `source.requirement_id`; luật `mandatory` cho requirement constraint (có "phải/bắt buộc/không được"); ADR proposed là constraint gợi ý; deprecated/retired/planned coi là không reusable; tên action audit `context.*`.
- URD-10 [đề xuất], cần Model Steward chốt: nơi lưu `<store>/design/<id>.json`; id `DW-NNN`, `OPT-NN`, `DRV-NNN`, `RC-<ws>-<opt>-R<rev>`; field `after`, `history`, `validation`, `candidate_id`, `scope_requirement_ids`, `feasibility_note`; rule `DES-*`; trọng số mặc định 7 tiêu chí và luật tính điểm/độ phủ; cách rút driver tự động.
- URD-11 [đề xuất], cần Model Steward chốt: nơi lưu `<store>/datamodel/<id>.json`; id `DM-NNN`, `REL-<ws>-NNN`, `PM-NNN`, `DMI-NNN`, `RC-<ws>-R<rev>`; field `owner_service`, `scope_requirement_ids`, `history`, `validation`, `candidate_id`; `ErdLayout` lưu trong workspace; issue kind `duplicate_entity`; `DataModelStatus` và lệnh `start-review` tách riêng; luật seed entity reuse từ context; entity tối thiểu (pk `id`) cho concept chưa khớp.
- URD-12 [đề xuất], cần Model Steward chốt: nơi lưu `<store>/assessment/<id>.json`, `<store>/deliverables/<id>.json`, `<store>/assessment-criteria.json`; id `ASM-NNN`, `AF-NNN`, `AF-NNN-RN`, `DLV-NNN`, template `TPL-<KIND>-v1`; bộ criterion mặc định `ASM-*` (resilience chưa có tiêu chí nên luôn bị bỏ qua); `FindingStatus`, `DeliverableStatus`, cấu trúc section và `RegenerationWarning`; quyền dùng cho từng lệnh (run cần `change.propose`, review cần `change.review`, approve cần `baseline.approve`).
- URD-01: cần ADR cho quyền quản trị project (hiện dùng grant `project_owner`, baseline chưa có permission riêng) và chốt định dạng `<store>/project.json` [đề xuất].

| Việc | Ai | Chi tiết ở |
|---|---|---|
| Vẽ lại V01–V06 theo 3 skill MSB (lưu bộ mới, không ghi đè) | Chờ user đồng ý | DEMO-KBM/06-views.md |
| Xem lại `02-sources-evidence.yaml` trước khi chia sẻ ra ngoài team (có đường dẫn local `/Users/apple/...` và tên endpoint nội bộ) | User | |
| SA chốt 6 assertion `needs_clarification` còn lại (AS-008, 009, 018, 022, 023, 027) và AS-011, AS-021 | SA | TOM-TAT §4.1 |
| Chốt chính thức ADR-011..025 (đã tạm duyệt 2026-11-21); ADR nào accepted thì chép vào `baseline/DECISION-LOG.md` và sửa spec liên quan | SA / Model Steward | ADR-DE-XUAT.md |
| Hướng 2 tiếp bước 3 và 5+ (bước 1, 2, 4 đã xong ở `engine/`) | Team | TOM-TAT §4.4–§4.5, engine/README |
| Render thử 9 view KBM để kiểm cú pháp Mermaid (cần cài `@mermaid-js/mermaid-cli`, chờ user duyệt) | User | engine/README |
| Model Steward chốt `ViewArtifact` [đề xuất] và quy ước bảng ánh xạ `%% @ref` | Model Steward | R1-IO/URD-05-IO.md |
| Model Steward chốt `ModelDiff` [đề xuất] (thêm `summary`), target `TopologyNode`, và cách hiểu `after` là bản đầy đủ khi update | Model Steward | R1-IO/URD-04-IO.md, engine/README |
| Model Steward chốt cho URD-07: `ROLE_PERMISSIONS`, danh sách view bắt buộc (mặc định V01–V06), định dạng v0.1 của migration, vị trí/định dạng store, `compensating_controls` là `string[]` | Model Steward | engine/README §Quản trị baseline |
| Model Steward chốt cho URD-06: `CandidatePackage`, `ProposalEdit`, `DiscoveryRequest`, `CandidateStatus`, vị trí `reviews/<id>.json`, tên action audit `review.*` và `evidence.open` | Model Steward | engine/README §Review workspace, R1-IO/URD-06-IO.md |
| Model Steward chốt cho URD-02: `SourceRevision`, `EvidenceStore`, vị trí `<store>/evidence.json`, cách chia fragment (section/json_path cấp 2/50 dòng CSV/câu SQL), mẫu che secret, tên action audit `source.*` | Model Steward | engine/README §Nguồn và evidence, R1-IO/URD-02-IO.md |
| Model Steward chốt cho URD-03: `DiscoveryRunStatus`, field thêm của `DiscoveryRun` (`candidate_id`, `stats`, `warnings`, `rejected_items`), vị trí `<store>/discovery/<id>.json` và `discovery/candidates/`, định dạng ID (`DR-NNNN`, `AS-`/`PMC-` sha12, `REL-` sha10, `DI-<run>-NNN`), heuristic image → DataStore, `depends_on` giữa service chỉ là assertion | Model Steward | engine/README §Discovery, R1-IO/URD-03-IO.md |
| Gửi evidence `confidential` tới LLM ngoài cần SA/bảo mật duyệt (mặc định `SA_LLM_MAX_CLASSIFICATION=internal`) | SA / Security | engine/.env.example |
| Model Steward chốt `TraceNode`/`TraceEdge`/`TraceResult` [đề xuất], tên action audit `trace.read`, id `BL-<version>` cho BaselineLink | Model Steward | engine/src/trace-ops.ts |
| `readFragment`/`listFragments`/`sa-source show` chỉ kiểm `source.read`, chưa so classification của nguồn với người đọc. Baseline (SECURITY §4–§7) chưa định nghĩa mức classification được đọc theo role. Cần chốt clearance theo role rồi mới thêm bộ lọc | SA / Security | engine/src/evidence-ops.ts |
| Chốt cách chiếu khi lọc view (FR-05.04) và field `key`/`status` thêm vào `ViewDiff` | Model Steward | R1-IO/URD-05-IO.md | Team | CHECKLIST-R1.md |
| Model Steward chốt type R2 [đề xuất]: `ReviewState`, `Origin`, `SourceRef`, `TraceLink`, ánh xạ permission R2, `DesignWorkspace`, `SolutionOption`/`OptionStatus`, `ConsistencyFinding` (rule `DES-*`), `DataModelWorkspace`, `LogicalEntity`/`LogicalRelation`, `ErdLayout`, `DataModelDiff`, `AssessmentCriterion`, `AssessmentFinding`, `Deliverable`; trọng số mặc định FR-10.08; định dạng deliverable (Markdown + Mermaid trước) | Model Steward | R2-IO/README §Điểm cần chốt |
| Danh tính trên giao diện review là header `X-Actor` (chọn vai khi chạy local), chưa có xác thực. Cần chốt cơ chế đăng nhập trước khi chạy ngoài máy cá nhân | Team | engine/src/review-server.ts |

---

## 4. Quy ước đã chốt (đừng làm khác)

- Không sửa repo KBM. Không in ra giá trị secret, host, đường dẫn SSH key; config chỉ ghi theo **tên key**.
- Không commit, push, hay đề xuất commit. Commit là việc của user.
- Trọng tâm sản phẩm là agent cho SA. KBM chỉ là dữ liệu thử (fixture); không làm việc sửa hay báo lỗi code KBM.
- Tên type, field, enum, rule ID giữ nguyên tiếng Anh, khớp `baseline/`.
- AI không bao giờ phê duyệt (ADR-005); validation chạy bằng `engine/` (`npm run validate`); số finding phải khớp báo cáo trong DEMO-KBM, lệch thì sửa một trong hai và ghi lý do.
- **Nhật ký:** ghi vào mục 2 mọi việc đã làm và mọi thay đổi (tạo, sửa, xoá, đổi tên file, commit) ngay khi xong, kèm file bị ảnh hưởng; cập nhật mục 1 và mục 3 nếu trạng thái thay đổi. Không ghi lỗi vận hành (push lỗi, lỗi mạng, xác thực). Mỗi lần user nhắc mình làm sai hoặc bảo làm lại thì ghi vào mục 2b.
- Sơ đồ MSB: theo skill `msb-architecture-diagrams` / `msb-integration-diagrams` / `msb-sequence-diagrams`; restyle thì lưu bộ mới `vN`.

## 5. Lưu ý kỹ thuật trên máy này

- zsh: glob phải đặt trong ngoặc kép.
- Thư mục làm việc có thể reset giữa các lệnh; dùng đường dẫn tuyệt đối.
- Chưa cài PyYAML. Node v22 + npm có sẵn; chưa có `gh` CLI.
- engine: ajv 8.20.0, yaml 2.9.1. Import `ajv/dist/2020.js` dưới NodeNext phải lấy `.default` (xem `engine/src/schema.ts`).
- Output lớn bị cắt ra file; đọc bằng `grep` hoặc `sed -n` theo khoảng dòng.
- Skill render dùng `/usr/bin/google-chrome` và đường dẫn Windows `…\AI_Platform\Mermaid\`; trên Mac phải đổi lúc chạy.
