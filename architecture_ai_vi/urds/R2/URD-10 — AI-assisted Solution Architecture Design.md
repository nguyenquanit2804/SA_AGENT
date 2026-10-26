# URD-10: Thiết kế solution architecture có AI hỗ trợ

> Tên gốc: AI-assisted Solution Architecture Design

## 1. Mục tiêu

Hỗ trợ Solution Architect thiết kế solution architecture từ requirements, architecture context và các constraints; đề xuất các phương án thiết kế, đánh giá trade-offs và tạo candidate model để review, validation và governance.

## 2. Tác nhân (Actors)

- Solution Architect
- Enterprise Architect
- Security Architect
- Data Architect
- AI Workflow
- Architecture Approver

## 3. Yêu cầu chức năng (Functional Requirements)

| ID | Yêu cầu |
|---|---|
| FR-10.01 | Khởi tạo design workspace từ Requirement Set và Architecture Context Package. |
| FR-10.02 | Phân rã yêu cầu thành architecture concerns, design drivers, constraints và các câu hỏi cần quyết định. |
| FR-10.03 | Đề xuất một hoặc nhiều solution options phù hợp với requirements và context. |
| FR-10.04 | Với mỗi option, mô tả architecture components, systems, services, interfaces, data interactions và các quan hệ cần thiết khi có căn cứ. |
| FR-10.05 | Đề xuất các UseCases, Flows và FlowSteps để thể hiện hành vi cần thiết của solution. |
| FR-10.06 | Đề xuất reuse, extension hoặc creation của architecture elements; phân biệt asset hiện hữu với element mới. |
| FR-10.07 | Xác định assumptions, unresolved questions, dependencies và các constraints ảnh hưởng đến design. |
| FR-10.08 | Đánh giá các phương án theo các tiêu chí được cấu hình như functional fit, security, performance, availability, scalability, operability và cost. |
| FR-10.09 | Trình bày trade-offs, ưu điểm, hạn chế và rủi ro của từng phương án. |
| FR-10.10 | Hỗ trợ ghi nhận Architecture Decisions, rationale và alternatives đã xem xét. |
| FR-10.11 | Tạo candidate Architecture Model hoặc Proposed Model Changes phù hợp với schema hiện hành. |
| FR-10.12 | Sinh các architecture views để hỗ trợ trao đổi và review thiết kế. |
| FR-10.13 | Kiểm tra tính nhất quán với requirements, reusable assets, architecture standards và baseline liên quan. |
| FR-10.14 | Hỗ trợ SA sửa đổi thiết kế theo feedback và so sánh các phiên bản phương án. |
| FR-10.15 | Chạy validation và hiển thị các vi phạm, khoảng trống hoặc điểm chưa thể xác minh. |
| FR-10.16 | Cho phép chuyển phương án đã được review sang quy trình approval và baseline governance hiện hữu. |

## 4. Quy tắc nghiệp vụ (Business Rules)

- AI là trợ lý thiết kế, không phải chủ thể phê duyệt kiến trúc.
- Mỗi option phải phân biệt rõ reused elements, proposed elements, assumptions và unresolved items.
- Không được trình bày một option là khả thi đã được chứng minh nếu chưa có phân tích hoặc bằng chứng phù hợp.
- Điểm số đánh giá phải dựa trên criteria, weights và evidence hoặc rationale có thể xem xét; không được coi điểm số AI là sự thật khách quan.
- Các design decisions phải được lưu độc lập với prompt hoặc câu trả lời hội thoại.
- Candidate model phải tuân thủ schema, relationship catalogue và validation rules.
- Mọi thay đổi với baseline đã approved phải đi qua change management.
- AI không được tự động áp dụng design vào production hoặc phát hành baseline.
- Khi nhiều phương án đều hợp lệ, hệ thống phải hỗ trợ so sánh thay vì mặc định chỉ có một đáp án đúng.

## 5. Tiêu chí nghiệm thu (Acceptance Criteria)

- SA có thể tạo design workspace từ requirements và context đã chọn.
- Hệ thống đề xuất được solution options có cấu trúc và giải thích được.
- Các assumptions, constraints, trade-offs và unresolved questions được hiển thị.
- Candidate model tuân thủ schema hoặc chỉ rõ các lỗi cần xử lý.
- SA có thể chỉnh sửa, so sánh phương án và ghi nhận design decisions.
- Các architecture views được sinh từ candidate model.
- Không có thay đổi nào được ghi vào approved baseline nếu chưa qua quy trình được phép.

## 6. Ngoài phạm vi (Out of Scope)

- Tự động triển khai solution.
- Tự động tạo và chứng nhận toàn bộ mã nguồn production.
- Thay thế security review, performance testing hoặc các bước kiểm chứng kỹ thuật chuyên biệt.
