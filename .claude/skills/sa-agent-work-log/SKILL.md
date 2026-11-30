---
name: sa-agent-work-log
description: Cách làm việc trong repo SA_AGENT (agent cho Solution Architect): đọc gì đầu phiên, quy ước đã chốt, lỗi user đã nhắc, rule sinh sơ đồ V01–V06 từ model, cách ghi nhật ký NHAT-KY-CONG-VIEC.md.
---

# Làm việc trong SA_AGENT

Bản cô đọng của `NHAT-KY-CONG-VIEC.md` (cập nhật 2026-11-22). Nhật ký vẫn là nguồn đầy đủ; skill này là phần phải nhớ.

## Đầu phiên

1. Đọc `NHAT-KY-CONG-VIEC.md` (mục 1 trạng thái, mục 2b lỗi đã nhắc, mục 3 việc còn mở).
2. Đọc `CHECKLIST-R1.md`, làm theo và tick từng mục khi xong.
3. Cần chi tiết hỏi đáp cũ thì đọc `architecture_ai_vi/TOM-TAT-PHIEN.md`.

## Quy ước đã chốt

- Trả lời user bằng tiếng Việt. Tên code, lệnh, ID giữ nguyên.
- Trọng tâm là xây agent cho SA. KBM chỉ là fixture để thử: không sửa repo KBM, không đề xuất sửa hay báo lỗi code KBM.
- Không commit, push, hay đề xuất commit. User tự làm.
- Lập kế hoạch và báo tiến độ theo URD/FR trong `architecture_ai_vi/urds/` (R1 = URD-01..07). `R1-CHI-TIET.md` §11 chỉ là gợi ý thứ tự.
- Tên type, field, enum, rule ID giữ tiếng Anh, khớp `baseline/`.
- AI không bao giờ phê duyệt (ADR-005). Validation chạy bằng `engine/` (`npm run validate`). Số finding phải khớp báo cáo trong DEMO-KBM; lệch thì sửa một bên và ghi lý do.
- Không in giá trị secret, host, đường dẫn SSH key. Config chỉ ghi theo tên key.
- `R1-CHI-TIET.md` §10 là mâu thuẫn chưa chốt: không tự quyết.
- ADR-011..025 đang `proposed`: không chép vào `baseline/DECISION-LOG.md`.
- Bị từ chối một tool call thì đổi cách và làm tiếp đến khi xong việc.
- Đọc đúng đường dẫn user chỉ trước khi tìm nơi khác.

## Sơ đồ

Style: theo skill `msb-architecture-diagrams`, `msb-integration-diagrams`, `msb-sequence-diagrams` (trong thư mục này). Restyle thì lưu bộ mới `vN`, không ghi đè.

Rule user đặt cho generator `engine/src/views.ts`. Đây là rule của generator, áp dụng cho mọi model, không riêng KBM. User đưa thêm rule về hình thì bổ sung vào đây.

**V01 Application View**
- Không vẽ cạnh giữa service, component, data store (R05, R09, R11). Các quan hệ đó thuộc V02 và V04.
- Chỉ có cạnh nét đứt từ Actor, suy ra từ use case (R15/R16, bước đầu flow). Có UI dùng entity đầu flow thì nối actor tới UI đó. Nhãn là tên các use case.
- Actor có `reference` tới entity đã có trong model thì không vẽ node riêng.
- Bố cục từ trên xuống: Người dùng (ngoài zone) → Frontend (Application + Component) → các cụm theo field `domain` → Data (DataStore), tất cả trong zone của System chứa.
- Cụm domain gom Service và System (trừ system chứa). Cụm có System category `security` (gateway) đứng riêng hàng trên cùng; các cụm còn lại 2 cụm một hàng.
- Trong cụm: xếp ngang, tối đa 3 phần tử một hàng; engine (System) một hàng, Service một hàng.
- Link dàn trang `~~~` phải vô hình. `linkStyle` chỉ trỏ vào cạnh thật (đếm index cả `~~~`, bỏ dòng `---` của header YAML).
- Giữ `flowchart` + `layout: elk`. Đã thử `block-beta` (2026-11-22): ô actor phình to, cụm tràn khung, mất nét đứt và màu MSB. Không dùng.

**V02 Integration ↔ V05 Sequence**
- Mỗi Flow có một V05 thì phải có một V02 cùng scope (`V02-<FlowID>`), vì sequence là chi tiết của integration. Generator đã làm (`flowParticipants` trong `views.ts`): V02-<Flow> gồm thành phần của step, service cung cấp capability (R18→R07), event (R19) và entity tham chiếu của actor; chỉ vẽ R05/R09/R13/R14 có hai đầu thuộc flow. Chưa chốt có giữ thêm một V02 tổng hay không (hiện vẫn giữ).

**Kiểm tra hình**: render trên review server (`npm run review -- serve`) và chụp màn hình, không chỉ đọc file `.mmd`.

## Ghi nhật ký

- Ngay khi xong mỗi việc: thêm một dòng cuối mục 2 của `NHAT-KY-CONG-VIEC.md` (việc, file tạo/sửa/xoá/đổi tên, ghi chú để không làm lại). Cập nhật mục 1 và mục 3 nếu trạng thái đổi.
- Mỗi lần user nhắc sai hoặc bảo làm lại: ghi vào mục 2b (ngày, user nhắc, sai ở đâu, làm khác từ nay), rồi thêm quy ước vào skill này nếu cần.
- Không ghi lỗi vận hành (push lỗi, mạng, xác thực).

## Trạng thái (2026-11-22)

- Engine (`engine/`): JSON Schema v0.2 + validator 61 rule; view generator V01–V06 + VIEW-001..005; URD-02, 03, 04, 06 (engine + web review), 07 đủ FR. 142 test pass, typecheck sạch.
- Còn lại cho R1: URD-01; FR-05.04, 05.12; Cross-URD (xem `CHECKLIST-R1.md`).
- Sơ đồ đang dở: V01 còn lệch sketch (cụm ≤ 3 phần tử xếp dọc, Document Processing dồn 5 ô một hàng, cạnh actor đè nhãn zone).
- Nhiều việc chờ Model Steward chốt type `[đề xuất]`: xem mục 3 nhật ký.

## Lưu ý kỹ thuật trên máy Mac này

- zsh: glob đặt trong ngoặc kép. Thư mục làm việc có thể reset giữa các lệnh: dùng đường dẫn tuyệt đối.
- Node v22 + npm; chưa có PyYAML, `gh`, mermaid-cli.
- ajv 8.20.0, yaml 2.9.1. Import `ajv/dist/2020.js` dưới NodeNext phải lấy `.default`.
- Review UI dùng mermaid 11.17.2 + `@mermaid-js/layout-elk` 0.2.3.
- Skill render MSB dùng `/usr/bin/google-chrome` và đường dẫn Windows `…\AI_Platform\Mermaid\`; trên Mac phải đổi khi chạy.
- Sửa schema thì sửa `engine/scripts/gen-schema.ts` rồi chạy lại, không sửa tay file JSON.
