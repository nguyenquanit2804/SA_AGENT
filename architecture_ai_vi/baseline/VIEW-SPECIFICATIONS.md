# Đặc tả các Architecture View (Architecture View Specifications)

**Version:** 0.2  
**Trạng thái:** Bản nháp để triển khai

## 1. Mục đích

Định nghĩa các architecture view chuẩn như các phép chiếu (projection) tất định của canonical architecture model. Một view trình bày một phần ngữ nghĩa kiến trúc được chọn; nó không trở thành nguồn sự thật thứ hai cho ngữ nghĩa đó.

## 2. Các view chuẩn

| ID | View | Mục đích |
|---|---|---|
| V01 | Application View | Thể hiện actor, ranh giới system, application, component, backend service, cùng data store và external system liên quan. |
| V02 | Component Integration View | Thể hiện các tương tác quan trọng về kiến trúc giữa component và service trong một phạm vi xác định. |
| V03 | Service Capability View | Thể hiện service, các capability của chúng và nhóm service theo domain. |
| V04 | Deployment View | Thể hiện deployment topology, vị trí đặt ở production/DR, target, replica và version khi có. |
| V05 | Sequence View | Thể hiện tương tác và luồng điều khiển của một Use Case và Flow cụ thể. |
| V06 | Logical ERD | Thể hiện Data Entity logic, các attribute khóa, relationship và cardinality. |

## 3. Quy tắc projection

- Mỗi view có phạm vi, cách chọn entity, cách chọn relationship, quy ước layout và định dạng render tường minh.
- Projection và sinh diagram phải tất định với cùng input model, view specification và theme.
- View không được bịa relationship hoặc chi tiết implementation.
- Thông tin không hỗ trợ hoặc không có phải được bỏ qua hoặc đánh dấu rõ là unknown, tùy trường hợp.
- Sequence view thể hiện tương tác logic, không phải chữ ký method API, DTO hay HTTP status code.
- Logical ERD không được ngụ ý physical database schema hoặc ràng buộc implementation không có trong model.

## 4. Lifecycle của model và phần trình bày

1. Sinh view từ architecture model.
2. Cho phép SA tinh chỉnh phần trình bày của view.
3. Giữ lại các chỉnh sửa trình bày thủ công đã được duyệt ở những lần cập nhật sau.
4. Khi model thay đổi, cập nhật view hiện có thay vì sinh lại mù quáng đè lên chỉnh sửa thủ công.
5. Phát hiện và báo cáo bất nhất về ngữ nghĩa giữa view và model.
6. Yêu cầu phê duyệt tường minh cho các thay đổi ngữ nghĩa model được đề xuất.

Model là nguồn có thẩm quyền về ngữ nghĩa kiến trúc. Một file Mermaid đã tinh chỉnh là nguồn có thẩm quyền về phần trình bày của chính view đó, trong khuôn khổ chính sách đồng bộ đã phê duyệt.

## 5. Rendering

Engine phải hỗ trợ sinh mã nguồn Mermaid, kiểm tra cú pháp, render SVG/PNG, định danh phần tử ổn định và theme nhất quán.

Diff view phải phân biệt phần tử thêm, sửa, xóa và không đổi mà không lưu vĩnh viễn trạng thái thay đổi trên entity kiến trúc lõi.

## 6. Áp dụng cho pilot

Áp dụng các view liên quan cho hành trình chuyển tiền Mobile Banking — ePayment — Core Banking — NAPAS. Chỉ sinh view khi đã có evidence và phần tử model cần thiết.
