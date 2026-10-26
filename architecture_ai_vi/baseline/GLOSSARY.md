# Bảng thuật ngữ (Glossary)

> Giải thích chi tiết từng thuật ngữ (bản chất, dùng ở đâu, khác nghĩa theo ngữ cảnh) nằm trong file `../THUAT-NGU.md`.

## 1. Khái niệm kiến trúc

| Thuật ngữ | Định nghĩa |
|---|---|
| Architecture Model | Biểu diễn có cấu trúc của các entity kiến trúc và relationship giữa chúng |
| Architecture Entity | Một phần tử có kiểu trong model, ví dụ Application, Service hoặc DataStore |
| Relationship | Một liên kết có kiểu, có hướng giữa hai entity |
| Relationship Catalogue | Định nghĩa chuẩn của các loại relationship, endpoint hợp lệ, cardinality và ràng buộc |
| Architecture View | Một phép chiếu của canonical model cho một đối tượng hoặc mục đích cụ thể |
| Deployment Topology | Biểu diễn các node triển khai/hạ tầng và kết nối giữa chúng |
| Architecture Baseline | Một version đã phê duyệt, bất biến của architecture model |
| Architecture Drift | Khác biệt giữa baseline đã phê duyệt và trạng thái được khám phá hoặc đã triển khai |
| Architecture Conformance | Đánh giá kiến trúc theo các tiêu chuẩn, ràng buộc và yêu cầu đã phê duyệt |
| Architecture Exception | Một sai lệch được phê duyệt tường minh so với rule hoặc tiêu chuẩn |

## 2. Các entity lõi của model

| Entity | Định nghĩa |
|---|---|
| System | Ranh giới logic đại diện cho một hệ thống nội bộ hoặc bên ngoài |
| Application | Một ứng dụng phần mềm, ví dụ mobile app hoặc backend application |
| ApplicationComponent | Một component có thể triển khai hoặc logic bên trong application |
| Service | Một dịch vụ phần mềm cung cấp hành vi hoặc xử lý request |
| ServiceCapability | Một năng lực nghiệp vụ hoặc kỹ thuật do service cung cấp |
| Interface | Ranh giới tương tác hoặc contract được capability expose ra |
| Event | Một sự kiện có tên có thể được publish hoặc consume |
| DataEntity | Một khái niệm dữ liệu logic với các attribute xác định |
| DataStore | Một tài nguyên lưu trữ logic hoặc vật lý |
| Actor | Con người, application hoặc system tham gia một use case |
| UseCase | Một tương tác hướng mục tiêu hoặc kịch bản nghiệp vụ |
| Flow | Một chuỗi hoặc nhánh xử lý hiện thực hóa use case |
| FlowStep | Một bước riêng lẻ: action, invocation, condition, wait, event hoặc parallel trong flow |

## 3. Khám phá và evidence

| Thuật ngữ | Định nghĩa |
|---|---|
| Source Artifact | Tài liệu, diagram, source file, configuration, API specification hoặc nguồn khác đã được ingest |
| Evidence Fragment | Một phần truy vết được của source artifact, xác định bằng locator |
| Discovery Assertion | Một nhận định đề xuất về kiến trúc, suy ra từ evidence hoặc phân tích |
| Fact | Nhận định được evidence hỗ trợ trực tiếp và đầy đủ |
| Inference | Kết luận suy ra từ evidence nhưng nguồn không nói rõ |
| Assumption | Nhận định tạm thời dùng cho phân tích, cần xác nhận nếu quan trọng |
| Unknown | Thông tin không có, chưa giải quyết hoặc chưa đủ căn cứ |
| Confidence | Mức độ tin cậy vào assertion; không thay thế evidence hay phê duyệt |

## 4. Thay đổi và quản trị

| Thuật ngữ | Định nghĩa |
|---|---|
| Proposed Change | Một đề xuất create, update hoặc delete đối với architecture model |
| ChangeSet | Một nhóm thay đổi được review và áp dụng như một đơn vị logic |
| Validation Finding | Kết quả dạng máy đọc được chỉ ra vi phạm rule, cảnh báo hoặc thông tin |
| Lifecycle Profile | Kỳ vọng về validation và completeness cho model draft, review hoặc approved |
| Architecture Decision | Quyết định được ghi lại kèm rationale, các phương án và hệ quả |
| Model Version | Định danh version của một architecture model có cấu trúc |
| Schema Version | Version của hợp đồng cấu trúc định nghĩa định dạng model |
| Rule ID | Định danh ổn định của một validation rule |
| AI Workflow | Một chuỗi bước xử lý có AI hỗ trợ, được quản trị |
| Human Approval | Quyết định tường minh của người có thẩm quyền; AI chấp nhận không được coi là phê duyệt |

## 5. Quy tắc dùng thuật ngữ trên nền tảng

- **Entity** và **relationship** chỉ các phần tử của canonical model.
- **Evidence** hỗ trợ một discovery assertion; bản thân nó không phải phần tử model đã phê duyệt.
- **Chấp nhận assertion** và **phê duyệt baseline** là hai quyết định khác nhau.
- **Validation** kiểm tra các rule cấu trúc và ngữ nghĩa đã định nghĩa; nó không chứng minh model phản ánh hoàn hảo thực tế.
- **View** là biểu diễn của model, không phải nguồn sự thật kiến trúc độc lập.
- **Deployment metadata** mô tả deployment target trên entity lõi; **deployment topology** mô tả bối cảnh hạ tầng và kết nối.
- Dùng nhất quán tên entity chuẩn và relationship ID định nghĩa trong `MODEL-SPECIFICATION.md` trên API, code, tài liệu và UI.
