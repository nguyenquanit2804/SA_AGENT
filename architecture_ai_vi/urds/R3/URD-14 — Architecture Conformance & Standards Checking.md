# URD-14: Kiểm tra conformance và tiêu chuẩn kiến trúc

> Tên gốc: Architecture Conformance & Standards Checking

## 1. Mục tiêu

Đánh giá mức độ tuân thủ của implementation và candidate architecture so với approved baseline, architecture standards, design principles, technology constraints và các rule được cấu hình.

Kết quả phải chỉ rõ đối tượng được kiểm tra, rule áp dụng, bằng chứng, mức độ vi phạm và giới hạn của kết luận.

## 2. Tác nhân (Actors)

- Solution Architect: Khởi chạy assessment và xem xét kết quả.
- Architecture Governance: Quản lý standards, policies và rule sets.
- Model Steward: Đảm bảo tính đúng đắn của mapping và model.
- Security/Platform Reviewer: Cung cấp hoặc xác nhận các tiêu chí thuộc phạm vi chuyên môn.
- Conformance Engine: Thực thi các rule và tạo findings.
- Implementation Team: Làm rõ hoặc phản hồi findings.

## 3. Yêu cầu chức năng (Functional Requirements)

| ID | Yêu cầu |
|---|---|
| FR-14.01 | Cho phép tạo và quản lý Architecture Standards, rule sets, design principles và technology constraints có version. |
| FR-14.02 | Mỗi rule có ID ổn định, mô tả, phạm vi áp dụng, điều kiện kiểm tra, severity mặc định và trạng thái hiệu lực. |
| FR-14.03 | Hỗ trợ kiểm tra implementation model so với approved baseline và các rule được chọn. |
| FR-14.04 | Hỗ trợ kiểm tra candidate architecture trước khi trình phê duyệt. |
| FR-14.05 | Kiểm tra sự tồn tại, loại, quan hệ và thuộc tính của các architecture elements theo rule được cấu hình. |
| FR-14.06 | Kiểm tra các tiêu chuẩn về integration, data access, technology usage, deployment và security architecture khi có rule và dữ liệu phù hợp. |
| FR-14.07 | Kiểm tra các ràng buộc như technology allowlist/denylist, mandatory components, approved patterns và prohibited dependencies nếu được cấu hình. |
| FR-14.08 | Cho phép phân loại kết quả thành pass, fail, warning, not-applicable hoặc insufficient-evidence. |
| FR-14.09 | Tạo Conformance Finding với rule ID, severity, affected entities/relationships, evidence, rationale và thời điểm đánh giá. |
| FR-14.10 | Phân biệt kết quả do rule engine xác định trực tiếp với kết quả AI-assisted cần reviewer xác minh. |
| FR-14.11 | Hỗ trợ waiver hoặc exception được quản lý theo URD-15, không bỏ qua rule một cách âm thầm. |
| FR-14.12 | Cho phép chạy lại assessment theo model version, implementation snapshot, rule-set version hoặc phạm vi mới. |
| FR-14.13 | So sánh kết quả assessment giữa các lần chạy để nhận diện finding mới, đã giải quyết hoặc tái xuất hiện. |
| FR-14.14 | Cung cấp báo cáo theo project, system, application, domain, rule, severity và trạng thái xử lý. |
| FR-14.15 | Hỗ trợ rule dependencies và điều kiện prerequisite để tránh kết luận sai khi thiếu dữ liệu đầu vào. |

## 4. Quy tắc nghiệp vụ (Business Rules)

- Mỗi assessment phải ghi nhận model version hoặc implementation snapshot và rule-set version đã sử dụng.
- Không được đánh dấu pass chỉ vì không phát hiện vi phạm khi dữ liệu đầu vào chưa đủ.
- insufficient-evidence phải được phân biệt với pass và fail.
- Mỗi finding phải có khả năng truy ngược về rule và đối tượng bị ảnh hưởng.
- Severity và mức độ bắt buộc phải dựa trên rule hoặc policy đã được phê duyệt, không chỉ dựa vào đánh giá tự do của AI.
- Rule engine phải cho kết quả nhất quán với cùng input, rule version và cấu hình.
- Kết quả AI-assisted không được trình bày như một kiểm chứng kỹ thuật đã được xác nhận nếu chưa có cơ chế xác minh phù hợp.
- Một exception hợp lệ chỉ tác động trong phạm vi, thời hạn và điều kiện đã được phê duyệt.
- Kết quả conformance không thay thế penetration testing, performance testing, load testing hoặc các hoạt động kiểm chứng chuyên biệt.

## 5. Tiêu chí nghiệm thu (Acceptance Criteria)

- Có thể quản lý và version hóa standards, rule sets.
- Có thể chạy assessment trên baseline/candidate và implementation snapshot theo phạm vi được chọn.
- Findings xác định được rule, đối tượng, severity và evidence tương ứng.
- Hệ thống phân biệt rõ pass, fail và insufficient-evidence.
- Assessment có thể tái dựng từ các version đầu vào đã ghi nhận.
- Có thể so sánh kết quả giữa các lần assessment.
- Exception được áp dụng có kiểm soát, có dấu vết và không làm mất finding gốc.

## 6. Ngoài phạm vi (Out of Scope)

- Tự động chứng nhận toàn bộ tuân thủ pháp lý hoặc quy định của ngân hàng.
- Thay thế các security scanners, SAST/DAST, performance test hoặc kiểm thử chuyên dụng.
- Tự động kết luận hệ thống an toàn chỉ dựa trên architecture model.
- Tự động thay đổi implementation để làm cho assessment đạt pass.
