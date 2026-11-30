# Requirement KBM — Knowledge Base Management (fixture R2)

Fixture cho URD-08..12. Định dạng: mỗi bullet `ID: [tag] nội dung`. Heading `##` là business domain.

## Quản lý tài liệu

- REQ-KBM-001: [functional] [priority: High] [owner: BA-01] Người dùng upload tài liệu PDF/DOCX tối đa 50MB và xem trạng thái xử lý.
- REQ-KBM-004: [functional] [priority: High] [owner: BA-01] Hệ thống phải lưu lịch sử phiên bản tài liệu khi người dùng upload bản mới.

## Tìm kiếm

- REQ-KBM-002: [non-functional] [priority: Medium] [owner: BA-02] Tìm kiếm trả kết quả nhanh.
- REQ-KBM-003: [non-functional] [priority: High] [owner: BA-02] Tìm kiếm p95 ≤ 2 giây với 100 người dùng đồng thời.

## Bảo mật

- REQ-KBM-005: [constraint] [priority: High] [owner: SEC-01] Hệ thống phải tuân thủ xác thực qua IAM nội bộ, không được dùng tài khoản cục bộ.
