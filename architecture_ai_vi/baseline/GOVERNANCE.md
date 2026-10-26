# Quản trị kiến trúc (Architecture Governance)

## 1. Mục đích

Định nghĩa quyền sở hữu, quyền quyết định, các cổng review và yêu cầu chất lượng đối với architecture model và các artifact được sinh.

## 2. Nguyên tắc quản trị

- Semantic architecture model là nguồn sự thật cho các fact kiến trúc đã được chấp nhận.
- Relationship collection là nguồn chuẩn cho các quan hệ giữa các entity.
- Evidence hỗ trợ quyết định về model nhưng được quản lý riêng.
- Nội dung do AI sinh vẫn chỉ là đề xuất cho đến khi được review.
- Baseline đã phê duyệt là bất biến; mọi thay đổi tạo ra version mới.
- Exception phải tường minh, có lý do và truy vết được.

## 3. Vai trò và trách nhiệm

| Vai trò | Trách nhiệm |
|---|---|
| Project Owner | Sở hữu phạm vi project, thành viên và ưu tiên giao hàng |
| Solution Architect (SA) | Review fact kiến trúc, relationship, quyết định và thay đổi đề xuất |
| Architecture Approver | Phê duyệt baseline theo thẩm quyền của tổ chức |
| Model Steward | Duy trì chất lượng schema, thuật ngữ, ID và tính nhất quán của repository |
| Platform Administrator | Quản lý cấu hình nền tảng, tích hợp và kiểm soát truy cập |
| AI Workflow | Khám phá, đề xuất, validate và báo cáo; không được tự phê duyệt |

Một người có thể giữ nhiều vai trò nếu chính sách tổ chức cho phép. Thẩm quyền phê duyệt phải được xác định rõ.

## 4. Lifecycle của baseline

```typescript
type BaselineLifecycle =
  | "draft"
  | "review"
  | "approved";

type ReviewDecision =
  | "accept"
  | "reject"
  | "request_changes";

type ApprovalRecord = {
  id: string;
  baseline_version: string;
  decision: ReviewDecision;
  reviewer_id: string;
  decided_at: string;
  rationale?: string;
};
```

### Draft

- Cho phép khám phá và chỉnh sửa.
- Cho phép thông tin chưa đầy đủ.
- Vi phạm schema, tham chiếu không hợp lệ và endpoint type của relationship không hợp lệ vẫn là lỗi.

### Review

- Đánh giá tính nhất quán và đầy đủ của model.
- Finding phải được giải quyết hoặc xử lý qua một exception được phép.
- Thay đổi đề xuất và evidence phải sẵn có cho người review.

### Approved

- Baseline đáp ứng validation profile áp dụng.
- Có đủ các phê duyệt bắt buộc và bản ghi exception.
- Baseline là chỉ-đọc; mọi thay đổi tiếp theo tạo version mới.

## 5. Cổng review

Trước khi phê duyệt, kiểm tra:

1. Có đủ entity và relationship bắt buộc.
2. ID, tham chiếu, endpoint type và cardinality hợp lệ.
3. Evidence và các assumption chưa giải quyết được hiển thị.
4. Validation finding đã được giải quyết hoặc được bao bởi exception được phép.
5. Các architecture view bắt buộc đã được sinh và nhất quán.
6. Đáp ứng yêu cầu về security và phân loại dữ liệu.
7. Bản ghi phê duyệt và quyết định đầy đủ.

## 6. Exception

```typescript
type GovernanceException = {
  id: string;
  rule_id: string;
  scope: EntityRef[];
  rationale: string;
  risk_assessment: string;
  compensating_controls?: string[];
  owner: string;
  approved_by: string;
  approved_at: string;
  expires_at?: string;
  status: "active" | "expired" | "revoked";
};
```

Exception phải có phạm vi, có lý do, được phê duyệt bởi vai trò có thẩm quyền và được review lại khi hết hạn. Exception không được vô hiệu hóa các validation rule không liên quan.

Exception không thể ghi đè tính toàn vẹn cơ bản của schema, các hạn chế truy cập trái phép, hoặc các yêu cầu pháp lý bắt buộc.

## 7. Bản ghi quyết định

Các quyết định kiến trúc quan trọng nên được ghi vào `DECISION-LOG.md`, gồm:

- ID và tiêu đề quyết định.
- Bối cảnh và vấn đề.
- Các phương án đã xem xét.
- Quyết định và lý do.
- Hệ quả và các phần tử bị ảnh hưởng.
- Owner, ngày và trạng thái.
- Evidence, thay đổi và baseline version liên quan.

## 8. Khả năng audit

Ghi nhận các hành động quản trị quan trọng, gồm:

- Thay đổi model và relationship.
- Quyết định review và phê duyệt.
- Tạo và đóng exception.
- Các lần chạy validation và kết quả.
- Phát hành và rollback baseline.
- Thay đổi chính sách truy cập khi được hỗ trợ.

Bản ghi audit phải xác định được người thực hiện, hành động, thời điểm, đối tượng và version liên quan.

## 9. Tiêu chí nghiệm thu

- Mỗi project có quyền sở hữu và thẩm quyền phê duyệt xác định được.
- Chỉ vai trò có thẩm quyền mới phê duyệt được baseline.
- Baseline đã phê duyệt không thể bị âm thầm ghi đè.
- Exception và quyết định truy vết được.
- Mọi cổng phê duyệt được nền tảng thực thi, không chỉ ghi trong tài liệu như hướng dẫn.
