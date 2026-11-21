# Nhật ký công việc (Claude làm trong repo SA_AGENT)

Mục đích: ghi lại từng việc đã làm, ở đâu, kết quả ra sao, để phiên sau không làm lại và không mất ngữ cảnh.

Cách dùng:
- Đầu phiên: đọc file này trước, rồi đến [architecture_ai_vi/TOM-TAT-PHIEN.md](architecture_ai_vi/TOM-TAT-PHIEN.md) nếu cần chi tiết hỏi đáp.
- Sau mỗi việc: thêm một dòng vào mục 2, cập nhật mục 3 (việc còn mở) và mục 4 (quy ước).
- Việc mới ghi ở cuối mục 2, theo thứ tự thời gian.

---

## 1. Trạng thái hiện tại (cập nhật 2026-11-21)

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
| Hướng 2 bước 1–2: JSON Schema v0.2 + validator TypeScript | [engine/](engine/) ([README](engine/README.md)) | Xong: 59/61 rule (thiếu VIEW-* cần view; MOD-ID-003 cần `--previous`), 21 test pass, khớp tay report KBM |

Git: nhánh `main`. Commit gần nhất `a27b1da` (engine), trước đó `daf1ec2`.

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

### 2b. Lần user nhắc sai hoặc bảo làm lại

Đọc mục này đầu phiên để không lặp lại lỗi cũ.

| Ngày | User nhắc | Mình đã sai ở đâu | Làm khác từ nay |
|---|---|---|---|
| 2026-11-21 | "đây 3 file trong này mà" (`a_skill/`) | Tìm file style sơ đồ sai chỗ | Đọc đúng đường dẫn user chỉ trước khi tìm nơi khác |
| 2026-11-21 | "làm cho đến khi hoàn tất chứ" | Dừng giữa chừng sau một tool call bị từ chối | Bị từ chối thì đổi cách và làm tiếp đến khi xong việc |
| 2026-11-21 | "nhớ nhé những gì đã làm, những thay đổi thì ghi vào đó" | Chưa ghi nhật ký đều sau mỗi việc | Ghi nhật ký ngay khi xong mỗi việc |
| 2026-11-21 | Nhật ký chỉ ghi việc làm và thay đổi, không ghi push lỗi | Ghi lỗi push và thêm một dòng chỉ để sửa trạng thái push | Không ghi lỗi vận hành (push, mạng, xác thực); ghi lần user nhắc vào mục này |

---

## 3. Việc còn mở

| Việc | Ai | Chi tiết ở |
|---|---|---|
| Vẽ lại V01–V06 theo 3 skill MSB (lưu bộ mới, không ghi đè) | Chờ user đồng ý | DEMO-KBM/06-views.md |
| Xem lại `02-sources-evidence.yaml` trước khi chia sẻ ra ngoài team (có đường dẫn local `/Users/apple/...` và tên endpoint nội bộ) | User | |
| SA chốt 6 assertion `needs_clarification` còn lại (AS-008, 009, 018, 022, 023, 027) và AS-011, AS-021 | SA | TOM-TAT §4.1 |
| Báo team dev các lỗi code KBM | SA | TOM-TAT §4.2, 07-findings mục A |
| Chốt chính thức ADR-011..025 (đã tạm duyệt 2026-11-21); ADR nào accepted thì chép vào `baseline/DECISION-LOG.md` và sửa spec liên quan | SA / Model Steward | ADR-DE-XUAT.md |
| Hướng 2 tiếp bước 3+ (bước 1–2 đã xong ở `engine/`); VIEW-001..005 cần input view | Team | TOM-TAT §4.4–§4.5, engine/README |

---

## 4. Quy ước đã chốt (đừng làm khác)

- Không sửa repo KBM. Không in ra giá trị secret, host, đường dẫn SSH key; config chỉ ghi theo **tên key**.
- Chỉ commit/push khi user yêu cầu. Commit kết thúc bằng `Co-Authored-By: Claude <noreply@anthropic.com>`.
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
