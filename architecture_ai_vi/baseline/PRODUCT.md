# Architecture AI Platform — Định nghĩa sản phẩm

**Phiên bản:** 0.2  
**Trạng thái:** Bản nháp để triển khai  
**Pilot:** Mobile Banking — Chuyển khoản liên ngân hàng NAPAS

## 1. Tầm nhìn sản phẩm

Xây dựng một nền tảng kiến trúc AI-native giúp Solution Architect (SA) khám phá, hiểu, thiết kế, kiểm tra, review và phát triển kiến trúc doanh nghiệp, dựa trên khả năng suy luận của AI, các architecture model máy đọc được và các công cụ kỹ thuật tất định (deterministic).

Nền tảng biến kiến thức kiến trúc rời rạc thành các tài sản kiến trúc có cấu trúc, truy vết được, quản lý phiên bản và tái sử dụng được, cho cả con người lẫn AI coding agent.

## 2. Vấn đề cần giải quyết

Kiến trúc doanh nghiệp nằm rải rác trong source code, sơ đồ, tài liệu, API specification, cấu hình và kiến thức cá nhân. Các artifact hiện có nhanh chóng lỗi thời, phụ thuộc kiến trúc khó nắm bắt, và coding agent thiếu context kiến trúc đáng tin cậy.

Viết tài liệu thủ công không theo kịp độ phức tạp của hệ thống và tốc độ giao hàng.

## 3. Người dùng mục tiêu

- **Chính:** Solution Architect.
- **Phụ:** Enterprise Architect, developer và AI coding agent.
- **Tương lai:** Đội demand và các bên liên quan đến quản trị kiến trúc.

## 4. Nguyên tắc sản phẩm

1. **AI-native, con người quản trị:** AI đề xuất và giải thích; người có thẩm quyền review và phê duyệt.
2. **Dựa trên evidence:** Phân biệt fact quan sát được, kiến trúc được suy luận và unknown. Giữ traceability về nguồn.
3. **Model-driven:** Một architecture model có cấu trúc biểu diễn ngữ nghĩa kiến trúc.
4. **Tất định theo thiết kế:** Validation, phân giải relationship, phân tích tác động, diff, projection và render sơ đồ dùng engine tất định khi có thể.
5. **Nhận biết phần trình bày:** View kiến trúc có thể được sinh và tinh chỉnh mà không âm thầm làm mất các chỉnh sửa thủ công đã được duyệt.
6. **Quản lý phiên bản:** Model, view, quyết định, rule và thay đổi đều truy vết và review được.
7. **Tương thích agent:** Hỗ trợ các coding agent phổ biến qua skill, workflow và công cụ CLI có tính di động, thay vì bắt buộc dùng một agent độc quyền.
8. **Áp dụng từng bước:** Khám phá và cải thiện kiến trúc hiện hữu trước khi yêu cầu các đội thiết kế lại cách viết tài liệu.

## 5. Kết quả sản phẩm

Nền tảng phải giúp SA:

- Reverse-engineer hệ thống hiện hữu thành một architecture baseline review được.
- Khám phá system, component, service, interface, dữ liệu, event và phụ thuộc.
- Review, sửa, phê duyệt, version hóa và duy trì architecture model.
- Sinh và đồng bộ architecture view từ model có cấu trúc.
- Thiết kế thay đổi, đánh giá tác động và cung cấp context đáng tin cậy cho coding agent.
- Tiến tới tự động kiểm tra conformance kiến trúc và phát hiện drift.

## 6. Thước đo thành công

Thành công được đo bằng:

- Thời gian cần để thiết lập một architecture baseline được phê duyệt.
- Độ chính xác và khả năng truy vết của các fact kiến trúc được trích xuất.
- Công sức SA cần để review và duy trì baseline.
- Tính đúng đắn và khả năng tái lập của validation và các view được sinh.
- Mức hữu ích của context kiến trúc cho phân tích tác động và coding agent.
- Mức độ áp dụng ở nhiều project mà không cần một AI agent độc quyền riêng.

Chỉ tiêu cụ thể và phương pháp đo sẽ được xác định trước khi nghiệm thu pilot.

## 7. Ranh giới sản phẩm

Nền tảng là một hệ thống kỹ thuật và phân tích kiến trúc. Nó không phải CMDB, không thay thế source code, không phải công cụ vẽ sơ đồ chung chung, cũng không phải hệ thống tự động thay đổi production.

Mọi thay đổi kiến trúc phải review được, truy vết được và tuân theo quy trình phê duyệt áp dụng.
