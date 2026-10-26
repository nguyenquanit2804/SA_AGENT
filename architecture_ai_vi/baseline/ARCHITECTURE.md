# Architecture AI Platform — Baseline kiến trúc

**Phiên bản:** 0.2  
**Trạng thái:** Bản nháp để triển khai

## 1. Phong cách kiến trúc

Nền tảng là một hệ thống kỹ thuật kiến trúc AI-native, xây dựng quanh một architecture model chuẩn, việc khám phá dựa trên evidence, xử lý tất định và các thay đổi do con người kiểm soát.

## 2. Các thành phần logic

1. **Source Ingestion:** Thu thập các repository, tài liệu, sơ đồ, API specification và artifact cấu hình được cấp phép.
2. **Evidence & Discovery:** Lưu evidence từ nguồn và tách biệt fact quan sát được với suy luận của AI.
3. **AI Reasoning:** Diễn giải evidence, đề xuất thành phần và relationship kiến trúc, giải thích điểm chưa chắc chắn và khuyến nghị thay đổi.
4. **Architecture Model:** Giữ ngữ nghĩa kiến trúc chuẩn, độc lập với khâu khám phá và khâu trình bày.
5. **Deterministic Engine:** Thực hiện validation schema, phân giải relationship, validation rule, diff, phân tích tác động, projection và render.
6. **Review & Governance:** Hỗ trợ SA review, phê duyệt, versioning, quản lý baseline và audit.
7. **Views & Context:** Cung cấp sơ đồ kiến trúc, context có cấu trúc và artifact cho con người và coding agent.

## 3. Luồng xử lý cốt lõi

Source Artifact → Evidence → AI Discovery → Proposed Model Change → Validation → SA Review → Phê duyệt → Architecture Baseline → View và Context.

AI không được âm thầm ghi đè baseline đã phê duyệt. Xử lý tất định phải cho kết quả tái lập được với cùng input, rule và cấu hình.

## 4. Tách biệt trách nhiệm

- Entity kiến trúc cốt lõi không chứa field riêng của khâu khám phá như evidence hay confidence.
- Metadata về evidence và suy luận thuộc tầng discovery/evidence.
- Thay đổi đề xuất tách biệt khỏi baseline đã phê duyệt cho đến khi được chấp nhận.
- Phần trình bày của view không được định nghĩa lại ngữ nghĩa kiến trúc.
- Suy luận của AI không được thay thế validation tất định hay các kiểm soát phê duyệt.

## 5. Bản giao ban đầu

Pilot đầu tiên bao phủ Mobile Banking, ePayment, Core Banking và NAPAS cho use case chuyển khoản liên ngân hàng NAPAS.

Bản implement đầu tiên nên có tính module, thân thiện với Git, test được, và dùng được qua CLI, skill và lệnh workflow. Database tập trung hoặc web UI không phải điều kiện tiên quyết, trừ khi có requirement đã xác thực biện minh.
