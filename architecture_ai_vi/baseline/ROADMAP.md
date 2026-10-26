# Architecture AI Platform — Lộ trình sản phẩm

**Phiên bản:** 0.2  
**Trạng thái:** Bản nháp để triển khai

## 1. Chiến lược giao hàng

Giao giá trị từng bước, bắt đầu từ khám phá kiến trúc brownfield và một architecture baseline được phê duyệt. Kiểm chứng workflow end-to-end qua một use case ngân hàng thực tế trước khi mở rộng sang thiết kế kiến trúc, conformance và phân tích toàn doanh nghiệp.

Lộ trình xác định thứ tự năng lực, không phải cam kết implement từng URD theo đúng thứ tự.

## 2. Kế hoạch release

### R1 — Architecture Discovery & Baseline

**Mục tiêu:** Thiết lập một architecture baseline đáng tin cậy, review được, từ các hệ thống hiện hữu.

- URD-01: Project & Architecture Workspace Management
- URD-02: Architecture Source Ingestion & Evidence Management
- URD-03: AI-powered Architecture Reverse Engineering
- URD-04: Architecture Model & Relationship Management
- URD-05: Architecture View Generation & Synchronization
- URD-06: AI-assisted Architecture Review Workspace
- URD-07: Architecture Versioning, Decisions & Baseline Governance

**Kết quả khi kết thúc:** Có thể tạo một architecture baseline được SA phê duyệt từ evidence sẵn có; baseline đó được validate, trực quan hóa, version hóa và duy trì.

### R2 — Architecture Design & Intelligence

**Mục tiêu:** Hỗ trợ thiết kế và suy luận kiến trúc dựa trên context kiến trúc hiện có.

- URD-08: Requirement Ingestion & Analysis
- URD-09: Architecture Context & Capability Discovery
- URD-10: AI-assisted Solution Architecture Design
- URD-11: Architecture Data Modeling & ERD Design
- URD-12: Architecture Assessment & Deliverable Generation

### R3 — Architecture Conformance & Drift

**Mục tiêu:** So sánh evidence của implementation với kiến trúc và standard đã phê duyệt.

- URD-13: Implementation Architecture Discovery
- URD-14: Architecture Conformance & Standards Checking
- URD-15: Architecture Drift, Findings & Exception Management
- URD-16: Architecture Remediation & Change Synchronization

### R4 — Enterprise Architecture Intelligence & Governance

**Mục tiêu:** Cho phép phân tích kiến trúc xuyên hệ thống và ở cấp portfolio.

- URD-17: Enterprise Architecture Repository & Capability Catalog
- URD-18: Enterprise Architecture Impact & Portfolio Analysis
- URD-19: Architecture Governance, Standards & Metrics

### R5 — Architecture Operating Platform

**Mục tiêu:** Mở rộng workflow kiến trúc tới các vai trò trong tổ chức và AI agent.

- URD-20: AI-native Architecture Operating Workflows

Phạm vi của URD-20 sẽ được làm rõ trước khi implement và tách nhỏ nếu cần.

## 3. Pilot

**Pilot:** Mobile Banking — Chuyển khoản liên ngân hàng NAPAS.

**Hành trình nghiệp vụ:** Mobile Banking → ePayment → Core Banking → NAPAS.

Pilot sẽ kiểm chứng việc khám phá nguồn, reverse engineering dựa trên evidence, mô hình hóa kiến trúc, SA review, validation, sinh view và quản trị baseline xuyên suốt hành trình.

Mẫu tương tác thực tế, cấu trúc bên trong hệ thống và evidence sẵn có phải được khám phá, không được giả định.

## 4. Nguyên tắc giao hàng

- Hoàn thành một lát cắt dọc (vertical slice) end-to-end trước khi mở rộng chức năng.
- Ưu tiên R1 và pilot; không implement tất cả release trong lộ trình ngay từ đầu.
- Tái sử dụng các hợp đồng baseline, validation rule và test fixture giữa các URD.
- Chỉ tiến sang bước sau khi đạt tiêu chí nghiệm thu đo được.
- Hoãn các năng lực không cần thiết để chứng minh kết quả pilot.
