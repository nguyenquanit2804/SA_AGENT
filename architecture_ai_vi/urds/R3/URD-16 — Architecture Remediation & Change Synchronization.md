# URD-16: Remediation kiến trúc và đồng bộ thay đổi

> Tên gốc: Architecture Remediation & Change Synchronization

## 1. Mục tiêu

Hỗ trợ xử lý drift và conformance findings bằng cách đề xuất remediation, tạo các thay đổi kiến trúc có kiểm soát, đồng bộ approved changes giữa implementation và architecture baseline, đồng thời giữ đầy đủ traceability.

URD này quản lý đề xuất và điều phối thay đổi, không mặc nhiên thực thi thay đổi lên production.

## 2. Tác nhân (Actors)

- Solution Architect: Đánh giá phương án remediation và cập nhật kiến trúc.
- Implementation Team: Lập kế hoạch và thực hiện thay đổi implementation.
- Architecture Approver: Phê duyệt architecture changes theo governance.
- Change Manager/Release Manager: Điều phối thay đổi nếu có tích hợp quy trình.
- Finding Owner: Theo dõi việc xử lý finding.
- Remediation Workflow: Đề xuất phương án và quản lý trạng thái đồng bộ.

## 3. Yêu cầu chức năng (Functional Requirements)

| ID | Yêu cầu |
|---|---|
| FR-16.01 | Cho phép khởi tạo remediation từ một hoặc nhiều findings, drift records hoặc conformance findings. |
| FR-16.02 | Đề xuất một hoặc nhiều phương án xử lý, bao gồm đưa implementation về baseline, cập nhật baseline theo thay đổi hợp lệ hoặc yêu cầu điều tra thêm. |
| FR-16.03 | Mỗi phương án phải nêu phạm vi, rationale, dependencies, assumptions, risks và các findings dự kiến được xử lý. |
| FR-16.04 | Đánh giá tác động dự kiến lên các entities, relationships, flows, interfaces, data entities, systems và views liên quan. |
| FR-16.05 | Tạo Proposed Model Changes/ChangeSet cho các thay đổi architecture cần review, không ghi trực tiếp vào approved baseline. |
| FR-16.06 | Liên kết remediation plan với finding, owner, milestone, deadline và ticket/change record bên ngoài nếu có integration. |
| FR-16.07 | Hỗ trợ kiểm tra lại candidate model với standards, conformance rules và validation rules trước khi trình phê duyệt. |
| FR-16.08 | Hỗ trợ phê duyệt architecture changes qua governance workflow của nền tảng. |
| FR-16.09 | Hỗ trợ đồng bộ approved architecture changes với các deliverables và views phụ thuộc, đồng thời đánh dấu các view hoặc artifact lỗi thời. |
| FR-16.10 | So sánh implementation snapshot mới với baseline mới để đánh giá trạng thái remediation. |
| FR-16.11 | Hỗ trợ các trạng thái remediation: proposed, planned, approved, in-progress, pending-verification, completed, blocked, cancelled. |
| FR-16.12 | Phân biệt trạng thái remediation với trạng thái finding và trạng thái architecture baseline. |
| FR-16.13 | Cho phép cập nhật baseline theo implementation change đã được xác minh và phê duyệt; yêu cầu evidence và rationale phù hợp. |
| FR-16.14 | Phát hiện xung đột khi implementation, candidate model hoặc baseline thay đổi trong quá trình remediation. |
| FR-16.15 | Lưu audit trail cho phương án được chọn, người phê duyệt, các thay đổi đã áp dụng và kết quả verification. |
| FR-16.16 | Hỗ trợ báo cáo remediation effectiveness, thời gian xử lý, findings tái xuất hiện và các thay đổi chưa đồng bộ. |

## 4. Quy tắc nghiệp vụ (Business Rules)

- Remediation phải tham chiếu đến finding hoặc lý do thay đổi đã được ghi nhận.
- AI chỉ đề xuất phương án và tạo change proposals; không tự thực hiện thay đổi production hoặc tự phê duyệt baseline.
- Không mặc định mọi drift đều phải sửa implementation; trong một số trường hợp, baseline có thể cần được cập nhật sau khi thay đổi được xác minh và phê duyệt.
- Cập nhật baseline không được dùng để che giấu drift hoặc bỏ qua governance.
- Mọi baseline update phải tuân thủ URD-07, bao gồm validation, review, approval và versioning.
- Chỉ đánh dấu finding resolved hoặc closed sau khi đáp ứng closure policy; việc tạo remediation plan hoặc merge code không tự động chứng minh kiến trúc đã conform.
- Sau khi remediation, cần có implementation snapshot hoặc evidence phù hợp để xác minh kết quả trong phạm vi có thể kiểm chứng.
- Nếu verification chưa đủ bằng chứng, finding phải tiếp tục ở trạng thái chưa giải quyết hoặc cần xác minh.
- Thay đổi implementation phải tuân thủ quy trình CI/CD, release và change-management hiện hành của tổ chức.
- Khi có xung đột phiên bản, hệ thống phải yêu cầu reconcile thay vì âm thầm ghi đè.
- Việc đồng bộ view và deliverable không được tự động ghi ngược nội dung vào canonical model nếu không thông qua change workflow được định nghĩa.

## 5. Tiêu chí nghiệm thu (Acceptance Criteria)

- Có thể khởi tạo remediation từ finding và truy vết toàn bộ chuỗi xử lý.
- Hệ thống đề xuất được các phương án xử lý với rationale và tác động dự kiến.
- Architecture changes được tạo thành candidate changes và qua governance trước khi cập nhật baseline.
- Các views và deliverables liên quan được đánh dấu outdated hoặc đồng bộ lại theo quy trình.
- Có thể chạy discovery/conformance lại để kiểm chứng remediation.
- Finding chỉ được đóng khi đạt closure policy.
- Lịch sử baseline, implementation, remediation và quyết định vẫn được giữ đầy đủ.
- Không có đường đi tự động từ AI proposal đến production change hoặc approved baseline mà bỏ qua các bước kiểm soát bắt buộc.

## 6. Ngoài phạm vi (Out of Scope)

- Tự động sửa source code, cấu hình hoặc production infrastructure như một chức năng mặc định.
- Thay thế CI/CD, ITSM, release management hoặc change-management platform.
- Tự động deploy hoặc rollback production.
- Tự động cập nhật baseline chỉ vì implementation đã thay đổi.
- Đảm bảo mọi remediation thành công nếu không có nguồn xác minh phù hợp.
