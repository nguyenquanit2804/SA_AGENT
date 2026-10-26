# URD-13: Khám phá kiến trúc implementation

> Tên gốc: Implementation Architecture Discovery

## 1. Mục tiêu

Khám phá kiến trúc được triển khai thực tế từ các nguồn implementation, chẳng hạn source code, API specifications, configuration, infrastructure definitions, deployment manifests, database schemas và các nguồn runtime được cấp quyền.

Từ đó, hệ thống xây dựng Implementation Architecture Model để so sánh với Architecture Baseline đã được phê duyệt.

## 2. Tác nhân (Actors)

- Solution Architect: Xác định phạm vi discovery và kiểm tra kết quả.
- Application/Platform Architect: Xác minh cấu trúc ứng dụng, service và hạ tầng.
- Implementation Team: Cung cấp nguồn triển khai và làm rõ thông tin.
- Model Steward: Kiểm tra chất lượng model và evidence.
- Discovery Workflow: Phân tích nguồn và đề xuất implementation model.
- Platform Admin: Quản lý connector, credentials và quyền truy cập.

## 3. Yêu cầu chức năng (Functional Requirements)

| ID | Yêu cầu |
|---|---|
| FR-13.01 | Cho phép tạo Implementation Discovery Job theo project, system, application, service, environment hoặc phạm vi được cấu hình. |
| FR-13.02 | Hỗ trợ thu thập thông tin từ các nguồn được tích hợp và được cấp quyền, bao gồm source code, API specifications, configuration, IaC, deployment manifests, database schemas và runtime metadata. |
| FR-13.03 | Lưu metadata của mỗi lần discovery: nguồn, phạm vi, thời điểm, version/commit, environment, connector và trạng thái xử lý. |
| FR-13.04 | Phát hiện các implementation elements tương ứng với 13 entity types của canonical Architecture Model khi có đủ bằng chứng. |
| FR-13.05 | Phát hiện các relationships R01–R23 khi nguồn hỗ trợ, bao gồm dependency, service interaction, interface, data access và flow relationships. |
| FR-13.06 | Phân biệt cấu trúc khai báo trong source/configuration với cấu trúc đã được xác nhận đang triển khai hoặc đang chạy. |
| FR-13.07 | Tạo Implementation Architecture Model riêng, không ghi đè Architecture Baseline. |
| FR-13.08 | Liên kết các implementation findings với source artifacts, evidence fragments, locator và discovery assertions. |
| FR-13.09 | Phân loại kết quả thành fact, inference, assumption hoặc unknown; ghi confidence nếu phù hợp. |
| FR-13.10 | Nhận diện các phần không khám phá được, nguồn lỗi thời, quyền truy cập thiếu và các giới hạn của discovery. |
| FR-13.11 | Hỗ trợ discovery theo snapshot và chạy lại khi source, deployment hoặc configuration thay đổi. |
| FR-13.12 | So sánh các implementation snapshots để nhận diện thay đổi giữa các lần discovery. |
| FR-13.13 | Cho phép SA xác nhận, hiệu chỉnh, từ chối hoặc yêu cầu làm rõ kết quả discovery. |
| FR-13.14 | Hỗ trợ các connector được cấu hình để lấy dữ liệu từ repository, CI/CD, cloud/platform inventory hoặc runtime observability systems. |
| FR-13.15 | Cung cấp trạng thái discovery, lỗi, độ bao phủ nguồn và thời điểm cập nhật gần nhất. |

## 4. Quy tắc nghiệp vụ (Business Rules)

- Implementation Architecture Model và Approved Architecture Baseline là hai đối tượng riêng biệt.
- Không được coi source code hoặc configuration là bằng chứng chắc chắn rằng thành phần đó đang chạy trong production.
- Không được suy ra quan hệ runtime, protocol, callback, event, sequence hoặc data mapping nếu không có bằng chứng hỗ trợ.
- Discovery không truy cập nguồn vượt quá quyền của người dùng, project hoặc connector.
- Kết quả discovery phải ghi nhận phạm vi và thời điểm khảo sát; dữ liệu không mới không được hiển thị như trạng thái hiện tại.
- Việc không tìm thấy một thành phần không đồng nghĩa với việc thành phần đó không tồn tại.
- Các implementation elements chưa map được vào canonical model phải được giữ lại như discovery findings hoặc candidate elements, không bị loại bỏ âm thầm.
- AI chỉ tạo candidate và findings; mọi thay đổi vào canonical model phải qua change-management workflow.
- Thông tin nhạy cảm trong source code, configuration và credentials phải được xử lý theo chính sách security và data governance.

## 5. Tiêu chí nghiệm thu (Acceptance Criteria)

- Có thể chạy discovery trên phạm vi được chọn bằng các connector đã triển khai.
- Kết quả được lưu thành implementation snapshot riêng, có thời điểm và nguồn rõ ràng.
- Entity và relationship được phát hiện có thể truy ngược về evidence khi nguồn cho phép.
- Phân biệt được cấu trúc khai báo, cấu trúc được triển khai và trạng thái runtime đã xác nhận.
- Hệ thống thể hiện rõ các nguồn không truy cập được và giới hạn của discovery.
- Có thể so sánh hai implementation snapshots để xác định thay đổi.
- Discovery không làm thay đổi baseline hoặc tự động phê duyệt model changes.

## 6. Ngoài phạm vi (Out of Scope)

- Cam kết tự động khám phá mọi công nghệ, nền tảng hoặc runtime.
- Khẳng định trạng thái runtime liên tục nếu không có nguồn telemetry hoặc inventory tương ứng.
- Thay thế toàn bộ công cụ APM, CMDB, cloud inventory hoặc CI/CD.
- Tự động triển khai, sửa code hoặc thay đổi production.
