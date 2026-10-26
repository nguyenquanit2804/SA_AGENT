# URD-04: Quản lý Architecture Model và relationship

> Tên gốc: Architecture Model & Relationship Management

## 1. Mục tiêu

Cung cấp khả năng quản lý Architecture Model có cấu trúc, nhất quán và kiểm tra được, làm nền tảng chung cho views, review, versioning và governance.

## 2. Tác nhân (Actors)

- Solution Architect
- Model Steward
- Architecture Approver
- AI Workflow
- Validation Engine

## 3. Yêu cầu chức năng (Functional Requirements)

| ID | Yêu cầu |
|---|---|
| FR-04.01 | Tạo, xem, cập nhật và quản lý 13 loại entity theo model schema đã phê duyệt. |
| FR-04.02 | Quản lý Relationship theo catalogue R01–R23, bao gồm source, target, type và attributes. |
| FR-04.03 | Hỗ trợ tìm kiếm, lọc, phân trang và truy cập entity theo ID, tên, type, domain hoặc trạng thái. |
| FR-04.04 | Hiển thị các quan hệ đi vào, đi ra và các entity liên quan. |
| FR-04.05 | Hỗ trợ thao tác create, update và delete qua các change operations có kiểm soát. |
| FR-04.06 | Quản lý các thuộc tính intrinsic của FlowStep như source, condition, wait_for, outcomes và branches. |
| FR-04.07 | Quản lý deployment metadata và DeploymentTopology theo schema. |
| FR-04.08 | Cung cấp validation theo lifecycle draft, review, approved. |
| FR-04.09 | Trả về Validation Findings có rule ID, severity, message và các entity/relationship bị ảnh hưởng. |
| FR-04.10 | Kiểm tra schema, enum, ID, dangling reference, endpoint type, cardinality và các quy tắc ngữ nghĩa đã định nghĩa. |
| FR-04.11 | Cho phép xem tác động dự kiến trước khi áp dụng một thay đổi. |
| FR-04.12 | Giữ liên kết đến discovery assertions và evidence thông qua change/discovery layer. |
| FR-04.13 | Hỗ trợ import/export theo schema version; phát hiện các trường hoặc cấu trúc không được hỗ trợ. |
| FR-04.14 | Hỗ trợ so sánh model giữa hai phiên bản hoặc giữa candidate và baseline. |

## 4. Quy tắc nghiệp vụ (Business Rules)

- Một entity có ID duy nhất trong phạm vi model theo quy định identity.
- Mọi relationship phải có endpoint tồn tại và đúng loại.
- Không lưu trùng cùng một quan hệ ngữ nghĩa trong canonical relationship collection.
- Không nhúng lại quan hệ giữa các entity thành những trường tham chiếu độc lập gây mâu thuẫn.
- Thuộc tính intrinsic của entity không được dùng để thay thế các relationship đã định nghĩa trong catalogue.
- Validation phải áp dụng đúng lifecycle profile.
- draft cho phép thiếu thông tin khám phá nhưng không cho phép cấu trúc sai, enum sai hoặc dangling reference.
- approved yêu cầu đạt các tiêu chuẩn completeness hoặc có exception được phê duyệt hợp lệ.
- Model đã approved không được sửa trực tiếp.

## 5. Tiêu chí nghiệm thu (Acceptance Criteria)

- Có thể quản lý đầy đủ 13 entity types và catalogue relationships.
- Validation trả về finding có thể xác định chính xác đối tượng bị lỗi.
- Các quy tắc cardinality và endpoint type được thực thi.
- Model có thể export/import theo schema version được hỗ trợ.
- Thay đổi model có thể được xem dưới dạng diff trước khi áp dụng.
- Việc chỉnh sửa candidate không làm thay đổi baseline đã approved.

## 6. Ngoài phạm vi (Out of Scope)

- Mô phỏng đầy đủ runtime behavior.
- Tự động thực thi deployment hoặc thay đổi cấu hình hạ tầng.
- Thay thế công cụ quản lý mã nguồn hoặc quản lý database vật lý.
