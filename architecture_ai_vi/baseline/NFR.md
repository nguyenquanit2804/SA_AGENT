# Yêu cầu phi chức năng (Non-Functional Requirements - NFR)

## 1. Mục đích

Định nghĩa các thuộc tính chất lượng và yêu cầu vận hành của Architecture Operating Platform.

## 2. Chỉ tiêu ban đầu

Dưới đây là **chỉ tiêu ban đầu đề xuất** cho pilot, cần được xác nhận theo khối lượng công việc và hạ tầng thực tế.

| Lĩnh vực | Yêu cầu |
|---|---|
| Availability | Mục tiêu 99,5% availability hàng tháng cho các dịch vụ lõi của nền tảng, không tính thời gian bảo trì đã phê duyệt |
| Phản hồi tương tác | P95 ≤ 3 giây cho truy vấn model và điều hướng thông thường |
| Validation | P95 ≤ 5 giây cho model đến 5.000 entity và 20.000 relationship |
| Quy mô model | Mục tiêu ban đầu: 10.000 entity và 50.000 relationship mỗi architecture model |
| Concurrency | Hỗ trợ ít nhất 50 người dùng tương tác đồng thời trong pilot |
| Recovery Point Objective | Mục tiêu RPO ≤ 24 giờ |
| Recovery Time Objective | Mục tiêu RTO ≤ 8 giờ |
| Bảo mật | Thực thi authentication, phân quyền theo role, least privilege và auditability |
| Toàn vẹn dữ liệu | Không mất hoặc ghi đè âm thầm baseline đã phê duyệt |
| Truy vết | Mọi fact đã được chấp nhận phải giữ khả năng truy vết evidence khi áp dụng |
| Observability | Log, metric, trace tập trung, health check và cảnh báo có thể hành động |
| Khả năng bảo trì | Schema, rule, workflow, API và quy trình migration có version |

Các chỉ tiêu này chưa phải cam kết production cho đến khi hoàn tất load test, architecture review và phê duyệt nghiệp vụ.

## 3. Yêu cầu chất lượng theo chức năng

### Hiệu năng và khả năng mở rộng
- Tách thao tác tương tác khỏi workflow AI và ingestion chạy lâu.
- Chạy bất đồng bộ (asynchronous) các xử lý tốn tài nguyên khi phù hợp.
- Hỗ trợ phân trang và cập nhật model tăng dần (incremental).
- Đo latency, throughput, độ sâu hàng đợi và mức sử dụng tài nguyên.

### Độ tin cậy và khôi phục
- Dùng retry có giới hạn và backoff cho lỗi tạm thời.
- Các bước workflow có thể retry nên idempotent khi khả thi.
- Giữ trạng thái workflow và báo cáo lỗi một phần.
- Backup model baseline, metadata evidence, decision và audit record theo chính sách retention.
- Kiểm thử quy trình khôi phục.

### Bảo mật và quyền riêng tư
- Thực thi ranh giới truy cập theo project và least privilege.
- Bảo vệ source artifact, evidence, model, bản export và credential.
- Áp dụng chính sách truy cập, retention và export theo classification.
- Ghi thao tác nhạy cảm về bảo mật vào audit log chống giả mạo khi hỗ trợ.
- Ngăn AI workflow không được phép truy cập dữ liệu restricted.

### Toàn vẹn dữ liệu và quản trị
- Baseline đã phê duyệt là bất biến.
- Thay đổi baseline đã phê duyệt tạo version mới.
- Thực thi optimistic concurrency hoặc cơ chế phát hiện conflict tương đương.
- Giữ entity ID qua các cập nhật và migration tương thích.
- Yêu cầu phê duyệt tường minh cho exception đối với validation rule bắt buộc.

### Khả dụng và accessibility
- Phân biệt rõ fact, inference, assumption, unknown và conflict chưa giải quyết.
- Giải thích validation finding và liên kết đến phần tử model bị ảnh hưởng.
- Cung cấp diff dễ hiểu trước khi áp dụng thay đổi.
- Hỗ trợ điều hướng bằng bàn phím và các pattern giao diện accessible.

### Khả năng tương tác và di chuyển
- Dùng API có tài liệu và định dạng có cấu trúc chuẩn khi khả thi.
- Tránh gắn chặt core model với một AI provider, storage engine hay công cụ diagram.
- Hỗ trợ export và import có định danh schema version.
- Xử lý tường minh các phép chuyển đổi không hỗ trợ hoặc gây mất dữ liệu.

## 4. Đo lường và nghiệm thu

- NFR phải được kiểm chứng bằng automated test, load test, đánh giá bảo mật và diễn tập vận hành tùy trường hợp.
- Báo cáo chỉ tiêu, kết quả đo, điều kiện test và trạng thái pass/fail.
- Xem lại chỉ tiêu trước khi triển khai production và sau khi khối lượng công việc thay đổi đáng kể.
