# AI Workflows

## 1. Mục đích

Định nghĩa các workflow có AI hỗ trợ cho discovery, mô hình hóa, review, validation, sinh view và quản lý thay đổi kiến trúc.

Output của AI là đề xuất. AI không được âm thầm sửa hoặc phê duyệt một architecture baseline đã phê duyệt.

## 2. Nguyên tắc workflow

- Dùng context của project, model schema, relationship catalogue, validation rule và các standard đã phê duyệt.
- Neo các fact được khám phá vào evidence khi có.
- Tách biệt fact, inference, assumption và unknown.
- Tạo output có cấu trúc tuân theo canonical model.
- Validate trước khi trình đề xuất để phê duyệt.
- Giữ provenance và traceability cho mọi thay đổi đề xuất.
- Bắt buộc có phê duyệt của người có thẩm quyền trước khi cập nhật baseline đã phê duyệt.

## 3. Các loại workflow

| Workflow | Input | Output |
|---|---|---|
| Source ingestion | Tài liệu, sơ đồ, code, specification | Source artifact và evidence fragment |
| Architecture discovery | Evidence và model hiện có | Discovery assertion và entity/relationship ứng viên |
| Model reconciliation | Model ứng viên và baseline hiện tại | Đề xuất thêm, sửa, xóa |
| Architecture review | Thay đổi đề xuất và evidence | Finding và quyết định review |
| Model validation | Model và validation profile | Error, warning và finding mang tính thông tin |
| View generation | Semantic model đã validate và view specification | Sơ đồ kiến trúc và view artifact |
| Change impact analysis | Thay đổi đề xuất và đồ thị relationship | Các phần tử và view bị ảnh hưởng |
| Baseline publication | Change set đã phê duyệt | Model version mới đã phê duyệt và các artifact được sinh |

## 4. Schema của thay đổi đề xuất

```typescript
type ProposedChangeOperation =
  | "create"
  | "update"
  | "delete";

type ProposedModelChange = {
  id: string;
  project_id: string;
  target: EntityRef | RelationshipRef;
  operation: ProposedChangeOperation;
  before?: unknown;
  after?: unknown;
  assertion_ids: string[];
  evidence_ids: string[];
  rationale: string;
  validation_findings: ValidationFinding[];
  status:
    | "proposed"
    | "in_review"
    | "accepted"
    | "rejected"
    | "applied"
    | "superseded";
  created_by: string;
  created_at: string;
};
```

`RelationshipRef`, `ValidationFinding` và các entity type được định nghĩa trong các đặc tả model và validation liên quan.

## 5. Workflow discovery chuẩn

1. Ingest nguồn và đăng ký source artifact.
2. Trích xuất evidence fragment kèm vị trí nguồn.
3. Sinh discovery assertion.
4. Xác định entity và relationship ứng viên theo canonical schema và relationship catalogue.
5. So sánh ứng viên với model hiện tại.
6. Sinh đề xuất thêm, sửa, xóa.
7. Chạy validation về schema, tham chiếu, relationship, cardinality, có tính đến lifecycle.
8. Trình evidence, rationale, mâu thuẫn và validation finding cho Solution Architect (SA).
9. Ghi nhận quyết định chấp nhận, từ chối hoặc yêu cầu làm rõ.
10. Áp dụng các thay đổi được chấp nhận theo chính sách governance và versioning.

Việc chấp nhận một đề xuất riêng lẻ không bỏ qua yêu cầu phê duyệt baseline kết quả.

## 6. Model Reconciliation

Workflow phải phân loại mỗi ứng viên là:

- Phần tử mới.
- Phần tử đã có, không thay đổi.
- Đề xuất cập nhật.
- Đề xuất xóa.
- Có thể trùng lặp.
- Thông tin mâu thuẫn hoặc chưa giải quyết.

Workflow không được xóa phần tử model hiện có chỉ vì nó không xuất hiện trong một nguồn. Việc xóa cần evidence rõ ràng hoặc một quyết định đã được review.

ID của các phần tử hiện có phải giữ ổn định, trừ khi một migration được phép yêu cầu rõ ràng điều khác.

## 7. Output của review

Mỗi gói review nên gồm:

- Thay đổi đề xuất và giá trị trước/sau.
- Liên kết evidence và vị trí nguồn.
- Fact, inference, assumption và câu hỏi chưa giải quyết.
- Validation finding với rule ID ổn định và severity.
- Entity, relationship và view bị ảnh hưởng.
- Các quyết định còn tồn đọng và hành động tiếp theo được khuyến nghị.

## 8. Sinh view

View là projection tất định của semantic model theo `VIEW-SPECIFICATIONS.md`.

AI có thể hỗ trợ bố cục hoặc văn bản giải thích, nhưng không được đưa vào các quan hệ ngữ nghĩa không có căn cứ. Chỉnh sửa sơ đồ thủ công mà làm thay đổi ý nghĩa kiến trúc phải được reconcile với model.

## 9. Xử lý lỗi

Nếu evidence không đủ, nguồn mâu thuẫn hoặc validation thất bại:

- Giữ nguyên baseline hiện tại.
- Ghi nhận các vấn đề chưa giải quyết.
- Yêu cầu làm rõ hoặc bổ sung evidence.
- Không âm thầm thay bằng giá trị đoán.
- Không đánh dấu một workflow thất bại là đã phê duyệt.

## 10. Tiêu chí nghiệm thu

- Mọi thay đổi đề xuất truy vết được về nguồn gốc.
- Validation chạy trước khi phê duyệt baseline.
- Quyết định review và danh tính người phê duyệt được ghi nhận.
- AI không thể trực tiếp phê duyệt hoặc âm thầm ghi đè một baseline được quản trị.
- View được sinh phản ánh đúng semantic model đã phê duyệt.
