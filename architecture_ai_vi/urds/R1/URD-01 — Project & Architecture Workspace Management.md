# URD-01: Quản lý project và workspace kiến trúc

> Tên gốc: Project & Architecture Workspace Management

## 1. Mục tiêu

Cung cấp workspace tập trung để quản lý project kiến trúc, phạm vi khảo sát, thành viên tham gia và trạng thái thực hiện. Mọi tài liệu, evidence, model, review và baseline phải gắn với đúng project.

## 2. Tác nhân (Actors)

- Project Owner: Tạo project, quản lý phạm vi và thành viên trong quyền hạn được cấp.
- Solution Architect: Khảo sát, xây dựng và hiệu chỉnh kiến trúc.
- Architecture Approver: Phê duyệt baseline theo thẩm quyền.
- Model Steward: Quản lý chất lượng và tính nhất quán của model.
- Platform Admin: Quản trị cấu hình và quyền truy cập nền tảng.

## 3. Yêu cầu chức năng (Functional Requirements)

| ID | Yêu cầu |
|---|---|
| FR-01.01 | Cho phép tạo, xem, cập nhật và lưu trữ project theo quyền được cấp. |
| FR-01.02 | Quản lý thông tin project: ID, tên, mô tả, business domain, owner, mục tiêu và trạng thái. |
| FR-01.03 | Khai báo scope: systems, applications, business flows, môi trường và các giới hạn khảo sát. |
| FR-01.04 | Quản lý thành viên, vai trò và quyền truy cập theo project. |
| FR-01.05 | Cung cấp workspace tổng hợp trạng thái nguồn dữ liệu, discovery, model, validation, review và baseline. |
| FR-01.06 | Liên kết các artifacts, assertions, changes, views, decisions và model versions với project. |
| FR-01.07 | Hỗ trợ trạng thái project: active, on-hold, completed, archived. |
| FR-01.08 | Ghi audit log cho các thao tác quản trị quan trọng. |
| FR-01.09 | Cho phép tạo project từ template để tái sử dụng cấu hình và phạm vi mẫu. |

## 4. Quy tắc nghiệp vụ (Business Rules)

- Mỗi project có một ID duy nhất và một owner chịu trách nhiệm.
- Mọi tài nguyên thuộc project phải tuân theo quyền truy cập của project.
- Project hoàn thành hoặc lưu trữ không được làm mất lịch sử, evidence hay baseline.
- Không đồng nhất trạng thái project với lifecycle của Architecture Model.
- Việc thay đổi thành viên hoặc quyền không được tự động thay đổi trạng thái phê duyệt của model.

## 5. Tiêu chí nghiệm thu (Acceptance Criteria)

- Người có quyền có thể tạo project và khai báo scope.
- Người không có quyền không thể truy cập tài nguyên ngoài phạm vi được cấp.
- Workspace hiển thị được trạng thái tổng thể của project.
- Có thể truy vết các tài nguyên về project tương ứng.
- Các thao tác quản trị quan trọng được ghi nhận và truy xuất.

## 6. Ngoài phạm vi (Out of Scope)

- Quản lý portfolio kiến trúc toàn doanh nghiệp.
- Quản lý capacity, ngân sách và resource planning toàn tổ chức.
