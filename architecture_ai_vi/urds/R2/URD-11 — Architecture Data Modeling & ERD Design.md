# URD-11: Mô hình hóa dữ liệu kiến trúc và thiết kế ERD

> Tên gốc: Architecture Data Modeling & ERD Design

## 1. Mục tiêu

Hỗ trợ thiết kế và quản lý data model phục vụ solution architecture, từ phân tích data requirements đến logical entities, attributes, relationships và ERD; bảo đảm mô hình dữ liệu nhất quán với Architecture Model.

## 2. Tác nhân (Actors)

- Data Architect
- Solution Architect
- Data Engineer
- Model Steward
- AI Workflow

## 3. Yêu cầu chức năng (Functional Requirements)

| ID | Yêu cầu |
|---|---|
| FR-11.01 | Khởi tạo data modeling workspace từ requirements, business concepts và Architecture Context Package. |
| FR-11.02 | Khám phá các DataEntities và DataStores hiện hữu có thể tái sử dụng. |
| FR-11.03 | Đề xuất logical data entities và attributes dựa trên requirements và evidence. |
| FR-11.04 | Xác định các thuộc tính quan trọng, primary key, foreign key và các mối quan hệ giữa data entities khi có căn cứ. |
| FR-11.05 | Hỗ trợ mô tả cardinality và tên quan hệ giữa các DataEntities. |
| FR-11.06 | Phát hiện thuộc tính trùng tên, quan hệ thiếu thông tin, khóa chưa xác định và các vấn đề consistency có thể nhận diện. |
| FR-11.07 | Sinh ERD từ logical data model và cho phép lọc theo phạm vi, entity và relationship. |
| FR-11.08 | Cho phép SA/Data Architect chỉnh sửa entities, attributes, relationships và bố cục ERD. |
| FR-11.09 | Kiểm tra tính nhất quán giữa ERD và canonical Architecture Model. |
| FR-11.10 | Hỗ trợ phân biệt logical data model với physical database design. |
| FR-11.11 | Khi nằm trong scope được cấu hình, hỗ trợ đề xuất mapping từ logical entities sang DataStores hoặc cấu trúc vật lý. |
| FR-11.12 | Ghi nhận source, rationale, assumptions và các quyết định data modeling. |
| FR-11.13 | So sánh các phiên bản data model và xác định các entity, attribute hoặc relationship thay đổi. |
| FR-11.14 | Xuất data model và ERD sang định dạng được hỗ trợ. |
| FR-11.15 | Tạo candidate model changes để đưa các thay đổi đã review vào quy trình model governance. |

## 4. Quy tắc nghiệp vụ (Business Rules)

- DataEntity biểu diễn khái niệm dữ liệu logic; DataStore biểu diễn nơi lưu trữ dữ liệu.
- Relationship giữa hai DataEntities được lưu trong canonical relationship collection theo R23.
- Không nhúng thêm relationship logic vào entity attributes để tạo ra hai nguồn sự thật.
- Primary key và foreign key là metadata của attributes; quy tắc FK consistency phải được kiểm tra theo dữ liệu mô hình có sẵn.
- Không tự suy diễn physical column types, index, partition hoặc storage configuration khi chưa có yêu cầu hoặc căn cứ.
- ERD là một view của data model; chỉnh sửa ERD không được âm thầm thay đổi model.
- Nếu hỗ trợ chuyển đổi từ ERD thành model changes, các thay đổi phải qua validation và review.
- Các DataEntities hiện hữu được tái sử dụng phải giữ định danh của model nguồn khi tham chiếu cùng một entity.

## 5. Tiêu chí nghiệm thu (Acceptance Criteria)

- Có thể tạo logical data model từ requirements và context.
- ERD phản ánh đúng entities, attributes và relationships của model đã chọn.
- Hệ thống phát hiện được các lỗi consistency nằm trong phạm vi rule đã triển khai.
- Người dùng có thể chỉnh sửa và so sánh phiên bản data model.
- Logical model và physical design được phân biệt rõ.
- Các thay đổi được đưa vào governance workflow trước khi cập nhật baseline.

## 6. Ngoài phạm vi (Out of Scope)

- Thay thế hoàn toàn công cụ database design chuyên dụng.
- Tự động thực thi DDL hoặc thay đổi database production.
- Tự động bảo đảm data quality hoặc business semantics chỉ từ tên thuộc tính.
