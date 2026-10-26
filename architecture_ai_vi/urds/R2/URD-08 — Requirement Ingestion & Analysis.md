# URD-08: Tiếp nhận và phân tích requirement

> Tên gốc: Requirement Ingestion & Analysis

## 1. Mục tiêu

Tiếp nhận và phân tích requirements từ nhiều nguồn, chuyển đổi thành tập yêu cầu có cấu trúc, xác định dependency, constraint, NFR, ambiguity và traceability để làm đầu vào cho solution architecture design.

## 2. Tác nhân (Actors)

- Business Analyst
- Solution Architect
- Project Owner
- AI Workflow
- Requirement Reviewer

## 3. Yêu cầu chức năng (Functional Requirements)

| ID | Yêu cầu |
|---|---|
| FR-08.01 | Cho phép ingest requirements từ tài liệu, spreadsheet, backlog export, API và các nguồn được hỗ trợ. |
| FR-08.02 | Quản lý Requirement Set theo project, initiative, business domain và version. |
| FR-08.03 | Trích xuất requirements và metadata như ID nguồn, nội dung, owner, priority, status và source reference nếu có. |
| FR-08.04 | Phân loại requirement thành business, functional, non-functional, constraint, assumption hoặc other. |
| FR-08.05 | Dùng AI để phân rã requirement cấp cao thành các requirements nhỏ hơn mà không làm mất ý nghĩa nguồn. |
| FR-08.06 | Phát hiện requirements mơ hồ, thiếu thông tin, mâu thuẫn, trùng lặp hoặc khó kiểm chứng. |
| FR-08.07 | Trích xuất các NFR như performance, availability, security, scalability, recovery và interoperability khi có căn cứ. |
| FR-08.08 | Xác định quan hệ dependency, conflict, refinement và traceability giữa các requirements. |
| FR-08.09 | Đề xuất câu hỏi làm rõ cho Business Analyst hoặc stakeholder. |
| FR-08.10 | Cho phép người dùng hiệu chỉnh, chấp nhận, từ chối hoặc đánh dấu requirement cần làm rõ. |
| FR-08.11 | Liên kết requirement với evidence nguồn, use case, architecture element, design decision và validation criteria. |
| FR-08.12 | Theo dõi thay đổi requirement và xác định các design artifacts có thể bị ảnh hưởng. |
| FR-08.13 | Hỗ trợ truy vấn requirements theo loại, priority, domain, status và mức độ đầy đủ. |
| FR-08.14 | Xuất Requirement Catalogue và traceability matrix theo template được cấu hình. |

## 4. Quy tắc nghiệp vụ (Business Rules)

- Requirement gốc và requirement do AI phân rã phải phân biệt được.
- Mỗi requirement phải có ID ổn định trong phạm vi quản lý và có nguồn gốc rõ ràng khi được trích xuất từ nguồn.
- AI không được tự ý thay đổi ý nghĩa, mức độ bắt buộc hoặc priority của requirement gốc.
- Requirements mơ hồ hoặc mâu thuẫn phải được đánh dấu để xác minh.
- NFR không có giá trị định lượng trong nguồn không được tự động gán thành cam kết chính thức.
- Requirement được chấp nhận không đồng nghĩa với solution architecture đã được phê duyệt.
- Khi requirement thay đổi, hệ thống phải giữ lịch sử và hỗ trợ phân tích tác động.

## 5. Tiêu chí nghiệm thu (Acceptance Criteria)

- Người dùng có thể ingest và quản lý Requirement Set.
- Requirements được phân loại và truy ngược về nguồn.
- Hệ thống phát hiện được các vấn đề về ambiguity, conflict và duplication trong phạm vi hỗ trợ.
- Người dùng có thể hiệu chỉnh kết quả AI và ghi nhận quyết định.
- Có thể tạo traceability matrix từ requirements đến các architecture artifacts liên quan.
- Thay đổi requirement có thể được đối chiếu với phiên bản trước và dùng làm đầu vào cho impact analysis.

## 6. Ngoài phạm vi (Out of Scope)

- Thay thế hoàn toàn hệ thống quản lý requirements hoặc backlog hiện hữu.
- Tự động xác nhận yêu cầu nghiệp vụ với stakeholder.
- Tự động quyết định priority hoặc scope dự án thay cho người có thẩm quyền.
