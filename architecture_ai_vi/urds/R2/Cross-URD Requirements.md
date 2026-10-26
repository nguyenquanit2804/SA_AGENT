# Yêu cầu xuyên URD của R2 (Cross-URD Requirements)

> Áp dụng chung cho mọi URD trong release R2.

## 1. Truy vết (Traceability)

R2 phải hỗ trợ chuỗi truy vết:

```text
Requirement → Architecture Context → Design Option → Architecture Model / Data Model → Assessment Finding → Decision → Deliverable
```

- Các liên kết phải được lưu dưới dạng dữ liệu có cấu trúc, không chỉ xuất hiện trong nội dung hội thoại AI.

## 2. Tái sử dụng năng lực của R1

R2 phải tái sử dụng các năng lực R1:

- Project và workspace management.
- Source ingestion và evidence management.
- Canonical Architecture Model và relationship catalogue.
- Model validation và lifecycle profiles.
- View generation và synchronization.
- AI-assisted review workspace.
- Versioning, decisions và baseline governance.
- R2 không tạo cơ chế phê duyệt riêng làm mâu thuẫn với R1.

## 3. Quản trị AI

- AI có thể phân tích, đề xuất, đánh giá và sinh nội dung.
- AI phải phân biệt dữ kiện, inference, assumption và unknown.
- AI-generated artifacts phải có khả năng truy vết đến đầu vào khi có thể.
- Các quyết định kiến trúc quan trọng cần người có thẩm quyền xác nhận.
- Không tự động cập nhật approved baseline hoặc thực hiện thay đổi production.

## 4. Definition of Done cho R2

R2 được xem là đạt yêu cầu khi có thể thực hiện quy trình:

- Ingest và phân tích requirements.
- Khám phá architecture context và reusable assets.
- Tạo nhiều solution options có rationale và trade-offs.
- Xây dựng candidate solution architecture và logical data model.
- Sinh architecture views và ERD từ model.
- Đánh giá design theo requirements, NFR và standards được cấu hình.
- Sinh bộ deliverables nhất quán với các model và requirement versions đầu vào.
- Review, chỉnh sửa, validate và đưa các thay đổi qua governance workflow.
- Truy vết được từ requirement đến design decision, model elements, assessment findings và deliverables.

Nguyên tắc nghiệm thu quan trọng nhất: R2 không chỉ sinh tài liệu kiến trúc bằng AI; nền tảng phải tạo ra một solution architecture có căn cứ từ requirements, có context, có phương án so sánh, có model cấu trúc, có assessment và có traceability xuyên suốt.
