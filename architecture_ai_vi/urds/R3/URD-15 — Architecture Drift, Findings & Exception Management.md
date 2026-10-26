# URD-15: Quản lý drift, finding và exception kiến trúc

> Tên gốc: Architecture Drift, Findings & Exception Management

## 1. Mục tiêu

Phát hiện và quản lý các khác biệt giữa approved architecture baseline và implementation đã khám phá; theo dõi findings từ lúc phát hiện đến khi xử lý, chấp nhận rủi ro hoặc đóng finding.

Hệ thống phải phân biệt drift thực sự, thay đổi đã được phê duyệt nhưng baseline chưa đồng bộ, sai lệch do discovery không đầy đủ và khác biệt có chủ đích được miễn trừ hợp lệ.

## 2. Tác nhân (Actors)

- Solution Architect: Phân tích drift và đề xuất hướng xử lý.
- Architecture Governance: Quyết định mức độ nghiêm trọng và chấp thuận exception theo thẩm quyền.
- Finding Owner: Chịu trách nhiệm xử lý finding.
- Implementation Team: Điều tra và thực hiện remediation.
- Risk/Security Reviewer: Đánh giá các exception thuộc phạm vi rủi ro.
- Drift Detection Workflow: So sánh baseline, implementation snapshots và conformance findings.

## 3. Yêu cầu chức năng (Functional Requirements)

| ID | Yêu cầu |
|---|---|
| FR-15.01 | So sánh approved baseline với implementation snapshot theo các entity, relationship, thuộc tính và phạm vi được chọn. |
| FR-15.02 | Phát hiện các khác biệt như missing element, unexpected element, changed relationship, changed configuration hoặc thay đổi thuộc tính có ý nghĩa kiến trúc khi dữ liệu hỗ trợ. |
| FR-15.03 | Phân loại kết quả thành confirmed-drift, potential-drift, approved-change-pending-baseline-sync, discovery-gap hoặc not-drift. |
| FR-15.04 | Liên kết drift findings với evidence, implementation snapshot, baseline version và conformance rules liên quan. |
| FR-15.05 | Tạo Finding với ID, loại, severity, mô tả, affected scope, owner, trạng thái và thời điểm phát hiện. |
| FR-15.06 | Hỗ trợ lifecycle finding: new, triaged, in-progress, accepted-risk, resolved, closed, reopened. |
| FR-15.07 | Hỗ trợ phân công owner, deadline, priority, comment, action history và liên kết ticket bên ngoài nếu có integration. |
| FR-15.08 | Cho phép reviewer xác nhận, hạ mức độ, từ chối hoặc yêu cầu điều tra thêm một finding theo quyền được cấp. |
| FR-15.09 | Quản lý exception/waiver với phạm vi, rationale, risk assessment, approver, thời hạn, điều kiện và finding/rule liên quan. |
| FR-15.10 | Hỗ trợ exception có thời hạn và cảnh báo trước khi hết hạn; tái đánh giá khi điều kiện exception thay đổi. |
| FR-15.11 | Phân biệt trạng thái finding với trạng thái exception; việc phê duyệt exception không xóa finding hoặc evidence gốc. |
| FR-15.12 | Hỗ trợ tái phát hiện và liên kết finding mới với finding trước đó để tránh tạo trùng lặp không cần thiết. |
| FR-15.13 | Theo dõi lịch sử thay đổi, quyết định, reassignment, exception và remediation của mỗi finding. |
| FR-15.14 | Cung cấp dashboard về số lượng drift, severity, thời gian tồn tại, finding quá hạn, exception sắp hết hạn và xu hướng theo thời gian. |
| FR-15.15 | Hỗ trợ thông báo theo severity, owner, deadline và policy được cấu hình. |
| FR-15.16 | Cho phép đóng finding sau khi có bằng chứng xác minh hoặc theo quy trình closure được phê duyệt. |

## 4. Quy tắc nghiệp vụ (Business Rules)

- Một khác biệt giữa baseline và implementation không mặc nhiên là vi phạm; cần xem xét thay đổi đã được phê duyệt, phạm vi discovery và bằng chứng liên quan.
- Khi không đủ dữ liệu để xác nhận, phải dùng trạng thái phù hợp như potential-drift hoặc discovery-gap.
- Không tự động đóng finding chỉ vì finding không xuất hiện trong một snapshot mới; phải xác định snapshot đủ phạm vi và có khả năng kiểm chứng.
- Mỗi finding phải giữ liên kết đến baseline version và implementation snapshot làm căn cứ phát hiện.
- Exception phải có người phê duyệt đúng thẩm quyền, rationale, phạm vi và thời hạn theo policy.
- Exception hết hạn phải được đánh dấu cần xử lý hoặc đánh giá lại; không được tiếp tục miễn trừ một cách âm thầm.
- accepted-risk không đồng nghĩa với resolved.
- Finding đã đóng có thể được mở lại nếu drift tái xuất hiện hoặc bằng chứng mới cho thấy vấn đề chưa được xử lý.
- AI có thể đề xuất phân loại và severity nhưng không được tự phê duyệt exception.
- Mọi thao tác thay đổi trạng thái finding hoặc exception quan trọng phải được audit.

## 5. Tiêu chí nghiệm thu (Acceptance Criteria)

- Có thể phát hiện và phân loại khác biệt giữa baseline và implementation snapshot.
- Mỗi finding truy được về bằng chứng và version đầu vào.
- Người dùng có thể phân công, theo dõi và cập nhật lifecycle của finding.
- Exception được quản lý theo phạm vi, thẩm quyền và thời hạn.
- Exception không xóa finding hoặc làm mất lịch sử.
- Finding tái xuất hiện có thể được liên kết với lịch sử trước đó.
- Dashboard phản ánh đúng trạng thái, deadline và exception theo dữ liệu đã ghi nhận.
- Finding chỉ được đóng theo closure policy và có lịch sử quyết định rõ ràng.

## 6. Ngoài phạm vi (Out of Scope)

- Thay thế toàn bộ enterprise GRC, ITSM hoặc risk-management platform.
- Tự động đánh giá và chấp nhận rủi ro thay cho người có thẩm quyền.
- Tự động xử lý drift bằng cách sửa production.
- Khẳng định mức độ rủi ro thực tế chỉ dựa vào chênh lệch cấu trúc mà không có ngữ cảnh phù hợp.
