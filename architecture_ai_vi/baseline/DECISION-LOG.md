# Nhật ký quyết định kiến trúc (Architecture Decision Log)

## Mục đích

Ghi nhận các quyết định quan trọng về kiến trúc và sản phẩm, gồm bối cảnh, phương án được chọn, lý do, hệ quả và trạng thái.

## Định dạng bản ghi quyết định

```typescript
type DecisionStatus =
  | "proposed"     // đang đề xuất
  | "accepted"     // đã chấp nhận
  | "superseded"   // đã bị thay thế
  | "rejected";    // bị từ chối

type ArchitectureDecision = {
  id: string;
  title: string;
  status: DecisionStatus;
  date?: string;
  decision_maker?: string;
  context: string;
  decision: string;
  rationale: string[];
  consequences: string[];
  supersedes?: string[];
};
```

## Các quyết định

### ADR-001 — Canonical Architecture Model

**Trạng thái:** Accepted

**Bối cảnh:** Nền tảng cần một cách biểu diễn thống nhất cho validation, trực quan hóa, discovery có AI hỗ trợ và quản lý thay đổi.

**Quyết định:** Dùng `ArchitectureModel` làm biểu diễn có cấu trúc chuẩn (canonical).

**Lý do:**
- Giảm các biểu diễn mâu thuẫn nhau.
- Cho phép validation và so sánh version một cách deterministic.
- Cho phép sinh nhiều view từ cùng một model.

**Hệ quả:** Mọi thay đổi model phải đi qua các thao tác model có quản trị. View và bản export không được âm thầm trở thành nguồn sự thật thay thế.

### ADR-002 — Entity có kiểu và Relationship tách riêng

**Trạng thái:** Accepted

**Bối cảnh:** Nhúng tham chiếu giữa các entity vào bên trong entity làm trùng lặp thông tin quan hệ và khiến validation phức tạp.

**Quyết định:** Định nghĩa schema entity có kiểu và lưu các liên kết giữa entity trong một collection `Relationship[]` chuẩn, tách riêng.

**Lý do:**
- Tập trung validation quan hệ vào một chỗ.
- Hỗ trợ ràng buộc cardinality và endpoint nhất quán.
- Đơn giản hóa impact analysis và diff model.

**Hệ quả:** Thuộc tính intrinsic vẫn nằm trên entity; quan hệ giữa các entity không được lặp lại dưới dạng field của entity.

### ADR-003 — Relationship Catalogue tập trung

**Trạng thái:** Accepted

**Bối cảnh:** Các relationship cần kiểu endpoint, cardinality và hành vi validation nhất quán.

**Quyết định:** Duy trì một catalogue gồm 23 mục relationship, định danh R01–R23, có kiểu source và target, cardinality và attributes áp dụng được nêu rõ.

**Lý do:** Cho phép validation tái sử dụng được và cách hiểu thống nhất giữa các workflow.

**Hệ quả:** Thay đổi định nghĩa relationship đòi hỏi cập nhật catalogue, schema, validation và test. Nhiều mục trong catalogue có thể dùng chung một nhãn loại relationship (ví dụ `contains`).

### ADR-004 — Evidence và Discovery tách khỏi Core Model

**Trạng thái:** Accepted

**Bối cảnh:** Reverse engineering tạo ra fact, inference, assumption và các câu hỏi chưa giải quyết.

**Quyết định:** Lưu source artifact, evidence fragment, discovery assertion và proposed change tách biệt khỏi canonical architecture model.

**Lý do:** Giữ được traceability và tránh việc các phát hiện chưa chắc chắn bị nhầm là kiến trúc đã phê duyệt.

**Hệ quả:** Thay đổi model nên tham chiếu đến assertion và evidence liên quan khi có thể.

### ADR-005 — AI đề xuất, con người quản trị

**Trạng thái:** Accepted

**Bối cảnh:** Discovery có AI hỗ trợ có thể thiếu hoặc sai.

**Quyết định:** AI được đề xuất assertion, model change và view, nhưng không được tự phê duyệt hoặc publish architecture baseline.

**Lý do:** Giữ trách nhiệm giải trình, kiểm soát chất lượng và quản trị.

**Hệ quả:** Review, phân quyền phê duyệt và audit trail là phần bắt buộc của việc publish baseline.

### ADR-006 — Validation theo lifecycle

**Trạng thái:** Accepted

**Bối cảnh:** Model ở giai đoạn discovery tự nhiên là chưa đầy đủ, còn baseline đã phê duyệt cần mức đầy đủ cao hơn.

**Quyết định:** Áp dụng các validation profile cho lifecycle `draft`, `review` và `approved`.

**Lý do:** Không chặn discovery vì thiếu thông tin, nhưng vẫn bảo đảm chất lượng cao cho baseline.

**Hệ quả:** Mỗi rule phải định nghĩa severity và hành vi theo lifecycle khi cần. Schema sai, ID trùng và dangling reference luôn là lỗi.

### ADR-007 — Baseline đã phê duyệt là bất biến

**Trạng thái:** Accepted

**Bối cảnh:** Lịch sử kiến trúc phải audit được và tái tạo được.

**Quyết định:** Không bao giờ sửa trực tiếp một baseline đã phê duyệt. Thay đổi đã phê duyệt được áp dụng bằng cách tạo version mới.

**Lý do:** Giữ lịch sử, hỗ trợ so sánh, audit và khôi phục.

**Hệ quả:** Rollback cũng tạo version mới. Cập nhật đồng thời phải được phát hiện và reconcile tường minh.

### ADR-008 — Deployment Metadata và Topology tách riêng

**Trạng thái:** Accepted

**Bối cảnh:** Phần tử kiến trúc logic và topology hạ tầng mô tả các mối quan tâm khác nhau.

**Quyết định:** Giữ deployment target như metadata trên các core entity phù hợp, và biểu diễn node hạ tầng cùng kết nối trong một `DeploymentTopology` riêng.

**Lý do:** Tránh tạo thêm các entity triển khai không cần thiết, nhưng vẫn hỗ trợ view và validation có tính đến topology.

**Hệ quả:** Deployment target phải trỏ tới topology node có thật. Không được nhầm quan hệ hạ tầng với quan hệ service logic.

### ADR-009 — Phạm vi pilot: NAPAS Interbank Transfer

**Trạng thái:** Accepted

**Bối cảnh:** Nền tảng cần một workflow thực tế nhưng có giới hạn để kiểm chứng quy trình từ discovery đến baseline.

**Quyết định:** Dùng Mobile Banking — NAPAS Interbank Transfer (chuyển khoản liên ngân hàng qua NAPAS) làm pilot, trải qua Mobile Banking, ePayment, Core Banking và NAPAS.

**Lý do:** Bao quát nhiều system, service, interface, data entity, event và business flow.

**Hệ quả:** Tương tác, API, callback và hành vi event thực tế phải được rút ra từ evidence có sẵn hoặc được đánh dấu unknown/inferred. Pilot không được bịa chi tiết implementation.

### ADR-010 — Tài liệu schema dạng type

**Trạng thái:** Accepted

**Bối cảnh:** Architecture model phải dễ hiểu với kiến trúc sư và kỹ sư mà không bắt họ tự giải các tham chiếu lồng nhau phức tạp.

**Quyết định:** Trình bày contract của model bằng khai báo `type` hoặc `class` dễ đọc trong tài liệu giải thích. Duy trì một JSON Schema máy đọc được làm structural contract.

**Lý do:** Cân bằng giữa dễ đọc cho người và validation tự động.

**Hệ quả:** Tài liệu kiểu TypeScript và JSON Schema thực tế phải luôn khớp về ngữ nghĩa. Khai báo type chỉ là ký pháp tài liệu, không phải cú pháp JSON Schema.

## Cập nhật quyết định

- Thêm ADR mới khi một quyết định làm thay đổi đáng kể kiến trúc, data contract, quản trị hoặc hành vi vận hành.
- Không âm thầm viết lại một quyết định đã accepted.
- Đánh dấu quyết định bị thay thế là `superseded` và tham chiếu đến quyết định thay thế.
- Ghi các đề xuất chưa giải quyết là `proposed`; không trình bày chúng như đã accepted.
- Liên kết các ADR liên quan từ `MODEL-SPECIFICATION.md`, `GOVERNANCE.md` hoặc các tài liệu bị ảnh hưởng khác.
