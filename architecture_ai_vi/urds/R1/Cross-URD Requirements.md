# Yêu cầu xuyên URD của R1 (Cross-URD Requirements)

> Áp dụng chung cho mọi URD trong release R1.

Các yêu cầu sau áp dụng xuyên suốt cả bảy URD.

## 1. Bảo mật và kiểm soát truy cập

- Mọi thao tác đều phải được xác thực và kiểm tra quyền.
- Quyền truy cập phải tuân thủ project scope và data classification.
- AI workflow chỉ được truy cập nguồn và dữ liệu mà workflow được cấp phép.
- Audit phải bao gồm các thao tác nhạy cảm, quyết định và thay đổi baseline.

## 2. Truy vết (Traceability)

Hệ thống phải hỗ trợ chuỗi truy vết:

```text
Source Artifact → Evidence Fragment → Discovery Assertion → Proposed Model Change → Architecture Model Version → Review/Decision → Approved Baseline
```

- Không bắt buộc mọi entity phải xuất phát từ AI discovery; người dùng có thể tạo model thủ công, nhưng phải tuân thủ các quy tắc governance tương ứng.

## 3. Tách biệt các lifecycle

Phải phân biệt rõ:

- Project lifecycle.
- Source ingestion lifecycle.
- Discovery assertion status.
- Proposed change lifecycle.
- Architecture model lifecycle.
- Baseline approval lifecycle.
- View synchronization status.
- Không dùng một trường status chung để đại diện cho tất cả các lifecycle trên.

## 4. Definition of Done cho R1

Release 1 được xem là đạt yêu cầu khi có thể thực hiện trọn vẹn quy trình:

- Tạo project và khai báo phạm vi.
- Ingest nguồn kiến trúc và quản lý evidence.
- Chạy AI reverse engineering để tạo candidate model.
- Kiểm tra, hiệu chỉnh và validate entities, relationships và flows.
- Sinh các architecture views từ model.
- Review proposal, đối chiếu evidence và tạo ChangeSet.
- Approve và publish baseline theo đúng thẩm quyền.
- Truy vết được nguồn, quyết định và lịch sử phiên bản.
- Chứng minh bằng automated tests rằng baseline không bị thay đổi trái phép và các quy tắc validation hoạt động đúng.

Nguyên tắc nghiệm thu quan trọng nhất: R1 không chỉ cần tạo được sơ đồ kiến trúc đẹp; nền tảng phải tạo ra một Architecture Model có cấu trúc, có bằng chứng, có validation, có người chịu trách nhiệm và có baseline được quản trị.
