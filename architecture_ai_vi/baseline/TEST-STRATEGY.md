# Chiến lược kiểm thử (Test Strategy)

## 1. Mục đích

Bảo đảm nền tảng tạo ra các architecture model đúng cấu trúc, nhất quán về ngữ nghĩa, truy vết được về evidence, an toàn và quản trị được.

## 2. Các cấp độ kiểm thử

| Cấp độ | Phạm vi |
|---|---|
| Unit | Xử lý schema, quy tắc relationship, biến đổi model, sinh ID, logic diff |
| Contract | API contract, tương thích schema, ranh giới tích hợp |
| Integration | Database, object storage, identity provider, AI provider, pipeline ingest |
| End-to-end | Ingest nguồn → discovery → review → validation → phê duyệt → publish baseline |
| Security | Xác thực, phân quyền, cô lập dữ liệu, prompt injection, lộ secrets, audit |
| Performance | Nạp model, validation, so sánh, ingest, người dùng đồng thời, thông lượng AI workflow |
| Recovery | Khôi phục backup, workflow bị gián đoạn, retry, thay đổi đồng thời |
| User acceptance | Khả năng dùng của SA khi review, hiệu chỉnh, phê duyệt và sinh view |

## 3. Yêu cầu kiểm thử validation của model

Mỗi validation rule đang bật phải có:
- Một rule ID ổn định.
- Ít nhất một fixture hợp lệ (pass).
- Ít nhất một fixture không hợp lệ, sinh ra đúng finding mong đợi.
- Severity mong đợi theo từng lifecycle nếu áp dụng.
- Tham chiếu mong đợi đến entity hoặc relationship bị ảnh hưởng.
- Kiểm thử hồi quy (regression) cho các lỗi đã sửa trước đó.

Ví dụ:

```typescript
type ValidationTestCase = {
  id: string;
  rule_id: string;
  lifecycle: "draft" | "review" | "approved";
  input_fixture: string;
  expected_result: "pass" | "finding";
  expected_severity?: "error" | "warning" | "info";
};
```

## 4. Các kịch bản kiểm thử cốt lõi

### Schema và relationship
- Trường bắt buộc, giá trị enum và ID duy nhất được kiểm tra.
- Mọi tham chiếu đều resolve được và endpoint type của relationship đúng.
- Các quy tắc cardinality, ownership và tự tham chiếu hoạt động đúng đặc tả.
- Các lifecycle profile draft, review, approved sinh đúng finding.
- Thông tin còn thiếu không bị coi nhầm là fact đã chứng minh.

### Evidence và AI discovery
- Mỗi assertion đề xuất tham chiếu evidence hợp lệ khi bắt buộc có evidence.
- Fact, inference, assumption và unknown luôn phân biệt được.
- Nguồn mâu thuẫn được đưa ra xem xét, không bị âm thầm hợp nhất.
- Output AI không có căn cứ bị từ chối hoặc chuyển sang làm rõ.
- Chỉ thị độc hại nằm trong source artifact không vượt qua được các kiểm soát của nền tảng.

### Quản lý thay đổi
- Diff thể hiện đúng các thao tác create, update, delete.
- Proposal bị từ chối không làm thay đổi canonical model.
- Người không có quyền không thể phê duyệt hoặc publish baseline.
- Thay đổi đồng thời được phát hiện và reconcile tường minh.
- Rollback tạo version mới chứ không sửa lịch sử.

### View
- View được sinh tham chiếu đến các phần tử model hợp lệ.
- Việc sinh view không làm thay đổi ngữ nghĩa model.
- Các phần tử không hỗ trợ hoặc chưa resolve được đều được báo cáo.
- View chỉnh sửa thủ công có thể được kiểm tra drift.

### Deployment topology
- Tham chiếu topology resolve được.
- Quan hệ parent không tạo chu trình.
- Connection có endpoint hợp lệ.
- Deployment target tham chiếu đến topology node đang tồn tại.

## 5. Dữ liệu và môi trường kiểm thử

- Duy trì các fixture tổng hợp (synthetic) bao phủ model hợp lệ, không hợp lệ, chưa đầy đủ và mâu thuẫn.
- Không đưa secrets production hoặc nội dung nguồn nhạy cảm vào fixture.
- Unit test phải deterministic và không phụ thuộc AI service đang chạy thật.
- Dùng integration test có kiểm soát cho các provider bên ngoài.
- Tách cấu hình development, test, staging và production.

## 6. Các cổng CI/CD

Một release candidate phải vượt qua:
1. Kiểm tra schema và migration.
2. Unit test và contract test.
3. Bộ regression cho validation rule.
4. Kiểm tra bảo mật và dependency.
5. Integration test và end-to-end test liên quan.
6. Kiểm tra hiệu năng theo NFR đã thống nhất.
7. Kiểm tra tài liệu và tương thích version.

Lỗi bảo mật nghiêm trọng, lỗi toàn vẹn dữ liệu hoặc thay đổi baseline trái phép sẽ chặn release.

## 7. Báo cáo kiểm thử

Mỗi lần chạy test ghi nhận:
- Version build và version schema.
- Bộ test và môi trường.
- Số lượng pass/fail và chi tiết lỗi.
- Số đo hiệu năng nếu liên quan.
- Các exception đã biết và quyết định release.
