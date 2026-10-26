# Quản lý phiên bản và thay đổi (Versioning and Change Management)

## 1. Mục đích

Định nghĩa cách architecture model được đánh version, so sánh, review, phê duyệt, publish và khôi phục.

## 2. Nguyên tắc cốt lõi

- Baseline đã phê duyệt là bất biến.
- Mỗi thay đổi được phê duyệt tạo ra một baseline version mới.
- Entity ID và relationship ID giữ ổn định qua các version trừ khi có migration được ủy quyền yêu cầu khác.
- Thay đổi do AI sinh là đề xuất, không phải sửa trực tiếp baseline.
- Thay đổi model và thay đổi view được sinh phải truy vết được.
- Rollback tạo version mới dựa trên baseline trước đó; không xóa lịch sử.

## 3. Schema version

```typescript
type VersionStatus =
  | "draft"
  | "in_review"
  | "approved"
  | "superseded";

type ArchitectureBaselineVersion = {
  id: string;
  project_id: string;
  version: string;
  parent_version?: string;
  status: VersionStatus;
  model_checksum?: string;
  created_by: string;
  created_at: string;
  approved_by?: string;
  approved_at?: string;
  change_set_id?: string;
};
```

Số version phải có thứ tự và bất biến. Một dãy số cục bộ theo project như `1`, `2`, `3` là đủ cho lịch sử baseline; có thể dùng semantic versioning nếu yêu cầu tương thích đòi hỏi.

## 4. Schema ChangeSet

```typescript
type ChangeOperation =
  | "create"
  | "update"
  | "delete";

type ArchitectureChange = {
  id: string;
  target: EntityRef | RelationshipRef;
  operation: ChangeOperation;
  before?: unknown;
  after?: unknown;
  assertion_ids: string[];
  evidence_ids: string[];
  rationale: string;
};

type ChangeSet = {
  id: string;
  project_id: string;
  base_version: string;
  changes: ArchitectureChange[];
  status:
    | "proposed"
    | "in_review"
    | "approved"
    | "rejected"
    | "applied";
  created_by: string;
  created_at: string;
  reviewed_by?: string;
  approved_by?: string;
  applied_version?: string;
};
```

`EntityRef` và `RelationshipRef` được định nghĩa trong model specification.

## 5. Lifecycle thay đổi chuẩn

1. Tạo ChangeSet dựa trên một baseline version cụ thể.
2. Ghi lại các thao tác đề xuất và giá trị before/after.
3. Đính kèm evidence hỗ trợ và rationale.
4. Chạy validation và impact analysis.
5. Review các thay đổi và finding.
6. Phê duyệt hoặc từ chối ChangeSet.
7. Áp dụng thay đổi đã phê duyệt để tạo baseline version mới.
8. Sinh lại các view và artifact bị ảnh hưởng.
9. Ghi lại version đã publish và audit trail.

Không được áp dụng ChangeSet lên một baseline không như kỳ vọng mà không kiểm tra conflict.

## 6. Các loại thay đổi

| Thay đổi | Cách xử lý bắt buộc |
|---|---|
| Tạo entity | Validate schema, tính duy nhất của ID và các relationship bắt buộc |
| Cập nhật entity | Giữ nguyên ID; so sánh giá trị cũ và mới |
| Xóa entity | Kiểm tra relationship, tham chiếu và view phụ thuộc |
| Tạo relationship | Validate type, endpoint, cardinality và trùng lặp |
| Cập nhật relationship | Ghi lại attribute thay đổi và đánh giá tác động |
| Xóa relationship | Kiểm tra ràng buộc cấu trúc và completeness của model sau khi xóa |
| Schema migration | Dùng kế hoạch migration tường minh và kiểm tra tương thích |
| Cập nhật chỉ view | Reconcile với semantic model nếu ý nghĩa thay đổi |

Xóa entity không được âm thầm xóa dây chuyền (cascade-delete) relationship hoặc entity khác. Các phần cần xóa phải được nêu tường minh trong ChangeSet.

## 7. So sánh và impact analysis

So sánh version phải phân loại thay đổi thành:

- Thêm (Added).
- Sửa (Modified).
- Xóa (Removed).
- Không đổi (Unchanged).

Impact analysis phải xác định entity, relationship, architecture view, kết quả validation và artifact phía sau bị ảnh hưởng.

Trạng thái diff thuộc về kết quả so sánh, không phải attribute cố định trên entity của model.

## 8. Concurrency và xử lý conflict

Mỗi ChangeSet tham chiếu base version của nó.

Trước khi áp dụng, nền tảng phải xác minh baseline liên quan chưa thay đổi theo cách không tương thích. Các cập nhật conflict phải được đưa ra để reconcile thay vì âm thầm ghi đè thay đổi mới hơn.

## 9. Rollback và khôi phục

Rollback khôi phục nội dung của một baseline trước đó được chọn thành một version mới, tuân theo yêu cầu validation và phê duyệt.

Nền tảng phải giữ lại các version gốc và quyết định rollback để phục vụ audit.

## 10. Migration từ v0.1 lên v0.2

Migration phải:

- Giữ entity ID hiện có khi có thể.
- Chuyển các tham chiếu giữa entity được nhúng thành relationship record chuẩn.
- Ánh xạ relationship theo relationship catalogue đã phê duyệt.
- Giữ các field intrinsic như `FlowStep.source`, `condition` và `wait_for`.
- Resolve deployment target theo topology node ID.
- Phát hiện relationship trùng, tham chiếu chưa resolve và cardinality sai.
- Tạo báo cáo migration gồm các vấn đề đã giải quyết và exception còn tồn đọng.
- Validate model sau migration trước khi review và phê duyệt.

Migration không bao giờ được tự động phê duyệt baseline kết quả.

## 11. Tiêu chí nghiệm thu

- Mỗi baseline version là bất biến và định danh được.
- Mỗi ChangeSet xác định base version và các thay đổi của nó.
- Thay đổi được liên kết evidence và validate trước khi phê duyệt.
- Conflict được phát hiện trước khi áp dụng thay đổi.
- View được sinh truy vết được về baseline nguồn.
- Rollback và migration giữ lịch sử và yêu cầu validation phù hợp.
