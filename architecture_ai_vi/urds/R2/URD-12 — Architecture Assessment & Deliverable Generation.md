# URD-12: Đánh giá kiến trúc và sinh deliverable

> Tên gốc: Architecture Assessment & Deliverable Generation

## 1. Mục tiêu

Đánh giá solution architecture theo requirements, NFR, standards và design criteria; phát hiện các điểm thiếu hoặc không phù hợp; tạo bộ deliverables nhất quán từ candidate model hoặc baseline được chọn.

## 2. Tác nhân (Actors)

- Solution Architect
- Enterprise Architect
- Security Architect
- Data Architect
- Architecture Reviewer
- Architecture Approver

## 3. Yêu cầu chức năng (Functional Requirements)

| ID | Yêu cầu |
|---|---|
| FR-12.01 | Khởi chạy assessment trên candidate architecture hoặc một model version được chọn. |
| FR-12.02 | Kiểm tra traceability giữa requirements và các architecture elements hoặc design decisions liên quan. |
| FR-12.03 | Đánh giá functional coverage, NFR coverage, constraints và các design assumptions. |
| FR-12.04 | Kiểm tra tuân thủ các architecture standards và rules đã cấu hình. |
| FR-12.05 | Phát hiện các điểm thiếu, dependency chưa rõ, interface chưa xác định và các mâu thuẫn trong design. |
| FR-12.06 | Hỗ trợ các assessment dimensions như security, resilience, performance, scalability, operability, data và integration khi có rules hoặc checklist tương ứng. |
| FR-12.07 | Ghi nhận finding với rule ID hoặc assessment criterion, severity, rationale và đối tượng bị ảnh hưởng. |
| FR-12.08 | Đề xuất remediation options và liên kết finding với các model changes đề xuất. |
| FR-12.09 | Cho phép reviewer xác nhận, điều chỉnh, từ chối hoặc đánh dấu finding cần chuyên gia xác minh. |
| FR-12.10 | Sinh các deliverables theo template, bao gồm Solution Architecture Document, architecture diagrams, requirement traceability matrix, decision log và data model/ERD khi có. |
| FR-12.11 | Hỗ trợ tạo các phần mô tả scope, context, solution options, component responsibilities, interactions, data, deployment và NFR theo thông tin hiện có. |
| FR-12.12 | Liên kết deliverables với model version, requirements version, assessment results và decisions đầu vào. |
| FR-12.13 | Phát hiện deliverables lỗi thời khi các đầu vào liên quan thay đổi. |
| FR-12.14 | Hỗ trợ xuất tài liệu theo định dạng và template được triển khai hỗ trợ. |
| FR-12.15 | Phân biệt nội dung được sinh từ model/evidence với nội dung do người dùng bổ sung thủ công. |
| FR-12.16 | Cho phép chạy lại assessment hoặc tái sinh deliverables sau khi design được cập nhật. |

## 4. Quy tắc nghiệp vụ (Business Rules)

- Assessment phải dựa trên các criteria và rule được định nghĩa; không được tuyên bố tuân thủ toàn diện nếu chưa kiểm tra đủ phạm vi.
- Finding do AI đề xuất phải được phân biệt với finding đã được reviewer xác nhận.
- Mỗi finding phải chỉ rõ căn cứ, phạm vi ảnh hưởng và các giới hạn của kết quả khi có thể.
- Thiếu evidence không đồng nghĩa với vi phạm đã được chứng minh.
- Deliverables phải xác định rõ model version và requirements version dùng để sinh.
- Không được tự điền các thông tin kiến trúc quan trọng còn thiếu bằng nội dung bịa đặt.
- Các chỉnh sửa thủ công trong tài liệu không được tự động ghi ngược vào canonical model.
- Tái sinh tài liệu phải cảnh báo về nội dung thủ công có thể bị ảnh hưởng hoặc mất.
- Assessment report không thay thế các kiểm thử hoặc chứng nhận chuyên biệt như penetration test, load test hay compliance sign-off.
- Approval của deliverable phải tuân thủ governance được cấu hình cho loại tài liệu đó.

## 5. Tiêu chí nghiệm thu (Acceptance Criteria)

- Hệ thống chạy assessment trên model version được chọn.
- Các finding có thể truy về rule, requirement, model element hoặc evidence tương ứng khi có.
- Có thể phân biệt finding đã xác nhận và finding đang chờ review.
- Deliverables được sinh theo template và nhất quán với model version đầu vào.
- Khi model hoặc requirements thay đổi, tài liệu liên quan được đánh dấu cần đánh giá hoặc tái sinh.
- Nội dung không đủ bằng chứng được thể hiện rõ là unknown, assumption hoặc cần xác minh.
- Reviewer có thể hiệu chỉnh kết quả assessment và ghi nhận quyết định.

## 6. Ngoài phạm vi (Out of Scope)

- Tự động chứng nhận kiến trúc đạt mọi tiêu chuẩn pháp lý hoặc quy định của ngân hàng.
- Thay thế việc kiểm thử bảo mật, kiểm thử tải hoặc kiểm chứng implementation thực tế.
- Tự động phê duyệt deliverables thay cho người có thẩm quyền.
