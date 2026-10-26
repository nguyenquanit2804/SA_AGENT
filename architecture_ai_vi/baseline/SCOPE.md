# Architecture AI Platform — Phạm vi sản phẩm

**Phiên bản:** 0.2  
**Trạng thái:** Bản nháp để triển khai

## 1. Phạm vi của release đầu tiên

R1 tập trung vào khám phá kiến trúc hiện hữu, thiết lập một baseline đáng tin cậy, và cho phép SA kiểm soát việc duy trì.

### Trong phạm vi

- Quản lý project và architecture workspace.
- Nạp (ingest) source code, tài liệu kiến trúc, sơ đồ, API specification, file cấu hình và các evidence liên quan khác đang có.
- AI hỗ trợ trích xuất fact kiến trúc và suy luận các thành phần, relationship kiến trúc.
- Một architecture model có cấu trúc, máy đọc được, với schema, định nghĩa relationship và validation rule tường minh.
- Traceability của evidence, confidence, và sự phân biệt giữa fact, inference và unknown.
- SA review và chỉnh sửa các thay đổi kiến trúc được đề xuất.
- Validation, diff, versioning, phê duyệt và quản lý baseline.
- Sinh tất định và đồng bộ có kiểm soát các architecture view.
- Lệnh CLI, skill và workflow dùng được với các coding agent phổ biến.
- Truy xuất context kiến trúc cho các entity và phạm vi được hỗ trợ.

### Ngoài phạm vi của R1

- Kiểm kê kiến trúc toàn doanh nghiệp và phân tích portfolio.
- Khám phá runtime liên tục và giám sát production tự động.
- Quản lý toàn diện conformance và drift của implementation.
- Tự động hóa toàn bộ thiết kế kiến trúc greenfield.
- Tự động thay đổi ứng dụng hoặc production.
- Database tập trung hoặc web UI bắt buộc, trừ khi có requirement đã xác thực biện minh.
- Thay thế source repository, API catalog, CMDB hoặc các hệ thống nguồn (system of record) hiện có.

Các năng lực này có thể được đưa vào ở các release sau theo lộ trình.

## 2. Phạm vi pilot

**Use case:** Chuyển khoản liên ngân hàng NAPAS.

**Các hệ thống trong phạm vi:**
1. Mobile Banking
2. ePayment
3. Core Banking
4. NAPAS

Pilot bao phủ hành trình nghiệp vụ qua các hệ thống này, gồm application, component, service, capability, interface, event, dữ liệu, store, flow và thông tin deployment liên quan, khi có evidence hỗ trợ.

### Deliverable của pilot

- Danh mục evidence và traceability.
- Architecture model đề xuất, nêu rõ các điểm chưa chắc chắn.
- Architecture baseline đã được SA review và phê duyệt.
- Các architecture view phù hợp, gồm integration, sequence, deployment và logical data view khi evidence cho phép.
- Kết quả validation, finding từ review, và diff của model/view.
- Các artifact có version, phù hợp để lưu trong Git và cho coding agent sử dụng.
- Automated test chứng minh workflow end-to-end.

## 3. Ràng buộc phạm vi

- Tên các hệ thống xác định ranh giới pilot, không phải danh sách đầy đủ các entity phải mô hình hóa.
- Kiến trúc và mẫu tương tác thực tế phải được rút ra từ evidence sẵn có và xác nhận của SA.
- Thiếu quyền truy cập hoặc thiếu evidence phải được báo cáo rõ ràng.
- Không được bịa ra cấu trúc bên trong của hệ thống bên ngoài.
- Chỉ evidence được cấp phép mới được ingest và xử lý.
- Pilot không được xem là hoàn thành chỉ vì sinh được sơ đồ; baseline thu được phải review được, truy vết được và đã qua validation.

## 4. Tiêu chí mở rộng

Mở rộng ra ngoài R1 khi pilot chứng minh được khả năng khám phá đáng tin cậy, công sức review của SA ở mức chấp nhận được, việc duy trì model và view nhất quán, và validation có thể tái lập.
