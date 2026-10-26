# URD-09: Khám phá bối cảnh kiến trúc và capability

> Tên gốc: Architecture Context & Capability Discovery

## 1. Mục tiêu

Khám phá bối cảnh kiến trúc liên quan đến một initiative, bao gồm business capabilities, hệ thống hiện hữu, services, dữ liệu, integrations, standards, reusable assets và các ràng buộc cần xem xét khi thiết kế solution.

## 2. Tác nhân (Actors)

- Solution Architect
- Enterprise Architect
- Domain Architect
- Model Steward
- AI Workflow

## 3. Yêu cầu chức năng (Functional Requirements)

| ID | Yêu cầu |
|---|---|
| FR-09.01 | Cho phép xác định design scope từ requirements, business domain, use cases và các hệ thống liên quan. |
| FR-09.02 | Tìm kiếm các architecture entities, relationships và views trong các project hoặc repository mà người dùng được phép truy cập. |
| FR-09.03 | Khám phá business capabilities, application capabilities, services, interfaces, data entities và integrations liên quan dựa trên dữ liệu đã có. |
| FR-09.04 | Xác định các hệ thống, services và architecture assets có thể tái sử dụng. |
| FR-09.05 | Phát hiện các vùng chức năng trùng lặp, dependency hiện hữu và các integration points liên quan. |
| FR-09.06 | Thu thập standards, technology constraints, security requirements và các architecture decisions có liên quan. |
| FR-09.07 | Xác định các khoảng trống trong repository: capability chưa được ánh xạ, dependency chưa rõ hoặc thông tin cần xác minh. |
| FR-09.08 | Xây dựng Architecture Context Package gồm các entities, relationships, evidence, decisions và constraints được chọn. |
| FR-09.09 | Hiển thị nguồn, model version, mức độ tin cậy và các hạn chế của kết quả discovery khi có thể. |
| FR-09.10 | Cho phép SA bổ sung, loại bỏ hoặc xác nhận các context items trước khi sử dụng trong design. |
| FR-09.11 | Xác định các architecture elements và project có khả năng chịu tác động của initiative. |
| FR-09.12 | Cho phép tái chạy discovery khi requirements hoặc architecture baseline liên quan thay đổi. |

## 4. Quy tắc nghiệp vụ (Business Rules)

- Chỉ sử dụng dữ liệu mà người dùng và workflow được phép truy cập.
- Không coi việc không tìm thấy một capability hoặc system trong repository là bằng chứng rằng nó không tồn tại.
- Phải phân biệt dữ liệu đã xác nhận với inference hoặc kết quả tìm kiếm chưa được xác minh.
- Reusable assets phải giữ nguyên định danh và nguồn gốc của repository khi được tham chiếu.
- Không tự động sao chép hoặc thay đổi kiến trúc của project khác.
- Context Package phải ghi nhận các phiên bản hoặc nguồn dữ liệu quan trọng để phục vụ traceability.
- Các standards và constraints bắt buộc phải được phân biệt với các gợi ý hoặc best practices.

## 5. Tiêu chí nghiệm thu (Acceptance Criteria)

- Từ một tập requirements, SA có thể khám phá context kiến trúc liên quan.
- Kết quả có thể truy về entities, views, evidence hoặc repository sources.
- Có thể xác định reusable assets và các dependency đáng chú ý.
- Các thông tin còn thiếu hoặc chưa xác minh được hiển thị rõ.
- Context Package có thể được lưu, xem lại và sử dụng trong URD-10.
- Workflow không làm thay đổi các baseline nguồn chỉ vì đã tham chiếu chúng.

## 6. Ngoài phạm vi (Out of Scope)

- Xây dựng đầy đủ Enterprise Architecture repository nếu chưa có trong phạm vi sản phẩm.
- Tự động xác nhận tính chính xác của mọi capability map từ dữ liệu không đầy đủ.
- Tự động thay đổi ownership hoặc thiết kế của hệ thống hiện hữu.
