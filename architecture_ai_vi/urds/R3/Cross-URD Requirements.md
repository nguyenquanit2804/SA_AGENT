# Yêu cầu xuyên URD của R3 (Cross-URD Requirements)

> Áp dụng chung cho mọi URD trong release R3.

## 1. Truy vết end-to-end

R3 phải hỗ trợ chuỗi truy vết:

```text
Approved Architecture Baseline → Implementation Discovery Snapshot → Conformance Assessment → Drift/Finding → Exception or Remediation → Verification → Updated Baseline / Resolved Finding
```

- Mỗi bước phải giữ các tham chiếu cần thiết để xác định nguồn, phiên bản, người chịu trách nhiệm và quyết định liên quan.

## 2. Tách biệt trách nhiệm (Separation of Concerns)

Phải phân biệt rõ các đối tượng sau:

- Approved Architecture Baseline: Kiến trúc được phê duyệt.
- Implementation Architecture Model: Kiến trúc khám phá từ implementation.
- Conformance Assessment: Kết quả kiểm tra theo rule set cụ thể.
- Drift Finding: Khác biệt hoặc sai lệch cần đánh giá.
- Exception/Waiver: Quyết định miễn trừ có phạm vi và thời hạn.
- Remediation Plan: Kế hoạch xử lý finding.
- Verification Result: Bằng chứng đánh giá lại sau xử lý.
- Không sử dụng một trường status chung để biểu diễn các lifecycle này.

## 3. Bảo mật, audit và quản trị

- Mọi connector phải tuân thủ quyền truy cập và data classification.
- Credentials và secrets không được hiển thị trong evidence hoặc AI prompts ngoài phạm vi được phép.
- Các thao tác assessment, triage, exception approval, baseline update và closure phải có audit trail.
- AI không được tự phê duyệt exception, remediation hoặc baseline.
- Quyền truy cập phải được áp dụng nhất quán cho baseline, implementation snapshots, findings và evidence.

## 4. Definition of Done cho R3

R3 được xem là đạt yêu cầu khi có thể thực hiện quy trình:

- Chọn baseline và phạm vi implementation cần khảo sát.
- Chạy implementation discovery và tạo snapshot có nguồn gốc rõ ràng.
- Chạy conformance assessment theo standards/rule sets có version.
- So sánh baseline với implementation để phát hiện và phân loại drift.
- Giao findings cho owner; xử lý exception theo đúng thẩm quyền nếu cần.
- Tạo remediation plan và ChangeSet nếu cần cập nhật architecture.
- Review, validate và approve baseline changes theo URD-07.
- Chạy lại discovery/assessment để xác minh kết quả remediation.
- Đóng finding theo closure policy và giữ đầy đủ lịch sử.
- Chứng minh bằng automated tests rằng thiếu bằng chứng không bị nhầm thành pass, exception không xóa finding và AI không thể vượt qua governance controls.

Nguyên tắc nghiệm thu quan trọng nhất: R3 không chỉ phát hiện sự khác biệt giữa sơ đồ và implementation; nền tảng phải giải thích được khác biệt dựa trên evidence, áp dụng đúng standards, quản lý finding/exception có trách nhiệm và xác minh được kết quả xử lý mà không làm mất tính toàn vẹn của architecture baseline.
