# URD-05: Sinh và đồng bộ architecture view

> Tên gốc: Architecture View Generation & Synchronization

## 1. Mục tiêu

Sinh các architecture views từ canonical model, bảo đảm view phản ánh đúng model và có thể xác định rõ phần nào được hỗ trợ, phần nào chưa thể biểu diễn.

## 2. Tác nhân (Actors)

- Solution Architect
- Model Steward
- AI Workflow
- View Generator

## 3. Yêu cầu chức năng (Functional Requirements)

| ID | Yêu cầu |
|---|---|
| FR-05.01 | Sinh views từ model theo các View Specifications được cấu hình. |
| FR-05.02 | Hỗ trợ tối thiểu các view: System Context, Application/Component, Service Interaction, Data, Business Flow và Deployment Topology. |
| FR-05.03 | Cho phép chọn phạm vi, entity types, relationship types và mức độ chi tiết của view. |
| FR-05.04 | Cung cấp bộ lọc theo domain, system, application, flow và trạng thái model. |
| FR-05.05 | Hỗ trợ xuất view sang định dạng được triển khai hỗ trợ, ví dụ SVG, PNG hoặc Mermaid. |
| FR-05.06 | Giữ tham chiếu đến entity và relationship ID trong view specification hoặc generated artifact metadata. |
| FR-05.07 | Cho phép tái sinh view khi model thay đổi. |
| FR-05.08 | Phát hiện view bị lỗi thời so với model version đã dùng để sinh view. |
| FR-05.09 | Phân biệt view sinh tự động với view được chỉnh sửa thủ công. |
| FR-05.10 | Cảnh báo khi một view không thể biểu diễn đầy đủ cấu trúc hoặc ngữ nghĩa của model. |
| FR-05.11 | Hiển thị trạng thái đồng bộ: synchronized, outdated, needs-review, generation-failed. |
| FR-05.12 | Hỗ trợ so sánh view được sinh từ hai model versions khi có nhu cầu. |

## 4. Quy tắc nghiệp vụ (Business Rules)

- Canonical model là nguồn sự thật cho các view được sinh tự động.
- View generation không được thay đổi model.
- View phải ghi nhận model version hoặc fingerprint đầu vào để xác định nguồn sinh.
- Không được âm thầm bỏ qua các entity hoặc relationship quan trọng do giới hạn biểu diễn.
- Chỉnh sửa thủ công không được tự động ghi ngược vào model nếu chưa có workflow chuyển đổi và review rõ ràng.
- Nếu có chuyển đổi từ view thành model changes, kết quả phải được xem là proposal và phải qua validation/review.
- Một view lỗi thời không được hiển thị như thể đã đồng bộ.

## 5. Tiêu chí nghiệm thu (Acceptance Criteria)

- Các view được hỗ trợ sinh đúng theo specification.
- Người dùng có thể truy từ phần tử trong view đến entity/relationship tương ứng khi định dạng cho phép.
- View được đánh dấu outdated sau khi model đầu vào thay đổi.
- Tái sinh view không làm thay đổi canonical model.
- Các phần tử không thể biểu diễn được báo cáo rõ.
- Có thể tái tạo view từ cùng model version và cùng cấu hình theo quy tắc deterministic của generator.

## 6. Ngoài phạm vi (Out of Scope)

- Thay thế hoàn toàn công cụ vẽ diagram chuyên dụng.
- Tự động chuyển mọi chỉnh sửa trực quan thành model changes.
- Tối ưu trình bày mọi sơ đồ phức tạp mà không cần can thiệp của kiến trúc sư.
