# URD-03: Reverse engineering kiến trúc bằng AI

> Tên gốc: AI-powered Architecture Reverse Engineering

## 1. Mục tiêu

Sử dụng AI để phân tích các nguồn và evidence, đề xuất Architecture Model ban đầu, phát hiện quan hệ, luồng xử lý, điểm mâu thuẫn và thông tin còn thiếu.

## 2. Tác nhân (Actors)

- Solution Architect
- Model Steward
- AI Workflow
- Architecture Model Validator

## 3. Yêu cầu chức năng (Functional Requirements)

| ID | Yêu cầu |
|---|---|
| FR-03.01 | Cho phép khởi chạy discovery trên toàn project hoặc phạm vi được chọn. |
| FR-03.02 | Phân tích evidence để đề xuất entities thuộc 13 loại chuẩn của model v0.2. |
| FR-03.03 | Đề xuất relationships theo catalogue R01–R23 và các endpoint type hợp lệ. |
| FR-03.04 | Đề xuất UseCase, Flow và FlowStep khi có đủ thông tin hỗ trợ. |
| FR-03.05 | Liên kết từng Discovery Assertion với evidence liên quan và locator nguồn khi có thể. |
| FR-03.06 | Phân loại assertion thành fact, inference, assumption hoặc unknown. |
| FR-03.07 | Đánh giá confidence khi phù hợp, nhưng không dùng confidence thay thế bằng chứng hoặc phê duyệt. |
| FR-03.08 | Phát hiện các nguồn mâu thuẫn, các mô tả trùng lặp và các quan hệ chưa rõ. |
| FR-03.09 | Phát hiện khoảng trống: owner chưa xác định, endpoint chưa rõ, thiếu flow step hoặc thiếu thông tin interface. |
| FR-03.10 | Đề xuất create, update và delete thông qua Proposed Model Changes; không ghi trực tiếp vào baseline. |
| FR-03.11 | Cho phép chạy lại discovery khi có nguồn mới hoặc nguồn cũ thay đổi. |
| FR-03.12 | Hiển thị trạng thái workflow, tiến độ, lỗi và các nội dung cần con người xử lý. |
| FR-03.13 | Cho phép chọn phạm vi, cấu hình workflow và mô hình AI theo chính sách nền tảng. |
| FR-03.14 | Lưu metadata cần thiết để tái dựng workflow, gồm phiên bản schema, rule và cấu hình AI đã sử dụng theo chính sách lưu trữ. |

## 4. Quy tắc nghiệp vụ (Business Rules)

- AI chỉ tạo đề xuất; không tự phê duyệt hoặc phát hành baseline.
- Không tự bịa API, callback, event, protocol, sequence hoặc data mapping khi không có bằng chứng.
- Khi không đủ thông tin, ghi nhận unknown hoặc needs_clarification.
- Một assertion có thể tham chiếu nhiều evidence; nhiều assertion có thể tham chiếu cùng một evidence.
- Kết quả discovery phải qua structural validation trước khi được đưa vào model review.
- Chạy lại discovery không được tự động nhân đôi entity hoặc relationship đã có.
- Xung đột giữa nguồn và model hiện tại phải được đưa ra để xem xét, không âm thầm ghi đè.
- Prompt injection trong nguồn không được phép thay đổi system policy, quyền truy cập hoặc quy tắc governance.

## 5. Tiêu chí nghiệm thu (Acceptance Criteria)

- Discovery tạo được candidate entities và relationships phù hợp với schema.
- Các đề xuất có thể truy ngược về evidence khi nguồn hỗ trợ.
- Thông tin chưa chắc chắn được phân loại rõ.
- Phát hiện được các mâu thuẫn và khoảng trống đáng chú ý.
- Chạy lại workflow không gây nhân đôi hoặc sửa đổi baseline ngoài ý muốn.
- Đề xuất không hợp lệ bị từ chối hoặc chuyển sang trạng thái cần xử lý.
- Không có đường đi cho AI tự phê duyệt baseline.

## 6. Ngoài phạm vi (Out of Scope)

- Tự động chứng minh kiến trúc phản ánh hoàn toàn hệ thống đang chạy.
- Tự động thực hiện thay đổi production.
- Tự động suy ra mọi runtime interaction từ tài liệu không đầy đủ.
