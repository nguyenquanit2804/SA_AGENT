# URD-07: Versioning, quyết định kiến trúc và quản trị baseline

> Tên gốc: Architecture Versioning, Decisions & Baseline Governance

## 1. Mục tiêu

Quản lý lịch sử model, ChangeSet, Architecture Decisions và quy trình phát hành baseline; bảo đảm mỗi baseline được phê duyệt đúng thẩm quyền, có thể truy vết và không bị thay đổi âm thầm.

## 2. Tác nhân (Actors)

- Solution Architect
- Architecture Approver
- Project Owner
- Model Steward
- Platform Admin
- AI Workflow

## 3. Yêu cầu chức năng (Functional Requirements)

| ID | Yêu cầu |
|---|---|
| FR-07.01 | Tạo và quản lý các model versions với version ID và metadata cần thiết. |
| FR-07.02 | Lưu baseline đã approved dưới dạng bất biến. |
| FR-07.03 | Tạo ChangeSet gồm các thao tác create, update, delete đối với entities và relationships. |
| FR-07.04 | So sánh hai model versions và hiển thị diff có ý nghĩa ngữ nghĩa. |
| FR-07.05 | Quản lý lifecycle của change: proposed, in_review, accepted, rejected, applied, superseded. |
| FR-07.06 | Quản lý Architecture Decisions với ID, context, decision, rationale, consequences, status và các quyết định liên quan. |
| FR-07.07 | Hỗ trợ gửi baseline để review và phê duyệt theo workflow được cấu hình. |
| FR-07.08 | Kiểm tra lifecycle, validation findings, mandatory approvals và exceptions trước khi publish baseline. |
| FR-07.09 | Ghi nhận người phê duyệt, thời điểm, quyết định, rationale và phiên bản được phê duyệt. |
| FR-07.10 | Phát hiện xung đột khi nhiều người cùng sửa một model hoặc cùng áp dụng change sets. |
| FR-07.11 | Hỗ trợ rollback về nội dung của một version trước bằng cách tạo version mới, không sửa lịch sử. |
| FR-07.12 | Hỗ trợ exception có phạm vi, lý do, người phê duyệt và thời hạn nếu chính sách yêu cầu. |
| FR-07.13 | Ghi audit log cho thay đổi, review, approval, publication và exception. |
| FR-07.14 | Hỗ trợ migration giữa các schema versions, bao gồm báo cáo lỗi hoặc tham chiếu chưa giải quyết được. |
| FR-07.15 | Liên kết baseline với project, model version, schema version, validation result và decision records tương ứng. |

## 4. Quy tắc nghiệp vụ (Business Rules)

- Baseline chỉ được publish bởi người có thẩm quyền.
- AI không có quyền tự phê duyệt hoặc publish baseline.
- Baseline đã approved là bất biến; mọi sửa đổi tạo version mới.
- Không publish khi còn lỗi validation bắt buộc, trừ trường hợp ngoại lệ được chính sách cho phép và phê duyệt đúng thẩm quyền.
- Mọi exception phải có rationale và phạm vi áp dụng rõ ràng.
- Quyền chấp nhận một proposal không mặc nhiên bao gồm quyền phê duyệt baseline.
- Khi có concurrency conflict, hệ thống phải yêu cầu reconcile thay vì âm thầm ghi đè.
- Rollback không xóa các phiên bản hoặc quyết định đã tồn tại.
- Schema migration phải được kiểm thử và ghi nhận các thay đổi có thể ảnh hưởng đến dữ liệu.
- Trạng thái approved của model và trạng thái project là hai khái niệm độc lập.

## 5. Tiêu chí nghiệm thu (Acceptance Criteria)

- Có thể tạo, xem và so sánh các model versions.
- Baseline đã publish không thể bị sửa trực tiếp.
- Chỉ người có quyền mới được approve và publish.
- Hệ thống chặn hoặc xử lý đúng các lỗi validation bắt buộc trước publication.
- Mọi quyết định và exception có thể truy vết.
- Xung đột khi cập nhật đồng thời được phát hiện.
- Rollback tạo version mới và giữ nguyên lịch sử.
- Migration báo cáo rõ các phần không thể chuyển đổi an toàn.

## 6. Ngoài phạm vi (Out of Scope)

- Thay thế toàn bộ enterprise change-management hoặc ITSM.
- Tự động triển khai cấu hình hạ tầng từ baseline.
- Tự động suy ra rằng implementation đang chạy đúng chỉ vì baseline đã được approved.
