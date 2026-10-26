# URD-06: Không gian review kiến trúc có AI hỗ trợ

> Tên gốc: AI-assisted Architecture Review Workspace

## 1. Mục tiêu

Cung cấp không gian review tập trung để Solution Architect kiểm tra, hiệu chỉnh và quyết định các đề xuất kiến trúc từ AI, dựa trên model, evidence, validation findings và diff.

## 2. Tác nhân (Actors)

- Solution Architect
- Model Steward
- Project Owner
- Architecture Approver
- AI Workflow

## 3. Yêu cầu chức năng (Functional Requirements)

| ID | Yêu cầu |
|---|---|
| FR-06.01 | Hiển thị candidate model cùng các entity, relationship và flow được đề xuất. |
| FR-06.02 | Hiển thị diff giữa candidate và model hiện tại: create, update, delete. |
| FR-06.03 | Cho phép mở evidence nguồn từ từng assertion hoặc proposed change. |
| FR-06.04 | Hiển thị assessment type, confidence nếu có, rationale và các nguồn mâu thuẫn. |
| FR-06.05 | Cho phép chấp nhận, từ chối hoặc yêu cầu làm rõ từng assertion/change. |
| FR-06.06 | Cho phép SA chỉnh sửa thuộc tính, relationship và flow step của candidate. |
| FR-06.07 | Chạy lại validation sau khi chỉnh sửa hoặc trước khi áp dụng change set. |
| FR-06.08 | Hỗ trợ review theo nhóm đối tượng: entities, relationships, data, flows, interfaces và topology. |
| FR-06.09 | Cho phép ghi comment, câu hỏi, rationale và quyết định review. |
| FR-06.10 | Hiển thị các finding chưa xử lý, xung đột và các mục cần xác minh. |
| FR-06.11 | Hỗ trợ tạo và quản lý ChangeSet từ các đề xuất được chọn. |
| FR-06.12 | Ghi nhận người thực hiện, thời điểm, hành động và lý do cho các quyết định quan trọng. |
| FR-06.13 | Cho phép chuyển candidate sang trạng thái sẵn sàng review hoặc yêu cầu discovery bổ sung. |
| FR-06.14 | Kiểm soát quyền review, chỉnh sửa, chấp nhận và phê duyệt theo vai trò. |

## 4. Quy tắc nghiệp vụ (Business Rules)

- Chấp nhận assertion không đồng nghĩa với phê duyệt baseline.
- Người review phải có quyền phù hợp với project và thao tác.
- Một change có thể được chấp nhận nhưng chưa được áp dụng nếu còn phụ thuộc hoặc chưa đạt điều kiện.
- Không được xóa dấu vết của proposal bị từ chối.
- Khi sửa đề xuất của AI, phải lưu được lịch sử thay đổi cần thiết để audit.
- Các finding chưa xử lý phải được hiển thị trước khi chuyển bước.
- Review workspace không được cho phép bỏ qua mandatory validation hoặc approval controls.

## 5. Tiêu chí nghiệm thu (Acceptance Criteria)

- SA có thể kiểm tra diff và truy về evidence của đề xuất.
- SA có thể chấp nhận, từ chối, yêu cầu làm rõ và hiệu chỉnh candidate.
- Validation được chạy lại khi candidate thay đổi theo quy tắc workflow.
- Quyết định review được ghi nhận với người thực hiện và thời điểm.
- Người không đủ quyền không thể thực hiện thao tác được bảo vệ.
- Không có thao tác review nào tự động phát hành baseline ngoài quy trình governance.

## 6. Ngoài phạm vi (Out of Scope)

- Thay thế hệ thống quản lý công việc doanh nghiệp.
- Tự động phê duyệt thay cho Architecture Approver.
- Thay thế quy trình phê duyệt chính thức của ngân hàng nếu quy trình đó thuộc hệ thống khác.
