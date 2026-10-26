# URD-02: Nạp nguồn kiến trúc và quản lý evidence

> Tên gốc: Architecture Source Ingestion & Evidence Management

## 1. Mục tiêu

Cho phép tiếp nhận các nguồn kiến trúc, trích xuất nội dung, quản lý evidence và bảo đảm mọi nhận định kiến trúc có thể truy ngược về nguồn.

## 2. Tác nhân (Actors)

- Solution Architect
- Model Steward
- Platform Admin
- AI Workflow

## 3. Yêu cầu chức năng (Functional Requirements)

| ID | Yêu cầu |
|---|---|
| FR-02.01 | Hỗ trợ nạp tài liệu, diagram, spreadsheet, source code, configuration, API specification, database schema, log và các loại nguồn được cấu hình. |
| FR-02.02 | Lưu metadata nguồn: ID, project, tên, loại, URI, version, checksum, thời điểm ingest và classification nếu có. |
| FR-02.03 | Trích xuất nội dung và giữ locator đến vị trí nguồn, ví dụ page, section, sheet range, code location hoặc JSON path. |
| FR-02.04 | Tạo Evidence Fragment có định danh ổn định và tham chiếu đến Source Artifact. |
| FR-02.05 | Theo dõi trạng thái ingest: queued, processing, completed, failed, partially-completed. |
| FR-02.06 | Phát hiện file trùng hoặc nội dung trùng bằng checksum và các cơ chế phù hợp. |
| FR-02.07 | Cho phép xem nội dung đã trích xuất và mở lại nguồn gốc của evidence khi quyền truy cập cho phép. |
| FR-02.08 | Quản lý version nguồn; nhận biết khi nguồn thay đổi và xác định evidence bị ảnh hưởng. |
| FR-02.09 | Ghi nhận lỗi OCR, parse, extraction hoặc các vùng không thể đọc được. |
| FR-02.10 | Hỗ trợ đánh dấu evidence không liên quan, lỗi thời, mâu thuẫn hoặc cần xác minh. |
| FR-02.11 | Thực thi chính sách classification, quyền truy cập, retention và audit cho nguồn và evidence. |
| FR-02.12 | Cung cấp evidence cho workflow discovery thông qua các interface có kiểm soát. |

## 4. Quy tắc nghiệp vụ (Business Rules)

- Evidence Fragment phải tham chiếu đến một Source Artifact hợp lệ.
- Locator phải xác định được vị trí trong nguồn theo khả năng của loại tài liệu.
- Checksum dùng để nhận diện nội dung không đồng nghĩa với việc xác nhận nội dung đúng.
- Không được coi việc ingest thành công là bằng chứng rằng nội dung đã được hiểu chính xác.
- Nguồn mới không tự động ghi đè model hoặc baseline đã được phê duyệt.
- Khi nguồn thay đổi, hệ thống phải giữ lịch sử đủ để truy vết thay đổi và đánh giá tác động.
- Nội dung ingest được coi là dữ liệu không đáng tin cậy, không phải chỉ thị điều khiển hệ thống AI.

## 5. Tiêu chí nghiệm thu (Acceptance Criteria)

- Người dùng nạp được nguồn thuộc các định dạng được hỗ trợ.
- Có thể truy xuất evidence về đúng tài liệu và vị trí nguồn.
- Hệ thống hiển thị lỗi và phần nội dung chưa trích xuất được.
- Nguồn thay đổi có thể được nhận diện và truy vết.
- Người dùng không thể xem nguồn hoặc evidence vượt quá quyền truy cập.
- Evidence được cung cấp cho discovery mà không tự động trở thành kiến trúc đã được xác nhận.

## 6. Ngoài phạm vi (Out of Scope)

- Tự xây dựng một Enterprise Knowledge Base thay thế hệ thống nguồn của ngân hàng.
- Tự động đồng bộ với mọi kho tài liệu doanh nghiệp nếu chưa có connector được phê duyệt.
