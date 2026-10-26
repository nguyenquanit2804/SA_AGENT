# Architecture AI Platform — Danh mục URD

**Phiên bản:** 0.2  
**Trạng thái:** Bản nháp để triển khai  
**Tổng số URD:** 20  
**Pilot ban đầu:** Mobile Banking — Chuyển khoản liên ngân hàng NAPAS

## 1. Mục đích

Danh mục này là nguồn chính thức liệt kê các User Requirements Document (URD). Mỗi URD định nghĩa requirement, tương tác người dùng, business rule, tiêu chí nghiệm thu, phụ thuộc và traceability cho một năng lực cụ thể.

Các tài liệu baseline định nghĩa các hợp đồng sản phẩm và kỹ thuật dùng chung. URD phải tuân thủ các hợp đồng này và không được tự định nghĩa lại chúng.

## 2. Danh mục URD

| ID | Release | Tên URD |
|---|---|---|
| URD-01 | R1 | Project & Architecture Workspace Management |
| URD-02 | R1 | Architecture Source Ingestion & Evidence Management |
| URD-03 | R1 | AI-powered Architecture Reverse Engineering |
| URD-04 | R1 | Architecture Model & Relationship Management |
| URD-05 | R1 | Architecture View Generation & Synchronization |
| URD-06 | R1 | AI-assisted Architecture Review Workspace |
| URD-07 | R1 | Architecture Versioning, Decisions & Baseline Governance |
| URD-08 | R2 | Requirement Ingestion & Analysis |
| URD-09 | R2 | Architecture Context & Capability Discovery |
| URD-10 | R2 | AI-assisted Solution Architecture Design |
| URD-11 | R2 | Architecture Data Modeling & ERD Design |
| URD-12 | R2 | Architecture Assessment & Deliverable Generation |
| URD-13 | R3 | Implementation Architecture Discovery |
| URD-14 | R3 | Architecture Conformance & Standards Checking |
| URD-15 | R3 | Architecture Drift, Findings & Exception Management |
| URD-16 | R3 | Architecture Remediation & Change Synchronization |
| URD-17 | R4 | Enterprise Architecture Repository & Capability Catalog |
| URD-18 | R4 | Enterprise Architecture Impact & Portfolio Analysis |
| URD-19 | R4 | Architecture Governance, Standards & Metrics |
| URD-20 | R5 | AI-native Architecture Operating Workflows |

## 3. Mục tiêu của từng release

- **R1 — Discovery & Baseline:** Reverse-engineer kiến trúc hiện hữu, cho phép SA review, validate model, sinh view và quản trị baseline đã phê duyệt.
- **R2 — Design & Intelligence:** Hỗ trợ phân tích requirement, thiết kế kiến trúc, mô hình hóa dữ liệu và đánh giá.
- **R3 — Conformance & Drift:** Khám phá kiến trúc implementation, phát hiện vi phạm và drift, hỗ trợ remediation.
- **R4 — Enterprise Intelligence:** Khám phá kiến trúc doanh nghiệp, phân tích tác động portfolio và quản trị.
- **R5 — Operating Platform:** Điều phối workflow kiến trúc giữa các vai trò trong tổ chức và AI agent.

## 4. Ưu tiên giao hàng ban đầu

R1 là mục tiêu implement đầu tiên. Pilot trải qua Mobile Banking, ePayment, Core Banking và NAPAS cho use case chuyển khoản liên ngân hàng NAPAS.

Bản giao end-to-end đầu tiên nên ưu tiên các năng lực cần để:

1. Thiết lập project workspace và ingest evidence sẵn có.
2. Đề xuất một architecture model có cấu trúc với evidence truy vết được.
3. Validate model theo schema, relationship và validation rule.
4. Cho phép SA review, sửa và phê duyệt.
5. Sinh và duy trì các architecture view.
6. Version hóa baseline đã phê duyệt và kiểm chứng workflow bằng automated test.

URD-01 đến URD-07 là tập năng lực của R1, nhưng việc implement có thể đi theo các vertical slice dựa trên phụ thuộc thay vì theo đúng số thứ tự URD.

## 5. Yêu cầu đối với URD

Mỗi URD phải gồm:

- Mục đích, phạm vi và các mục ngoài phạm vi.
- Actor, use case và workflow.
- Functional requirement với ID ổn định và mức ưu tiên.
- Business rule và tham chiếu tới validation rule.
- Input, output, chuyển trạng thái và xử lý lỗi.
- Yêu cầu về security, phân quyền, audit và xử lý dữ liệu khi áp dụng.
- Phụ thuộc vào URD khác và các hợp đồng baseline.
- Tiêu chí nghiệm thu và kịch bản test.
- Traceability tới kết quả sản phẩm và các tài liệu baseline liên quan.

## 6. Kiểm soát thay đổi

Thay đổi về phạm vi, phụ thuộc hoặc tiêu chí nghiệm thu của URD phải được quản lý phiên bản. Thay đổi ảnh hưởng tới các hợp đồng kiến trúc dùng chung, schema, relationship hoặc validation rule cũng phải cập nhật các tài liệu baseline liên quan và regression test.

Danh mục này theo dõi định danh URD, việc gán release và trạng thái. Requirement chi tiết nằm trong từng file URD tương ứng.
